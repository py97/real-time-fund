'use client';

import { useMemo } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { useModalStore, useStorageStore } from '../stores';
import { readAlerts } from '../lib/fundAlerts';

/**
 * 行内铃铛：PC 表格操作列（删除按钮左侧）/ 手机端基金详情标题旁。
 * 无规则时提示「为{基金}设置涨跌提醒」，已有规则时显示已设置状态。
 */
export default function FundAlertRowButton({ fundCode, fundName, size = 16 }) {
  const customSettings = useStorageStore((s) => s.customSettings);
  const hasRule = useMemo(
    () => readAlerts(customSettings).some((r) => String(r.fundCode) === String(fundCode)),
    [customSettings, fundCode]
  );
  if (!fundCode) return null;

  return (
    <button
      type="button"
      className={`fund-alert-entry-row ${hasRule ? 'is-active' : ''}`}
      aria-label={hasRule ? '已设置提醒' : `为${fundName || fundCode}设置涨跌提醒`}
      title={hasRule ? '已设置提醒' : '设置涨跌提醒'}
      onClick={(e) => {
        e.stopPropagation();
        useModalStore.setState({
          fundAlertEditor: { open: true, fundCode: String(fundCode), fundName: String(fundName || ''), ruleId: null }
        });
      }}
    >
      {hasRule ? <BellRing size={size} aria-hidden="true" /> : <Bell size={size} aria-hidden="true" />}
    </button>
  );
}
