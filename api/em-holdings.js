/**
 * 东财持仓接口代理 —— Vercel Serverless Function
 *
 * 为什么需要代理：
 * fundmobapi.eastmoney.com 按 User-Agent 过滤，
 * 浏览器 UA（Mozilla/Chrome/Safari）返回空列表，非浏览器 UA 才返回持仓。
 * 浏览器无法伪造 UA，所以必须服务端转发。
 *
 * 调用：GET /api/em-holdings?code=000001
 */

const HOLDINGS_URL =
  'https://fundmobapi.eastmoney.com/FundMNewApi/FundMNInverstPosition';

// 移动端客户端 UA：既符合该 API 的原始调用方，又能通过 UA 过滤
const EM_UA = 'okhttp/3.12.0';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const code = String(req.query?.code ?? '').trim();
  if (!/^[0-9]{6}$/.test(code)) {
    res.status(400).json({ error: 'invalid fund code' });
    return;
  }

  const url =
    `${HOLDINGS_URL}?FCODE=${code}&deviceid=Wap&plat=WAP&product=EFund&version=2.0.0`;

  try {
    const upstream = await fetch(url, {
      headers: {
        'User-Agent': EM_UA,
        Accept: 'application/json, text/plain, */*'
      }
    });

    if (!upstream.ok) {
      res.status(502).json({ error: 'upstream failed', status: upstream.status });
      return;
    }

    const json = await upstream.json();
    // 持仓按季度披露，缓存久一点（10 分钟）
    res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600');
    res.status(200).json(json);
  } catch (e) {
    res.status(502).json({ error: 'upstream exception', message: String(e).slice(0, 200) });
  }
}
