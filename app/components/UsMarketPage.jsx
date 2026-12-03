'use client';

import { useEffect, useMemo, useState } from 'react';

/**
 * 美股页
 *
 * 包含三块：
 * 1. 当前时段指示器：美股盘后 / 亚太股市 / 美股盘前 / 美股盘中
 * 2. 美股指数实时行情（腾讯财经，CORS 开放，浏览器可直连）
 * 3. 我的美股/QDII 基金估值列表（复用主列表已取到的估值数据）
 */

const US_SEGMENTS = [
  { key: 'after', label: '美股盘后', start: 5 * 60, end: 9 * 60 },
  { key: 'asia', label: '亚太股市', start: 9 * 60, end: 17 * 60 },
  { key: 'pre', label: '美股盘前', start: 17 * 60, end: 22 * 60 + 30 },
  { key: 'open', label: '美股盘中', start: 22 * 60 + 30, end: 24 * 60 }
];

/** 当前时段（按本地时间），00:00–05:00 归入美股盘中 */
function resolveSegment(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < 5 * 60) return 'open';
  for (const s of US_SEGMENTS) {
    if (m >= s.start && m < s.end) return s.key;
  }
  return 'open';
}

const INDEX_CODES = [
  { code: 'usDJI', fallback: '道琼斯' },
  { code: 'usIXIC', fallback: '纳斯达克' },
  { code: 'usINX', fallback: '标普500' },
  { code: 'hkHSI', fallback: '恒生指数' }
];

/** 判断是否美股/QDII 类基金（名称关键词） */
function isOverseasFund(f) {
  const name = String(f?.name || f?.fundName || '');
  return /QDII|纳斯达克|标普|道琼斯|全球|海外|美国|美股|亚太|德国|日本|法国|印度|越南/i.test(name);
}

async function fetchUsIndices() {
  const url = 'https://qt.gtimg.cn/q=' + INDEX_CODES.map((i) => i.code).join(',');
  const res = await fetch(url);
  if (!res.ok) throw new Error('行情获取失败');
  const text = new TextDecoder('gbk').decode(await res.arrayBuffer());
  const map = {};
  for (const line of text.split(';')) {
    const m = line.match(/v_(\w+)="([^"]*)"/);
    if (!m) continue;
    const f = m[2].split('~');
    const price = Number(f[3]);
    const pct = Number(f[32]);
    if (!Number.isFinite(price)) continue;
    map[m[1]] = {
      code: m[1],
      name: f[1] || '',
      price,
      change: Number(f[31]),
      pct: Number.isFinite(pct) ? pct : null
    };
  }
  return map;
}

export default function UsMarketPage({ funds = [], isActive = false }) {
  const [indices, setIndices] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const data = await fetchUsIndices();
        if (alive) {
          setIndices(data);
          setError('');
        }
      } catch (e) {
        if (alive) setError(String(e?.message || e).slice(0, 80));
      } finally {
        if (alive) setLoading(false);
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

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 12px 80px' }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 12px' }}>美股</h2>

      {/* 时段指示器 */}
      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          background: 'var(--card)',
          padding: 14,
          marginBottom: 12
        }}
      >
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
          当前时段：
          <strong style={{ color: 'var(--primary)', marginLeft: 4 }}>
            {US_SEGMENTS.find((s) => s.key === segment)?.label || '美股盘中'}
          </strong>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {US_SEGMENTS.map((s) => {
            const active = s.key === segment;
            return (
              <div
                key={s.key}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  padding: '6px 2px',
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: active ? 700 : 500,
                  background: active ? 'var(--primary)' : 'var(--bg)',
                  color: active ? '#fff' : 'var(--muted)',
                  border: '1px solid var(--border)'
                }}
              >
                {s.label}
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8, lineHeight: 1.6 }}>
          美股盘后 05:00–09:00 · 亚太股市 09:00–17:00 · 美股盘前 17:00–22:30 · 美股盘中 22:30–05:00
        </div>
      </div>

      {/* 指数行情 */}
      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          background: 'var(--card)',
          padding: 14,
          marginBottom: 12
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>美股指数</div>
        {loading ? (
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>加载中…</div>
        ) : error ? (
          <div style={{ fontSize: 12, color: 'var(--danger)' }}>行情获取失败：{error}</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            {INDEX_CODES.map(({ code, fallback }) => {
              const q = indices[code];
              const up = (q?.pct ?? 0) >= 0;
              return (
                <div key={code} style={{ padding: 10, background: 'var(--bg)', borderRadius: 8, border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>{q?.name || fallback}</div>
                  <div style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    {q ? q.price.toFixed(2) : '—'}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: q?.pct == null ? 'var(--muted)' : up ? 'var(--danger)' : 'var(--success)'
                    }}
                  >
                    {q?.pct == null ? '—' : `${up ? '+' : ''}${q.pct.toFixed(2)}%`}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 我的美股基金 */}
      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          background: 'var(--card)',
          padding: 14
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>我的美股 / QDII 基金</div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 10 }}>
          按名称关键词从自选列表中筛出海外基金
        </div>
        {overseasFunds.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            暂无海外基金。在首页搜索添加 QDII、纳斯达克、标普、全球等主题基金会显示在这里。
          </div>
        ) : (
          <div>
            {overseasFunds.map((f) => {
              const pct = Number(f.gszzl);
              const hasPct = Number.isFinite(pct);
              return (
                <div
                  key={f.code}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 0',
                    borderTop: '1px solid var(--border)'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.name || f.fundName || f.code}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>#{f.code}</div>
                  </div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      color: !hasPct ? 'var(--muted)' : pct >= 0 ? 'var(--danger)' : 'var(--success)'
                    }}
                  >
                    {hasPct ? `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : '—'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
