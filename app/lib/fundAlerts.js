import { isArray, isNumber, isPlainObject, isString } from 'lodash';
import dayjs from 'dayjs';

/**
 * 涨跌提醒数据模型 / 校验 / 评估 / 消息构造
 *
 * 规则字段（对齐 jigubao fund-alerts）：
 *   { id, fundCode, scope:'all'|'global'|'group', groupId, metric:'valuation_change'|'daily_profit',
 *     direction:'up'|'down', frequency:'once'|'daily'|'continuous',
 *     notificationWindow:{start:'HH:mm',end:'HH:mm'}|undefined, threshold, enabled, activationId, updatedAt,
 *     lastTriggeredAt?, lastTriggeredDay?, triggerCount?, completedAt? }
 */
export const MAX_ALERTS = 100;
export const MAX_EVENTS = 200;

export const METRIC_LABELS = {
  valuation_change: '当日估值涨跌幅',
  daily_profit: '持仓当日收益金额'
};

export const METRIC_HINTS = {
  valuation_change: '关注基金当日估值变化',
  daily_profit: '按所选持仓范围计算收益'
};

export const DIRECTION_LABELS = {
  up: '上涨达到',
  down: '下跌达到'
};

export const FREQUENCY_OPTIONS = [
  { value: 'daily', label: '每日最多提醒一次', hint: '同一条规则按北京时间自然日最多提醒一次。' },
  { value: 'once', label: '触发一次后自动停止', hint: '触发一次后规则自动停止，可在列表中重新启用。' },
  { value: 'continuous', label: '持续提醒（每 30 分钟一次）', hint: '满足条件时每 30 分钟最多提醒一次。' }
];

export const STATUS_LABELS = {
  active: '已启用',
  completed: '已触发停止',
  waiting_data: '等待有效行情',
  waiting_holding: '等待持仓',
  waiting_subscription: '等待接收设备',
  paused: '已暂停'
};

export const STATUS_TONES = {
  active: 'active',
  completed: 'done',
  waiting_data: 'wait',
  waiting_holding: 'wait',
  waiting_subscription: 'wait',
  paused: 'paused'
};

export const DEFAULT_CHANNELS = {
  inApp: true,
  system: false,
  webPush: false,
  feishu: { enabled: false, webhookUrl: '', secret: '' },
  dingtalk: { enabled: false, webhookUrl: '', secret: '' },
  wecom: { enabled: false, webhookUrl: '', secret: '' },
  webhook: { enabled: false, webhookUrl: '', secret: '' }
};

