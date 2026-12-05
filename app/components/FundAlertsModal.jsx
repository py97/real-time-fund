'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  Clock,
  History,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '../hooks/useIsMobile';
import { useModalStore, useStorageStore } from '../stores';
import {
  BOT_CHANNELS,
  isQuoteFresh,
  readAlerts,
  readChannels,
  readEvents,
  scopeLabel,
  sendBotMessage,
  STATUS_LABELS,
  STATUS_TONES
} from '../lib/fundAlerts';
import {
  getPushSubscription,
  pushSupported,
  requestNotificationPermission,
  subscribePush,
  unsubscribePush,
  vapidPublicKey
} from '../lib/pushClient';
import { cn } from '@/lib/utils';
import '../fund-alerts.css';

const CHROME_NOTICE_KEY = 'fundAlertChromeNoticeDismissed';

const STATUS_FILTERS = [
  { value: 'all', label: '全部状态' },
  { value: 'active', label: '启用中' },
  { value: 'paused', label: '已暂停' },
  { value: 'completed', label: '已触发停止' },
  { value: 'attention', label: '需关注' }
];

export default function FundAlertsModal({ open, onClose }) {
  const isMobile = useIsMobile();
  const customSettings = useStorageStore((s) => s.customSettings);
  const setCustomSettings = useStorageStore((s) => s.setCustomSettings);
  const funds = useStorageStore((s) => s.funds);
  const holdings = useStorageStore((s) => s.holdings);
  const groupHoldings = useStorageStore((s) => s.groupHoldings);
  const groups = useStorageStore((s) => s.groups);

  const [tab, setTab] = useState('rules');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [permission, setPermission] = useState('default');
  const [chromeNoticeDismissed, setChromeNoticeDismissed] = useState(true);
  const [pushReady, setPushReady] = useState(false);
  const [busy, setBusy] = useState('');

  const rules = useMemo(() => readAlerts(customSettings), [customSettings]);
  const events = useMemo(() => readEvents(customSettings), [customSettings]);
  const channels = useMemo(() => readChannels(customSettings), [customSettings]);

  useEffect(() => {
    if (!open) return;
    setPermission(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
    try {
      setChromeNoticeDismissed(localStorage.getItem(CHROME_NOTICE_KEY) === '1');
    } catch {
      setChromeNoticeDismissed(false);
    }
    setPushReady(!!getPushSubscription());
  }, [open]);

  const updateSettings = (patch) => setCustomSettings({ ...customSettings, ...patch });

  const fundOf = (rule) => (funds || []).find((f) => String(f.code || f.CODE) === String(rule.fundCode)) || null;

  const statusOf = (rule) => {
    if (!rule.enabled) return 'paused';
    if (rule.completedAt) return 'completed';
    if (rule.metric === 'daily_profit') {
      const bucket = rule.scope === 'group' ? (groupHoldings || {})[rule.groupId] || {} : holdings || {};
      const holding = bucket[rule.fundCode];
      const share = Number(holding?.share);
      const anyHolding = (holdings || {})[rule.fundCode];
      const hasHolding = Number(share) > 0 || (rule.scope !== 'group' && Number(anyHolding?.share) > 0);
      if (!hasHolding) return 'waiting_holding';
    }
    return isQuoteFresh(fundOf(rule)) ? 'active' : 'waiting_data';
  };

  const statusCounts = useMemo(() => {
    const out = { active: 0, paused: 0, completed: 0, attention: 0 };
    for (const r of rules) {
      const s = statusOf(r);
      if (s === 'active') out.active += 1;
      else if (s === 'paused') out.paused += 1;
      else if (s === 'completed') out.completed += 1;
      else out.attention += 1;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules, funds, holdings, groupHoldings]);

  const filteredRules = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return rules.filter((r) => {
      const fund = fundOf(r);
      const name = (fund?.name || fund?.NAME || r.fundName || '').toLowerCase();
      const code = String(r.fundCode);
      if (kw && !name.includes(kw) && !code.includes(kw)) return false;
      const s = statusOf(r);
      if (statusFilter === 'all') return true;
      if (statusFilter === 'attention') return ['waiting_data', 'waiting_holding', 'waiting_subscription'].includes(s);
      return s === statusFilter;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules, search, statusFilter, funds]);

  const toggleRule = (rule) => {
    const next = rules.map((r) =>
      r.id === rule.id ? { ...r, enabled: !r.enabled, completedAt: !r.enabled ? null : r.completedAt } : r
    );
    updateSettings({ fundAlerts: next });
  };

  const removeRule = (rule) => {
    updateSettings({ fundAlerts: rules.filter((r) => r.id !== rule.id) });
    setPendingDelete(null);
    toast.success('提醒已删除');
  };

  const enableNotification = async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      updateSettings({ fundAlertChannels: { ...channels, system: true } });
      try {
        new Notification('养鸡宝通知已开启', { body: '满足提醒条件时将在这里提醒你。', icon: '/icon-192.png' });
      } catch {
        /* ignore */
      }
    }
  };

  const toggleChannel = async (key) => {
    if (key === 'webPush') {
      setBusy('webPush');
      try {
        if (pushReady) {
          await unsubscribePush();
          setPushReady(false);
          updateSettings({ fundAlertChannels: { ...channels, webPush: false } });
        } else {
          const sub = await subscribePush();
          setPushReady(!!sub);
          updateSettings({ fundAlertChannels: { ...channels, webPush: true } });
          toast.success('已订阅网页推送');
        }
      } catch (e) {
        toast.error(String(e?.message || '推送订阅失败'));
      } finally {
        setBusy('');
      }
      return;
    }
    if (key === 'system') {
      if (!channels.system) {
        await enableNotification();
        return;
      }
      updateSettings({ fundAlertChannels: { ...channels, system: false } });
      return;
    }
    updateSettings({ fundAlertChannels: { ...channels, [key]: !channels[key] } });
  };

  const patchBot = (key, patch) => {
    updateSettings({ fundAlertChannels: { ...channels, [key]: { ...channels[key], ...patch } } });
  };

  const testChannel = async (key) => {
    const config = channels[key];
    if (!config?.webhookUrl) {
      toast.error('请先填写 Webhook 地址');
      return;
    }
    setBusy(key);
    const message = {
      title: '测试通知 · 养鸡宝',
      text: '这是一条测试通知，不会消耗提醒次数。',
      fundCode: '',
      fundName: ''
    };
    const result = await sendBotMessage(key, { ...config, enabled: true }, message);
    setBusy('');
    if (result.ok) toast.success('测试通知已提交，不会消耗提醒次数');
    else toast.error(`发送失败：${result.error || '未知错误'}`);
  };

  const dismissChromeNotice = () => {
    setChromeNoticeDismissed(true);
    try {
      localStorage.setItem(CHROME_NOTICE_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const content = (
    <div className="fa-scope" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      <div className="fa-head">
        <div className="fa-heading">
          <Bell size={20} aria-hidden="true" />
          <h2 className="fa-title">涨跌提醒</h2>
        </div>
        <div className="fa-head-actions">
          <button
            type="button"
            className="fa-icon-btn"
            aria-label="刷新提醒状态"
            onClick={() => {
              setPermission(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
              setPushReady(!!getPushSubscription());
              toast.success('提醒状态已刷新');
            }}
          >
            <RefreshCw size={16} aria-hidden="true" />
          </button>
          <button type="button" className="fa-icon-btn fa-icon-btn--close" aria-label="关闭涨跌提醒" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="fa-body">
        {/* 本机通知状态 */}
        <div className="fa-device">
          <span className="fa-device-icon">
            {permission === 'granted' ? (
              <BellRing size={20} aria-hidden="true" />
            ) : (
              <BellOff size={20} aria-hidden="true" />
            )}
          </span>
          <div className="fa-device-copy">
            {permission === 'granted' ? (
              <>
                <strong>本机通知已开启</strong>
                <p>满足条件时会同时显示系统通知（浏览器允许时）。</p>
              </>
            ) : permission === 'denied' ? (
              <>
                <strong>本机通知被浏览器阻止</strong>
                <p>请在浏览器地址栏的网站设置中允许通知，再点击开启。</p>
              </>
            ) : permission === 'unsupported' ? (
              <>
                <strong>当前浏览器不支持系统通知</strong>
                <p>仍可使用应用内提醒与机器人推送。</p>
              </>
            ) : (
              <>
                <strong>开启本机通知</strong>
                <p>允许后，满足条件的提醒会显示为系统通知。</p>
              </>
            )}
          </div>
          <div className="fa-device-actions">
            {permission === 'granted' ? (
              <button type="button" className="fa-mini-btn" onClick={() => toggleChannel('system')}>
                {channels.system ? '关闭本机接收' : '开启本机接收'}
              </button>
            ) : (
              <button
                type="button"
                className="fa-mini-btn"
                disabled={permission === 'denied' || permission === 'unsupported'}
                onClick={enableNotification}
              >
                <Bell size={14} aria-hidden="true" /> 开启本机通知
              </button>
            )}
          </div>
        </div>

        {!chromeNoticeDismissed && (
          <div className="fa-notice">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <h5>Chrome 浏览器推送提示</h5>
              <p>
                在中国大陆地区，Chrome 浏览器可能需要开启 VPN 才能接收推送通知。如需在不开启 VPN
                的情况下正常接收通知，建议使用 Safari 或 Edge 浏览器。
              </p>
            </div>
            <button type="button" className="fa-notice-close" aria-label="关闭且不再提示" onClick={dismissChromeNotice}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="fa-tabs">
          <div className="fa-tabs-list" role="tablist" aria-label="涨跌提醒视图">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rules'}
              className={cn('fa-tab', tab === 'rules' && 'is-active')}
              onClick={() => setTab('rules')}
            >
              <Bell size={14} aria-hidden="true" /> 提醒规则 <span className="fa-tab-count">{rules.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'events'}
              className={cn('fa-tab', tab === 'events' && 'is-active')}
              onClick={() => setTab('events')}
            >
              <History size={14} aria-hidden="true" /> 触发记录
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'channels'}
              className={cn('fa-tab', tab === 'channels' && 'is-active')}
              onClick={() => setTab('channels')}
            >
              <Send size={14} aria-hidden="true" /> Webhook 推送
            </button>
          </div>
        </div>

        {tab === 'rules' ? (
          <>
            <div className="fa-toolbar">
              <div className="fa-counts">
                <span>
                  <strong>{statusCounts.active}</strong> 启用中
                </span>
                <span>
                  <strong>{statusCounts.paused}</strong> 已暂停
                </span>
                <span>
                  <strong>{statusCounts.completed}</strong> 已停止
                </span>
                <span>
                  <strong>{statusCounts.attention}</strong> 需关注
                </span>
              </div>
              <div className="fa-filters">
                <label className="fa-search">
                  <Search size={14} aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="搜索提醒的基金名称或代码"
                    aria-label="搜索提醒的基金名称或代码"
                    className="text-[16PX]"
                  />
                </label>
                <select
                  className="fa-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="筛选提醒状态"
                >
                  {STATUS_FILTERS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredRules.length === 0 ? (
              <div className="fa-empty">
                <Bell size={28} aria-hidden="true" />
                <strong>{rules.length === 0 ? '还没有涨跌提醒' : '没有匹配的提醒'}</strong>
                <span>
                  {rules.length === 0
                    ? '点击基金操作列中删除按钮左侧的铃铛，即可为该基金创建提醒。'
                    : '换个关键词或状态再试试。'}
                </span>
              </div>
            ) : (
              <div className="fa-rules">
                {filteredRules.map((rule) => {
                  const status = statusOf(rule);
                  const fund = fundOf(rule);
                  return (
                    <article
                      key={rule.id}
                      className={cn(
                        'fa-rule',
                        (status === 'paused' || status === 'completed') &&
                          `fa-rule--${status === 'paused' ? 'paused' : 'completed'}`
                      )}
                    >
                      <div className="fa-rule-main">
                        <div className="fa-rule-head">
                          <span className="fa-rule-name">
                            {fund?.name || fund?.NAME || rule.fundName || rule.fundCode}
                          </span>
                          <span className="fa-rule-code">#{rule.fundCode}</span>
                          <span className="fa-badge">{scopeLabel(rule, groups)}</span>
                          <span className="fa-status" data-tone={STATUS_TONES[status]}>
                            <span className="fa-status-dot" aria-hidden="true" />
                            {STATUS_LABELS[status]}
                          </span>
                        </div>
                        <div className="fa-rule-cond">
                          <span>{rule.metric === 'daily_profit' ? '当日收益' : '当日估值'}</span>
                          <span className={rule.direction === 'up' ? 'up' : 'down'}>
                            {rule.direction === 'up' ? '上涨达到' : '下跌达到'}
                          </span>
                          <strong
                            className={rule.direction === 'up' ? 'up' : 'down'}
                            style={{ color: rule.direction === 'up' ? 'var(--danger)' : 'var(--success)' }}
                          >
                            {Number(rule.threshold || 0).toFixed(2)}
                            {rule.metric === 'daily_profit' ? '元' : '%'}
                          </strong>
                        </div>
                        <div className="fa-rule-meta">
                          <span>
                            {rule.notificationWindow
                              ? `${rule.notificationWindow.start}–${rule.notificationWindow.end}`
                              : '全天'}
                          </span>
                          <span>· 每 5 分钟检查</span>
                          {rule.lastTriggeredAt && (
                            <span>· 最近触发 {String(rule.lastTriggeredAt).slice(5, 16).replace('T', ' ')}</span>
                          )}
                        </div>
                      </div>
                      <div className="fa-rule-actions">
                        <button type="button" className="fa-mini-btn" onClick={() => toggleRule(rule)}>
                          {rule.enabled ? '暂停' : '启用'}
                        </button>
                        <button
                          type="button"
                          className="fa-mini-btn"
                          onClick={() =>
                            useModalStore.setState({
                              fundAlertEditor: {
                                open: true,
                                fundCode: String(rule.fundCode),
                                fundName: String(fund?.NAME || rule.fundName || ''),
                                ruleId: rule.id
                              }
                            })
                          }
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="fa-mini-btn fa-mini-btn--danger"
                          aria-label="删除提醒"
                          onClick={() => setPendingDelete(rule)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : tab === 'events' ? (
          <div className="fa-events">
            {events.length === 0 ? (
              <div className="fa-empty">
                <History size={28} aria-hidden="true" />
                <strong>还没有触发记录</strong>
                <span>提醒触发后会在这里留下记录，最多保留 200 条。</span>
              </div>
            ) : (
              events.map((ev) => (
                <div key={ev.id} className="fa-event">
                  <span className="fa-rule-name" style={{ flex: '0 1 auto' }}>
                    {ev.fundName || ev.fundCode}
                  </span>
                  <span className="fa-rule-code">{ev.title || ev.text}</span>
                  <span className="fa-event-time" style={{ marginLeft: 'auto' }}>
                    {String(ev.triggeredAt || '')
                      .slice(0, 16)
                      .replace('T', ' ')}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : (
          <section>
            <p className="fa-channel-hint" style={{ marginBottom: 10 }}>
              机器人推送在提醒触发时发送到对应群；关闭网页也能收的「网页推送」需先配置 VAPID 密钥。
            </p>
            <h3 className="fa-section-title">通知设置</h3>
            <div className="fa-channels">
              <div className="fa-channel">
                <div className="fa-channel-head">
                  <span className="fa-channel-name">应用内提醒</span>
                  <button
                    type="button"
                    className="fa-switch"
                    role="switch"
                    aria-checked={channels.inApp}
                    aria-label="应用内提醒"
                    onClick={() => toggleChannel('inApp')}
                  />
                </div>
                <p className="fa-channel-hint">页面打开时以浮层提示，默认开启。</p>
              </div>
              <div className="fa-channel">
                <div className="fa-channel-head">
                  <span className="fa-channel-name">网页推送（关闭网页也能收）</span>
                  <button
                    type="button"
                    className="fa-switch"
                    role="switch"
                    aria-checked={pushReady && channels.webPush}
                    aria-label="网页推送"
                    disabled={!pushSupported() || !vapidPublicKey() || busy === 'webPush'}
                    onClick={() => toggleChannel('webPush')}
                  />
                </div>
                <p className="fa-channel-hint">
                  {!vapidPublicKey()
                    ? '推送服务未配置：需要 NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY。'
                    : pushReady
                      ? '本设备已订阅，可接收后台推送。'
                      : '开启后本设备将订阅推送。'}
                </p>
              </div>
              {BOT_CHANNELS.map((ch) => (
                <div key={ch.key} className="fa-channel">
                  <div className="fa-channel-head">
                    <span className="fa-channel-name">{ch.label}</span>
                    <button
                      type="button"
                      className="fa-switch"
                      role="switch"
                      aria-checked={channels[ch.key]?.enabled}
                      aria-label={ch.label}
                      onClick={() => patchBot(ch.key, { enabled: !channels[ch.key]?.enabled })}
                    />
                  </div>
                  <div className="fa-channel-body">
                    <input
                      className="fa-input"
                      placeholder={ch.placeholder}
                      aria-label={`${ch.label} Webhook 地址`}
                      value={channels[ch.key]?.webhookUrl || ''}
                      onChange={(e) => patchBot(ch.key, { webhookUrl: e.target.value })}
                    />
                    <input
                      className="fa-input"
                      placeholder="签名密钥（可选）"
                      aria-label={`${ch.label} 签名密钥`}
                      value={channels[ch.key]?.secret || ''}
                      onChange={(e) => patchBot(ch.key, { secret: e.target.value })}
                    />
                    <button
                      type="button"
                      className="fa-test-btn"
                      disabled={busy === ch.key}
                      onClick={() => testChannel(ch.key)}
                    >
                      测试通知
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="fa-foot">
        <Clock size={14} aria-hidden="true" /> 每 5 分钟检查一次 · 北京时间
      </div>

      {pendingDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(15,23,42,.35)',
            padding: 16
          }}
        >
          <div className="fa-dialog" style={{ maxWidth: 420 }}>
            <h3 className="fa-title" style={{ marginBottom: 8 }}>
              删除提醒
            </h3>
            <p className="fa-hint" style={{ fontSize: '0.8125rem', marginBottom: 16 }}>
              确定删除「
              {fundOf(pendingDelete)?.name ||
                fundOf(pendingDelete)?.NAME ||
                pendingDelete.fundName ||
                pendingDelete.fundCode}
              」的这条提醒吗？删除后不再检测，已有触发记录仍会保留。
            </p>
            <div className="fa-foot-actions">
              <button type="button" className="button secondary" onClick={() => setPendingDelete(null)}>
                取消
              </button>
              <button type="button" className="button" onClick={() => removeRule(pendingDelete)}>
                删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(v) => !v && onClose?.()}>
        <DrawerContent className="fa-dialog fa-dialog--modal" defaultHeight="88vh" maxHeight="92vh">
          <DrawerTitle className="sr-only">涨跌提醒</DrawerTitle>
          {content}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose?.()}>
      <DialogContent className="fa-dialog fa-modal" showCloseButton={false} aria-label="涨跌提醒">
        <DialogTitle className="sr-only">涨跌提醒</DialogTitle>
        {content}
      </DialogContent>
    </Dialog>
  );
}
