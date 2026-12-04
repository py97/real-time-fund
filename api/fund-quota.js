/**
 * 基金买入额度（申购状态 + 单日累计购买上限）代理
 *
 * 数据源：天天基金 FundMNNBasicInformation
 *   SGZT  申购状态（开放申购 / 限大额 / 暂停申购 …）
 *   MAXSG 单日累计购买上限（元），极大值表示不限额
 *
 * 浏览器直连 fundmobapi 会被 CORS 拦，因此走服务端代理。
 * 用法：/api/fund-quota?codes=016823,017437
 */
const API = 'https://fundmobapi.eastmoney.com/FundMNewApi/FundMNNBasicInformation';
const UNLIMITED = 1e9;

function labelOf(sgzt, maxsg) {
  const s = String(sgzt || '').trim();
  const max = Number(maxsg);
  if (s.includes('暂停')) return { text: '暂停申购', limited: false };
  if (Number.isFinite(max) && max > 0 && max < UNLIMITED) {
    const n = max >= 10000 ? Math.round(max / 10000) + '万' : String(Math.round(max));
    return { text: '限' + n, limited: true };
  }
  return { text: '--', limited: false };
}

async function fetchOne(code) {
  const url = API + '?FCODE=' + encodeURIComponent(code) + '&deviceid=1&plat=Iphone&product=EFund&version=6.2.8';
  const r = await fetch(url, {
    headers: {
      Referer: 'https://fund.eastmoney.com/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
    }
  });
  if (!r.ok) return null;
  const json = await r.json();
  const d = json?.Datas;
  if (!d) return null;
  return { code, ...labelOf(d.SGZT, d.MAXSG), sgzt: d.SGZT || null, maxsg: d.MAXSG ?? null };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  const raw = String(req.query?.codes || '').trim();
  if (!raw) return res.status(400).json({ error: 'codes required' });
  const codes = [
    ...new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{6}$/.test(s))
    )
  ].slice(0, 40);
  if (!codes.length) return res.status(400).json({ error: 'invalid codes' });

  try {
    const results = await Promise.all(codes.map((c) => fetchOne(c).catch(() => null)));
    const map = {};
    for (const item of results) {
      if (item) map[item.code] = { text: item.text, limited: item.limited, sgzt: item.sgzt, maxsg: item.maxsg };
    }
    return res.status(200).json({ quotas: map, updatedAt: Date.now() });
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e).slice(0, 120) });
  }
}