export const BOT_CHANNELS = [
  { key: 'feishu', label: '飞书机器人', placeholder: 'https://open.feishu.cn/open-apis/bot/v2/hook/…' },
  { key: 'dingtalk', label: '钉钉机器人', placeholder: 'https://oapi.dingtalk.com/robot/send?access_token=…' },
  { key: 'wecom', label: '企业微信机器人', placeholder: 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…' },
  { key: 'webhook', label: '通用 Webhook', placeholder: 'https://example.com/webhook' }
];

export const readAlerts = (settings) => (isArray(settings?.fundAlerts) ? settings.fundAlerts : []);
export const readEvents = (settings) => (isArray(settings?.fundAlertEvents) ? settings.fundAlertEvents : []);

export function readChannels(settings) {
  const raw = isPlainObject(settings?.fundAlertChannels) ? settings.fundAlertChannels : {};
  const out = { ...DEFAULT_CHANNELS, ...raw };
  for (const key of ['feishu', 'dingtalk', 'wecom', 'webhook']) {
    out[key] = { ...DEFAULT_CHANNELS[key], ...(isPlainObject(raw[key]) ? raw[key] : {}) };
  }
  return out;
}

/** 统一取北京时间（不依赖宿主时区） */
export function beijingNow() {
  const now = new Date();
  return new Date(now.getTime() + (now.getTimezoneOffset() + 480) * 60000);
}

export const beijingDayKey = (date = beijingNow()) => dayjs(date).format('YYYY-MM-DD');
export const beijingHm = (date = beijingNow()) => dayjs(date).format('HH:mm');

/** 'MM-DD HH:mm' / 'YYYY-MM-DD HH:mm' → 北京时间 Date；无效返回 null */
export function parseQuoteTime(gztime) {
  if (!isString(gztime) || !gztime.trim()) return null;
  const text = gztime.trim();
  const now = beijingNow();
  const withYear = /^\d{4}-/.test(text) ? text : `${now.getFullYear()}-${text}`;
  const d = dayjs(withYear, 'YYYY-MM-DD HH:mm');
  if (!d.isValid()) return null;
  const date = d.toDate();
  // 跨年（例如 12-31 的行情在 1 月 1 日查看）
  if (date.getTime() - now.getTime() > 24 * 3600 * 1000) return dayjs(date).subtract(1, 'year').toDate();
  return date;
}

/** 行情是否新鲜：估值时间在 30 分钟内 */
export function isQuoteFresh(fund, now = beijingNow()) {
  const t = parseQuoteTime(fund?.gztime);
  if (!t) return false;
  const diff = now.getTime() - t.getTime();
  return diff >= -5 * 60 * 1000 && diff <= 30 * 60 * 1000;
}

/** 阈值：正数、最多两位小数、≤1e12 */
export function normalizeThreshold(input) {
  const n = Number(String(input ?? '').trim());
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return null;
  if (n > 1e12) return null;
  if (Math.round(n * 100) !== n * 100 && String(n).split('.')[1]?.length > 2) return null;
  return Math.round(n * 100) / 100;
}

export function validateRule(rule, rules, { excludeId } = {}) {
  if (!rule?.fundCode) return '请选择基金';
  if (!normalizeThreshold(rule.threshold)) {
    if (!(Number(rule.threshold) > 0)) return '提醒阈值必须大于 0';
    if (Number(rule.threshold) > 1e12) return '提醒阈值不能超过 1e12';
    return '提醒阈值最多保留两位小数';
  }
  if (rule.notificationWindow) {
    const { start, end } = rule.notificationWindow;
    if (!/^\d{2}:\d{2}$/.test(start || '') || !/^\d{2}:\d{2}$/.test(end || '')) return '请选择完整的通知时段';
    if (start === end) return '开始和结束时间不能相同；如需全天提醒，请选择「全天」';
  }
  const dup = rules.find(
    (r) =>
      r.id !== excludeId &&
      r.fundCode === rule.fundCode &&
      r.metric === rule.metric &&
      r.direction === rule.direction &&
      Number(r.threshold) === Number(rule.threshold)
  );
  if (dup) return '已存在相同的提醒规则';
  if (rules.filter((r) => r.id !== excludeId).length >= MAX_ALERTS) return `最多创建 ${MAX_ALERTS} 条提醒`;
  return null;
}

/** 持仓范围标签 */
export function scopeLabel(rule, groups) {
  if (rule?.scope === 'group') {
    const g = (groups || []).find((x) => x.id === rule.groupId);
    return g?.name ? `分组：${g.name}` : '分组持仓';
  }
  return '全部持仓';
}

/** 当前是否在通知时段内（start>end 表示跨日） */
export function isInNotificationWindow(win, now = beijingNow()) {
  if (!win || !win.start || !win.end) return true;
  const cur = beijingHm(now);
  if (win.start <= win.end) return cur >= win.start && cur < win.end;
  return cur >= win.start || cur < win.end;
}

/** 频率闸门：是否允许本次提醒 */
export function frequencyAllows(rule, now = beijingNow()) {
  const last = rule?.lastTriggeredAt ? new Date(rule.lastTriggeredAt) : null;
  if (!last || Number.isNaN(last.getTime())) return true;
  if (rule.frequency === 'once') return false;
  if (rule.frequency === 'daily') return rule.lastTriggeredDay !== beijingDayKey(now);
  const diff = now.getTime() - last.getTime();
  return diff >= 30 * 60 * 1000;
}

/** 取规则对应的持仓对象 */
export function pickHolding(rule, holdings, groupHoldings) {
  if (rule?.scope === 'group') {
    const bucket = (groupHoldings || {})[rule.groupId] || {};
    return bucket[rule.fundCode] || null;
  }
  return (holdings || {})[rule.fundCode] || null;
}

/**
 * 计算一条规则的当前状态与数值
 * @returns {{ status: string, value: number|null }}
 */
export function evaluateRule(rule, { funds, holdings, groupHoldings, getHoldingProfit, now = beijingNow() }) {
  if (!rule?.enabled) return { status: 'paused', value: null };
  if (rule.completedAt) return { status: 'completed', value: null };
  const fund = (funds || []).find((f) => String(f.code || f.CODE) === String(rule.fundCode));
  if (!fund) return { status: 'waiting_data', value: null };

  if (rule.metric === 'daily_profit') {
    const holding = pickHolding(rule, holdings, groupHoldings);
    if (!holding || !isNumber(Number(holding.share)) || Number(holding.share) <= 0) {
      return { status: 'waiting_holding', value: null };
    }
    if (!isQuoteFresh(fund, now)) return { status: 'waiting_data', value: null };
    const profit = getHoldingProfit?.(fund, holding, rule.scope === 'group' ? rule.groupId : undefined);
    const value = Number(profit?.profitToday);
    if (!Number.isFinite(value)) return { status: 'waiting_data', value: null };
    return { status: 'active', value };
  }

  if (!isQuoteFresh(fund, now)) return { status: 'waiting_data', value: null };
  const value = Number(fund.gszzl);
  if (!Number.isFinite(value)) return { status: 'waiting_data', value: null };
  return { status: 'active', value };
}

/** 是否满足触发条件 */
export function isConditionMet(rule, value) {
  if (!isNumber(value)) return false;
  const threshold = Number(rule.threshold) || 0;
  return rule.direction === 'up' ? value >= threshold : value <= -threshold;
}

/** 触发后写回规则运行态 */
export function applyTrigger(rule, event, now = beijingNow()) {
  return {
    ...rule,
    lastTriggeredAt: now.toISOString(),
    lastTriggeredDay: beijingDayKey(now),
    triggerCount: (Number(rule.triggerCount) || 0) + 1,
    completedAt: rule.frequency === 'once' ? now.toISOString() : rule.completedAt || null
  };
}

/** 阈值展示：涨跌幅用 %，收益金额用 元 */
export function thresholdUnit(rule) {
  return rule?.metric === 'daily_profit' ? '元' : '%';
}

export function formatValue(rule, value) {
  if (!isNumber(value)) return '--';
  return `${Number(value).toFixed(2)}${thresholdUnit(rule)}`;
}

/** 编辑器底部的「规则预览」文案 */
export function rulePreview(rule) {
  const metric = METRIC_LABELS[rule.metric] || '';
  const dir = rule.direction === 'up' ? '上涨达到' : '下跌达到';
  const threshold = rule.threshold === '' || rule.threshold == null ? '—' : Number(rule.threshold).toFixed(2);
  const freq = FREQUENCY_OPTIONS.find((f) => f.value === rule.frequency)?.label || '';
  const win = rule.notificationWindow
    ? `${rule.notificationWindow.start}–${rule.notificationWindow.end}（北京时间）`
    : '全天（北京时间）';
  return `${metric}${dir} ${threshold}${thresholdUnit(rule)} 时提醒，${freq}。通知时段：${win}。`;
}

/** 列表里的规则条件描述 */
export function ruleConditionText(rule) {
  const dir = rule.direction === 'up' ? '上涨达到' : '下跌达到';
  return `${dir} ${Number(rule.threshold || 0).toFixed(2)}${thresholdUnit(rule)}`;
}

/** 推送用的标题与正文 */
export function buildAlertMessage({ rule, fund, value, eventAt = beijingNow() }) {
  const name = fund?.name || fund?.NAME || rule?.fundName || rule?.fundCode;
  const freq = FREQUENCY_OPTIONS.find((f) => f.value === rule.frequency)?.label || '';
  const valueText = formatValue(rule, value);
  const title = `「${name}」${rule.direction === 'up' ? '上涨' : '下跌'}提醒`;
  const text =
    `${METRIC_LABELS[rule.metric] || ''}为 ${valueText}，已${rule.direction === 'up' ? '达到上涨阈值' : '达到下跌阈值'} ` +
    `${Number(rule.threshold).toFixed(2)}${thresholdUnit(rule)}。${freq}。时间：${dayjs(eventAt).format('YYYY-MM-DD HH:mm')}（北京时间）`;
  return { title, text, fundCode: rule.fundCode, fundName: name };
}

/** 通用 Webhook 的响应体：{ok:boolean, message?:string} */
export async function postJson(url, body, timeoutMs = 8000) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json().catch(() => ({}));
}

