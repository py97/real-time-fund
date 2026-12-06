'use client';
import { useIsMobile } from '@/app/hooks/useIsMobile';

import Image from 'next/image';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { MailIcon } from './Icons';
import githubImg from '../assets/github.svg';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export default function LoginModal({ onClose, showToast, isExplicitLoginRef, initialError = '' }) {
  const isMobile = useIsMobile();
  const [loginEmail, setLoginEmail] = useState('');
  const [loginOtp, setLoginOtp] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState(initialError);
  const [loginSuccess, setLoginSuccess] = useState('');
  /** 登录方式：otp=邮箱验证码，password=邮箱密码 */
  const [loginMode, setLoginMode] = useState('otp');
  const [loginPassword, setLoginPassword] = useState('');
  /** 密码明文显示开关（对齐基估宝「显示密码」） */
  const [showPassword, setShowPassword] = useState(false);
  /** 重发倒计时（秒），对齐基估宝「42s 后重发」 */
  const [resendLeft, setResendLeft] = useState(0);

  useEffect(() => {
    if (resendLeft <= 0) return;
    const timer = setInterval(() => setResendLeft((v) => (v <= 1 ? 0 : v - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendLeft]);

  const switchLoginMode = (mode) => {
    if (mode === loginMode) return;
    setLoginMode(mode);
    setLoginError('');
    setLoginSuccess('');
    setLoginOtp('');
    setLoginPassword('');
    setShowPassword(false);
    setResendLeft(0);
  };

  /** 邮箱 + 密码登录（Supabase signInWithPassword） */
  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    if (!isSupabaseConfigured) {
      showToast('登录尚未启用：请先按 doc/SUPABASE-SETUP.md 配置 Supabase', 'error');
      return;
    }
    const email = loginEmail.trim();
    if (!email) {
      setLoginError('请输入邮箱地址');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLoginError('请输入有效的邮箱地址');
      return;
    }
    if (!loginPassword) {
      setLoginError('请输入密码');
      return;
    }
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password: loginPassword });
      if (error) throw error;
      setLoginSuccess('登录成功');
      onClose?.();
    } catch (err) {
      const msg = String(err?.message || err);
      if (/invalid login credentials/i.test(msg)) {
        setLoginError('邮箱或密码错误');
      } else if (/email not confirmed/i.test(msg)) {
        setLoginError('邮箱尚未验证，请改用验证码登录');
      } else if (/rate limit/i.test(msg)) {
        setLoginError('请求过于频繁，请稍后再试');
      } else {
        setLoginError(msg.slice(0, 120));
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const loginModalCardRef = useRef(null);
  const otpTouchWrapRef = useRef(null);
  // iOS 代理 input：在用户手势中同步 focus，保持键盘弹起状态
  const proxyInputRef = useRef(null);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    if (!isSupabaseConfigured) {
      showToast('未配置 Supabase，无法登录', 'error');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!loginEmail.trim()) {
      setLoginError('请输入邮箱地址');
      return;
    }
    if (!emailRegex.test(loginEmail.trim())) {
      setLoginError('请输入有效的邮箱地址');
      return;
    }

    setLoginLoading(true);
    // 在用户手势同步上下文内 focus 代理 input，iOS 会弹起键盘
    if (isMobile && proxyInputRef.current) {
      proxyInputRef.current.focus();
    }
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: loginEmail.trim(),
        options: {
          shouldCreateUser: true
        }
      });
      if (error) throw error;
      setLoginSuccess('验证码已发送，请查收邮箱输入验证码完成注册/登录');
      setResendLeft(60);
    } catch (err) {
      if (err.message?.includes('rate limit')) {
        setLoginError('请求过于频繁，请稍后再试');
      } else if (err.message?.includes('network')) {
        setLoginError('网络错误，请检查网络连接');
      } else {
        setLoginError(err.message || '发送验证码失败，请稍后再试');
      }
      // 发送失败，收起键盘
      if (isMobile && proxyInputRef.current) {
        proxyInputRef.current.blur();
      }
    } finally {
      setLoginLoading(false);
    }
  };

  /** 重发验证码：保留验证码输入框，仅重新发送并重置倒计时 */
  const handleResendOtp = async () => {
    if (resendLeft > 0 || loginLoading) return;
    setLoginError('');
    if (!isSupabaseConfigured) {
      showToast('未配置 Supabase，无法登录', 'error');
      return;
    }
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: loginEmail.trim(),
        options: { shouldCreateUser: true }
      });
      if (error) throw error;
      setLoginOtp('');
      setResendLeft(60);
    } catch (err) {
      if (err.message?.includes('rate limit')) {
        setLoginError('请求过于频繁，请稍后再试');
      } else {
        setLoginError(err.message || '发送验证码失败，请稍后再试');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  /** 修改邮箱地址：回到邮箱输入态 */
  const handleChangeEmail = () => {
    setLoginSuccess('');
    setLoginOtp('');
    setLoginError('');
    setResendLeft(0);
  };

  const handleVerifyEmailOtp = async () => {
    setLoginError('');
    if (!loginOtp || loginOtp.length < 6) {
      setLoginError('请输入 6 位邮箱验证码');
      return;
    }
    if (!isSupabaseConfigured) {
      showToast('未配置 Supabase，无法登录', 'error');
      return;
    }
    try {
      if (isExplicitLoginRef) isExplicitLoginRef.current = true;
      setLoginLoading(true);
      const { data, error } = await supabase.auth.verifyOtp({
        email: loginEmail.trim(),
        token: loginOtp.trim(),
        type: 'email'
      });
      if (error) throw error;
      if (data?.user) {
        onClose();
      }
    } catch (err) {
      setLoginError(err.message || '验证失败，请检查验证码或稍后再试');
      if (isExplicitLoginRef) isExplicitLoginRef.current = false;
    }
    setLoginLoading(false);
  };

  const handleGithubLogin = async () => {
    setLoginError('');
    if (!isSupabaseConfigured) {
      showToast('未配置 Supabase，无法登录', 'error');
      return;
    }
    try {
      if (isExplicitLoginRef) isExplicitLoginRef.current = true;
      setLoginLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: window.location.origin
        }
      });
      if (error) throw error;
    } catch (err) {
      setLoginError(err.message || 'GitHub 登录失败，请稍后再试');
      if (isExplicitLoginRef) isExplicitLoginRef.current = false;
      setLoginLoading(false);
    }
  };

  // iOS 等系统仅在「用户手势」触发的 focus 上弹出软键盘；触摸验证码区域时同步 focus 可稳定唤起键盘
  const focusOtpInput = useCallback(() => {
    const wrap = otpTouchWrapRef.current;
    if (!wrap) return;
    const root = wrap.querySelector('[data-input-otp-container]');
    const input = root?.querySelector('[data-input-otp]');
    if (!(input instanceof HTMLInputElement) || input.disabled) return;
    root.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    input.focus();
    try {
      input.click();
    } catch {
      /* ignore */
    }
  }, []);

  // 发送成功后将焦点从代理 input 转移到真正的 OTP input，键盘会保持弹出状态
  useLayoutEffect(() => {
    if (!loginSuccess || !isMobile) return;
    const run = () => focusOtpInput();
    // 立即执行一次 + rAF + setTimeout 多重尝试，确保 OTP input 已渲染
    run();
    const t = requestAnimationFrame(run);
    const t2 = window.setTimeout(run, 50);
    const t3 = window.setTimeout(run, 150);
    return () => {
      cancelAnimationFrame(t);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [loginSuccess, isMobile, focusOtpInput]);

  return (
    <>
      {/* iOS 代理 input：保持在用户手势链中，防止键盘收起 */}
      <input
        ref={proxyInputRef}
        aria-hidden="true"
        tabIndex={-1}
        inputMode="numeric"
        style={{
          position: 'fixed',
          opacity: 0,
          width: 0,
          height: 0,
          top: '-9999px',
          left: '-9999px',
          pointerEvents: 'none'
        }}
      />
      <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="登录" onClick={onClose}>
        <div ref={loginModalCardRef} className="glass card modal login-modal" onClick={(e) => e.stopPropagation()}>
          <div className="title" style={{ marginBottom: 16 }}>
            <MailIcon width="20" height="20" />
            <span>邮箱登录</span>
            <span className="muted">{loginMode === 'password' ? '使用邮箱与密码登录' : '使用邮箱验证码登录'}</span>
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
            {[
              { key: 'otp', label: '验证码登录' },
              { key: 'password', label: '密码登录' }
            ].map((t) => {
              const active = loginMode === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => switchLoginMode(t.key)}
                  style={{
                    flex: 1,
                    padding: '7px 12px',
                    borderRadius: 6,
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: active ? 700 : 500,
                    background: active ? 'var(--primary)' : 'transparent',
                    color: active ? '#fff' : 'var(--muted)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {loginMode === 'password' ? (
            <form onSubmit={handlePasswordLogin}>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    marginBottom: 8,
                    flexWrap: 'wrap'
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'var(--text)', fontWeight: 600 }}>邮箱地址</span>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>
                    未注册邮箱将自动创建
                  </span>
                </div>
                <input
                  style={{ width: '100%' }}
                  className="input"
                  type="email"
                  placeholder="your@email.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  disabled={loginLoading}
                  autoComplete="username"
                />
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    margin: '10px 0 8px',
                    flexWrap: 'wrap'
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'var(--text)', fontWeight: 600 }}>登录密码</span>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>
                    需已验证码登录并设置过密码
                  </span>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    style={{ width: '100%' }}
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="请输入登录密码"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={loginLoading}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      padding: '2px 6px',
                      color: 'var(--muted)',
                      fontSize: '0.75rem',
                      cursor: 'pointer'
                    }}
                  >
                    {showPassword ? '隐藏密码' : '显示密码'}
                  </button>
                </div>
              </div>
              {loginError && (
                <div className="login-message error" style={{ marginBottom: 12 }}>
                  <span>{loginError}</span>
                </div>
              )}
              <div className="row" style={{ justifyContent: 'flex-end', gap: 12 }}>
                <button type="button" className="button secondary" onClick={onClose}>
                  取消
                </button>
                <button className="button" type="submit" disabled={loginLoading}>
                  {loginLoading ? '登录中...' : '立即登录'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSendOtp}>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    marginBottom: 8,
                    flexWrap: 'wrap'
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'var(--text)', fontWeight: 600 }}>邮箱地址</span>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>
                    未注册邮箱将自动创建
                  </span>
                </div>
                <input
                  style={{ width: '100%' }}
                  className="input"
                  type="email"
                  placeholder="your@email.com"
                  autoComplete="username"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  disabled={loginLoading || !!loginSuccess}
                />
              </div>

              {loginSuccess && (
                <div
                  ref={otpTouchWrapRef}
                  className="form-group"
                  style={{ marginBottom: 16, touchAction: 'manipulation' }}
                  onPointerDownCapture={isMobile ? () => focusOtpInput() : undefined}
                >
                  <div
                    className="muted login-otp-sent"
                    style={{
                      marginBottom: 8,
                      fontSize: '0.8rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap'
                    }}
                  >
                    <span>验证码已发送至</span>
                    <strong style={{ color: 'var(--text)' }}>{loginEmail.trim()}</strong>
                    <button
                      type="button"
                      className="link-button"
                      onClick={handleChangeEmail}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--primary)',
                        cursor: 'pointer',
                        fontSize: 'inherit',
                        textDecoration: 'underline'
                      }}
                    >
                      修改
                    </button>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      marginBottom: 8
                    }}
                  >
                    <span className="muted" style={{ fontSize: '0.8rem' }}>
                      6 位邮箱验证码
                    </span>
                    <button
                      type="button"
                      className="link-button"
                      onClick={handleResendOtp}
                      disabled={resendLeft > 0 || loginLoading}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: resendLeft > 0 ? 'var(--muted)' : 'var(--primary)',
                        cursor: resendLeft > 0 ? 'not-allowed' : 'pointer',
                        fontSize: '0.8rem'
                      }}
                    >
                      {resendLeft > 0 ? `${resendLeft}s 后重发` : '重新发送'}
                    </button>
                  </div>
                  <InputOTP
                    maxLength={6}
                    value={loginOtp}
                    onChange={(value) => setLoginOtp(value)}
                    disabled={loginLoading}
                    autoFocus={!!isMobile}
                    autoComplete="one-time-code"
                    type={isMobile ? 'tel' : 'text'}
                    enterKeyHint="done"
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              )}
              {loginError && (
                <div className="login-message error" style={{ marginBottom: 12 }}>
                  <span>{loginError}</span>
                </div>
              )}
              <div className="row" style={{ justifyContent: 'flex-end', gap: 12 }}>
                <button type="button" className="button secondary" onClick={onClose}>
                  取消
                </button>
                <button
                  className="button"
                  type={loginSuccess ? 'button' : 'submit'}
                  onClick={loginSuccess ? handleVerifyEmailOtp : undefined}
                  disabled={loginLoading || (loginSuccess && (!loginOtp || loginOtp.length < 6))}
                >
                  {loginLoading ? '处理中...' : loginSuccess ? '验证并登录' : '发送邮箱验证码'}
                </button>
              </div>
            </form>
          )}

          {!loginSuccess && process.env.NEXT_PUBLIC_IS_GITHUB_LOGIN === 'true' && (
            <>
              <div
                className="login-divider"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  margin: '20px 0',
                  gap: 12
                }}
              >
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                <span className="muted" style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                  或使用
                </span>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              </div>

              <button
                type="button"
                className="github-login-btn"
                onClick={handleGithubLogin}
                disabled={loginLoading}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  padding: '12px 16px',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  cursor: loginLoading ? 'not-allowed' : 'pointer',
                  fontSize: '14px',
                  fontWeight: 500,
                  opacity: loginLoading ? 0.6 : 1,
                  transition: 'all 0.2s ease'
                }}
              >
                <span className="github-icon-wrap">
                  <Image
                    unoptimized
                    alt="项目Github地址"
                    src={githubImg}
                    style={{ width: '24px', height: '24px', cursor: 'pointer' }}
                  />
                </span>
                <span>使用 GitHub 登录</span>
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
