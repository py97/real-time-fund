/**
 * 开盘啦板块数据客户端
 *
 * 架构：浏览器不能直接请求开盘啦（按 UA 过滤，浏览器 UA 拿到空列表），
 *       必须经代理带 Android UA 转发。
 *       - 生产（Vercel）：同源 /api/kaipanla（Vercel Serverless Function）
 *       - 本地开发：http://127.0.0.1:3002/kaipanla（scripts/dev-proxy.mjs）
 *
 * @module lib/kaipanla
 */

const IS_DEV = process.env.NODE_ENV === 'development';

/** 代理基址 */
export const KPL_BASE = IS_DEV
  ? process.env.NEXT_PUBLIC_KPL_PROXY || 'http://127.0.0.1:3002/kaipanla'
  : '/api/kaipanla';

const CACHE_TTL = 60 * 1000;
const cache = new Map();

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value) {
  cache.set(key, { at: Date.now(), value });
  return value;
}

/** 今日日期 YYYY-MM-DD（以本机时区为准） */
export function todayString(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function request(params) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  );
  const res = await fetch(`${KPL_BASE}?${qs.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`开盘啦代理返回 ${res.status}`);
  }
  return res.json();
}

/**
 * 涨停板块 + 市场情绪
 * @param {string} [day] YYYY-MM-DD，默认今天
 * @returns {Promise<{market:object, sectors:Array, day:string}>}
 */
export async function fetchPlateInfo(day) {
  const d = day || todayString();
  const key = `plate:${d}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  const raw = await request({
    a: 'GetPlateInfo_w38',
    c: 'DailyLimitResumption',
    st: '100',
    Index: '0',
    Day: d,
  });

  return cacheSet(key, normalizePlateInfo(raw, d));
}

/** 把开盘啦原始结构转成 UI 友好结构 */
export function normalizePlateInfo(raw, day) {
  const nums = raw?.nums || {};
  const list = Array.isArray(raw?.list) ? raw.list : [];

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  const market = {
    up: num(nums.SZJS),
    down: num(nums.XDJS),
    limitUp: num(nums.ZT),
    limitDown: num(nums.DT),
    zblRate: num(nums.ZBL), // 炸板率 %
    yesterdayRate: num(nums.yestRase),
  };

  const sectors = list
    .filter((s) => s && s.ZSName)
    .map((s) => {
      const stocks = Array.isArray(s.StockList) ? s.StockList : [];
      return {
        code: String(s.ZSCode ?? ''),
        name: String(s.ZSName ?? ''),
        stockCount: stocks.length,
        stocks: stocks.slice(0, 20).map((row) => {
          const arr = Array.isArray(row) ? row : [];
          return {
            code: String(arr[0] ?? ''),
            name: String(arr[1] ?? ''),
            changePct: num(arr[4]),
            boards: arr[9] ? String(arr[9]) : null, // 连板描述
            reason: arr[17] ? String(arr[17]).slice(0, 120) : null,
          };
        }),
      };
    })
    .filter((s) => s.stockCount > 0)
    .sort((a, b) => b.stockCount - a.stockCount);

  return { market, sectors, day: day || String(nums.qdate ?? '') };
}

/** 手动清缓存（调试用） */
export function clearKaipanlaCache() {
  cache.clear();
}
