'use client';

import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useStorageStore } from '../stores';
import {
  applyTrigger,
  beijingNow,
  buildAlertMessage,
  evaluateRule,
  frequencyAllows,
  isConditionMet,
  isInNotificationWindow,
  readAlerts,
  readChannels,
  readEvents,
  sendBotMessage
} from '../lib/fundAlerts';
import { getPushSubscription, sendWebPush } from '../lib/pushClient';

/** 每 5 分钟检查一次（对齐基估宝文案「每 5 分钟检查一次 · 北京时间」） */
const ENGINE_INTERVAL = 5 * 60 * 1000;
/** 两次检查最小间隔，避免刷新数据时重复评估 */
const MIN_GAP = 20 * 1000;
const BOT_KEYS = ['feishu', 'dingtalk', 'wecom', 'webhook'];

async function deliver(message, channels) {
  const used = [];
  if (channels.inApp) {
    used.push('inApp');
    toast(message.title, { description: message.text, duration: 8000 });
  }
  if (channels.system && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(message.title, { body: message.text, icon: '/icon-192.png', tag: 'fund-alert' });
      used.push('system');
    } catch {
      /* 某些浏览器只在 Service Worker 中允许通知，忽略 */
    }
  }
  if (channels.webPush) {
    const subscription = getPushSubscription();
    if (subscription) {
      used.push('webPush');
      sendWebPush(subscription, message).catch(() => {});
    }
  }
  for (const key of BOT_KEYS) {
    if (channels[key]?.enabled && channels[key]?.webhookUrl) {
      used.push(key);
      sendBotMessage(key, channels[key], message).catch(() => {});
    }
  }
  return used;
}

/**
 * 涨跌提醒引擎：页面打开期间每 5 分钟（以及估值刷新后）评估一次规则，
 * 命中后写触发记录并按通知渠道推送。
 */
export function useFundAlertEngine({ getHoldingProfit }) {
  const customSettings = useStorageStore((s) => s.customSettings);
  const setCustomSettings = useStorageStore((s) => s.setCustomSettings);
  const funds = useStorageStore((s) => s.funds);
  const holdings = useStorageStore((s) => s.holdings);
  const groupHoldings = useStorageStore((s) => s.groupHoldings);

  const lastRunRef = useRef(0);

  const runCheck = useCallback(() => {
    const now = beijingNow();
    if (now.getTime() - lastRunRef.current < MIN_GAP) return;
    lastRunRef.current = now.getTime();

    const settings = customSettings || {};
    const rules = readAlerts(settings);
    if (rules.length === 0) return;
    const channels = readChannels(settings);
    const nextRules = [];
    const events = [];

    for (const rule of rules) {
      const { status, value } = evaluateRule(rule, {
        funds,
        holdings,
        groupHoldings,
        getHoldingProfit,
        now
      });
      if (status !== 'active' || !isConditionMet(rule, value)) {
        nextRules.push(rule);
        continue;
      }
      if (!isInNotificationWindow(rule.notificationWindow, now) || !frequencyAllows(rule, now)) {
        nextRules.push(rule);
        continue;
      }
      const fund = (funds || []).find((f) => String(f.code || f.CODE) === String(rule.fundCode));
      const message = buildAlertMessage({ rule, fund, value, eventAt: now });
      const event = {
        id: `${rule.id}-${now.getTime()}`,
        ruleId: rule.id,
        fundCode: rule.fundCode,
        fundName: message.fundName,
        metric: rule.metric,
        direction: rule.direction,
        threshold: Number(rule.threshold),
        value,
        triggeredAt: now.toISOString(),
        title: message.title,
        text: message.text
      };
      nextRules.push(applyTrigger(rule, event, now));
      events.push(event);
      deliver(message, channels).catch(() => {});
    }

    if (events.length === 0) return;
    const next = {
      ...settings,
      fundAlerts: rules.map((r, i) => nextRules[i] || r),
      fundAlertEvents: [...events, ...readEvents(settings)].slice(0, 200)
    };
    setCustomSettings(next);
  }, [customSettings, funds, holdings, groupHoldings, getHoldingProfit, setCustomSettings]);

  useEffect(() => {
    runCheck();
    const timer = setInterval(runCheck, ENGINE_INTERVAL);
    return () => clearInterval(timer);
  }, [runCheck, funds]);
}
