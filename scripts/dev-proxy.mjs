/**
 * 本地开发代理（等价于 Vercel 上的 api/ 函数）
 *
 * 两个上游都按 User-Agent 过滤，浏览器直连会拿到空数据：
 *   /kaipanla       -> 开盘啦（板块/涨停）
 *   /em-holdings    -> 东财持仓（基金重仓股）
 *
 * 启动：node scripts/dev-proxy.mjs   （默认 3002 端口）
 */
import http from 'node:http';

const PORT = Number(process.env.DATA_PROXY_PORT || process.env.KPL_PROXY_PORT || 3002);

const KPL_URL = 'https://apphwhq.longhuvip.com/w1/api/index.php';
const KPL_UA = 'Dalvik/2.1.0 (Linux; U; Android 9; SHARK PRS-A0 Build/PQ3A.190605.01141736)';

const EM_HOLDINGS_URL = 'https://fundmobapi.eastmoney.com/FundMNewApi/FundMNInverstPosition';
const EM_UA = 'okhttp/3.12.0';

const ALLOWED_KPL = new Set([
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

const sendJson = (res, status, payload, extraHeaders = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
};

const handleKaipanla = async (params, res) => {
  if (!ALLOWED_KPL.has(params.a)) {
    sendJson(res, 400, { error: 'unsupported action', action: params.a ?? null });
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
  const up = await fetch(KPL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'User-Agent': KPL_UA,
    },
    body: form,
  });
  const text = await up.text();
  sendJson(res, up.status, text);
  console.log(`[kpl] ${params.a} -> ${up.status} ${text.length}B`);
};

const handleEmHoldings = async (params, res) => {
  const code = String(params.code || '').trim();
  if (!/^[0-9]{6}$/.test(code)) {
    sendJson(res, 400, { error: 'invalid fund code' });
    return;
  }
  const url = `${EM_HOLDINGS_URL}?FCODE=${code}&deviceid=Wap&plat=WAP&product=EFund&version=2.0.0`;
  const up = await fetch(url, { headers: { 'User-Agent': EM_UA } });
  const text = await up.text();
  sendJson(res, up.status, text);
  console.log(`[em] holdings ${code} -> ${up.status} ${text.length}B`);
};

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

  try {
    if (url.pathname === '/kaipanla') {
      await handleKaipanla(params, res);
    } else if (url.pathname === '/em-holdings') {
      await handleEmHoldings(params, res);
    } else {
      sendJson(res, 404, { error: 'not found', routes: ['/kaipanla', '/em-holdings'] });
    }
  } catch (e) {
    sendJson(res, 502, { error: String(e).slice(0, 200) });
    console.log('[proxy] error', String(e).slice(0, 120));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`数据代理已启动: http://127.0.0.1:${PORT}`);
  console.log('  /kaipanla     板块/涨停');
  console.log('  /em-holdings  基金持仓');
});
