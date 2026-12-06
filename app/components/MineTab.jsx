'use client';

import Image from 'next/image';
import {
  BookOpen,
  CalendarCheck,
  ChevronRight,
  Download,
  FileText,
  Info,
  MessageSquare,
  QrCode,
  RefreshCcw,
  Settings,
  Smartphone,
  UserPlus
} from 'lucide-react';
import { LoginIcon } from './Icons';

const APP_VERSION = '3.5.5';

/**
 * 「我的」页菜单：结构与文案对齐基估宝（两个分组：功能与数据 / 帮助与关于）
 * 每组条目的 icon 与顺序固定，避免与 PC 端下拉菜单互相牵制。
 */
const GROUPS = [
  {
    title: '功能与数据',
    items: [
      { key: 'earnings', label: '我的收益', Icon: CalendarCheck },
      { key: 'invite', label: '邀请好友', Icon: UserPlus },
      { key: 'records', label: '订阅记录', Icon: RefreshCcw },
      { key: 'settings', label: '设置', Icon: Settings },
      { key: 'download', label: '下载 iOS 客户端', Icon: Download }
    ]
  },
  {
    title: '帮助与关于',
    items: [
      { key: 'tutorial', label: '使用帮助', Icon: BookOpen },
      { key: 'updateLog', label: '更新日志', Icon: FileText },
      { key: 'feedback', label: '问题反馈', Icon: MessageSquare },
      { key: 'wechat', label: '加入微信交流群', Icon: QrCode },
      { key: 'about', label: '关于', Icon: Info, trailing: `v${APP_VERSION}` }
    ]
  }
];

const IOS_DOWNLOAD_URL = 'https://github.com/py97/real-time-fund/releases';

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
  onOpenMembership,
  onOpenSettings
}) {
  const handlers = {
    earnings: () => onMyEarnings?.(),
    invite: () => onOpenMembership?.('invite'),
    records: () => onOpenMembership?.('records'),
    settings: () => onOpenSettings?.(),
    download: () => window.open(IOS_DOWNLOAD_URL, '_blank', 'noopener'),
    tutorial: () => onTutorial?.(),
    updateLog: () => onUpdateLog?.(),
    feedback: () => onFeedback?.(),
    wechat: () => onOpenWeChat?.(),
    about: () => onUpdateLog?.()
  };

  return (
    <div className="mine-tab" style={{ display: visible ? undefined : 'none' }} aria-hidden={!visible || undefined}>
      <section className="mine-profile-card glass" aria-label="个人信息" style={{ position: 'relative' }}>
        <div className="mine-profile-row">
          <div className="mine-profile-avatar">
            <Image
              src={userAvatar || '/avatar-default.png'}
              alt="用户头像"
              width={56}
              height={56}
              unoptimized
              style={{ borderRadius: '50%', objectFit: 'cover' }}
            />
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
          <Smartphone size={14} />
          加入微信用户支持群
        </a>
      </section>

      {GROUPS.map((group) => (
        <section key={group.title} className="mine-group" aria-label={group.title}>
          <div className="mine-group-title">{group.title}</div>
          <ul className="mine-menu-list mine-menu-card" role="list">
            {group.items.map((item) => (
              <li key={item.key}>
                <button type="button" className="mine-menu-row" onClick={handlers[item.key]}>
                  <item.Icon className="mine-menu-icon" aria-hidden strokeWidth={1.8} />
                  <span className="mine-menu-label">{item.label}</span>
                  <span className="mine-menu-tail">
                    {item.trailing && <span className="mine-menu-version">{item.trailing}</span>}
                    <ChevronRight className="mine-menu-chevron" aria-hidden strokeWidth={2} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
