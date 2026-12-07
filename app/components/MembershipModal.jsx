'use client';

import { useMemo, useState } from 'react';
import { Gift, History } from 'lucide-react';
import { CloseIcon } from './Icons';
import { useUserStore } from '../stores';

/**
 * 会员中心
 *
 * 当前策略：全部功能免费开放，保留会员界面用于展示状态与邀请。
 * 未接入支付，因此「订阅记录」为空态说明。
 */

const TABS = [
  { key: 'status', label: '我的会员' },
  { key: 'invite', label: '邀请好友' },
  { key: 'records', label: '订阅记录' }
];

export default function MembershipModal({ onClose, initialTab = 'status', showToast }) {
  const [tab, setTab] = useState(initialTab);
  const user = useUserStore((s) => s.user);

  // 邀请码由用户 id 派生，稳定且无需后端
  const inviteCode = useMemo(() => {
    const uid = String(user?.id || user?.email || 'guest');
    let h = 0;
    for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
    return h.toString(36).toUpperCase().slice(0, 6).padStart(6, '0');
  }, [user]);

  const inviteUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?invite=${inviteCode}`;
  }, [inviteCode]);

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showToast?.('邀请链接已复制', 'success');
    } catch {
      showToast?.('复制失败，请手动选择链接复制', 'error');
    }
  };

  // 订阅记录独立弹窗：不再套「会员中心」和三个 Tab，和基估宝入口一致
  if (tab === 'records') {
    return (
      <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="订阅记录" onClick={onClose}>
        <div
          className="glass card modal"
          onClick={(e) => e.stopPropagation()}
          style={{ maxWidth: 480, width: '100%', padding: 0, overflow: 'hidden' }}
        >
          <div className="title" style={{ padding: '20px 20px 16px', marginBottom: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <History width={18} height={18} strokeWidth={1.8} />
              <span>订阅记录</span>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label="关闭"
              style={{ marginLeft: 'auto' }}
            >
              <CloseIcon width="18" height="18" />
            </button>
          </div>
          <div style={{ padding: '0 20px 24px' }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
                padding: '28px 18px',
                border: '1px dashed var(--border)',
                borderRadius: 12,
                background: 'var(--bg)',
                textAlign: 'center'
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  background: 'color-mix(in srgb, var(--primary) 9%, transparent)',
                  color: 'var(--primary)'
                }}
              >
                <Gift width={20} height={20} strokeWidth={1.7} />
              </span>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>暂无订阅记录</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>当前没有可展示的订阅或赠送记录</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="会员中心" onClick={onClose}>
      <div className="glass card modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480, width: '100%' }}>
        <div className="title" style={{ marginBottom: 16, display: 'flex', alignItems: 'center' }}>
          <span>会员中心</span>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="关闭"
            style={{ marginLeft: 'auto' }}
          >
            <CloseIcon width="18" height="18" />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            marginBottom: 16,
            padding: 4,
            background: 'var(--bg)',
            border: '1px solid var(--border)',
            borderRadius: 8
          }}
        >
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: active ? 700 : 500,
                  background: active ? 'var(--primary)' : 'transparent',
                  color: active ? '#fff' : 'var(--muted)'
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'status' && (
          <div>
            <div
              style={{
                padding: 16,
                borderRadius: 10,
                background: 'color-mix(in srgb, var(--primary) 10%, var(--card))',
                border: '1px solid color-mix(in srgb, var(--primary) 30%, transparent)',
                marginBottom: 14
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>当前状态</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary)' }}>全部功能已开放</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8, lineHeight: 1.7 }}>
                估值兜底、多数据源切换、板块榜、美股页、公告等功能当前均不限次免费使用。
              </div>
            </div>

            <div style={{ fontSize: 13, lineHeight: 1.9 }}>
              {[
                ['基金实时估值与估算涨幅', true],
                ['主动型基金持仓加权估值', true],
                ['多数据源切换与误差对比', true],
                ['板块榜与美股行情', true],
                ['云端同步（需配置 Supabase）', true]
              ].map(([label, ok]) => (
                <div key={label} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: ok ? 'var(--success, #22c55e)' : 'var(--muted)' }}>{ok ? '✓' : '—'}</span>
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 14, fontSize: 11, color: 'var(--muted)', lineHeight: 1.7 }}>
              当前版本未接入支付，无需订阅即可使用全部功能。
            </div>
          </div>
        )}

        {tab === 'invite' && (
          <div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12, lineHeight: 1.7 }}>
              把链接分享给朋友，对方打开后即可直接使用。
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>我的邀请码</div>
            <div
              style={{
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: 4,
                fontVariantNumeric: 'tabular-nums',
                marginBottom: 14
              }}
            >
              {inviteCode}
            </div>
            <div
              style={{
                fontSize: 12,
                padding: '10px 12px',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                wordBreak: 'break-all',
                marginBottom: 12
              }}
            >
              {inviteUrl || '请登录后生成邀请链接'}
            </div>
            <button type="button" className="button" onClick={copyInvite} style={{ width: '100%' }}>
              复制邀请链接
            </button>
          </div>
        )}

        {tab === 'records' && (
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>订阅记录</div>
            <div
              style={{
                padding: '28px 16px',
                textAlign: 'center',
                color: 'var(--muted)',
                fontSize: 13,
                background: 'var(--bg)',
                border: '1px dashed var(--border)',
                borderRadius: 10,
                lineHeight: 1.8
              }}
            >
              暂无订阅记录
              <div style={{ fontSize: 11, marginTop: 6 }}>当前版本功能全部免费，不存在付费订阅</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
