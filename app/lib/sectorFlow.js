import { isArray, isNumber, isString } from 'lodash';

/**
 * 板块资金流向追踪（对齐 jigubao PRO「实时板块资金流向追踪」）
 *
 * 两套数据：
 *  1) 板块涨跌走势：东财板块 K 线（kline/get，含涨跌幅 f59）——「涨幅走势 / 区间涨幅走势」折线、排名对比
 *  2) 大盘资金流：东财 fflow（分时 kline/get 六列；日线 daykline/get 十三列含涨跌幅）
 *
 * 直连顺序：push2/push2delay（分时 fflow、允许跨域）→ push2his（K 线 / 日线）→ 同源代理 /api/sector-flow
 */
const UT = 'b2884a393358383f8d992973692ab465';
const FLOW_HOSTS = ['https://push2.eastmoney.com', 'https://push2delay.eastmoney.com'];
const HIS_HOSTS = ['https://push2his.eastmoney.com'];

/** 板块页签的周期（实时是分时 K 线，其余按交易日取日 K） */
export const SECTOR_PERIODS = [
  { id: 'intraday', label: '实时', klt: 1, lmt: 0 },
  { id: 'week', label: '近1周', klt: 101, lmt: 5 },
  { id: 'month', label: '近1月', klt: 101, lmt: 22 },
  { id: 'quarter', label: '近3月', klt: 101, lmt: 66 },
  { id: 'year', label: '近1年', klt: 101, lmt: 250 },
  { id: 'ytd', label: '今年来', klt: 101, lmt: 250, ytd: true }
];

/** 大盘页签「日线」的周期 */
export const MARKET_DAILY_PERIODS = [
  { id: 'd30', label: '近30日', lmt: 30 },
  { id: 'd60', label: '近60日', lmt: 60 },
  { id: 'd90', label: '近90日', lmt: 90 }
];

/** 大盘资金流的五个口径（对应 fflow 第 2~6 列） */
export const MARKET_FLOW_SERIES = [
  { key: 'mainNet', label: '主力', color: 'rgb(217, 38, 50)' },
  { key: 'superLargeNet', label: '超大单', color: 'rgb(234, 88, 12)' },
  { key: 'largeNet', label: '大单', color: 'rgb(180, 83, 9)' },
  { key: 'mediumNet', label: '中单', color: 'rgb(0, 119, 182)' },
  { key: 'smallNet', label: '小单', color: 'rgb(5, 150, 105)' }
];

/** 20 色系列色（前 5 个为基估宝实测色，其余为同风格补齐） */
const SERIES_COLORS = [
  'rgb(217, 38, 50)',
  'rgb(0, 119, 182)',
  'rgb(15, 118, 110)',
  'rgb(217, 119, 6)',
  'rgb(109, 40, 217)',
  'rgb(190, 24, 93)',
  'rgb(77, 124, 15)',
  'rgb(14, 116, 144)',
  'rgb(161, 98, 7)',
  'rgb(147, 51, 234)',
  'rgb(194, 65, 12)',
  'rgb(21, 128, 61)',
  'rgb(29, 78, 216)',
  'rgb(219, 39, 119)',
  'rgb(120, 53, 15)',
  'rgb(8, 145, 178)',
  'rgb(225, 29, 72)',
  'rgb(101, 163, 13)',
  'rgb(126, 34, 206)',
  'rgb(2, 132, 199)'
];

/** 按名称做稳定哈希取色：同一板块在任何页面都是同一颜色 */
export function colorForName(name) {
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100000007;
  return SERIES_COLORS[h % SERIES_COLORS.length];
}

/** 仅放行行业/概念板块（90.BKxxxx）与上证指数（1.000001） */
export const isValidFlowSecid = (secid) => /^(90\.BK\d{4}|1\.000001)$/.test(String(secid || ''));

const toNum = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

/** 解析 fflow K 线：时间,主力,小单,中单,大单,超大单[,...占比...,收盘价,涨跌幅] */
export function parseFlowRows(klines) {
  if (!isArray(klines) || klines.length === 0) return [];
  return klines
    .map((row) => {
      if (!isString(row)) return null;
      const a = row.split(',');
      if (a.length < 6) return null;
      const point = {
        time: a[0],
        mainNet: toNum(a[1]),
        smallNet: toNum(a[2]),
        mediumNet: toNum(a[3]),
        largeNet: toNum(a[4]),
        superLargeNet: toNum(a[5])
      };
      if (a.length >= 13) {
        point.closePrice = toNum(a[11]);
        point.changePct = toNum(a[12]);
      }
      return point;
    })
    .filter(Boolean);
}

