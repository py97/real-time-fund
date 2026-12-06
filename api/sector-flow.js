/**
 * 东方财富资金流向 / 板块 K 线代理（板块资金流向追踪面板）
 *
 * 浏览器可直连 push2 / push2delay 的 fflow 分时接口（允许跨域）；
 * 但 push2his 的历史接口（日线资金流、板块分钟/日 K 线）在部分网络下会被拦，
 * 所以统一提供同源代理，前端直连失败时回退到这里。
 *
 *   GET /api/sector-flow?kind=flow&secid=1.000001&klt=1&lmt=0        大盘分时资金流
 *   GET /api/sector-flow?kind=dayflow&secid=1.000001&klt=101&lmt=30  大盘日线资金流
 *   GET /api/sector-flow?kind=kline&secid=90.BK0475&klt=1&lmt=0      板块分时 K 线（含涨跌幅）
 *   GET /api/sector-flow?kind=kline&secid=90.BK0475&klt=101&lmt=66   板块日 K 线
 */
const FLOW_HOSTS = ['https://push2.eastmoney.com', 'https://push2delay.eastmoney.com'];
const HIS_HOSTS = ['https://push2his.eastmoney.com'];
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const UT = 'b2884a393358383f8d992973692ab465';

const fetchJson = async (url) => {
  const r = await fetch(url, {
    headers: { Referer: 'https://quote.eastmoney.com/', 'User-Agent': UA, Accept: 'application/json, text/plain, */*' },
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) return null;
  return r.json();
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  // 分时数据变化快，边缘缓存 30s；历史数据可缓存更久
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');

  const secid = String(req.query?.secid || '');
  if (!/^(90\.BK\d{4}|1\.000001)$/.test(secid)) {
    return res.status(400).json({ error: 'invalid secid' });
  }
  const kind = String(req.query?.kind || 'flow');
  const klt = String(req.query?.klt || (kind === 'flow' ? '1' : '101')) === '1' ? '1' : '101';
  const parsedLmt = parseInt(String(req.query?.lmt || '0'), 10);
  const lmt = Number.isFinite(parsedLmt) ? Math.min(Math.max(parsedLmt, 0), 300) : 0;

  // 大盘分时资金流：直连即可，代理只做兜底
  if (kind === 'flow') {
    for (const host of FLOW_HOSTS) {
      const json = await fetchJson(
        `${host}/api/qt/stock/fflow/kline/get?secid=${encodeURIComponent(secid)}&klt=1&lmt=${lmt}&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56&ut=${UT}`
      ).catch(() => null);
      const klines = json?.data?.klines;
      if (Array.isArray(klines) && klines.length) {
        return res.status(200).json({ name: json.data.name || '', code: json.data.code || '', klines });
      }
    }
    return res.status(502).json({ error: 'no flow data' });
  }

  if (kind === 'dayflow') {
    for (const host of HIS_HOSTS) {
      const json = await fetchJson(
        `${host}/api/qt/stock/fflow/daykline/get?secid=${encodeURIComponent(secid)}&klt=101&lmt=${lmt}` +
          `&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65&ut=${UT}`
      ).catch(() => null);
      const klines = json?.data?.klines;
      if (Array.isArray(klines) && klines.length) {
        return res.status(200).json({ name: json.data.name || '', code: json.data.code || '', klines });
      }
    }
    return res.status(502).json({ error: 'no daily flow data' });
  }

  // 板块/指数分时（trends2）：浏览器经常无法直连 push2，代理兜底
  if (kind === 'trends') {
    const ndays = Math.min(Math.max(parseInt(String(req.query?.ndays || '1'), 10) || 1, 1), 5);
    for (const host of [...FLOW_HOSTS, ...HIS_HOSTS]) {
      const json = await fetchJson(
        `${host}/api/qt/stock/trends2/get?secid=${encodeURIComponent(secid)}` +
          `&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13&fields2=f51,f52,f53,f54,f55,f56,f57,f58` +
          `&iscr=0&ndays=${ndays}&ut=${UT}`
      ).catch(() => null);
      const trends = json?.data?.trends;
      if (Array.isArray(trends) && trends.length) {
        return res.status(200).json({
          name: json.data.name || '',
          code: json.data.code || '',
          preClose: json.data.preClose,
          trends
        });
      }
    }
    return res.status(502).json({ error: 'no trends data' });
  }

  if (kind === 'kline') {
    for (const host of HIS_HOSTS) {
      const json = await fetchJson(
        `${host}/api/qt/stock/kline/get?secid=${encodeURIComponent(secid)}&klt=${klt}&fqt=1&beg=0&end=20500101&lmt=${lmt}` +
          `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61&ut=${UT}`
      ).catch(() => null);
      const klines = json?.data?.klines;
      if (Array.isArray(klines) && klines.length) {
        return res.status(200).json({ name: json.data.name || '', code: json.data.code || '', klines });
      }
    }
    return res.status(502).json({ error: 'no kline data' });
  }

  return res.status(400).json({ error: 'invalid kind' });
}
