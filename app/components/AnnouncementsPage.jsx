'use client';

import { useEffect, useState } from 'react';
import { fetchLatestAnnouncements } from '../lib/announcements';

/**
 * 公告页
 * 展示版本更新记录与使用须知。数据来自本地版本历史；
 * 若配置了远程公告地址（NEXT_PUBLIC_ANNOUNCEMENT_URL）则优先使用远程内容。
 */
export default function AnnouncementsPage({ isActive = false }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchLatestAnnouncements()
      .then((list) => {
        if (alive) setItems(list);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '84px 12px 80px' }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 12px' }}>公告</h2>

      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          background: 'var(--card)',
          padding: 16
        }}
      >
        {loading ? (
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>加载中…</div>
        ) : items.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>暂无公告</div>
        ) : (
          items.map((it, i) => (
            <div
              key={it.id || i}
              style={{
                paddingBottom: 16,
                marginBottom: 16,
                borderBottom: i === items.length - 1 ? 'none' : '1px solid var(--border)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{it.title}</span>
                {it.badge && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: 'var(--primary)',
                      border: '1px solid var(--primary)',
                      borderRadius: 4,
                      padding: '0 4px'
                    }}
                  >
                    {it.badge}
                  </span>
                )}
                <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)' }}>{it.date}</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.9, color: 'var(--text)' }}>
                {(it.items || []).map((line, j) => (
                  <li key={j}>{line}</li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>

      <div style={{ marginTop: 12, fontSize: 11, color: 'var(--muted)', lineHeight: 1.8 }}>
        数据源：实时估值与重仓直连东方财富，仅供个人学习及参考使用。 估算数据与真实结算数据会有 1%
        左右误差，非股票型基金误差较大。
      </div>
    </div>
  );
}
