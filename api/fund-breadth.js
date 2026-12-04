/**
 * 市场基金涨跌分布（对齐 jigubao「市场基金涨跌」情绪图）
 *
 * 数据源：天天基金开放式基金排行 rankhandler.aspx（按日增长率）
 * 必须服务端抓：该接口按 Referer 过滤，且全市场 2.6 万只基金需要分页扫描。
 *
 * 返回：9 个涨跌桶的只数 + 上涨/下跌合计 + 情绪标签
 */
const RANK = 'https://fund.eastmoney.com/data/rankhandler.aspx';
const PAGE_SIZE = 5000;

const BUCKETS = [
  { key: 'le5', label: '≤-5', test: (v) => v <= -5 },
  { key: 'm5m3', label: '-5~-3', test: (v) => v > -5 && v <= -3 },
  { key: 'm3m1', label: '-3~-1', test: (v) => v > -3 && v <= -1 },
  { key: 'm1z0', label: '-1~0', test: (v) => v > -1 && v < 0 },
  { key: 'zero', label: '0', test: (v) => v === 0 },
  { key: 'z0p1', label: '0~1', test: (v) => v > 0 && v <= 1 },
  { key: 'p1p3', label: '1~3', test: (v) => v > 1 && v <= 3 },
  { key: 'p3p5', label: '3~5', test: (v) => v > 3 && v <= 5 },
  { key: 'ge5', label: '≥5', test: (v) => v > 5 }
];

function moodOf(up, total) {
  if (!total) return '暂无数据';
  const r = up / total;
  if (r >= 0.7) return '情绪火热';
  if (r >= 0.55) return '情绪偏暖';
  if (r >= 0.45) return '情绪平稳';
  if (r >= 0.3) return '情绪偏冷';
  return '情绪冰冷';
}

async function fetchPage(pi) {
  const url =
    RANK +
    '?op=ph&dt=kf&ft=all&rs=&gs=0&sc=1nzf&st=desc' +
    '&pi=' +
    pi +
    '&pn=' +
    PAGE_SIZE +
    '&dx=1&v=' +
    Math.random().toString().slice(2, 8);
  const r = await fetch(url, {
    headers: {
      Referer: 'https://fund.eastmoney.com/data/fundranking.html',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
    }
  });
  if (!r.ok) throw new Error('rank HTTP ' + r.status);
  const text = new TextDecoder('gbk').decode(await r.arrayBuffer());
  const m = text.match(/datas:\[([\s\S]*?)\]/);
  if (!m) return [];
  const rows = m[1].split('","').map((s) => s.replace(/^"|"$/g, ''));
  return rows
    .map((row) => {
      const f = row.split(',');
      const pct = Number(f[6]);
      return Number.isFinite(pct) ? pct : null;
    })
    .filter((v) => v !== null);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
  try {
    const first = await fetchPage(1);
    if (!first.length) return res.status(502).json({ error: 'no rank data' });
    const pages = [first];
    const totalPages = 6;
    const rest = await Promise.all(Array.from({ length: totalPages - 1 }, (_, i) => fetchPage(i + 2).catch(() => [])));
    pages.push(...rest);

    const counts = Object.fromEntries(BUCKETS.map((b) => [b.key, 0]));
    let up = 0;
    let down = 0;
    let sample = 0;
    for (const page of pages) {
      for (const pct of page) {
        sample += 1;
        if (pct > 0) up += 1;
        else if (pct < 0) down += 1;
        for (const b of BUCKETS) {
          if (b.test(pct)) {
            counts[b.key] += 1;
            break;
          }
        }
      }
    }
    const dedup = sample;
    return res.status(200).json({
      buckets: BUCKETS.map((b) => ({ key: b.key, label: b.label, count: counts[b.key] })),
      up,
      down,
      total: dedup,
      mood: moodOf(up, up + down),
      updatedAt: Date.now()
    });
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e).slice(0, 120) });
  }
}
