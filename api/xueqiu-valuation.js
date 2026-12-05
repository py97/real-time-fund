/**
 * 雪球估值源（可选，需自己配置 Cookie）
 *
 * 本站不内置雪球账号：把浏览器登录雪球后拿到的 Cookie（至少含 xq_a_token）
 * 配到部署环境里即可启用；未配置时返回 503，不影响其它数据源。
 *
 *   XUEQIU_COOKIE=xq_a_token=...; xqat=...; u=...; xq_is_login=1
 *   XUEQIU_ESTIMATE_PATH=/v5/stock/fund/estimate.json   （可选，雪球估值接口路径）
 *   XUEQIU_FUND_SYMBOL_PREFIX=F                        （可选，雪球基金代码前缀，默认 F）
 *
 *   GET /api/xueqiu-valuation?codes=016823,005827
 *
 * 说明：雪球基金的估值接口未公开文档化，不同客户端路径可能变化。
 * 本函数会先按 XUEQIU_ESTIMATE_PATH 请求，失败再把上游原始状态返回给前端，
 * 便于你换路径后不用改代码。
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const HOST = 'https://stock.xueqiu.com';

const firstOf = (obj, keys) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return null;
};

const toNum = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  const cookie = process.env.XUEQIU_COOKIE || '';
  if (!cookie) {
    return res.status(503).json({ error: '未配置 XUEQIU_COOKIE（雪球估值源未启用）' });
  }
  const codes = String(req.query?.codes || '')
    .split(',')
    .map((c) => c.trim())
    .filter((c) => /^\d{6}$/.test(c))
    .slice(0, 20);
  if (!codes.length) return res.status(400).json({ error: 'codes 无效' });

  const path = String(process.env.XUEQIU_ESTIMATE_PATH || '/v5/stock/fund/estimate.json');
  const prefix = String(process.env.XUEQIU_FUND_SYMBOL_PREFIX || 'F');
  const out = {};
  let upstreamStatus = 0;
  let upstreamHint = '';

  for (const code of codes) {
    const url = `${HOST}${path}${path.includes('?') ? '&' : '?'}symbol=${prefix}${code}`;
    try {
      const r = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Referer: 'https://xueqiu.com/',
          Accept: 'application/json, text/plain, */*',
          Cookie: cookie
        },
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) {
        upstreamStatus = r.status;
        upstreamHint = `上游 ${r.status}（用 XUEQIU_ESTIMATE_PATH 换成正确的估值接口路径）`;
        continue;
      }
      const json = await r.json().catch(() => null);
      if (!json) continue;
      const d = json?.data || json;
      const gsz = toNum(firstOf(d, ['estimate_nav', 'estimateNav', 'gsz', 'nav', 'estimate', 'current']));
      const gszzl = toNum(
        firstOf(d, ['estimate_change', 'estimateChange', 'gszzl', 'percent', 'change_percent', 'gz_change'])
      );
      const gztime = firstOf(d, ['estimate_time', 'estimateTime', 'gztime', 'time', 'update_time']);
      if (gsz != null || gszzl != null) {
        out[code] = {
          gsz,
          gszzl: gszzl != null && Math.abs(gszzl) < 1 ? +(gszzl * 100).toFixed(2) : gszzl,
          gztime: gztime != null ? String(gztime).replace(/T/, ' ').slice(0, 16) : null
        };
      }
    } catch (e) {
      upstreamHint = String(e?.message || '请求失败');
    }
  }

  if (Object.keys(out).length === 0) {
    return res.status(upstreamStatus === 403 ? 403 : 502).json({ error: upstreamHint || '雪球未返回估值' });
  }
  return res.status(200).json({ ok: true, data: out });
}
