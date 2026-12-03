'use client';

import Image from 'next/image';
import { ChevronRight, QrCode } from 'lucide-react';
import { LoginIcon } from './Icons';
import { getPrimaryMenuItems } from '@/app/constants';

export default function MineTab({
  visible = true,
  user,
  userAvatar,
  lastSyncDisplay,
  onLogin,
  onMyEarnings,
  onTutorial,
  onUpdateLog,
  onFeedback,
  onOpenWeChat,
  onQuickValidSource,
  onOpenMembership,
  onOpenSettings
}) {
  // 主菜单条目统一来自 app/constants，文案与顺序由 PRIMARY_MENU_ITEMS 维护
  const menuHandlers = {
    earnings: () => onMyEarnings?.(),
    tutorial: () => onTutorial?.(),
    updateLog: () => onUpdateLog?.(),
    quickValidSource: () => onQuickValidSource?.(),
    membership: (payload) => onOpenMembership?.(payload),
    settings: () => onOpenSettings?.(),
    feedback: () => onFeedback?.()
  };

  return (
    <div className="mine-tab" style={{ display: visible ? undefined : 'none' }} aria-hidden={!visible || undefined}>
      <section className="mine-profile-card glass" aria-label="个人信息" style={{ position: 'relative' }}>
        <div className="mine-profile-row">
          <div className="mine-profile-avatar">
            {user ? (
              userAvatar ? (
                <Image
                  src={userAvatar}
                  alt="用户头像"
                  width={56}
                  height={56}
                  unoptimized
                  style={{ borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <span className="mine-profile-avatar-fallback">{user.email?.charAt(0).toUpperCase() || 'U'}</span>
              )
            ) : (
              <span className="mine-profile-avatar-fallback muted">?</span>
            )}
          </div>
          <div className="mine-profile-text">
            {user ? (
              <>
                <div className="mine-profile-title">{user.email || '已登录用户'}</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  已登录 · 可使用云端同步
                </div>
                {lastSyncDisplay && (
                  <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                    同步于 {lastSyncDisplay}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="mine-profile-title">未登录</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  数据仅保存在本机
                </div>
                <button type="button" className="button mine-profile-login-btn" onClick={onLogin}>
                  <LoginIcon width={16} height={16} />
                  <span>登录</span>
                </button>
              </>
            )}
          </div>
        </div>
        <a
          className="ocr-quota-badge"
          style={{
            position: 'absolute',
            bottom: 12,
            right: 12,
            cursor: 'pointer',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}
          onClick={onOpenWeChat}
        >
          <QrCode size={14} />
          加入微信用户支持群
        </a>
      </section>

      <ul className="mine-menu-list" role="list">
        {getPrimaryMenuItems('mine').map((item) => (
          <li key={item.key}>
            <button
              type="button"
              className="mine-menu-row glass"
              onClick={() => menuHandlers[item.action]?.(item.payload)}
            >
              <span className="mine-menu-label">{item.label}</span>
              <ChevronRight className="mine-menu-chevron" aria-hidden strokeWidth={2} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
