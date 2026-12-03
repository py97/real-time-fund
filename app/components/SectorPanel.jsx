'use client';

import { memo, useEffect, useMemo, useState, useCallback } from 'react';
import { fetchPlateInfo, todayString } from '../lib/kaipanla';

/**
 * 板块榜（开盘啦数据）
 *
 * 数据链路：浏览器 → /api/kaipanla（Vercel Function）→ 开盘啦
 * 本地开发时 lib/kaipanla 自动指向 127.0.0.1:3002 的开发代理。
 *
 * 自取数据，不依赖 page.jsx 状态，便于独立挂载与复用。
 */
function SectorPanel() {
  const [open, setOpen] = useState(true);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchPlateInfo(todayString());
      setData(res);
    } catch (e) {
      setError(String(e?.message || e).slice(0, 120));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const market = data?.market || {};
  const sectors = data?.sectors || [];

  const stat = useMemo(() => {
    const fmt = (v) => (typeof v === 'number' ? v : '—');
    return [
      { label: '上涨', value: fmt(market.up), color: 'var(--danger)' },
      { label: '下跌', value: fmt(market.down), color: 'var(--success)' },
      { label: '涨停', value: fmt(market.limitUp), color: 'var(--danger)' },
      { label: '跌停', value: fmt(market.limitDown), color: 'var(--success)' },
      {
        label: '炸板率',
        value: typeof market.zblRate === 'number' ? market.zblRate.toFixed(1) + '%' : '—',
        color: 'var(--muted)',
      },
    ];
  }, [market.up, market.down, market.limitUp, market.limitDown, market.zblRate]);

  return (
    <div
      style={{
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        background: 'var(--card)',
        marginBottom: 12,
        overflow: 'hidden',
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          width: '100%',
          padding: '10px 14px',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--text)',
          font: 'inherit',
          textAlign: 'left',
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 700 }}>板块榜</span>
        <span style={{ fontSize: 11, color: 'var(--muted)' }}>
          {data?.day || todayString()} · 开盘啦
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>
          ▾
        </span>
      </button>

      {open && (
        <div style={{ padding: '0 14px 12px' }}>
          {loading && (
            <div style={{ fontSize: 12, color: 'var(--muted)', padding: '8px 0' }}>加载中…</div>
          )}

          {!loading && error && (
            <div style={{ fontSize: 12, color: 'var(--danger)', padding: '8px 0' }}>
              板块数据获取失败：{error}
              <button
                type="button"
                onClick={load}
                style={{ marginLeft: 8, fontSize: 12, color: 'var(--primary)', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                重试
              </button>
            </div>
          )}

          {!loading && !error && (
            <>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', padding: '6px 0 10px' }}>
                {stat.map((s) => (
                  <div key={s.label} style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                    <span style={{ fontSize: 11, color: 'var(--muted)' }}>{s.label}</span>
                    <span style={{ fontSize: 14, fontWeight: 800, color: s.color }}>{s.value}</span>
                  </div>
                ))}
              </div>

              {sectors.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--muted)', padding: '6px 0' }}>
                  今日暂无板块数据（可能非交易日或数据未生成）
                </div>
              ) : (
                <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                  {sectors.map((sec) => {
                    const isOpen = expanded === sec.code;
                    return (
                      <div key={sec.code} style={{ borderTop: '1px solid var(--border)' }}>
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : sec.code)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            width: '100%',
                            padding: '7px 2px',
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--text)',
                            font: 'inherit',
                            textAlign: 'left',
                          }}
                        >
                          <span style={{ fontSize: 13, fontWeight: 600, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {sec.name}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{sec.code}</span>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: 'var(--danger)',
                              background: 'var(--table-row-alt-bg)',
                              borderRadius: 4,
                              padding: '1px 6px',
                            }}
                          >
                            涨停 {sec.stockCount}
                          </span>
                        </button>

                        {isOpen && (
                          <div style={{ padding: '2px 0 8px 8px' }}>
                            {sec.stocks.map((st) => (
                              <div key={st.code} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '2px 0', fontSize: 12 }}>
                                <span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{st.code}</span>
                                <span style={{ fontWeight: 600 }}>{st.name}</span>
                                {st.boards && (
                                  <span style={{ fontSize: 10, color: 'var(--primary)', border: '1px solid var(--primary)', borderRadius: 3, padding: '0 3px' }}>
                                    {st.boards}
                                  </span>
                                )}
                                {typeof st.changePct === 'number' && (
                                  <span style={{ marginLeft: 'auto', fontWeight: 700, color: st.changePct >= 0 ? 'var(--danger)' : 'var(--success)' }}>
                                    {st.changePct >= 0 ? '+' : ''}{st.changePct.toFixed(2)}%
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default memo(SectorPanel);
