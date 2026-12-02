import { useState, useCallback, useLayoutEffect, useEffect } from 'react';
import { storageStore } from '../stores';
import { DEFAULT_THEME, THEME_IDS, isDarkTheme, normalizeTheme } from '../lib/themes';

/**
 * 管理应用主题（多套，见 lib/themes.js）
 * - useLayoutEffect 在首帧前恢复，避免 SSR hydration 闪烁
 * - useEffect 同步到 document.documentElement 并持久化到 localStorage
 * @returns {{ theme: string, isDark: boolean, showThemeTransition: boolean, handleThemeToggle: () => void, setTheme: (id: string) => void, cycleTheme: () => void }}
 */
export function useTheme() {
  // 初始固定为默认主题，避免 SSR 与客户端首屏不一致导致 hydration 报错
  const [theme, setThemeState] = useState(DEFAULT_THEME);
  const [showThemeTransition, setShowThemeTransition] = useState(false);

  const setTheme = useCallback((id) => {
    setThemeState(normalizeTheme(id));
  }, []);

  // 在暗色主题间循环（兼容旧的主题按钮行为）
  const handleThemeToggle = useCallback(() => {
    setThemeState((t) => {
      const darkIds = THEME_IDS.filter((id) => isDarkTheme(id));
      const pool = darkIds.length > 1 ? darkIds : THEME_IDS;
      const i = pool.indexOf(t);
      return pool[(i + 1) % pool.length];
    });
    setShowThemeTransition(true);
  }, []);

  const cycleTheme = handleThemeToggle;

  // 首帧前同步主题（与 layout 中脚本设置的 data-theme 一致），减少图标闪烁
  useLayoutEffect(() => {
    try {
      const fromDom = document.documentElement.getAttribute('data-theme');
      if (fromDom && THEME_IDS.includes(fromDom)) {
        setThemeState(fromDom);
        return;
      }
      const fromStorage = normalizeTheme(storageStore.getItem('theme'));
      setThemeState(fromStorage);
      document.documentElement.setAttribute('data-theme', fromStorage);
    } catch {}
  }, []);

  // 主题变化时同步到 document 并持久化
  useEffect(() => {
    const id = normalizeTheme(theme);
    document.documentElement.setAttribute('data-theme', id);
    try {
      storageStore.setItem('theme', id);
    } catch {}
  }, [theme]);

  return {
    theme,
    isDark: isDarkTheme(theme),
    showThemeTransition,
    setShowThemeTransition,
    handleThemeToggle,
    setTheme,
    cycleTheme,
  };
}
