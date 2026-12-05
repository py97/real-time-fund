/**
 * 机器人推送转发（飞书 / 钉钉 / 企业微信 / 通用 Webhook）
 *
 * 浏览器直连机器人 Webhook 通常没问题；部分网络会因 CORS 或代理拦截失败，
 * 此时前端回退到这里由服务端转发（同域、不涉及用户凭证）。
 *
 *   POST /api/alert-notify
 *   { channel: 'feishu'|'dingtalk'|'wecom'|'webhook', webhookUrl, secret, message: { title, text, fundCode, fundName } }
 */
import crypto from 'node:crypto';

const ALLOWED_HOSTS = {
  feishu: ['open.feishu.cn', 'open.larksuite.com'],
  dingtalk: ['oapi.dingtalk.com'],
  wecom: ['qyapi.weixin.qq.com']
};
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

/** 钉钉/飞书签名（Node 端 HMAC-SHA256） */
const hmacBase64 = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('base64');

const buildPayload = (channel, webhookUrl, secret, message) => {
  const text = `${message?.title || '涨跌提醒'}\n${message?.text || ''}`.trim();
  if (channel === 'feishu') {
    const body = { msg_type: 'text', content: { text } };
    if (secret) {
      const timestamp = Math.floor(Date.now() / 1000);
      body.timestamp = String(timestamp);
      body.sign = hmacBase64(`${timestamp}\n${secret}`, '');
    }
    return { url: webhookUrl, body };
  }
  if (channel === 'dingtalk') {
    let url = webhookUrl;
    if (secret) {
      const timestamp = Date.now();
      url +=
        (url.includes('?') ? '&' : '?') +
        `timestamp=${timestamp}&sign=${encodeURIComponent(hmacBase64(secret, `${timestamp}\n${secret}`))}`;
    }
    return { url, body: { msgtype: 'text', text: { content: text } } };
  }
  if (channel === 'wecom') {
    return { url: webhookUrl, body: { msgtype: 'text', text: { content: text } } };
  }
  return {
    url: webhookUrl,
    body: {
      title: message?.title || '涨跌提醒',
      text: message?.text || '',
      fundCode: message?.fundCode || '',
      fundName: message?.fundName || '',
      triggeredAt: new Date().toISOString()
    }
  };
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const { channel, webhookUrl, secret, message } = req.body || {};
  if (!['feishu', 'dingtalk', 'wecom', 'webhook'].includes(channel)) {
    return res.status(400).json({ error: 'invalid channel' });
  }
  let url;
  try {
    url = new URL(String(webhookUrl || ''));
  } catch {
    return res.status(400).json({ error: 'invalid webhookUrl' });
  }
  if (url.protocol !== 'https:') return res.status(400).json({ error: 'webhook must use https' });
  if (channel !== 'webhook' && !(ALLOWED_HOSTS[channel] || []).includes(url.hostname)) {
    return res.status(400).json({ error: 'host not allowed' });
  }
  if (String(webhookUrl).length > 2048) return res.status(400).json({ error: 'webhookUrl too long' });

  const { url: target, body } = buildPayload(
    channel,
    url.toString(),
    String(secret || '').slice(0, 256),
    message || {}
  );
  try {
    const r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    });
    const json = await r.json().catch(() => ({}));
    const code = json?.errcode ?? json?.code ?? 0;
    if (!r.ok || code) {
      return res.status(502).json({ error: json?.errmsg || json?.msg || `HTTP ${r.status}`, errcode: code });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || 'send failed') });
  }
}
