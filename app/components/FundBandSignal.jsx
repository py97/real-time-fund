'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Info, CalendarDays, ShieldAlert, TrendingUp } from 'lucide-react';
import { fetchFundHistory } from '../api/fund';
import * as qk from '../lib/query-keys';

const CHART_W = 600;
const CHART_H = 168;
const PAD = { left: 36, right: 8, top: 10, bottom: 24 };
const MINI_H = 56;
const MIN_SELECTION = 10;

const fmtPct = (value, digits = 2) => {
  if (value == null || !Number.isFinite(Number(value))) return '--';
  const n = Number(value);
  return `${n > 0 ? '+' : ''}${n.toFixed(digits)}%`;
};

const fmtDate = (date) => (date ? String(date).slice(0, 10) : '--');

/** 滚动区间位置评分：当前净值在最近 N 个交易日区间中的百分位 */
function buildScores(values, lookback = 60) {
  const out = new Array(values.length).fill(null);
  for (let i = lookback - 1; i < values.length; i += 1) {
    let min = Infinity;
    let max = -Infinity;
    for (let j = i - lookback + 1; j <= i; j += 1) {
      const v = values[j];
      if (!Number.isFinite(v)) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (Number.isFinite(min) && Number.isFinite(max)) {
      out[i] = max === min ? 0.5 : (values[i] - min) / (max - min);
    }
  }
  return out;
}

function buildPath(points, width, height, padding) {
  if (!points.length) return '';
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  return points
    .map((p, idx) => {
      const x = points.length <= 1 ? padding.left : padding.left + (idx / (points.length - 1)) * innerW;
      const score = Math.max(0, Math.min(1, p.score));
      const y = padding.top + (1 - score) * innerH;
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
}

function backtest(scores, values) {
  let holding = false;
  let entry = 0;
  let strategy = 1;
  let buys = 0;
  let sells = 0;
  let wins = 0;
  let closed = 0;

  for (let i = 0; i < scores.length; i += 1) {
    const score = scores[i];
    const value = values[i];
    if (!Number.isFinite(score) || !Number.isFinite(value) || value <= 0) continue;

    if (!holding && score < 0.3) {
      holding = true;
      entry = value;
      buys += 1;
    } else if (holding && score > 0.7) {
      const ret = value / entry - 1;
      strategy *= 1 + ret;
      if (ret > 0) wins += 1;
      closed += 1;
      sells += 1;
      holding = false;
    }
  }

  const lastValue = [...values].reverse().find((v) => Number.isFinite(v) && v > 0);
  const firstValue = values.find((v) => Number.isFinite(v) && v > 0);
  if (holding && lastValue && entry > 0) {
    strategy *= lastValue / entry;
  }

  const natural = firstValue > 0 && lastValue ? (lastValue / firstValue - 1) * 100 : null;
  const strategyPct = (strategy - 1) * 100;
  return {
    buys,
    sells,
    closed,
    winRate: closed > 0 ? (wins / closed) * 100 : null,
    strategy: strategyPct,
    natural,
    alpha: natural == null ? null : strategyPct - natural,
    holding
  };
}

export default function FundBandSignal({ code, estimate = null, theme = 'light' }) {
  const [horizon, setHorizon] = useState('1y');
  const [customWindow, setCustomWindow] = useState(null);
  const [includeEstimate, setIncludeEstimate] = useState(true);
  const [dragging, setDragging] = useState(false);
  const dragAnchorRef = useRef(null);
  const miniRef = useRef(null);

  const { data: historyRaw } = useQuery({
    queryKey: qk.fundHistory(code, '3y', 'unit'),
    queryFn: () => fetchFundHistory(code, '3y', { netValueType: 'unit' }),
    enabled: Boolean(code),
    staleTime: 10 * 60 * 1000
  });

  const rows = useMemo(() => {
    const raw = Array.isArray(historyRaw) ? historyRaw : [];
    const out = raw
      .filter((d) => d && d.date && Number.isFinite(Number(d.value)) && Number(d.value) > 0)
      .map((d) => ({ date: fmtDate(d.date), value: Number(d.value) }));
    if (out.length && includeEstimate && Number.isFinite(Number(estimate)) && Number(estimate) > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const last = out[out.length - 1];
      if (last.date === today) {
        last.value = Number(estimate);
      } else {
        out.push({ date: today, value: Number(estimate) });
      }
    }
    return out;
  }, [historyRaw, includeEstimate, estimate]);

  const values = useMemo(() => rows.map((d) => d.value), [rows]);
  const scores = useMemo(() => buildScores(values), [values]);

  const defaultWindow = useMemo(() => {
    if (!rows.length) return { start: 0, end: 0 };
    const count = horizon === '6m' ? 125 : horizon === '3y' ? rows.length : 250;
    return { start: Math.max(0, rows.length - count), end: rows.length - 1 };
  }, [rows.length, horizon]);

  useEffect(() => {
    setCustomWindow(null);
  }, [horizon, code]);

  const selected = customWindow || defaultWindow;
  const start = Math.max(0, Math.min(selected.start, rows.length - 1));
  const end = Math.max(start, Math.min(selected.end, rows.length - 1));
  const selectedRows = rows.slice(start, end + 1);
  const selectedScores = scores.slice(start, end + 1);
  const selectedValues = values.slice(start, end + 1);

  const currentScore = useMemo(() => {
    for (let i = selectedScores.length - 1; i >= 0; i -= 1) {
      if (Number.isFinite(selectedScores[i])) return selectedScores[i];
    }
    return null;
  }, [selectedScores]);

  const stats = useMemo(() => backtest(selectedScores, selectedValues), [selectedScores, selectedValues]);

  const stance = useMemo(() => {
    if (currentScore == null) {
      return { label: '数据不足', desc: '历史净值不足，暂时无法计算位置评分', icon: ShieldAlert };
    }
    if (currentScore >= 0.7) {
      return {
        label: '高位谨慎',
        desc: '处于高位区间，注意回落风险，持仓者可考虑分批止盈',
        icon: ShieldAlert
      };
    }
    if (currentScore >= 0.3) {
      return {
        label: '持仓观望',
        desc: currentScore >= 0.5 ? '处于偏高区间，持仓者可继续持有' : '处于中性区间，持仓者可继续持有',
        icon: Eye
      };
    }
    return { label: '等待企稳', desc: '处于低位区间，等待企稳信号后再考虑布局', icon: Eye };
  }, [currentScore]);

  const points = useMemo(
    () =>
      selectedScores
        .map((score, idx) => (Number.isFinite(score) ? { score, date: selectedRows[idx]?.date } : null))
        .filter(Boolean),
    [selectedScores, selectedRows]
  );

  const path = useMemo(() => buildPath(points, CHART_W, CHART_H, PAD), [points]);
  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;
  const scoreY = (score) => PAD.top + (1 - Math.max(0, Math.min(1, score))) * innerH;
  const scoreX = (idx) => (points.length <= 1 ? PAD.left : PAD.left + (idx / (points.length - 1)) * innerW);

  const belowSegments = useMemo(() => {
    const segments = [];
    let current = [];
    points.forEach((point, idx) => {
      if (point.score < 0.3) {
        current.push({ ...point, x: scoreX(idx), y: scoreY(point.score) });
      } else if (current.length) {
        segments.push(current);
        current = [];
      }
    });
    if (current.length) segments.push(current);
    return segments;
  }, [points, scoreX, scoreY]);

  const xLabels = useMemo(() => {
    if (!points.length) return [];
    const count = 4;
    return Array.from({ length: count }, (_, i) => {
      const idx = Math.round((i / (count - 1)) * (points.length - 1));
      return { x: scoreX(idx), label: points[idx]?.date || '' };
    });
  }, [points, scoreX]);

  const mini = useMemo(() => {
    if (!values.length) return { line: '', area: '', points: [] };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const x = (idx) => PAD.left + (idx / Math.max(1, values.length - 1)) * innerW;
    const y = (value) => {
      if (max === min) return PAD.top + innerH / 2;
      return PAD.top + (1 - (value - min) / (max - min)) * (MINI_H - PAD.top - 8);
    };
    const pts = values.map((value, idx) => ({ x: x(idx), y: y(value) }));
    const line = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
    const area = `${line} L${pts[pts.length - 1].x.toFixed(2)},${MINI_H - 8} L${pts[0].x.toFixed(2)},${MINI_H - 8} Z`;
    return { line, area, pts };
  }, [values, innerW, innerH]);

  const miniSelection = useMemo(() => {
    if (!values.length) return { x: 0, w: 0 };
    const x = (idx) => PAD.left + (idx / Math.max(1, values.length - 1)) * innerW;
    const left = x(start);
    const right = x(end);
    return { x: left, w: Math.max(2, right - left) };
  }, [values.length, start, end, innerW]);

  const updateWindowFromPointer = (event, anchor = null) => {
    if (!miniRef.current || !rows.length) return;
    const rect = miniRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (rows.length - 1));
    const base = anchor ?? dragAnchorRef.current;
    if (base == null) {
      setCustomWindow({ start: Math.max(0, idx - 30), end: Math.min(rows.length - 1, idx + 30) });
      return;
    }
    const left = Math.min(base, idx);
    const right = Math.max(base, idx);
    if (right - left < MIN_SELECTION) return;
    setCustomWindow({ start: left, end: right });
  };

  const handlePointerDown = (event) => {
    event.preventDefault();
    if (!miniRef.current || !rows.length) return;
    const rect = miniRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (rows.length - 1));
    dragAnchorRef.current = idx;
    setDragging(true);
    updateWindowFromPointer(event, idx);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!dragging) return;
    updateWindowFromPointer(event);
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragAnchorRef.current = null;
  };

  if (!rows.length) return null;

  const maxAbs = Math.max(1, Math.abs(stats.strategy || 0), Math.abs(stats.natural || 0));
  const strategyWidth = Math.max(4, Math.min(100, (Math.abs(stats.strategy || 0) / maxAbs) * 100));
  const naturalWidth = Math.max(4, Math.min(100, (Math.abs(stats.natural || 0) / maxAbs) * 100));

  return (
    <div className="band-signal">
      <div className="band-signal-head">
        <div className="band-signal-title">
          <span>波段信号</span>
          <button
            type="button"
            className={`band-estimate-chip ${includeEstimate ? 'active' : ''}`}
            onClick={() => setIncludeEstimate((v) => !v)}
          >
            含盘中估值
          </button>
          <span className="band-signal-score-pill" title="区间位置评分">
            <Info size={12} />
            {currentScore == null ? '--' : currentScore.toFixed(2)} ·{' '}
            {currentScore == null
              ? '数据不足'
              : currentScore >= 0.7
                ? '高位区'
                : currentScore <= 0.3
                  ? '低位区'
                  : '中性区'}
          </span>
        </div>
      </div>

      <div className="band-horizon-bar">
        {[
          { key: '6m', label: '近半年' },
          { key: '1y', label: '近1年' },
          { key: '3y', label: '近3年' }
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            className={horizon === item.key && !customWindow ? 'active' : ''}
            onClick={() => {
              setHorizon(item.key);
              setCustomWindow(null);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="band-chart">
        <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} role="img" aria-label="波段位置评分走势">
          <rect
            x={PAD.left}
            y={scoreY(1)}
            width={innerW}
            height={scoreY(0.7) - scoreY(1)}
            fill="rgba(16,185,129,0.08)"
          />
          <rect
            x={PAD.left}
            y={scoreY(0.7)}
            width={innerW}
            height={scoreY(0.3) - scoreY(0.7)}
            fill="rgba(6,182,212,0.07)"
          />
          <rect
            x={PAD.left}
            y={scoreY(0.3)}
            width={innerW}
            height={scoreY(0) - scoreY(0.3)}
            fill="rgba(244,63,94,0.06)"
          />
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={CHART_W - PAD.right}
                y1={scoreY(tick)}
                y2={scoreY(tick)}
                stroke="var(--border)"
                strokeOpacity="0.55"
                strokeDasharray="2 4"
              />
              <text x={PAD.left - 6} y={scoreY(tick) + 3} textAnchor="end" fontSize="10" fill="var(--muted)">
                {tick.toFixed(1)}
              </text>
            </g>
          ))}
          <line
            x1={PAD.left}
            x2={CHART_W - PAD.right}
            y1={scoreY(0.7)}
            y2={scoreY(0.7)}
            stroke="rgba(16,185,129,0.5)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <line
            x1={PAD.left}
            x2={CHART_W - PAD.right}
            y1={scoreY(0.3)}
            y2={scoreY(0.3)}
            stroke="rgba(244,63,94,0.5)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <path d={path} fill="none" stroke="#0f9f97" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
          {belowSegments.map((segment, idx) => {
            if (!segment.length) return null;
            const d = segment.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
            return <path key={idx} d={d} fill="none" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" />;
          })}
          {xLabels.map((item) => (
            <text key={item.x} x={item.x} y={CHART_H - 5} textAnchor="middle" fontSize="10" fill="var(--muted)">
              {item.label}
            </text>
          ))}
        </svg>
      </div>

      <div
        ref={miniRef}
        className={`band-mini ${dragging ? 'dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title="拖动选择回测区间"
      >
        <svg viewBox={`0 0 ${CHART_W} ${MINI_H}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={mini.area} fill="rgba(129,140,248,0.12)" />
          <path d={mini.line} fill="none" stroke="#a5b4fc" strokeWidth="1" />
          <rect
            x={miniSelection.x}
            y="0"
            width={miniSelection.w}
            height={MINI_H}
            fill="rgba(59,130,246,0.18)"
            stroke="rgba(37,99,235,0.25)"
          />
          {miniSelection.w > 14 && (
            <>
              <rect x={miniSelection.x + 1} y="3" width="3" height={MINI_H - 6} rx="1.5" fill="#2563eb" />
              <rect
                x={miniSelection.x + miniSelection.w - 4}
                y="3"
                width="3"
                height={MINI_H - 6}
                rx="1.5"
                fill="#2563eb"
              />
            </>
          )}
        </svg>
      </div>

      <div className="band-selection-row">
        <button
          type="button"
          className="band-selection-pill"
          onClick={() => setCustomWindow(null)}
          title="恢复当前区间"
        >
          已选择 {fmtDate(selectedRows[0]?.date)} ~ {fmtDate(selectedRows[selectedRows.length - 1]?.date)}
          <span aria-hidden="true">×</span>
        </button>
        <button
          type="button"
          className="band-custom-btn"
          onClick={() => {
            setCustomWindow({ start, end });
            miniRef.current?.focus?.();
          }}
          title="在下方缩略图拖动选择区间"
        >
          <CalendarDays size={14} />
          自定义
        </button>
      </div>

      <div className="band-panel">
        <div className="band-stance">
          <span className={`band-stance-badge ${currentScore != null && currentScore >= 0.7 ? 'warn' : ''}`}>
            <stance.icon size={14} />
            {stance.label}
          </span>
          <span className="band-stance-desc">{stance.desc}</span>
        </div>

        <div className="band-score-head">
          <span>防守波段 · 位置评分</span>
          <strong>{currentScore == null ? '--' : currentScore.toFixed(2)} / 1.00</strong>
        </div>
        <div className="band-score-track">
          <div
            className="band-score-marker"
            style={{ left: `calc(${Math.max(0, Math.min(1, currentScore ?? 0)) * 100}% - 7px)` }}
          />
        </div>
        <div className="band-score-labels">
          <span>0.0（买入区 &lt;0.3）</span>
          <span>0.5（中性）</span>
          <span>1.0（卖出区 &gt;0.7）</span>
        </div>

        <div className="band-backtest-head">
          <span className="band-backtest-title">
            <TrendingUp size={14} />
            防守波段回测
            <Info size={12} className="muted" />
          </span>
          <span className="muted">区间：{horizon === '6m' ? '近半年' : horizon === '3y' ? '近3年' : '近1年'}</span>
        </div>

        <div className="band-metrics">
          <div>
            <span>买入信号</span>
            <strong>{stats.buys} 次</strong>
          </div>
          <div>
            <span>卖出信号</span>
            <strong>{stats.sells} 次</strong>
          </div>
          <div>
            <span>历史胜率</span>
            <strong>{stats.winRate == null ? '--' : `${stats.winRate.toFixed(0)}%`}</strong>
          </div>
        </div>

        <div className="band-return-row">
          <span className="band-return-label">
            策略收益 <Info size={12} />
          </span>
          <div className="band-return-track">
            <span className={stats.strategy >= 0 ? 'up' : 'down'} style={{ width: `${strategyWidth}%` }} />
          </div>
          <strong className={stats.strategy >= 0 ? 'up' : 'down'}>{fmtPct(stats.strategy)}</strong>
        </div>
        <div className="band-return-row">
          <span className="band-return-label">
            自然收益 <Info size={12} />
          </span>
          <div className="band-return-track">
            <span className={stats.natural >= 0 ? 'up' : 'down'} style={{ width: `${naturalWidth}%` }} />
          </div>
          <strong className={stats.natural >= 0 ? 'up' : 'down'}>{fmtPct(stats.natural)}</strong>
        </div>
        <div className={`band-alpha ${stats.alpha != null && stats.alpha < 0 ? 'negative' : ''}`}>
          <span>
            <span className="band-alpha-icon">α</span>
            Alpha 超额收益 <Info size={12} />
          </span>
          <strong>{fmtPct(stats.alpha)}</strong>
        </div>
        <p className="band-footnote">
          {stats.holding ? '当前处于持仓状态，策略收益按最新净值估算' : '当前处于空仓状态，策略收益按已完成波段估算'}
        </p>
        <p className="band-footnote">历史回测仅供参考，不构成投资建议</p>
      </div>
    </div>
  );
}
