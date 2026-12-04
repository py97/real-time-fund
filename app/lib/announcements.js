/**
 * 公告数据
 *
 * 默认使用内置版本历史；若配置 NEXT_PUBLIC_ANNOUNCEMENT_URL 指向一个
 * JSON 数组（[{title, date, badge, items: []}]），则优先使用远程内容。
 */
const BUILTIN = [
  {
    id: 'v2.4.1-local',
    title: '养鸡宝 更新说明',
    date: '2026-12-03',
    badge: '最新',
    items: [
      '主动管理型基金新增估算涨幅兜底：用前十大持仓加权计算，界面以 ≈ 标注',
      '最新净值、最新涨幅、估算净值、估算涨幅统一标注数据日期',
      '修复重仓股取不到导致的关联板块空白',
      '新增美股页：时段指示器、美股指数行情、海外基金估值',
      '新增公告页',
      '登录支持邮箱密码与邮箱验证码两种方式',
      '支持创业板指等指数与板块数据'
    ]
  },
  {
    id: 'v2.4.1',
    title: '基础版本',
    date: '2026-01-01',
    items: [
      '基金实时估值与估算涨幅',
      '自选与分组管理',
      '持仓收益、当日收益与累计收益',
      '定投计划与交易记录',
      '数据导出与云端同步'
    ]
  }
];

export async function fetchLatestAnnouncements() {
  const url = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_ANNOUNCEMENT_URL : '';
  if (!url) return BUILTIN;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return BUILTIN;
    const json = await res.json();
    return Array.isArray(json) && json.length ? json : BUILTIN;
  } catch {
    return BUILTIN;
  }
}