/** 飞书 / 钉钉签名（HMAC-SHA256 + base64），依赖 Web Crypto */
async function hmacBase64(secret, text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign'
  ]);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  let binary = '';
  new Uint8Array(sig).forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

/**
 * 机器人推送：每个渠道构造自己的请求体。
 * 直连失败（CORS/网络）时回退到 /api/alert-notify 转发。
 */
export async function sendBotMessage(channel, config, message) {
  if (!config?.enabled || !config?.webhookUrl) return { ok: false, skipped: true };
  const payload = await buildBotPayload(channel, config, message);
  const target = payload.url || config.webhookUrl;
  let lastError = null;
  try {
    const result = await postJson(target, payload.body);
    // 飞书/钉钉/企业微信在业务失败时也返回 200，需要看 errcode
    const code = result?.errcode ?? result?.code ?? 0;
    if (code) throw new Error(result?.errmsg || result?.msg || `errcode ${code}`);
    return { ok: true };
  } catch (e) {
    lastError = e;
  }
  try {
    const relay = await postJson('/api/alert-notify', {
      channel,
      webhookUrl: target,
      secret: config.secret || '',
      message
    });
    if (relay?.ok) return { ok: true, via: 'relay' };
    throw new Error(relay?.error || '转发失败');
  } catch (e) {
    return { ok: false, error: String(e?.message || lastError?.message || '发送失败') };
  }
}

