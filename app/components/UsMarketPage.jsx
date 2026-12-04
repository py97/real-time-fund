'use client';

import { useEffect, useMemo, useState } from 'react';

/**
 * 美股页（对齐 jigubao V3.5.4 排版）
 *
 * 结构（自上而下，顺序与原版一致）：
 * 1. 期货条：纳指期货 / 标普期货 / 道指期货 / 汇率
 * 2. 交易时段时间轴说明
 * 3. 计数行：共 N 只基金更新于 MM/DD HH:mm
 * 4. 表格「美股基金估值列表」：基金名称 / 买入额度 / 估算涨幅
 */

const US_SEGMENTS = [
  { key: 'after', label: '美股盘后', start: 5 * 60 + 1, end: 9 * 60, range: '05:01–09:00' },
  { key: 'asia', label: '亚太股市', start: 9 * 60, end: 17 * 60, range: '09:00–17:00' },
  { key: 'pre', label: '美股盘前', start: 17 * 60, end: 22 * 60 + 30, range: '17:00–22:30' },
  { key: 'open', label: '美股盘中', start: 22 * 60 + 30, end: 24 * 60, range: '22:30–05:00' }
];

function resolveSegment(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < 5 * 60 + 1) return 'open';
  for (const s of US_SEGMENTS) {
    if (s.key === 'open') continue;
    if (m >= s.start && m < s.end) return s.key;
  }
  return 'open';
}

function isOverseasFund(f) {
  const name = String(f?.name || f?.fundName || '');
  return /QDII|纳斯达克|纳指|标普|道琼斯|全球|海外|美国|美股|亚太|德国|日本|法国|印度|越南/i.test(name);
}

const FUTURES_META = [
  { key: 'nasdaq', label: '纳指期货' },
  { key: 'sp500', label: '标普期货' },
  { key: 'dow', label: '道指期货' },
  { key: 'fx', label: '汇率' }
];

function fmtPct(pct) {
  if (!Number.isFinite(pct)) return '--';
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

function pctColor(pct) {
  if (!Number.isFinite(pct)) return 'var(--muted)';
  return pct >= 0 ? 'var(--danger)' : 'var(--success)';
}

function fmtStamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function UsMarketPage({ funds = [], isActive = false }) {
  const [futures, setFutures] = useState(null);
  const [quotas, setQuotas] = useState({});
  const [sortKey, setSortKey] = useState('pct');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/us-futures', { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        if (alive) setFutures(json);
      } catch {
        if (alive) setFutures((v) => v || null);
      }
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const segment = resolveSegment();
  const overseasFunds = useMemo(() => (funds || []).filter(isOverseasFund), [funds]);
  const quotaCodesKey = useMemo(
    () =>
      overseasFunds
        .map((f) => String(f.code || ''))
        .filter(Boolean)
        .sort()
        .join(','),
    [overseasFunds]
  );

  // 买入额度：申购状态 + 单日累计购买上限（服务端代理 /api/fund-quota）
  useEffect(() => {
    if (!quotaCodesKey) return undefined;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/fund-quota?codes=${encodeURIComponent(quotaCodesKey)}`, { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (alive && json?.quotas) setQuotas(json.quotas);
      } catch {
        /* 无代理环境（GitHub Pages）时保持 -- */
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [quotaCodesKey]);

  const rows = useMemo(() => {
    const list = overseasFunds.map((f) => {
      const pct = Number(f.gszzl);
      const q = quotas[String(f.code || '')];
      const quota = Number(q?.maxsg);
      const quotaText = q?.text || '--';
      return {
        key: f.code,
        code: f.code,
        name: f.name || f.fundName || f.code,
        pct: Number.isFinite(pct) ? pct : null,
        quota: Number.isFinite(quota) && quota > 0 && quota < 1e9 ? quota : null,
        quotaText,
        raw: f
      };
    });
    const dir = sortAsc ? 1 : -1;
    return list.sort((a, b) => {
      const va = sortKey === 'quota' ? a.quota : a.pct;
      const vb = sortKey === 'quota' ? b.quota : b.pct;
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va - vb) * dir;
    });
  }, [overseasFunds, quotas, sortKey, sortAsc]);

  const updatedAt = futures?.updatedAt || null;
  const segLabel = US_SEGMENTS.find((s) => s.key === segment)?.label || '美股盘中';

  const toggleSort = (key) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const thStyle = {
    textAlign: 'left',
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--muted)',
    padding: '8px 10px',
    borderBottom: '1px solid var(--border)',
    whiteSpace: 'nowrap'
  };
  const tdStyle = { padding: '10px 10px', fontSize: 13, borderBottom: '1px solid var(--border)' };

  return (
    <div
      className="market-tab-container us-stock-tab"
      style={{ maxWidth: 960, margin: '0 auto', padding: '12px 12px 80px' }}
    >
      {/* 1. 期货条 */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          padding: '8px 10px',
          marginBottom: 8,
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          fontSize: 12
        }}
      >
        {FUTURES_META.map(({ key, label }) => {
          const item = futures?.[key];
          const pct = item?.pct;
          return (
            <div
              key={key}
              style={{ display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', flex: '1 1 0' }}
            >
              <span style={{ color: 'var(--muted)' }}>{label}</span>
              <span style={{ fontWeight: 700, color: pctColor(pct), fontVariantNumeric: 'tabular-nums' }}>
                {fmtPct(pct)}
              </span>
            </div>
          );
        })}
      </div>

      {/* 2. 交易时段时间轴 */}
      <div
        style={{
          fontSize: 11,
          lineHeight: 1.7,
          color: 'var(--muted)',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '10px 12px',
          marginBottom: 8
        }}
        role="region"
        aria-label="美股交易时段时间轴"
      >
        当前时段：<strong style={{ color: 'var(--primary)' }}>{segLabel}</strong>。交易时段分为：
        {US_SEGMENTS.map((s, i) => (
          <span key={s.key}>
            {s.label}（{s.range}）{i < US_SEGMENTS.length - 1 ? '、' : '。'}
          </span>
        ))}
      </div>

      {/* 3. 计数行 */}
      <div style={{ fontSize: 12, color: 'var(--muted)', padding: '4px 2px 8px' }}>
        共 {rows.length} 只基金{updatedAt ? `更新于 ${fmtStamp(updatedAt)}` : ''}
      </div>

      {/* 4. 表格 */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          overflow: 'hidden'
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse' }} aria-label="美股基金估值列表">
          <thead>
            <tr>
              <th style={thStyle}>基金名称</th>
              <th style={thStyle}>
                <button
                  type="button"
                  onClick={() => toggleSort('quota')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: 'inherit',
                    font: 'inherit'
                  }}
                >
                  买入额度 ▲ ▼
                </button>
              </th>
              <th style={thStyle}>
                <button
                  type="button"
                  onClick={() => toggleSort('pct')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: 'inherit',
                    font: 'inherit'
                  }}
                >
                  估算涨幅 ▲ ▼
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  style={{ ...tdStyle, color: 'var(--muted)', textAlign: 'center', padding: '28px 10px' }}
                >
                  暂无可显示的美股 / QDII 基金，先在首页搜索添加
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key}>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {r.name}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>#{r.code}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ ...tdStyle, color: r.quota == null ? 'var(--muted)' : 'inherit' }}>{r.quotaText}</td>
                  <td
                    style={{ ...tdStyle, fontWeight: 700, color: pctColor(r.pct), fontVariantNumeric: 'tabular-nums' }}
                  >
                    {fmtPct(r.pct)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
