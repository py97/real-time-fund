/**
 * 本地兜底解析：云端 analyze-fund 不可用时，直接从 OCR 文本里提取基金代码与金额。
 *
 * OCR（chi_sim）输出常见形态：中文之间带空格、金额带千分位、代码独立成段，例如
 *   “招 商 中 证 白 酒 指数 (LOP)A 12,345.67 161725 持 有 金额 / 收益 +1,234.56”
 * 这里只做启发式提取，结果在「确认导入」弹窗里由用户核对。
 */

/** 合并中文之间的空格，保留英文与数字间距 */
export function normalizeOcrText(raw) {
  return String(raw || '')
    .replace(/\r/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/(?<=[\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, '')
    .replace(/(?<=[\u4e00-\u9fa5])\s+(?=[（(])/g, '')
    .replace(/(?<=[)）])\s+(?=[\u4e00-\u9fa5])/g, '')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/(?<=\d)[\s\u00a0]+(?=\d)/g, '')
    .trim();
}

const NUM_RE = /([+-]?)(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{1,2})(?![\d%-])/g;

/** 名称前的表头/说明词，遇到就截断 */
const HEADER_WORDS = [
  '基金名称',
  '持仓收益',
  '持仓金额',
  '持有收益',
  '持有金额',
  '收益',
  '金额',
  '可见',
  '截至',
  '数据'
];

function stripHeader(text) {
  let cut = -1;
  for (const w of HEADER_WORDS) {
    const idx = text.lastIndexOf(w);
    if (idx >= 0) cut = Math.max(cut, idx + w.length);
  }
  return cut >= 0 ? text.slice(cut) : text;
}

function toName(segment) {
  let s = stripHeader(segment)
    .replace(/\d{4}-\d{2}-\d{2}/g, ' ') // 日期
    .replace(/[+-]?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?/g, ' ') // 千分位金额
    .replace(/\d+\.\d{1,2}/g, ' ') // 小数金额
    .replace(/%/g, ' ')
    .replace(/[：:;；|/]+/g, ' ')
    .replace(/\s+/g, '')
    .trim();
  // 去掉常见的行首噪声
  s = s.replace(/^(的|仅|本人|元|份)+/, '');
  const m = s.match(/[\u4e00-\u9fa5A-Za-z0-9（）()·]{2,28}/);
  return m ? m[0].slice(0, 24) : '';
}

function pickNumbers(windowText, code, allCodes) {
  const nums = [];
  let m;
  NUM_RE.lastIndex = 0;
  while ((m = NUM_RE.exec(windowText))) {
    const sign = m[1];
    const raw = m[2];
    const digits = raw.replace(/[^\d]/g, '');
    if (digits === code || allCodes.has(digits)) continue; // 别的基金代码
    if (digits.length === 4 && /^(19|20)\d{2}$/.test(digits)) continue; // 年份
    const value = Number(raw.replace(/,/g, ''));
    if (!Number.isFinite(value) || value <= 0 || value > 5e8) continue;
    nums.push({ signed: !!sign, negative: sign === '-', value, at: m.index });
  }
  return nums;
}

/** @returns {{fundCode:string,fundName:string,holdAmounts:string,holdGains:string}[]} */
export function parseFundsFromOcrText(raw) {
  const text = normalizeOcrText(raw);
  if (!text) return [];
  const codes = [];
  const re = /(?<!\d)(\d{6})(?!\d)/g;
  let m;
  while ((m = re.exec(text))) codes.push({ code: m[1], index: m.index });
  if (!codes.length) return [];

  const allCodes = new Set(codes.map((c) => c.code));
  const out = [];
  const seen = new Set();

  codes.forEach((item, i) => {
    if (seen.has(item.code)) return;
    seen.add(item.code);

    const prevEnd = i > 0 ? codes[i - 1].index + 6 : 0;
    const nextStart = i < codes.length - 1 ? codes[i + 1].index : text.length;
    const before = text.slice(Math.max(prevEnd, item.index - 80), item.index);
    const after = text.slice(item.index + 6, Math.min(nextStart, item.index + 80));

    const winStart = Math.max(prevEnd, item.index - 80);
    const windowText = text.slice(winStart, Math.min(nextStart, item.index + 80));
    const nums = pickNumbers(windowText, item.code, allCodes);

    const signs = nums.filter((n) => n.signed);
    const gain = signs.length
      ? signs.reduce((a, b) =>
          Math.abs(b.at - (item.index - winStart)) < Math.abs(a.at - (item.index - winStart)) ? b : a
        )
      : null;
    const amount = nums.filter((n) => !n.signed).sort((a, b) => b.value - a.value)[0];

    out.push({
      fundCode: item.code,
      fundName: toName(before),
      holdAmounts: amount ? String(amount.value) : '',
      holdGains: gain ? `${gain.negative ? '-' : ''}${gain.value}` : ''
    });
  });

  return out;
}
