/**
 * 美股期货 + 离岸人民币汇率代理
 *
 * 数据源：新浪财经 hq.sinajs.cn（按 Referer 过滤，浏览器直连会被拒，必须走服务端）
 * 生产：Vercel /api/us-futures
 *
 * 字段（hf_* 期货）：[0]=当前价 [4]=最高 [5]=最低 [6]=时间 [7]=昨收
 * 字段（fx_susdcnh）：[8]=最新价 [10]=涨跌幅(%)
 */
const SINA = 'https://hq.sinajs.cn/list=hf_NQ,hf_ES,hf_YM,fx_susdcnh';
const REFERER = 'https://finance.sina.com.cn';

function parseLine(raw) {
  const m = raw.match(/hq_str_([\w]+)="([^"]*)"/);
  if (!m) return null;
  const [, key, body] = m;
  const f = body.split(',');
  if (f.length < 3) return null;
  return { key, f };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
  try {
    const r = await fetch(SINA, {
      headers: {
        Referer: REFERER,
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
      }
    });
    if (!r.ok) throw new Error('sina HTTP ' + r.status);
    const text = new TextDecoder('gbk').decode(await r.arrayBuffer());
    const out = { nasdaq: null, sp500: null, dow: null, fx: null, updatedAt: Date.now() };

    for (const line of text.split('\n')) {
      const p = parseLine(line);
      if (!p) continue;
      const { key, f } = p;
      if (key === 'hf_NQ' || key === 'hf_ES' || key === 'hf_YM') {
        const price = Number(f[0]);
        const prev = Number(f[7]);
        if (!Number.isFinite(price) || !Number.isFinite(prev) || !prev) continue;
        const item = { price, prev, pct: ((price - prev) / prev) * 100, time: f[6] || '' };
        if (key === 'hf_NQ') out.nasdaq = item;
        else if (key === 'hf_ES') out.sp500 = item;
        else out.dow = item;
      } else if (key === 'fx_susdcnh') {
        const price = Number(f[8]);
        const pct = Number(f[10]);
        if (Number.isFinite(price)) out.fx = { price, pct: Number.isFinite(pct) ? pct : null, time: f[0] || '' };
      }
    }

    if (!out.nasdaq && !out.sp500 && !out.dow && !out.fx) {
      return res.status(502).json({ error: 'no futures data' });
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e).slice(0, 120) });
  }
}
