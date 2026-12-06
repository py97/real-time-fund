'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  Check,
  ChevronRight,
  FolderOpen,
  History,
  ImagePlus,
  Loader2,
  Plus,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { useIsMobile } from '../hooks/useIsMobile';
import { useStorageStore, useModalStore } from '../stores';
import { cn } from '@/lib/utils';
import '../ai-chat.css';

const CONSENT_TEXT = [
  '提问时会把你所选分组（全部分组或某个分组）的持仓摘要——基金名称、代码、估值、份额与市值——随问题一起发给你自己配置的模型接口。',
  'AI 给出的交易、定投建议仅供参考，需要你逐笔核对后再操作，本工具不会自动下单。',
  '对话、上传的图片与历史会话只保存在本机浏览器，可随时删除；接口地址、API Key 和模型名称也只保存在本机，不会上传到养鸡宝服务器。'
];

const MODEL_PRESETS = [
  { key: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { key: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  {
    key: 'dashscope',
    label: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus'
  },
  { key: 'ollama', label: '本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' }
];

const SESSION_KEY = 'aiChatSession';
const SESSIONS_KEY = 'aiChatSessions';

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

/** 把当前持仓整理成一段紧凑的上下文 */
function buildPortfolioContext(funds, holdings) {
  const lines = [];
  let totalAmount = 0;
  let count = 0;
  for (const f of funds || []) {
    const code = String(f.code || f.CODE || '').trim();
    if (!code) continue;
    const h = holdings?.[code];
    const share = Number(h?.share);
    const amount = Number.isFinite(share) ? share * Number(f.dwjz || f.gsz || 0) : 0;
    if (amount > 0) totalAmount += amount;
    if (Number.isFinite(share) && share > 0) count += 1;
    lines.push(
      [
        `${f.name || f.NAME || code}(${code})`,
        Number.isFinite(Number(f.gszzl)) ? `估值${Number(f.gszzl).toFixed(2)}%` : '估值--',
        Number.isFinite(share) && share > 0 ? `持有${share.toFixed(2)}份` : '未持仓',
        amount > 0 ? `市值约${amount.toFixed(0)}元` : '',
        f.gztime ? `行情时间${f.gztime}` : ''
      ]
        .filter(Boolean)
        .join(' ')
    );
  }
  if (!lines.length) return '（当前没有基金持仓）';
  return `持仓基金共 ${lines.length} 只${count ? `（其中 ${count} 只有持仓）` : ''}，合计市值约 ${totalAmount.toFixed(0)} 元：\n${lines.join('\n')}`;
}

export default function AiChatDrawer() {
  const open = useModalStore((s) => s.aiChatOpen);
  const close = () => useModalStore.setState({ aiChatOpen: false });
  const isMobile = useIsMobile();
  const customSettings = useStorageStore((s) => s.customSettings);
  const setCustomSettings = useStorageStore((s) => s.setCustomSettings);
  const funds = useStorageStore((s) => s.funds);
  const setFunds = useStorageStore((s) => s.setFunds);
  const favorites = useStorageStore((s) => s.favorites);
  const setFavorites = useStorageStore((s) => s.setFavorites);
  const holdings = useStorageStore((s) => s.holdings);
  const groupHoldings = useStorageStore((s) => s.groupHoldings);
  const groups = useStorageStore((s) => s.groups);

  const config = useMemo(
    () => ({ baseUrl: '', apiKey: '', model: '', ...(customSettings?.aiChatConfig || {}) }),
    [customSettings]
  );
  const consented = !!customSettings?.aiChatConsent;
  const configured = !!(config.baseUrl && config.apiKey && config.model);

  const [showSettings, setShowSettings] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [draft, setDraft] = useState(config);
  const [testing, setTesting] = useState(false);
  const [messages, setMessages] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [scope, setScope] = useState('all');
  const [input, setInput] = useState('');
  const [images, setImages] = useState([]);
  const [importPreview, setImportPreview] = useState(null);
  const [sending, setSending] = useState(false);
  const fileRef = useRef(null);
  const listRef = useRef(null);

  const groupList = useMemo(() => (Array.isArray(groups) ? groups.filter((g) => g && g.id && g.name) : []), [groups]);

  const { scopeFunds, scopeHoldings, scopeLabel } = useMemo(() => {
    if (scope === 'all') {
      return { scopeFunds: funds, scopeHoldings: holdings, scopeLabel: '全部分组' };
    }
    const g = groupList.find((x) => String(x.id) === String(scope));
    const codes = Array.isArray(g?.codes) ? g.codes.map(String) : [];
    return {
      scopeFunds: (funds || []).filter((f) => codes.includes(String(f.code))),
      scopeHoldings: groupHoldings?.[scope] || {},
      scopeLabel: g?.name || '分组'
    };
  }, [scope, funds, holdings, groupHoldings, groupList]);

  // 打开面板：恢复本机会话与历史列表
  useEffect(() => {
    if (!open) return;
    setMessages(readJson(SESSION_KEY, []).slice(-50));
    setSessions(readJson(SESSIONS_KEY, []));
    setDraft(config);
    setHistoryOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    try {
      // 图片只用于当轮请求，不落本机存储，避免 localStorage 膨胀
      const plain = messages.slice(-50).map(({ images: _imgs, ...rest }) => rest);
      localStorage.setItem(SESSION_KEY, JSON.stringify(plain));
    } catch {
      /* ignore */
    }
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  if (!open) return null;

  if (minimized) {
    return (
      <button
        type="button"
        className="aichat-launcher"
        aria-label="展开 AI 对话"
        title="展开 AI 对话"
        onClick={() => setMinimized(false)}
      >
        <Sparkles size={20} aria-hidden="true" />
        <span className="aichat-launcher-dot" aria-hidden="true" />
      </button>
    );
  }

  const persistSessions = (next) => {
    setSessions(next);
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const archiveCurrent = (list) => {
    if (!messages.length) return list;
    const firstUser = messages.find((m) => m.role === 'user');
    const title = (firstUser?.content || '新对话').replace(/\s+/g, ' ').slice(0, 18);
    const plain = messages.slice(-30).map(({ images: _imgs, ...rest }) => rest);
    const next = [{ id: `${Date.now()}`, title, at: Date.now(), messages: plain }, ...list].slice(0, 20);
    persistSessions(next);
    return next;
  };

  const newChat = () => {
    archiveCurrent(sessions);
    setMessages([]);
    setHistoryOpen(false);
    setInput('');
    toast.success('已新建对话');
  };

  const openSession = (item) => {
    setMessages(Array.isArray(item.messages) ? item.messages : []);
    setHistoryOpen(false);
    persistSessions(sessions.filter((s) => s.id !== item.id));
  };

  const deleteSession = (id) => {
    persistSessions(sessions.filter((s) => s.id !== id));
  };

  const saveConfig = () => {
    const next = {
      baseUrl: draft.baseUrl.trim(),
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim()
    };
    if (!next.baseUrl || !next.apiKey || !next.model) {
      toast.error('地址、Key、模型名称都要填');
      return false;
    }
    setCustomSettings({ ...customSettings, aiChatConfig: next });
    toast.success('大模型配置已保存');
    setShowSettings(false);
    return true;
  };

  const testConnection = async () => {
    const cfg = {
      baseUrl: (draft.baseUrl || '').trim(),
      apiKey: (draft.apiKey || '').trim(),
      model: (draft.model || '').trim()
    };
    if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) {
      toast.error('先填写地址、Key 和模型名称');
      return;
    }
    setTesting(true);
    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...cfg,
          messages: [
            { role: 'system', content: '你是连通性测试助手，只需回复"OK"。' },
            { role: 'user', content: 'ping' }
          ],
          maxTokens: 512
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      toast.success(`连接成功：${json.model || cfg.model}`);
    } catch (e) {
      toast.error(`连接失败：${e?.message || '未知错误'}`);
    } finally {
      setTesting(false);
    }
  };

  const MAX_IMAGES = 4;

  const readImage = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.readAsDataURL(file);
    });

  /** 压到长边 1280 的 jpeg，控制请求体积 */
  const shrinkImage = (dataUrl) =>
    new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });

  const addImageFiles = async (files) => {
    const room = MAX_IMAGES - images.length;
    if (room <= 0) {
      toast.error(`最多上传 ${MAX_IMAGES} 张图片`);
      return;
    }
    const list = Array.from(files || [])
      .filter((f) => f && f.type && f.type.startsWith('image/'))
      .slice(0, room);
    if (!list.length) return;
    const next = [];
    for (const file of list) {
      if (file.size > 12 * 1024 * 1024) {
        toast.error(`${file.name || '图片'} 超过 12MB，已跳过`);
        continue;
      }
      const raw = await readImage(file);
      next.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, dataUrl: await shrinkImage(raw) });
    }
    if (next.length) setImages((prev) => [...prev, ...next].slice(0, MAX_IMAGES));
  };

  const extractFundList = (text) => {
    const t = String(text || '').trim();
    if (!/^[[{]/.test(t)) return null;
    let data;
    try {
      data = JSON.parse(t);
    } catch {
      return null;
    }
    const arr = Array.isArray(data) ? data : Array.isArray(data?.funds) ? data.funds : null;
    if (!arr) return null;
    const out = [];
    for (const item of arr.slice(0, 50)) {
      const digits = String(item?.code ?? item?.CODE ?? item?.fcode ?? '').replace(/\D/g, '');
      if (digits.length !== 6) continue;
      const name = String(item?.name ?? item?.NAME ?? '')
        .trim()
        .slice(0, 24);
      if (out.some((x) => x.code === digits)) continue;
      out.push({ code: digits, name });
    }
    return out.length ? out : null;
  };

  const handlePaste = (e) => {
    const file = Array.from(e.clipboardData?.files || [])[0];
    if (file?.type?.startsWith('image/')) {
      e.preventDefault();
      addImageFiles([file]);
      return;
    }
    const list = extractFundList(e.clipboardData?.getData('text'));
    if (list) {
      e.preventDefault();
      setImportPreview(list);
      toast.success(`识别到 ${list.length} 只基金，点「导入」加入自选`);
    }
  };

  const confirmImport = () => {
    if (!importPreview?.length) return;
    const existing = new Set((funds || []).map((f) => String(f.code)));
    const added = importPreview.filter((it) => !existing.has(it.code));
    if (added.length) {
      setFunds([...(funds || []), ...added.map((it) => ({ code: it.code, name: it.name || it.code }))]);
      const nextFav = new Set(favorites || []);
      added.forEach((it) => nextFav.add(it.code));
      setFavorites(nextFav);
    }
    const skip = importPreview.length - added.length;
    toast.success(
      added.length ? `已导入 ${added.length} 只到自选${skip ? `，跳过已存在 ${skip} 只` : ''}` : '这些基金都已在自选中'
    );
    setImportPreview(null);
  };

  const send = async () => {
    const text = input.trim();
    if ((!text && !images.length) || sending) return;
    if (!configured) {
      setShowSettings(true);
      toast.error('请先配置大模型');
      return;
    }
    if (!consented) {
      toast.error('请先授权');
      return;
    }
    const nextMessages = [...messages, { role: 'user', content: text, images: images.map((i) => i.dataUrl) }];
    setMessages(nextMessages);
    setInput('');
    setImages([]);
    setSending(true);
    try {
      const systemPrompt = [
        '你是「养鸡宝」里的持仓分析助手，用简体中文回答，语气直接、给结论。',
        `本轮分析范围：${scopeLabel}。只能基于我提供的持仓数据和公开常识回答；涉及买卖建议时要说明不确定性，并给出可执行的条件（例如止盈/止损/加仓区间）。`,
        `当前持仓摘要：\n${buildPortfolioContext(scopeFunds, scopeHoldings)}`
      ].join('\n');
      const history = nextMessages.slice(-20).map((m) => {
        if (m.role === 'user' && m.images?.length) {
          return {
            role: 'user',
            content: [
              { type: 'text', text: m.content || '请识别这张图片里的基金信息。' },
              ...m.images.map((url) => ({ type: 'image_url', image_url: { url } }))
            ]
          };
        }
        return { role: m.role, content: m.content };
      });
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          messages: [{ role: 'system', content: systemPrompt }, ...history],
          maxTokens: 2048
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setMessages([...nextMessages, { role: 'assistant', content: json.content }]);
    } catch (e) {
      toast.error(`对话失败：${e?.message || '未知错误'}`);
      setMessages([...nextMessages, { role: 'assistant', content: `⚠️ ${e?.message || '请求失败'}` }]);
    } finally {
      setSending(false);
    }
  };

  const modelLabel = configured ? config.model : '未配置模型';

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className={cn('aichat-root', isMobile && 'aichat-root--mobile')}>
      <div className="aichat-backdrop" onClick={close} aria-hidden="true" />
      <aside className="aichat-panel" role="dialog" aria-label="AI 对话">
        <header className="aichat-head">
          <span className="aichat-mark" aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <div className="aichat-heading">
            <div className="aichat-title-row">
              <h2>AI 对话</h2>
              <span className="aichat-badge">Beta</span>
              <span className={cn('aichat-badge', 'aichat-badge--model', !configured && 'is-empty')}>{modelLabel}</span>
            </div>
            <p className="aichat-sub">持仓分析与交易方案 · 仅供参考</p>
          </div>
          <div className="aichat-actions">
            <button
              type="button"
              className="aichat-icon-btn aichat-settings-entry"
              aria-label="大模型配置"
              title="大模型配置"
              onClick={() => {
                setDraft(config);
                setShowSettings(true);
              }}
            >
              <Settings2 size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="aichat-icon-btn"
              aria-label="收起 AI 对话"
              title="收起"
              onClick={() => setMinimized(true)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button type="button" className="aichat-icon-btn" aria-label="关闭 AI 对话" onClick={close}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="aichat-scope">
          <FolderOpen size={15} aria-hidden="true" />
          <span className="aichat-scope-label">持仓分组</span>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="选择持仓分组"
            className="aichat-scope-select"
          >
            <option value="all">全部分组</option>
            {groupList.map((g) => (
              <option key={g.id} value={String(g.id)}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="aichat-toolbar">
          <span className="aichat-scope-hint">当前分组：{scopeLabel}</span>
          <button
            type="button"
            className={cn('aichat-pill', historyOpen && 'is-active')}
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <History size={14} aria-hidden="true" /> 历史会话
          </button>
          <button type="button" className="aichat-pill" onClick={newChat}>
            <Plus size={14} aria-hidden="true" /> 新建对话
          </button>
        </div>

        {historyOpen ? (
          <div className="aichat-history">
            {sessions.length === 0 ? (
              <div className="aichat-history-empty">
                <History size={22} aria-hidden="true" />
                <span>还没有历史会话</span>
                <span>每次点「新建对话」会把当前会话存到这里</span>
              </div>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="aichat-history-item">
                  <button type="button" className="aichat-history-main" onClick={() => openSession(s)}>
                    <strong>{s.title}</strong>
                    <span className="aichat-hint">
                      {new Date(s.at).toLocaleString('zh-CN', {
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                      {' · '}
                      {(s.messages || []).length} 条
                    </span>
                  </button>
                  <button
                    type="button"
                    className="aichat-icon-btn"
                    aria-label={`删除会话 ${s.title}`}
                    onClick={() => deleteSession(s.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        ) : !consented ? (
          <div className="aichat-consent">
            <div className="aichat-consent-mark" aria-hidden="true">
              <ShieldCheck size={30} />
            </div>
            <strong>由你掌握每一步</strong>
            <ul>
              {CONSENT_TEXT.map((t) => (
                <li key={t}>
                  <span className="aichat-consent-dot" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
            <p className="aichat-consent-note">
              {!configured
                ? '本站不自带模型额度：填入你自己的 OpenAI 兼容接口即可使用，支持 DeepSeek、OpenAI、通义千问和本地 Ollama。'
                : `当前模型：${config.model} · 配置只保存在本机。`}
            </p>
            <button
              type="button"
              className="button aichat-consent-primary"
              onClick={() => {
                if (!configured) {
                  toast.info('请先配置一个大模型');
                  setShowSettings(true);
                  return;
                }
                setCustomSettings({ ...customSettings, aiChatConsent: true });
              }}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              {!configured ? '配置大模型并授权' : '授权并开始使用'}
            </button>
            {configured && (
              <button type="button" className="aichat-consent-secondary" onClick={() => setShowSettings(true)}>
                修改大模型配置
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="aichat-log" ref={listRef} role="log" aria-label="AI 对话消息">
              {messages.length === 0 && (
                <div className="aichat-empty">
                  <Bot size={26} aria-hidden="true" />
                  <strong>问我持仓相关的问题</strong>
                  <span>例如「帮我看看锂电池和半导体这两只的仓位要不要调」「按现在的估值，今天适合补仓吗」</span>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={cn('aichat-msg', m.role === 'user' ? 'is-user' : 'is-assistant')}>
                  <span className="aichat-msg-avatar">
                    {m.role === 'user' ? <User size={13} /> : <Bot size={13} />}
                  </span>
                  <div className="aichat-msg-body">
                    {m.images?.length ? (
                      <span className="aichat-msg-shots">
                        {m.images.map((src, k) => (
                          <img key={k} src={src} alt="持仓截图" />
                        ))}
                      </span>
                    ) : null}
                    {m.content}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="aichat-msg is-assistant">
                  <span className="aichat-msg-avatar">
                    <Bot size={13} />
                  </span>
                  <div className="aichat-msg-body aichat-typing">
                    <Loader2 size={14} className="aichat-spin" aria-hidden="true" /> 正在分析…
                  </div>
                </div>
              )}
            </div>
            <div className="aichat-composer">
              {importPreview?.length ? (
                <div className="aichat-import-bar" role="status">
                  <span>
                    识别到 <b>{importPreview.length}</b> 只基金：
                    {importPreview
                      .slice(0, 3)
                      .map((it) => it.name || it.code)
                      .join('、')}
                    {importPreview.length > 3 ? ' 等' : ''}
                  </span>
                  <span className="aichat-import-ops">
                    <button type="button" className="aichat-mini-btn is-primary" onClick={confirmImport}>
                      导入
                    </button>
                    <button type="button" className="aichat-mini-btn" onClick={() => setImportPreview(null)}>
                      取消
                    </button>
                  </span>
                </div>
              ) : null}
              {images.length ? (
                <div className="aichat-shots">
                  {images.map((img) => (
                    <span key={img.id} className="aichat-shot">
                      <img src={img.dataUrl} alt="待发送图片" />
                      <button
                        type="button"
                        className="aichat-shot-x"
                        aria-label="移除图片"
                        onClick={() => setImages((prev) => prev.filter((i) => i.id !== img.id))}
                      >
                        <X size={11} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={handlePaste}
                placeholder={`向 ${modelLabel} 提问，可上传持仓截图或粘贴基金数组导入`}
                aria-label="输入问题"
                rows={2}
                className="text-[16PX]"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  addImageFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="aichat-composer-actions">
                <button
                  type="button"
                  className="aichat-tool-btn"
                  onClick={() => fileRef.current?.click()}
                  aria-label="上传图片"
                  title="上传持仓截图，识别基金"
                >
                  <ImagePlus size={15} aria-hidden="true" /> 图片
                </button>
                <span className="aichat-hint">Enter 发送 · Shift+Enter 换行</span>
                <button
                  type="button"
                  className="button"
                  aria-label="发送"
                  onClick={send}
                  disabled={sending || (!input.trim() && !images.length)}
                >
                  <Send size={14} aria-hidden="true" />
                  <span className="aichat-send-label">{sending ? '发送中' : '发送'}</span>
                </button>
              </div>
            </div>
            <p className="aichat-foot">AI 分析仅供参考，不构成投资建议 · 历史会话可在「历史会话」中删除</p>
          </>
        )}

        {(!configured || !consented) && !historyOpen && (
          <>
            <div className="aichat-composer aichat-composer--disabled">
              <textarea
                disabled
                rows={2}
                className="text-[16PX]"
                aria-label="输入问题（需先配置大模型）"
                placeholder={!configured ? '配置大模型后即可对话…' : '授权后即可对话…'}
              />
              <div className="aichat-composer-actions">
                <button type="button" className="aichat-tool-btn" disabled aria-label="上传图片">
                  <ImagePlus size={15} aria-hidden="true" /> 图片
                </button>
                <span className="aichat-hint">Enter 发送 · Shift+Enter 换行</span>
                <button type="button" className="button" aria-label="发送" disabled>
                  <Send size={14} aria-hidden="true" />
                  <span className="aichat-send-label">发送</span>
                </button>
              </div>
            </div>
            <p className="aichat-foot">AI 分析仅供参考，不构成投资建议 · 历史会话可在「历史会话」中删除</p>
          </>
        )}

        {showSettings && (
          <div className="aichat-cfg-mask" role="presentation" onClick={() => setShowSettings(false)}>
            <div className="aichat-cfg-card" role="dialog" aria-label="大模型配置" onClick={(e) => e.stopPropagation()}>
              <div className="aichat-cfg-head">
                <strong>大模型配置</strong>
                <button
                  type="button"
                  className="aichat-icon-btn"
                  aria-label="关闭大模型配置"
                  onClick={() => setShowSettings(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <p className="aichat-hint">选择预设或手动填写，接口需兼容 OpenAI Chat Completions。</p>
              <div className="aichat-presets">
                {MODEL_PRESETS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    className={cn('aichat-preset', draft.baseUrl === p.baseUrl && 'is-active')}
                    onClick={() => setDraft({ ...draft, baseUrl: p.baseUrl, model: p.model })}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <label className="aichat-field">
                <span>接口地址（OpenAI 兼容）</span>
                <input
                  value={draft.baseUrl}
                  onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="text-[16PX]"
                />
              </label>
              <label className="aichat-field">
                <span>API Key</span>
                <input
                  type="password"
                  value={draft.apiKey}
                  onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                  placeholder="sk-…（只保存在你自己的账号配置里）"
                  className="text-[16PX]"
                  autoComplete="off"
                />
              </label>
              <label className="aichat-field">
                <span>模型名称</span>
                <input
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  placeholder="deepseek-chat / gpt-4o-mini / qwen-plus"
                  className="text-[16PX]"
                />
              </label>
              <p className="aichat-hint">
                支持 https，以及本机 http（Ollama / LM Studio 等）。Key 保存在本机账号配置，不随对话发送。
              </p>
              <div className="aichat-settings-actions">
                <button type="button" className="button secondary" onClick={testConnection} disabled={testing}>
                  {testing ? <Loader2 size={14} className="aichat-spin" aria-hidden="true" /> : null}
                  测试连接
                </button>
                <button type="button" className="button" onClick={saveConfig}>
                  <Check size={14} aria-hidden="true" /> 保存
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