/** 解析板块 K 线：时间,开,收,高,低,量,额,振幅,涨跌幅,涨跌额,换手 */
export function parseKlineRows(klines) {
  if (!isArray(klines) || klines.length === 0) return [];
  return klines
    .map((row) => {
      if (!isString(row)) return null;
      const a = row.split(',');
      if (a.length < 9) return null;
      return { time: a[0], close: toNum(a[2]), changePct: toNum(a[8]) };
    })
    .filter(Boolean);
}

export const toYi = (yuan) => (isNumber(yuan) ? +(yuan / 1e8).toFixed(2) : 0);

/** 元 → 亿/万的展示文案（带正负号） */
export function formatFlowAmount(yuan) {
  const n = Number(yuan);
  if (!Number.isFinite(n) || n === 0) return '0';
  const abs = Math.abs(n);
  const sign = n > 0 ? '+' : '-';
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(0)}万`;
  return `${sign}${abs.toFixed(0)}`;
}

const TREND_HOSTS = ['https://push2delay.eastmoney.com', 'https://push2.eastmoney.com'];
const TRENDS_FIELDS = 'f51,f52,f53,f54,f55,f56,f57,f58';

/**
 * 板块/指数分时（trends2）：浏览器可直连，字段为
 *   时间, 当前价, 开, 高, 低, 成交量, 成交额, 均价
 * 返回 preClose（昨收），涨跌幅 = 当前价 / 昨收 - 1。
 */
async function fetchSectorTrends(secid, ndays = 1) {
  const q =
    '?secid=' +
    encodeURIComponent(secid) +
    '&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13' +
    '&fields2=' +
    TRENDS_FIELDS +
    '&iscr=0&ndays=' +
    ndays +
    '&ut=' +
    UT;
  for (const host of TREND_HOSTS) {
    const json = await fetchJson(host + '/api/qt/stock/trends2/get' + q);
    const d = json?.data;
    if (isArray(d?.trends) && d.trends.length) {
      const points = d.trends
        .map((row) => {
          const a = String(row).split(',');
          return { time: a[0], price: toNum(a[1]) };
        })
        .filter((p) => p.time && p.price > 0);
      if (points.length) {
        return {
          name: isString(d.name) ? d.name : '',
          code: d.code != null ? String(d.code) : '',
          preClose: toNum(d.preClose),
          points
        };
      }
    }
  }
  // 直连被拦（企业网 / 部分运营商 / Vercel 边缘）时走同源代理，避免曲线整块显示「获取失败」
  const viaProxy = await fetchJson(
    `/api/sector-flow?kind=trends&secid=${encodeURIComponent(secid)}&ndays=${ndays}`,
    10000
  );
  const pd = viaProxy?.data || viaProxy;
  if (isArray(pd?.trends) && pd.trends.length) {
    const points = pd.trends
      .map((row) => {
        const a = String(row).split(',');
        return { time: a[0], price: toNum(a[1]) };
      })
      .filter((p) => p.time && p.price > 0);
    if (points.length) {
      return {
        name: isString(pd.name) ? pd.name : '',
        code: pd.code != null ? String(pd.code) : '',
        preClose: toNum(pd.preClose),
        points
      };
    }
  }
  return null;
}

const pickSeries = (json) => {
  const klines = json?.data?.klines;
  if (!isArray(klines) || klines.length === 0) return null;
  return {
    name: isString(json.data.name) ? json.data.name : '',
    code: json.data.code != null ? String(json.data.code) : '',
    klines
  };
};

async function fetchJson(url, timeoutMs = 6000) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json, text/plain, */*' }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** 板块走势曲线：分时用 trends2（浏览器直连），历史用日 K（代理兜底） */
export async function fetchSectorKline(secid, period) {
  if (!isValidFlowSecid(secid)) throw new Error('invalid secid');
  const p = period || SECTOR_PERIODS[0];

  // 分时：trends2 直连，以昨收算涨跌幅，无需服务端代理
  if (p.klt === 1) {
    const trends = await fetchSectorTrends(secid, 1);
    if (!trends || !(trends.preClose > 0)) throw new Error('板块走势加载失败');
    const points = trends.points.map((point) => ({
      time: point.time,
      changePct: +((point.price / trends.preClose - 1) * 100).toFixed(2)
    }));
    return { name: trends.name, code: trends.code, points };
  }

  for (const host of HIS_HOSTS) {
    const json = await fetchJson(
      `${host}/api/qt/stock/kline/get?secid=${encodeURIComponent(secid)}&klt=${p.klt}&fqt=1&beg=0&end=20500101&lmt=${p.lmt}` +
        `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61&ut=${UT}`
    );
    const series = pickSeries(json);
    if (series) return { ...series, points: parseKlineRows(series.klines) };
  }
  const viaProxy = await fetchJson(
    `/api/sector-flow?kind=kline&secid=${encodeURIComponent(secid)}&klt=${p.klt}&lmt=${p.lmt}`,
    10000
  );
  const series = pickSeries({ data: { name: viaProxy?.name, code: viaProxy?.code, klines: viaProxy?.klines } });
  if (series) return { ...series, points: parseKlineRows(series.klines) };

  // 兜底：近1周用 5 日分时聚合（首日价格为基准的区间涨幅）
  if (p.id === 'week') {
    const trends = await fetchSectorTrends(secid, 5);
    if (trends && trends.points.length > 2) {
      const byDay = new Map();
      for (const point of trends.points) {
        const day = String(point.time).slice(0, 10);
        byDay.set(day, point.price);
      }
      const days = [...byDay.keys()];
      if (days.length >= 2) {
        const base = trends.points[0].price;
        const points = days.map((day) => ({
          time: day + ' 15:00',
          changePct: +((byDay.get(day) / base - 1) * 100).toFixed(2)
        }));
        return { name: trends.name, code: trends.code, points, cumulative: true };
      }
    }
  }
  throw new Error('板块走势加载失败');
}

/** 大盘资金流（分时 / 日线） */
export async function fetchMarketFlow({ daily = false, lmt = 30 } = {}) {
  const hosts = daily ? HIS_HOSTS : FLOW_HOSTS;
  const path = daily ? 'daykline' : 'kline';
  const fields2 = daily ? 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65' : 'f51,f52,f53,f54,f55,f56';
  for (const host of hosts) {
    const json = await fetchJson(
      `${host}/api/qt/stock/fflow/${path}/get?secid=1.000001&klt=${daily ? 101 : 1}&lmt=${daily ? lmt : 0}` +
        `&fields1=f1,f2,f3,f7&fields2=${fields2}&ut=${UT}`
    );
    const series = pickSeries(json);
    if (series) return { ...series, points: parseFlowRows(series.klines) };
  }
  const viaProxy = await fetchJson(
    `/api/sector-flow?kind=${daily ? 'dayflow' : 'flow'}&secid=1.000001&klt=${daily ? 101 : 1}&lmt=${daily ? lmt : 0}`,
    10000
  );
  const series = pickSeries({ data: { name: viaProxy?.name, code: viaProxy?.code, klines: viaProxy?.klines } });
  if (series) return { ...series, points: parseFlowRows(series.klines) };
  throw new Error('大盘资金流向加载失败');
}

/**
 * 把一个板块的 K 线转成曲线数据：
 *  - 实时：直接用每分钟涨跌幅
 *  - 历史：首个交易日从 0 起，逐日累加涨跌幅（区间涨幅）
 */
export function buildSectorSeries(points, { daily = false, ytd = false, cumulative = false } = {}) {
  if (!isArray(points) || points.length === 0) return { data: [], latestTime: '' };
  let list = points;
  if (ytd) {
    const year = String(points[points.length - 1]?.time || '').slice(0, 4);
    const startOfYear = `${year}-01-01`;
    list = points.filter((p) => String(p.time).slice(0, 10) >= startOfYear);
    if (list.length === 0) list = points.slice(-1);
  }
  const label = (t) => (daily ? String(t).slice(0, 10) : String(t).slice(11, 16));
  if (!daily) {
    return {
      data: list.map((p) => ({ t: label(p.time), v: +p.changePct.toFixed(2) })),
      latestTime: String(list[list.length - 1]?.time || '')
    };
  }
  if (cumulative) {
    return {
      data: list.map((p) => ({ t: label(p.time), v: +p.changePct.toFixed(2) })),
      latestTime: String(list[list.length - 1]?.time || '')
    };
  }
  let acc = 0;
  const data = [{ t: label(list[0].time), v: 0 }];
  for (const p of list) {
    acc += p.changePct || 0;
    data.push({ t: label(p.time), v: +acc.toFixed(2) });
  }
  return { data, latestTime: String(list[list.length - 1]?.time || '') };
}

/** 区间/当日涨跌幅（用于图例与排名） */
export function latestChangeOf(points, opts) {
  const { data } = buildSectorSeries(points, opts);
  return data.length ? data[data.length - 1].v : 0;
}
