/**
 * 本地开发代理（等价于 Vercel 上的 api/kaipanla.js）
 * 用途：npm run dev 时浏览器无法直接请求开盘啦（UA 被过滤），
 *       由这个本地服务带 Android UA 转发。
 *
 * 启动：node scripts/dev-proxy.mjs   （默认 3002 端口）
 */
import http from 'node:http';

const PORT = Number(process.env.KPL_PROXY_PORT || 3002);
const KPL_URL = 'https://apphwhq.longhuvip.com/w1/api/index.php';
const KPL_UA =
  'Dalvik/2.1.0 (Linux; U; Android 9; SHARK PRS-A0 Build/PQ3A.190605.01141736)';

const ALLOWED = new Set([
  'GetPlateInfo_w38',
  'GetPlate_Info_QJ',
  'GetZsReal',
  'GetZstrend',
  'GetMainMonitor_Trend_w30',
]);

const toForm = (o) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const params = Object.fromEntries(url.searchParams);

  if (req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    Object.assign(params, Object.fromEntries(new URLSearchParams(body)));
  }

  if (!ALLOWED.has(params.a)) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'unsupported action', action: params.a ?? null }));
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
    DeviceID: params.DeviceID ?? 'web-proxy-dev',
  });

  try {
    const up = await fetch(KPL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': KPL_UA,
      },
      body: form,
    });
    const text = await up.text();
    res.writeHead(up.status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(text);
    console.log(`[kpl] ${params.a} -> ${up.status} ${text.length}B`);
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(e).slice(0, 200) }));
    console.log('[kpl] error', String(e).slice(0, 120));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`开盘啦代理已启动: http://127.0.0.1:${PORT}/kaipanla`);
});
