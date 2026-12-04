/**
 * 公告数据
 *
 * 默认使用内置版本历史；若配置 NEXT_PUBLIC_ANNOUNCEMENT_URL 指向一个
 * JSON 数组（[{title, date, badge, items: []}]），则优先使用远程内容。
 */
const BUILTIN = [
  {
    id: 'v3.5.5',
    title: '养鸡宝 V3.5.5 更新说明',
    date: '2026-12-04',
    badge: '最新',
    items: [
      '美股页重做：纳指/标普/道指期货 + 汇率条、美股交易时段时间轴、基金计数行',
      '美股列表新增「买入额度」列：显示限购额度（限1000）、暂停申购或 --，支持排序',
      '行情页新增「市场基金涨跌」情绪分布：全市场约 2 万只基金按涨跌幅分 9 档统计',
      '热门板块改为服务端代理直连东方财富，修复浏览器端拉不到数据的问题',
      '热门板块新增开盘啦兜底：东方财富线路不通时自动切换',
      '新增「实时板块资金流向追踪」板块（PRO 会员功能占位）',
      '右上角功能栏补齐：访问官网、微信用户支持群、命令行工具、移动端下载、AI 图片导入',
      '减仓支持赎回费率档位快速选择（7天内/7天~1年/1~2年/2年以上）',
      '左侧导航精简为 首页 / 行情 / 美股 三项',
      '默认主题改为浅色清爽，顶栏改为不透明白底并统一为 60px 高'
    ]
  },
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
