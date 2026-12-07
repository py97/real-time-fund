'use client';

import { useMemo } from 'react';
import { Gift, History, Users } from 'lucide-react';
import { CloseIcon } from './Icons';
import { useUserStore } from '../stores';

/**
 * 账户类独立弹窗
 *
 * 本站没有会员体系，因此不再使用「会员中心 + 三个 Tab」外壳：
 * - 邀请好友：独立的链接分享页
 * - 订阅记录：独立的空态页
 */

function AccountShell({ title, icon, width, onClose, children }) {
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div
        className="glass card modal account-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: width, width: '100%' }}
      >
        <div className="account-modal-head">
          <div className="account-modal-title">
            {icon}
            <span>{title}</span>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            <CloseIcon width="18" height="18" />
          </button>
        </div>
        <div className="account-modal-body">{children}</div>
      </div>
    </div>
  );
}

export default function MembershipModal({ onClose, initialTab = 'invite', showToast }) {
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

  if (initialTab === 'records') {
    return (
      <AccountShell
        title="订阅记录"
        icon={<History width={18} height={18} strokeWidth={1.8} />}
        width={480}
        onClose={onClose}
      >
        <div className="account-empty-card">
          <span className="account-empty-icon">
            <Gift width={20} height={20} strokeWidth={1.7} />
          </span>
          <div className="account-empty-title">暂无订阅记录</div>
          <div className="account-empty-desc">当前没有可展示的订阅或赠送记录</div>
        </div>
      </AccountShell>
    );
  }

  return (
    <AccountShell
      title="邀请好友"
      icon={<Users width={18} height={18} strokeWidth={1.8} />}
      width={520}
      onClose={onClose}
    >
      <div className="account-invite-hero">
        <span className="account-invite-hero-icon">
          <Gift width={22} height={22} strokeWidth={1.7} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="account-invite-eyebrow">分享养鸡宝，让好友一起管理基金</div>
          <div className="account-invite-title">邀请好友一起使用</div>
          <div className="account-invite-desc">
            好友打开专属链接即可直接使用全部功能，无需填写邀请码。
          </div>
        </div>
      </div>

      <div className="account-invite-label">你的专属邀请链接</div>
      <div className="account-invite-linkrow">
        <div className="account-invite-link">{inviteUrl || '请登录后生成邀请链接'}</div>
        <button type="button" className="button account-invite-copy" onClick={copyInvite}>
          复制链接
        </button>
      </div>

      <div className="account-invite-rules">
        <div className="account-invite-rules-title">邀请说明</div>
        <ul>
          <li>邀请链接长期有效，可以分享给多位好友。</li>
          <li>链接仅包含分享码，不会暴露账号邮箱、持仓或交易数据。</li>
          <li>好友打开链接后直接进入自己的账号，不会覆盖原有本地数据。</li>
          <li>本站不设会员体系，邀请仅用于分享，不产生付费权益。</li>
        </ul>
      </div>
    </AccountShell>
  );
}