export async function buildBotPayload(channel, config, message) {
  if (channel === 'feishu') {
    const body = { msg_type: 'text', content: { text: `${message.title}\n${message.text}` } };
    if (config.secret) {
      const timestamp = Math.floor(Date.now() / 1000);
      body.timestamp = String(timestamp);
      body.sign = await hmacBase64(`${timestamp}\n${config.secret}`, '');
    }
    return { url: config.webhookUrl, body };
  }
  if (channel === 'dingtalk') {
    const body = { msgtype: 'text', text: { content: `${message.title}\n${message.text}` } };
    let url = config.webhookUrl;
    if (config.secret) {
      const timestamp = Date.now();
      const sign = await hmacBase64(config.secret, `${timestamp}\n${config.secret}`);
      url += (url.includes('?') ? '&' : '?') + `timestamp=${timestamp}&sign=${encodeURIComponent(sign)}`;
    }
    return { url, body };
  }
  if (channel === 'wecom') {
    return {
      url: config.webhookUrl,
      body: { msgtype: 'text', text: { content: `${message.title}\n${message.text}` } }
    };
  }
  return {
    url: config.webhookUrl,
    body: {
      title: message.title,
      text: message.text,
      fundCode: message.fundCode,
      fundName: message.fundName,
      triggeredAt: new Date().toISOString()
    }
  };
}
