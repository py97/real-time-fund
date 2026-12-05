'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Check, Loader2, Send, Settings2, Sparkles, Trash2, User, X } from 'lucide-react';
import { toast } from 'sonner';
import { useIsMobile } from '../hooks/useIsMobile';
import { useStorageStore, useModalStore } from '../stores';
import { cn } from '@/lib/utils';
import '../ai-chat.css';

const CONSENT_TEXT = [
  '提问时会把你所选分组的持仓摘要（基金名称、代码、估值、持仓金额）随问题一起发给「你自己配置的」模型接口，便于分析。',
  'AI 给出的交易、定投建议仅供参考，需要你自己核对后再操作，本工具不会自动下单。',
  '对话记录只保存在本机浏览器（可在右上角一键清空），不会上传到养鸡宝的服务器。'
];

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

function SystemHint() {
  return null;
}

export default function AiChatDrawer() {
  const open = useModalStore((s) => s.aiChatOpen);
  const close = () => useModalStore.setState({ aiChatOpen: false });
  const isMobile = useIsMobile();
  const customSettings = useStorageStore((s) => s.customSettings);
  const setCustomSettings = useStorageStore((s) => s.setCustomSettings);
  const funds = useStorageStore((s) => s.funds);
  const holdings = useStorageStore((s) => s.holdings);

  const config = useMemo(
    () => ({ baseUrl: '', apiKey: '', model: '', ...(customSettings?.aiChatConfig || {}) }),
    [customSettings]
  );
  const consented = !!customSettings?.aiChatConsent;

  const [showSettings, setShowSettings] = useState(false);
  const [draft, setDraft] = useState(config);
  const [testing, setTesting] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);
  const configured = !!(config.baseUrl && config.apiKey && config.model);

  // 会话仅存本机
  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem('aiChatSession');
      if (raw) setMessages(JSON.parse(raw).slice(-50));
    } catch {
      /* ignore */
    }
    setDraft(config);
    setShowSettings(!configured);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    try {
      localStorage.setItem('aiChatSession', JSON.stringify(messages.slice(-50)));
    } catch {
      /* ignore */
    }
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  if (!open) return null;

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
    toast.success('AI 接口配置已保存');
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

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    if (!consented) {
      toast.error('请先授权');
      return;
    }
    if (!configured) {
      setShowSettings(true);
      toast.error('请先填写 AI 接口配置');
      return;
    }
    const nextMessages = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');
    setSending(true);
    try {
      const systemPrompt = [
        '你是「养鸡宝」里的持仓分析助手，用简体中文回答，语气直接、给结论。',
        '只能基于我提供的持仓数据和公开常识回答；涉及买卖建议时要说明不确定性，并给出可执行的条件（例如止盈/止损/加仓区间）。',
        `当前持仓摘要：\n${buildPortfolioContext(funds, holdings)}`
      ].join('\n');
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          messages: [{ role: 'system', content: systemPrompt }, ...nextMessages.slice(-20)],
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

  const clearSession = () => {
    setMessages([]);
    try {
      localStorage.removeItem('aiChatSession');
    } catch {
      /* ignore */
    }
    toast.success('对话已清空');
  };

  return (
    <div className={cn('aichat-root', isMobile && 'aichat-root--mobile')}>
      <div className="aichat-backdrop" onClick={close} aria-hidden="true" />
      <aside className="aichat-panel" role="dialog" aria-label="AI 对话">
        <header className="aichat-head">
          <div className="aichat-title">
            <Sparkles size={18} aria-hidden="true" />
            <strong>AI 对话</strong>
            <span className="aichat-badge">Beta</span>
          </div>
          <div className="aichat-actions">
            <button
              type="button"
              className="aichat-icon-btn"
              aria-label="AI 接口设置"
              onClick={() => setShowSettings((v) => !v)}
            >
              <Settings2 size={16} aria-hidden="true" />
            </button>
            <button type="button" className="aichat-icon-btn" aria-label="清空对话" onClick={clearSession}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
            <button type="button" className="aichat-icon-btn" aria-label="关闭 AI 对话" onClick={close}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>
        <p className="aichat-sub">持仓分析与交易方案 · 仅供参考</p>

        {showSettings ? (
          <div className="aichat-settings">
            <label className="aichat-field">
              <span>接口地址（OpenAI 兼容）</span>
              <input
                value={draft.baseUrl}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1 或你的自建地址"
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
                placeholder="例如 gpt-4o-mini / deepseek-chat"
                className="text-[16PX]"
              />
            </label>
            <p className="aichat-hint">
              本站开源、不自带模型额度：每个使用者填自己的接口与 Key。地址支持 https，以及本机 http（Ollama / LM Studio
              等）。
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
        ) : !consented ? (
          <div className="aichat-consent">
            <strong>由你掌握每一步</strong>
            <ul>
              {CONSENT_TEXT.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <button
              type="button"
              className="button"
              onClick={() => {
                setCustomSettings({ ...customSettings, aiChatConsent: true });
              }}
            >
              授权并开始使用
            </button>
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
                  <div className="aichat-msg-body">{m.content}</div>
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
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="聊聊持仓，例如：黄金和半导体现在还能加吗？"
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
              <div className="aichat-composer-actions">
                <span className="aichat-hint">Enter 发送 · Shift+Enter 换行</span>
                <button type="button" className="button" onClick={send} disabled={sending || !input.trim()}>
                  <Send size={14} aria-hidden="true" /> {sending ? '发送中' : '发送'}
                </button>
              </div>
            </div>
            <p className="aichat-foot">AI 分析仅供参考，不构成投资建议 · 对话只保存在本机</p>
          </>
        )}
      </aside>
    </div>
  );
}
