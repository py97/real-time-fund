/**
 * 持仓 AI 助手 · OpenAI 兼容代理
 *
 * 本站开源、无内置模型额度：由使用者在「AI 对话」设置里填写自己的
 * OpenAI 兼容地址 / Key / 模型，请求经本函数转发，Key 不落到第三方日志。
 *
 *   POST /api/ai-chat
 *   { baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-...', model: 'gpt-4o-mini',
 *     messages: [{ role, content }], temperature?: 0.3, maxTokens?: 1024 }
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

const isPrivateHost = (host) => /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);

const MAX_TEXT = 12000;
const MAX_IMAGE_CHARS = 8 * 1024 * 1024; // 单张 dataURL 上限约 6MB 原始图

/** 文本或 OpenAI 多模态内容数组（text + image_url） */
function normalizeContent(content) {
  if (typeof content === 'string') return content.slice(0, MAX_TEXT);
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const part of content) {
    if (!part || typeof part !== 'object') continue;
    if (part.type === 'text' && part.text) {
      parts.push({ type: 'text', text: String(part.text).slice(0, MAX_TEXT) });
    } else if (part.type === 'image_url' && part.image_url?.url) {
      const url = String(part.image_url.url);
      if (url.startsWith('data:image/') && url.length <= MAX_IMAGE_CHARS) {
        parts.push({ type: 'image_url', image_url: { url } });
      }
    }
    if (parts.length >= 6) break;
  }
  return parts.length ? parts : '';
}

/** 允许 https，以及本机/内网 http（自建 Ollama / LM Studio 等） */
function normalizeBaseUrl(input) {
  let url;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    return null;
  }
  const isHttp = url.protocol === 'http:';
  if (url.protocol !== 'https:' && !isHttp) return null;
  if (isHttp && !isPrivateHost(url.hostname)) return null;
  let path = url.pathname.replace(/\/+$/, '');
  if (!/\/chat\/completions$/.test(path)) path += '/chat/completions';
  return url.origin + path;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }

  const { baseUrl, apiKey, model, messages, temperature, maxTokens } = req.body || {};
  const target = normalizeBaseUrl(baseUrl);
  if (!target) return res.status(400).json({ error: '请填写有效的接口地址（https，或本机 http）' });
  if (!apiKey || String(apiKey).length < 4) return res.status(400).json({ error: '请填写 API Key' });
  if (!model || !String(model).trim()) return res.status(400).json({ error: '请填写模型名称' });
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: '消息为空' });
  }

  const payload = {
    model: String(model).trim(),
    messages: messages
      .filter(
        (m) =>
          m &&
          ['system', 'user', 'assistant'].includes(m.role) &&
          (typeof m.content === 'string' || Array.isArray(m.content))
      )
      .slice(-40)
      .map((m) => ({ role: m.role, content: normalizeContent(m.content) })),
    temperature: Number.isFinite(Number(temperature)) ? Math.min(Math.max(Number(temperature), 0), 2) : 0.3,
    max_tokens: Number.isFinite(Number(maxTokens)) ? Math.min(Math.max(Number(maxTokens), 32), 8192) : 2048,
    stream: false
  };

  try {
    const r = await fetch(target, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${String(apiKey).trim()}`,
        'User-Agent': UA
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000)
    });
    const text = await r.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* 非 JSON 响应（部分自建服务会返回纯文本错误） */
    }
    if (!r.ok) {
      const msg = json?.error?.message || json?.message || json?.error || `上游返回 HTTP ${r.status}`;
      return res.status(r.status === 401 ? 401 : 502).json({ error: String(msg).slice(0, 500) });
    }
    // 推理模型（如 dots3 / deepseek-r1）在 token 被截断时只有 reasoning_content，兜底也返回它
    const rawMessage = json?.choices?.[0]?.message || {};
    const content =
      rawMessage.content ??
      json?.choices?.[0]?.text ??
      json?.message?.content ??
      rawMessage.reasoning_content ??
      (typeof json === 'string' ? json : '');
    if (!content) return res.status(502).json({ error: '上游没有返回内容' });
    return res.status(200).json({
      ok: true,
      content: String(content),
      model: json?.model || payload.model,
      usage: json?.usage || null
    });
  } catch (e) {
    const msg = e?.name === 'TimeoutError' ? '请求超时（60s）' : String(e?.message || '请求失败');
    return res.status(502).json({ error: msg });
  }
}
