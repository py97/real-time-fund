/**
 * 美股期货 + 离岸人民币汇率代理
 *
 * 主源：新浪财经 hq.sinajs.cn（按 Referer 过滤，浏览器直连会被拒，必须走服务端）
 * 备源：东方财富 futsseapi（外盘期货列表 103 = CME，含 NQ00Y/ES00Y/YM00Y）+ push2（133.USDCNH）
 *   新浪对部分云厂商出口 IP 会返回 403/502，此时自动切东财，避免整条期货卡显示 "--"。
 * 生产：Vercel /api/us-futures
 *
 * 字段（hf_* 期货）：[0]=当前价 [4]=最高 [5]=最低 [6]=时间 [7]=昨收
 * 字段（fx_susdcnh）：[8]=最新价 [10]=涨跌幅(%)
 */
const SINA = 'https://hq.sinajs.cn/list=hf_NQ,hf_ES,hf_YM,fx_susdcnh';
const REFERER = 'https://finance.sina.com.cn';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const EM_FUTURES = 'https://futsseapi.eastmoney.com/list/103?orderBy=dm&sort=asc&pageSize=500&pageIndex=0';
const EM_FX = 'https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&fields=f12,f13,f14,f2,f3&secids=133.USDCNH';

function parseLine(raw) {
  const m = raw.match(/hq_str_([\w]+)="([^"]*)"/);
  if (!m) return null;
  const [, key, body] = m;
  const f = body.split(',');
  if (f.length < 3) return null;
  return { key, f };
}

async function fromSina() {
  const r = await fetch(SINA, {
    headers: { Referer: REFERER, 'User-Agent': UA },
    signal: AbortSignal.timeout(4500)
  });
  if (!r.ok) throw new Error('sina HTTP ' + r.status);
  const text = new TextDecoder('gbk').decode(await r.arrayBuffer());
  const out = { nasdaq: null, sp500: null, dow: null, fx: null, updatedAt: Date.now(), source: 'sina' };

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
  return out;
}

async function fromEastmoney() {
  const out = { nasdaq: null, sp500: null, dow: null, fx: null, updatedAt: Date.now(), source: 'eastmoney' };
  const [futRes, fxRes] = await Promise.allSettled([
    fetch(EM_FUTURES, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) }).then((r) =>
      r.ok ? r.json() : Promise.reject(new Error('em futures HTTP ' + r.status))
    ),
    fetch(EM_FX, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) }).then((r) =>
      r.ok ? r.json() : Promise.reject(new Error('em fx HTTP ' + r.status))
    )
  ]);

  if (futRes.status === 'fulfilled') {
    const list = futRes.value?.list || [];
    const toItem = (code) => {
      const it = list.find((x) => x.dm === code);
      const price = Number(it?.p);
      const pct = Number(it?.zdf);
      if (!Number.isFinite(price) || price <= 0) return null;
      const prev = Number.isFinite(pct) && pct !== -100 ? price / (1 + pct / 100) : null;
      return { price, prev, pct: Number.isFinite(pct) ? pct : null, time: it?.t || '' };
    };
    out.nasdaq = toItem('NQ00Y');
    out.sp500 = toItem('ES00Y');
    out.dow = toItem('YM00Y');
  }

  if (fxRes.status === 'fulfilled') {
    const row = fxRes.value?.data?.diff?.[0];
    const price = Number(row?.f2);
    const pct = Number(row?.f3);
    if (Number.isFinite(price) && price > 0) {
      out.fx = { price, pct: Number.isFinite(pct) ? pct : null, time: '' };
    }
  }
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
  try {
    let out = null;
    try {
      out = await fromSina();
    } catch {
      out = null;
    }
    const sinaEmpty = !out || (!out.nasdaq && !out.sp500 && !out.dow && !out.fx);
    if (sinaEmpty) {
      const em = await fromEastmoney().catch(() => null);
      if (em && (em.nasdaq || em.sp500 || em.dow || em.fx)) out = em;
    }
    if (!out || (!out.nasdaq && !out.sp500 && !out.dow && !out.fx)) {
      return res.status(502).json({ error: 'no futures data' });
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e).slice(0, 120) });
  }
}
