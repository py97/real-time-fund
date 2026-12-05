'use client';

import { useEffect, useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Bell, Minus, Plus, TrendingDown, TrendingUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '../hooks/useIsMobile';
import { useStorageStore, useUserStore } from '../stores';
import {
  beijingNow,
  FREQUENCY_OPTIONS,
  isQuoteFresh,
  METRIC_HINTS,
  METRIC_LABELS,
  pickHolding,
  rulePreview,
  normalizeThreshold,
  validateRule
} from '../lib/fundAlerts';
import { readAlerts } from '../lib/fundAlerts';
import TimePicker from './TimePicker';
import { cn } from '@/lib/utils';
import '../fund-alerts.css';

const DEFAULT_DRAFT = {
  metric: 'valuation_change',
  direction: 'up',
  threshold: '',
  frequency: 'daily',
  windowMode: 'all',
  start: '09:30',
  end: '15:00',
  scope: 'all',
  groupId: ''
};

export default function FundAlertEditor({ open, onClose, fundCode, fundName, ruleId }) {
  const isMobile = useIsMobile();
  const customSettings = useStorageStore((s) => s.customSettings);
  const setCustomSettings = useStorageStore((s) => s.setCustomSettings);
  const funds = useStorageStore((s) => s.funds);
  const holdings = useStorageStore((s) => s.holdings);
  const groupHoldings = useStorageStore((s) => s.groupHoldings);
  const groups = useStorageStore((s) => s.groups);
  const user = useUserStore((s) => s.user);

  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const [error, setError] = useState('');

  const fund = useMemo(
    () => (funds || []).find((f) => String(f.code || f.CODE) === String(fundCode)) || null,
    [funds, fundCode]
  );

  useEffect(() => {
    if (!open) return;
    const rules = readAlerts(customSettings);
    const rule = ruleId ? rules.find((r) => r.id === ruleId) : null;
    setError('');
    if (rule) {
      setDraft({
        metric: rule.metric,
        direction: rule.direction,
        threshold: String(Number(rule.threshold)),
        frequency: rule.frequency || 'daily',
        windowMode: rule.notificationWindow ? 'custom' : 'all',
        start: rule.notificationWindow?.start || '09:30',
        end: rule.notificationWindow?.end || '15:00',
        scope: rule.scope === 'group' ? 'group' : 'all',
        groupId: rule.groupId || ''
      });
    } else {
      setDraft({ ...DEFAULT_DRAFT });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ruleId, fundCode]);

  const patch = (next) => setDraft((prev) => ({ ...prev, ...next }));

  const holding = pickHolding({ scope: draft.scope, groupId: draft.groupId, fundCode }, holdings, groupHoldings);
  const hasHolding = Number(holding?.share) > 0;
  const quoteStale = fund ? !isQuoteFresh(fund) : true;

  const preview = rulePreview({
    metric: draft.metric,
    direction: draft.direction,
    threshold: normalizeThreshold(draft.threshold) ?? (draft.threshold === '' ? '' : draft.threshold),
    unit: draft.metric === 'daily_profit' ? '元' : '%',
    frequency: draft.frequency,
    notificationWindow: draft.windowMode === 'custom' ? { start: draft.start, end: draft.end } : undefined
  });

  const stepThreshold = (delta) => {
    const current = Number(draft.threshold) || 0;
    const next = Math.max(0.01, Math.round((current + delta) * 100) / 100);
    patch({ threshold: String(next) });
  };

  const save = () => {
    const threshold = normalizeThreshold(draft.threshold);
    const rule = {
      id: ruleId || uuidv4(),
      fundCode: String(fundCode),
      fundName: fund?.name || fund?.NAME || fundName || '',
      scope: draft.scope,
      groupId: draft.scope === 'group' ? draft.groupId || groups?.[0]?.id || '' : undefined,
      metric: draft.metric,
      direction: draft.direction,
      frequency: draft.frequency,
      notificationWindow: draft.windowMode === 'custom' ? { start: draft.start, end: draft.end } : undefined,
      threshold,
      enabled: true,
      activationId: null,
      updatedAt: beijingNow().toISOString(),
      createdBy: user?.id || null
    };
    const rules = readAlerts(customSettings);
    const err = validateRule(rule, rules, { excludeId: ruleId });
    if (err) {
      setError(err);
      return;
    }
    const nextRules = ruleId
      ? rules.map((r) => (r.id === ruleId ? { ...r, ...rule, completedAt: null, enabled: true } : r))
      : [rule, ...rules];
    setCustomSettings({ ...customSettings, fundAlerts: nextRules });
    toast.success(ruleId ? '提醒已更新' : '提醒已创建');
    onClose?.();
  };

  const content = (
    <div className="fa-scope">
      <div className="fa-head">
        <div className="fa-heading">
          <Bell size={20} aria-hidden="true" />
          <h2 className="fa-title">{ruleId ? '编辑涨跌提醒' : '创建涨跌提醒'}</h2>
        </div>
        <div className="fa-head-actions">
          <button type="button" className="fa-icon-btn fa-icon-btn--close" aria-label="关闭涨跌提醒" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="fa-form-body">
        <div className="fa-fund-card">
          <span className="fa-fund-name">{fund?.name || fund?.NAME || fundName || fundCode}</span>
          <span className="fa-fund-code">#{fundCode}</span>
          {quoteStale && <span className="fa-badge">行情未更新</span>}
          <span className="fa-badge" style={{ marginLeft: 'auto' }}>
            {draft.scope === 'group' ? '分组持仓' : '全部持仓'}
          </span>
        </div>

        <section className="fa-field">
          <span className="fa-label">提醒指标</span>
          <div className="fa-radios">
            <label className={cn('fa-radio', draft.metric === 'valuation_change' && 'is-checked')}>
              <input
                type="radio"
                name="fa-metric"
                checked={draft.metric === 'valuation_change'}
                onChange={() => patch({ metric: 'valuation_change' })}
              />
              <span className="fa-radio-copy">
                <span>{METRIC_LABELS.valuation_change}</span>
                <span className="fa-radio-desc">{METRIC_HINTS.valuation_change}</span>
              </span>
            </label>
            <label
              className={cn('fa-radio', draft.metric === 'daily_profit' && 'is-checked', !hasHolding && 'is-disabled')}
            >
              <input
                type="radio"
                name="fa-metric"
                checked={draft.metric === 'daily_profit'}
                disabled={!hasHolding}
                onChange={() => patch({ metric: 'daily_profit' })}
              />
              <span className="fa-radio-copy">
                <span>{METRIC_LABELS.daily_profit}</span>
                <span className="fa-radio-desc">{METRIC_HINTS.daily_profit}</span>
              </span>
            </label>
          </div>
          {!hasHolding && <p className="fa-hint">当前范围暂无持仓，可先创建涨跌幅提醒。</p>}
        </section>

        {groups?.length > 0 && (
          <section className="fa-field">
            <span className="fa-label">持仓范围</span>
            <select
              className="fa-select"
              value={draft.scope === 'group' ? draft.groupId || groups[0]?.id || '' : 'all'}
              onChange={(e) => {
                const v = e.target.value;
                patch(v === 'all' ? { scope: 'all', groupId: '' } : { scope: 'group', groupId: v });
              }}
            >
              <option value="all">全部持仓</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  分组：{g.name}
                </option>
              ))}
            </select>
          </section>
        )}

        <section className="fa-field">
          <span className="fa-label">触发条件</span>
          <div className="fa-radios">
            <label className={cn('fa-radio up', draft.direction === 'up' && 'is-checked')}>
              <input
                type="radio"
                name="fa-dir"
                checked={draft.direction === 'up'}
                onChange={() => patch({ direction: 'up' })}
              />
              <span className="fa-radio-copy">
                <span className="fa-direction-label up">
                  <TrendingUp size={15} aria-hidden="true" /> 上涨达到
                </span>
                <span className="fa-radio-desc">估值或收益向上达到阈值时提醒</span>
              </span>
            </label>
            <label className={cn('fa-radio down', draft.direction === 'down' && 'is-checked')}>
              <input
                type="radio"
                name="fa-dir"
                checked={draft.direction === 'down'}
                onChange={() => patch({ direction: 'down' })}
              />
              <span className="fa-radio-copy">
                <span className="fa-direction-label down">
                  <TrendingDown size={15} aria-hidden="true" /> 下跌达到
                </span>
                <span className="fa-radio-desc">估值或收益向下达到阈值时提醒</span>
              </span>
            </label>
          </div>
        </section>

        <section className="fa-field">
          <span className="fa-label">提醒阈值</span>
          <div className="fa-stepper">
            <button
              type="button"
              aria-label="减少提醒阈值"
              disabled={!draft.threshold || Number(draft.threshold) <= 0}
              onClick={() => stepThreshold(-0.01)}
            >
              <Minus size={14} aria-hidden="true" />
            </button>
            <input
              value={draft.threshold}
              inputMode="decimal"
              placeholder="例如: 2.00"
              aria-label={`提醒阈值，单位${draft.metric === 'daily_profit' ? '元' : '%'}`}
              className="text-[16PX]"
              onChange={(e) => patch({ threshold: e.target.value.replace(/[^\d.]/g, '') })}
            />
            <span className="fa-unit">{draft.metric === 'daily_profit' ? '元' : '%'}</span>
            <button type="button" aria-label="增加提醒阈值" onClick={() => stepThreshold(0.01)}>
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>
          <p className="fa-hint">
            {draft.metric === 'daily_profit' ? '填写正数金额，最多保留两位小数。' : '填写正数，最多保留两位小数。'}
          </p>
        </section>

        <section className="fa-field">
          <span className="fa-label">提醒频率</span>
          <select className="fa-select" value={draft.frequency} onChange={(e) => patch({ frequency: e.target.value })}>
            {FREQUENCY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <p className="fa-hint">{FREQUENCY_OPTIONS.find((o) => o.value === draft.frequency)?.hint}</p>
        </section>

        <section className="fa-field">
          <span className="fa-label">通知时段（北京时间）</span>
          <div className="fa-radios">
            <label className={cn('fa-radio', draft.windowMode === 'all' && 'is-checked')}>
              <input
                type="radio"
                name="fa-win"
                checked={draft.windowMode === 'all'}
                onChange={() => patch({ windowMode: 'all' })}
              />
              <span className="fa-radio-copy">
                <span>全天</span>
                <span className="fa-radio-desc">全天生效，有有效行情且满足条件时即刻提醒。</span>
              </span>
            </label>
            <label className={cn('fa-radio', draft.windowMode === 'custom' && 'is-checked')}>
              <input
                type="radio"
                name="fa-win"
                checked={draft.windowMode === 'custom'}
                onChange={() => patch({ windowMode: 'custom' })}
              />
              <span className="fa-radio-copy">
                <span>自定义</span>
                <span className="fa-radio-desc">只在指定时段内提醒，支持跨日。</span>
              </span>
            </label>
          </div>
          {draft.windowMode === 'custom' && (
            <div className="fa-window-panel">
              <span className="fa-window-label">开始时间</span>
              <TimePicker label="开始时间" value={draft.start} onChange={(v) => patch({ start: v })} />
              <span className="fa-window-label">至</span>
              <span className="fa-window-label">结束时间</span>
              <TimePicker label="结束时间" value={draft.end} onChange={(v) => patch({ end: v })} />
              {draft.start > draft.end && <span className="fa-window-next">次日</span>}
              <p className="fa-hint" style={{ width: '100%' }}>
                仅在每日 {draft.start}–{draft.end}（北京时间）内发送提醒，支持跨日设置。
              </p>
            </div>
          )}
        </section>

        <div className="fa-preview">
          <Bell size={14} aria-hidden="true" />
          <div>
            <p>{preview}</p>
            <p className="fa-preview-note">每 5 分钟检查一次，关闭网页后仍可接收通知。</p>
          </div>
        </div>

        {error && <p className="fa-hint fa-hint--error">{error}</p>}
      </div>

      <div className="fa-foot-actions">
        <button type="button" className="button secondary" onClick={onClose}>
          取消
        </button>
        <button type="button" className="button" onClick={save}>
          保存提醒
        </button>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(v) => !v && onClose?.()}>
        <DrawerContent className="fa-dialog fa-dialog--editor" defaultHeight="88vh" maxHeight="92vh">
          <DrawerTitle className="sr-only">{ruleId ? '编辑涨跌提醒' : '创建涨跌提醒'}</DrawerTitle>
          {content}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose?.()}>
      <DialogContent className="fa-dialog fa-dialog--editor" showCloseButton={false} aria-label="涨跌提醒编辑器">
        <DialogTitle className="sr-only">{ruleId ? '编辑涨跌提醒' : '创建涨跌提醒'}</DialogTitle>
        {content}
      </DialogContent>
    </Dialog>
  );
}
