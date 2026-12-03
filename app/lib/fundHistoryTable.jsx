'use client';
import { isArray } from 'lodash';

/**
 * 历史净值表格行：日期、单位净值、累计净值、日涨幅（按日期降序，涨红跌绿）
 * 由 FundHistoryNetValue 与 FundHistoryNetValueModal 共用，避免两处维护走样
 */
export function buildRows(history) {
  if (!isArray(history) || history.length === 0) return [];
  const reversed = [...history].reverse();
  return reversed.map((item, i) => {
    const prev = reversed[i + 1];
    const unitNetValue = item.unitNetValue ?? item.value;
    let dailyChange = item.equityReturn ?? null;
    if (
      dailyChange == null &&
      prev &&
      Number.isFinite(unitNetValue) &&
      Number.isFinite(prev.unitNetValue) &&
      prev.unitNetValue !== 0
    ) {
      dailyChange = ((unitNetValue - prev.unitNetValue) / prev.unitNetValue) * 100;
    }
    return {
      date: item.date,
      unitNetValue,
      accumulatedNetValue: item.accumulatedNetValue,
      dailyChange
    };
  });
}

export const historyNetValueColumns = [
  {
    accessorKey: 'date',
    header: '日期',
    cell: (info) => info.getValue(),
    meta: { align: 'left' }
  },
  {
    accessorKey: 'unitNetValue',
    header: '单位净值',
    cell: (info) => {
      const v = info.getValue();
      return v != null && Number.isFinite(v) ? Number(v).toFixed(4) : '—';
    },
    meta: { align: 'center' }
  },
  {
    accessorKey: 'accumulatedNetValue',
    header: '累计净值',
    cell: (info) => {
      const v = info.getValue();
      return v != null && Number.isFinite(v) ? Number(v).toFixed(4) : '—';
    },
    meta: { align: 'center' }
  },
  {
    accessorKey: 'dailyChange',
    header: '日涨幅',
    cell: (info) => {
      const v = info.getValue();
      if (v == null || !Number.isFinite(v)) return '—';
      const sign = v > 0 ? '+' : '';
      const cls = v > 0 ? 'up' : v < 0 ? 'down' : '';
      return (
        <span className={cls}>
          {sign}
          {v.toFixed(2)}%
        </span>
      );
    },
    meta: { align: 'right' }
  }
];
