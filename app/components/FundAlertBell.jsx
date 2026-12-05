'use client';

import { useMemo } from 'react';
import { Bell } from 'lucide-react';
import { useModalStore, useStorageStore } from '../stores';
import { readAlerts } from '../lib/fundAlerts';

/**
 * 顶栏「管理涨跌提醒」铃铛（原 PRO 锁定入口，现全量开放）。
 * 有启用中的规则时右上角显示小圆点。
 */
export default function FundAlertBell() {
  const customSettings = useStorageStore((s) => s.customSettings);
  const rules = useMemo(() => readAlerts(customSettings), [customSettings]);
  const hasActive = rules.some((r) => r.enabled && !r.completedAt);

  return (
    <button
      type="button"
      className={`icon-button fund-alert-entry ${hasActive ? 'is-active' : ''}`}
      aria-label="管理涨跌提醒"
      onClick={() => useModalStore.setState({ fundAlertsOpen: true })}
    >
      <Bell size={18} aria-hidden="true" />
      {hasActive && <span className="fund-alert-entry-dot" aria-hidden="true" />}
    </button>
  );
}
