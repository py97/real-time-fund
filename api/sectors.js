/**
 * 东方财富板块（行业/概念）代理
 *
 * 浏览器直连 push2delay.eastmoney.com 会被 CORS/网络策略拦掉
 * （控制台表现为 Fetch all sectors error: TypeError: Failed to fetch），
 * 因此改为服务端代理。生产：Vercel /api/sectors?fs=m:90+t:2
 *
 * fs: m:90+t:2 = 行业板块，m:90+t:3 = 概念板块
 */
const HOSTS = [
  'https://push2delay.eastmoney.com/api/qt/clist/get',
  'https://push2.eastmoney.com/api/qt/clist/get',
  'https://push2delay.eastmoney.com/api/qt/clist/get'
];

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  // 注意：query 里的 "+" 会被解成空格，这里归一化后再校验
  const fs = String(req.query?.fs || 'm:90+t:2').replace(/ /g, '+');
  // 东财 clist 单页硬上限 100 条，pz 传再大也会被截断；调用方按 pn 翻页取全量
  const pz = String(req.query?.pz || '100');
  const pn = String(req.query?.pn || '1');
  if (!/^m:90\+t:[23]$/.test(fs)) {
    return res.status(400).json({ error: 'invalid fs' });
  }
  if (!/^\d{1,3}$/.test(pn) || !/^\d{1,4}$/.test(pz)) {
    return res.status(400).json({ error: 'invalid pn/pz' });
  }

  const query =
    '?pn=' +
    encodeURIComponent(pn) +
    '&pz=' +
    encodeURIComponent(pz) +
    '&po=1&np=1&fid=f3' +
    '&fs=' +
    encodeURIComponent(fs) +
    '&fields=' +
    encodeURIComponent('f12,f14,f3,f62');

  let lastError = '';
  for (const host of HOSTS) {
    try {
      const r = await fetch(host + query, {
        headers: {
          Referer: 'https://quote.eastmoney.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(6000)
      });
      if (!r.ok) throw new Error('eastmoney HTTP ' + r.status);
      const json = await r.json();
      const diff = json?.data?.diff;
      const count = Array.isArray(diff) ? diff.length : diff && typeof diff === 'object' ? Object.keys(diff).length : 0;
      if (!count) throw new Error('no sector data');
      return res.status(200).json(json);
    } catch (e) {
      lastError = String(e?.message || e).slice(0, 120);
    }
  }
  return res.status(502).json({ error: lastError || 'no sector data' });
}
