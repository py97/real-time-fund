/**
 * 波段信号（原版 PRO 权益之一，此处免费开放）
 *
 * 设计原则：
 * - 只依赖已有的历史净值/估值序列，不引入新数据源
 * - 纯函数、确定性，便于复现与测试
 * - 明确标注为「参考信号」而非投资建议
 *
 * @module lib/bandSignal
 */

/** 简单移动平均 */
export function sma(values, period) {
  if (!Array.isArray(values) || values.length < period || period <= 0) return null;
  const slice = values.slice(-period);
  if (slice.some((v) => typeof v !== 'number' || Number.isNaN(v))) return null;
  return slice.reduce((a, b) => a + b, 0) / period;
}

/** 涨跌幅（%） */
export function pctChange(from, to) {
  if (typeof from !== 'number' || typeof to !== 'number' || from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

/**
 * 计算波段信号
 * @param {number[]} series 按时间升序的净值/估值序列（最新在末尾）
 * @param {{short?:number, long?:number}} [opts]
 * @returns {{signal:'buy'|'hold'|'sell'|'watch', phase:string, score:number, maShort:number|null, maLong:number|null, drawdown:number|null, momentum:number|null, reason:string}|null}
 */
export function computeBandSignal(series, opts = {}) {
  const shortP = opts.short ?? 5;
  const longP = opts.long ?? 20;
  const clean = (Array.isArray(series) ? series : []).filter(
    (v) => typeof v === 'number' && !Number.isNaN(v) && v > 0
  );
  if (clean.length < longP) return null;

  const maShort = sma(clean, shortP);
  const maLong = sma(clean, longP);
  if (maShort === null || maLong === null) return null;

  const last = clean[clean.length - 1];
  const window = clean.slice(-longP);
  const hi = Math.max(...window);
  const lo = Math.min(...window);

  // 回撤：距离区间高点的百分比（负值）
  const drawdown = pctChange(hi, last);
  // 动量：短均线相对长均线的偏离（%）
  const momentum = pctChange(maLong, maShort);
  // 区间位置：0=最低 1=最高
  const pos = hi === lo ? 0.5 : (last - lo) / (hi - lo);

  let signal = 'hold';
  let phase = '震荡整理';
  let score = 50;
  let reason = '';

  const aboveShort = last >= maShort;
  const bull = maShort > maLong;

  // 多空未分化（短长均线几乎重合）单独判为震荡，避免平盘被误标为下行
  if (momentum === null || Math.abs(momentum) < 0.5) {
    signal = 'hold';
    phase = '震荡整理';
    score = 50;
    reason = '短长均线几乎重合，多空未分化';
  } else if (bull && aboveShort && pos < 0.75) {
    signal = 'buy';
    phase = '上升趋势';
    score = 60 + Math.round(pos * 20);
    reason = `短均线在长均线上方，价格站上 ${shortP} 日均线，区间位置偏低（${(pos * 100).toFixed(0)}%）`;
  } else if (bull && pos >= 0.75) {
    signal = 'sell';
    phase = '高位区间';
    score = 55 + Math.round((pos - 0.75) * 100);
    reason = `价格处于近 ${longP} 期高位（${(pos * 100).toFixed(0)}%），注意回落风险`;
  } else if (!bull && pos > 0.4) {
    signal = 'watch';
    phase = '下行趋势';
    score = 40 - Math.round(pos * 20);
    reason = '短均线在长均线下方，趋势偏弱，宜观望';
  } else if (!bull && pos <= 0.4) {
    signal = 'watch';
    phase = '低位区间';
    score = 45;
    reason = '处于区间低位但趋势未修复，等待企稳信号';
  } else {
    reason = '多空交织，暂无明确方向';
  }

  return {
    signal,
    phase,
    score: Math.max(0, Math.min(100, score)),
    maShort: Number(maShort.toFixed(4)),
    maLong: Number(maLong.toFixed(4)),
    drawdown: drawdown === null ? null : Number(drawdown.toFixed(2)),
    momentum: momentum === null ? null : Number(momentum.toFixed(2)),
    reason,
  };
}

/** 信号中文名 */
export const SIGNAL_LABEL = {
  buy: '偏多',
  hold: '持有',
  sell: '偏空',
  watch: '观望',
};
