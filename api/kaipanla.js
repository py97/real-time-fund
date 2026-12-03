/**
 * 开盘啦（longhuvip）代理 —— Vercel Serverless Function
 *
 * 为什么需要代理：
 * 开盘啦接口按 User-Agent 过滤，浏览器 UA 会拿到空列表（errcode 0 但 list 为空）。
 * 浏览器无法伪造 UA（forbidden header），因此必须由服务端带 Android UA 转发。
 *
 * 前端同源调用 /api/kaipanla，不涉及跨域。
 */

const KPL_URL = 'https://apphwhq.longhuvip.com/w1/api/index.php';
const KPL_UA =
  'Dalvik/2.1.0 (Linux; U; Android 9; SHARK PRS-A0 Build/PQ3A.190605.01141736)';

// 白名单：只放行板块相关接口，避免变成开放代理
const ALLOWED_ACTIONS = new Set([
  'GetPlateInfo_w38',
  'GetPlate_Info_QJ',
  'GetZsReal',
  'GetZstrend',
  'GetMainMonitor_Trend_w30',
]);

function toForm(obj) {
  return Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

export default async function handler(req, res) {
  // CORS：允许本地开发从 3001 直接调用
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  // 参数可能来自 query（GET）或 body（POST）
  let params = { ...(req.query || {}) };
  if (req.method === 'POST') {
    if (typeof req.body === 'string') {
      params = { ...params, ...Object.fromEntries(new URLSearchParams(req.body)) };
    } else if (req.body && typeof req.body === 'object') {
      params = { ...params, ...req.body };
    }
  }

  if (!ALLOWED_ACTIONS.has(params.a)) {
    res.status(400).json({ error: 'unsupported action', action: params.a ?? null });
    return;
  }

  const form = toForm({
    a: params.a,
    c: params.c,
    st: params.st ?? '100',
    Index: params.Index ?? '0',
    Order: params.Order,
    Day: params.Day,
    PhoneOSNew: '1',
    VerSion: '5.21.0.2',
    apiv: 'w42',
    DeviceID: params.DeviceID ?? 'web-proxy-0001',
  });

  try {
    const upstream = await fetch(KPL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': KPL_UA,
        Accept: 'application/json, text/plain, */*',
      },
      body: form,
    });

    if (!upstream.ok) {
      res.status(502).json({ error: 'upstream failed', status: upstream.status });
      return;
    }

    const text = await upstream.text();
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).send(text);
  } catch (e) {
    res.status(502).json({ error: 'upstream exception', message: String(e).slice(0, 200) });
  }
}
