/**
 * 主题注册表（单一事实来源）
 * - 新增主题：这里加一条 + globals.css 里加对应 [data-theme='xxx'] 令牌块
 * - dark 字段决定 Tailwind 的 dark: 变体是否命中
 */
export const THEMES = [
  { id: 'dark', label: '深色专业', desc: '默认，青色点缀，长时间盯盘不累', dark: true, swatch: ['#0f172a', '#22d3ee'] },
  { id: 'light', label: '浅色清爽', desc: '白底蓝青，适合白天与截图分享', dark: false, swatch: ['#f1f5f9', '#0891b2'] },
  { id: 'amber', label: '暖阳琥珀', desc: '暖棕底 + 琥珀金，护眼有质感', dark: true, swatch: ['#17110b', '#f59e0b'] },
  { id: 'forest', label: '森林墨绿', desc: '墨绿底 + 翠绿，涨跌更柔和', dark: true, swatch: ['#0b1712', '#34d399'] },
  { id: 'contrast', label: '高对比', desc: '纯黑底 + 高亮青黄，弱光强对比', dark: true, swatch: ['#000000', '#00e5ff'] },
  { id: 'cyber', label: '赛博紫', desc: '紫底霓虹，夜间氛围感强', dark: true, swatch: ['#0f0718', '#a855f7'] },
];

export const THEME_IDS = THEMES.map((t) => t.id);

export const DEFAULT_THEME = 'light';

/** 该主题是否为暗色（决定 dark: 变体） */
export function isDarkTheme(id) {
  const t = THEMES.find((x) => x.id === id);
  return t ? t.dark : true;
}

/** 校验并回落，防止 localStorage 里的脏值导致样式全崩 */
export function normalizeTheme(id) {
  return THEME_IDS.includes(id) ? id : DEFAULT_THEME;
}
