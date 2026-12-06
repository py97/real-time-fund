'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Filler } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { isArray, isNumber } from 'lodash';
import {
  X,
  Search,
  RotateCcw,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronUp,
  BarChart3,
  LineChart
} from 'lucide-react';
import {
  buildSectorSeries,
  colorForName,
  fetchMarketFlow,
  fetchSectorKline,
  formatFlowAmount,
  latestChangeOf,
  MARKET_DAILY_PERIODS,
  MARKET_FLOW_SERIES,
  SECTOR_PERIODS,
  toYi
} from '../lib/sectorFlow';
import * as qk from '../lib/query-keys';
import { cn } from '@/lib/utils';
import { useIsMobile } from '../hooks/useIsMobile';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Filler);

/** 默认对比：涨幅前 5 + 倒数前 5（对齐基估宝「恢复默认选择前5名与倒数前5名」） */
const DEFAULT_TOP_N = 5;
const MAX_COMPARE = 20;

const fmtPct = (v) => `${v >= 0 ? '+' : ''}${Number(v || 0).toFixed(2)}%`;
const trendClass = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : 'flat');

/** 东财板块 id → secid（90.BKxxxx） */
const toSecid = (sector) => {
  const raw = String(sector?.sector_id || sector?.id || sector?.code || '').trim();
  const m = raw.match(/(\d{4})/);
  return m ? `90.BK${m[1]}` : '';
};

/** 图例/选项列表按涨跌幅降序 */
const byChangeDesc = (a, b) => (Number(b?.change_pct) || 0) - (Number(a?.change_pct) || 0);

export default function SectorFundFlowPanel({ sectors, sectorType = 'industry', onSectorTypeChange, isActive = true }) {
  const isMobile = useIsMobile();
  const [tab, setTab] = useState('sector');
  const [mode, setMode] = useState('line');
  const [periodId, setPeriodId] = useState('intraday');
  const [selected, setSelected] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(!isMobile);
  const [keyword, setKeyword] = useState('');
  const [marketDaily, setMarketDaily] = useState(false);
  const [marketPeriodId, setMarketPeriodId] = useState('d30');

  const list = useMemo(() => {
    const arr = (sectors || []).filter((s) =>
      sectorType === 'concept' ? s.sector_type === 'concept' : s.sector_type !== 'concept'
    );
    return [...arr].sort(byChangeDesc);
  }, [sectors, sectorType]);

  const period = SECTOR_PERIODS.find((p) => p.id === periodId) || SECTOR_PERIODS[0];
  const daily = period.klt !== 1;

  // 默认选中：涨幅前 5 + 倒数前 5；类型切换后自动回到默认对比
  useEffect(() => {
    if (list.length === 0) return;
    setSelected((prev) => {
      const valid = prev.filter((id) => list.some((s) => toSecid(s) === id));
      if (valid.length > 0) return valid;
      const codes = [...list.slice(0, DEFAULT_TOP_N), ...list.slice(-DEFAULT_TOP_N)].map(toSecid).filter(Boolean);
      return Array.from(new Set(codes)).slice(0, MAX_COMPARE);
    });
  }, [list]);

  const selectedSectors = useMemo(
    () => selected.map((sid) => list.find((s) => toSecid(s) === sid)).filter(Boolean),
    [selected, list]
  );

  const sectorQueries = useQueries({
    queries: selected.map((secid) => ({
      queryKey: qk.sectorFlow(secid, 'kline', period.id),
      queryFn: () => fetchSectorKline(secid, period),
      staleTime: period.klt === 1 ? 30000 : 120000,
      enabled: !!isActive && tab === 'sector' && !!secid,
      retry: 0
    }))
  });

  const marketQuery = useQuery({
    queryKey: qk.sectorFlow('1.000001', marketDaily ? 'dayflow' : 'flow', marketDaily ? marketPeriodId : 'intraday'),
    queryFn: () =>
      fetchMarketFlow({
        daily: marketDaily,
        lmt: (MARKET_DAILY_PERIODS.find((p) => p.id === marketPeriodId) || MARKET_DAILY_PERIODS[0]).lmt
      }),
    staleTime: 60000,
    enabled: !!isActive && tab === 'market',
    retry: 0
  });

  /** 各板块的曲线缓存：{ secid, name, color, data, latest } */
  const seriesList = useMemo(() => {
    return selected.map((secid, i) => {
      const q = sectorQueries[i];
      const sector = list.find((s) => toSecid(s) === secid);
      const name = sector?.sector_name || sector?.name || secid;
      const built = q?.data?.points
        ? buildSectorSeries(q.data.points, { daily, ytd: !!period.ytd, cumulative: !!q.data.cumulative })
        : { data: [], latestTime: '' };
      return {
        secid,
        name,
        color: colorForName(name),
        data: built.data,
        changePct: Number(sector?.change_pct),
        latestTime: built.latestTime,
        loading: q?.isLoading,
        error: q?.isError
      };
    });
  }, [selected, sectorQueries, list, daily, period.ytd]);

  const latestLabel = useMemo(() => {
    const t =
      seriesList
        .map((s) => s.latestTime)
        .filter(Boolean)
        .sort()
        .pop() || '';
    if (!t) return '';
    return daily ? String(t).slice(0, 10) : `${String(t).slice(0, 10)} ${String(t).slice(11, 16)}`;
  }, [seriesList, daily]);

  // ---------- 折线图数据 ----------
  const labels = useMemo(() => {
    const longest = seriesList.reduce((acc, s) => (s.data.length > (acc?.data.length || 0) ? s : acc), null);
    return longest ? longest.data.map((p) => p.t) : [];
  }, [seriesList]);

  const chartData = useMemo(() => {
    if (tab === 'sector') {
      return {
        labels,
        datasets: seriesList.map((s) => {
          const map = new Map(s.data.map((p) => [p.t, p.v]));
          return {
            label: s.name,
            data: labels.map((t) => (map.has(t) ? map.get(t) : null)),
            borderColor: s.color,
            backgroundColor: s.color,
            borderWidth: 1.5,
            pointRadius: 0,
            pointHoverRadius: 3,
            tension: 0.25,
            spanGaps: true
          };
        })
      };
    }
    const points = marketQuery.data?.points || [];
    const marketLabels = points.map((p) => (marketDaily ? String(p.time).slice(0, 10) : String(p.time).slice(11, 16)));
    return {
      labels: marketLabels,
      datasets: MARKET_FLOW_SERIES.map((s) => ({
        label: s.label,
        data: points.map((p) => toYi(marketDaily ? p[s.key] : p[s.key])),
        borderColor: s.color,
        backgroundColor: s.color,
        borderWidth: 1.5,
        pointRadius: 0,
        pointHoverRadius: 3,
        tension: 0.25,
        spanGaps: true
      }))
    };
  }, [tab, labels, seriesList, marketQuery.data, marketDaily]);

  const chartOptions = useMemo(() => {
    const unit = tab === 'sector' ? '%' : '亿';
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      animation: false,
      plugins: {
        legend: {
          display: tab === 'market',
          position: 'top',
          align: 'center',
          labels: {
            usePointStyle: true,
            pointStyle: 'circle',
            boxWidth: 7,
            boxHeight: 7,
            padding: 16,
            color: 'rgba(71, 85, 105, 0.9)',
            font: { size: 11 }
          }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y || 0).toFixed(2)}${unit}`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            maxTicksLimit: tab === 'market' ? 5 : isMobile ? 5 : 7,
            maxRotation: 0,
            autoSkip: true,
            font: { size: 10 }
          },
          border: { display: false }
        },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.18)' },
          ticks: {
            font: { size: 10 },
            callback: (v) => (tab === 'market' ? `${v > 0 ? '+' : ''}${Number(v).toFixed(1)}亿` : `${v}${unit}`)
          },
          border: { display: false }
        }
      }
    };
  }, [tab, isMobile]);

  // ---------- 排名对比：只在当前对比板块内排名 ----------
  const rankData = useMemo(() => {
    const rows = seriesList
      .filter((s) => s.data.length > 0)
      .map((s) => ({ name: s.name, color: s.color, value: s.data[s.data.length - 1].v }))
      .sort((a, b) => b.value - a.value);
    return { up: rows.slice(0, 5), down: rows.slice(-5).reverse() };
  }, [seriesList]);

  const marketTotals = useMemo(() => {
    const points = marketQuery.data?.points || [];
    return MARKET_FLOW_SERIES.map((s) => ({
      ...s,
      total: marketDaily
        ? points.reduce((acc, p) => acc + (p[s.key] || 0), 0)
        : points.length
          ? points[points.length - 1][s.key] || 0
          : 0,
      latest: points.length ? points[points.length - 1][s.key] || 0 : 0
    }));
  }, [marketQuery.data, marketDaily]);

  const pickerList = useMemo(() => {
    const kw = keyword.trim();
    if (!kw) return list;
    return list.filter((s) => String(s.sector_name || s.name || '').includes(kw));
  }, [list, keyword]);

  const toggleSector = (secid) => {
    setSelected((prev) => {
      if (prev.includes(secid)) return prev.filter((x) => x !== secid);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, secid];
    });
  };

  const resetSelection = () => {
    const codes = [...list.slice(0, DEFAULT_TOP_N), ...list.slice(-DEFAULT_TOP_N)].map(toSecid).filter(Boolean);
    setSelected(Array.from(new Set(codes)).slice(0, MAX_COMPARE));
  };

  const chartError = tab === 'sector' ? seriesList.every((s) => s.error) && seriesList.length > 0 : marketQuery.isError;
  const chartLoading =
    tab === 'sector'
      ? seriesList.some((s) => s.loading) && seriesList.every((s) => s.data.length === 0)
      : marketQuery.isLoading;

  return (
    <div className="market-section glass sff-panel">
      <div className="sff-header">
        <h3 className="sff-title">实时板块资金流向追踪</h3>
        {tab === 'sector' && (
          <span className="sff-subtitle">
            按{sectorType === 'concept' ? '概念' : '行业'} · {daily ? '区间涨幅走势' : '涨幅走势'}
          </span>
        )}
      </div>

      <div role="tablist" aria-label="资金流向视图" className="sff-tabs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sector'}
          className={cn('sff-tab', tab === 'sector' && 'is-active')}
          onClick={() => setTab('sector')}
        >
          板块资金流向
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'market'}
          className={cn('sff-tab', tab === 'market' && 'is-active')}
          onClick={() => setTab('market')}
        >
          大盘资金流向
        </button>
      </div>

      {tab === 'sector' ? (
        <div className="sff-body">
          <aside className="sff-side">
            <div className="sff-side-head">
              <span>
                当前对比板块 ({selected.length}/{MAX_COMPARE})：
              </span>
              <button type="button" className="sff-link" onClick={resetSelection}>
                <RotateCcw size={12} aria-hidden="true" /> 一键复位
              </button>
            </div>

            <div className="sff-legend">
              {seriesList.map((s) => {
                // 分时序列取不到时（上游 503/AK 断供）退回板块当前涨跌幅，避免凭证条出现 --（对齐基估宝 chip 展示）
                const chipVal = s.data.length ? s.data[s.data.length - 1].v : s.changePct;
                return (
                  <span key={s.secid} className="sff-chip" style={{ '--c': s.color }}>
                    <i aria-hidden="true" />
                    <span className="sff-chip-name">{s.name}</span>
                    <span className={cn('sff-chip-value', trendClass(chipVal))}>
                      {Number.isFinite(chipVal) ? fmtPct(chipVal) : '--'}
                    </span>
                    <button
                      type="button"
                      className="sff-chip-x"
                      aria-label={`移除${s.name}`}
                      onClick={() => toggleSector(s.secid)}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </span>
                );
              })}
              {seriesList.length === 0 && <span className="sff-legend-empty">请选择至少一个板块以展示对比分时图</span>}
            </div>

            <button type="button" className="sff-picker-toggle" onClick={() => setPickerOpen((v) => !v)}>
              <span>选择更多板块 (全部共 {list.length} 个)</span>
              <span className="sff-picker-toggle-hint">
                {pickerOpen ? '收起所有板块' : '点击平铺挑选'}
                {pickerOpen ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
              </span>
            </button>

            {pickerOpen && (
              <>
                <div className="sff-search">
                  <Search size={14} aria-hidden="true" />
                  <input
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜索板块名称..."
                    aria-label="搜索板块名称"
                    className="text-[16PX]"
                  />
                </div>
                <div className="sff-picker">
                  {pickerList.map((s) => {
                    const secid = toSecid(s);
                    const name = s.sector_name || s.name;
                    const active = selected.includes(secid);
                    const color = colorForName(name);
                    return (
                      <button
                        key={secid || name}
                        type="button"
                        className={cn('sff-option', active && 'is-selected')}
                        style={active ? { '--c': color } : undefined}
                        onClick={() => toggleSector(secid)}
                        title={active && selected.length >= MAX_COMPARE ? `已达${MAX_COMPARE}个对比板块上限` : name}
                      >
                        <span>{name}</span>
                        <span className={cn('sff-option-pct', trendClass(s.change_pct))}>{fmtPct(s.change_pct)}</span>
                      </button>
                    );
                  })}
                  {pickerList.length === 0 && <span className="sff-legend-empty">没有匹配的板块</span>}
                </div>
              </>
            )}
          </aside>

          <div className="sff-main">
            <div className="sff-toolbar">
              <div role="radiogroup" aria-label="展示方式" className="sff-seg">
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'line'}
                  className={cn('sff-seg-btn', mode === 'line' && 'is-active')}
                  onClick={() => setMode('line')}
                >
                  <LineChart size={12} aria-hidden="true" />
                  {daily ? '历史折线' : '分时折线'}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'rank'}
                  className={cn('sff-seg-btn', mode === 'rank' && 'is-active')}
                  onClick={() => setMode('rank')}
                >
                  <BarChart3 size={12} aria-hidden="true" />
                  排名对比
                </button>
              </div>
              <span className="sff-date">{latestLabel.slice(0, 10)}</span>
            </div>

            <div className="sff-chart">
              {chartError ? (
                <div className="sff-state">
                  <span>板块走势获取失败，请稍后重试</span>
                  <button type="button" className="sff-link" onClick={() => sectorQueries.forEach((q) => q.refetch())}>
                    重新加载
                  </button>
                </div>
              ) : mode === 'rank' ? (
                <div className="sff-rank">
                  {['up', 'down'].map((dir) => (
                    <div key={dir} className="sff-rank-card">
                      <div className="sff-rank-head">
                        <span className={cn('sff-rank-title', dir === 'up' ? 'up' : 'down')}>
                          {dir === 'up' ? (
                            <TrendingUp size={13} aria-hidden="true" />
                          ) : (
                            <TrendingDown size={13} aria-hidden="true" />
                          )}
                          {dir === 'up' ? '领涨' : '领跌'}
                        </span>
                        <span className="sff-rank-time">截至 {latestLabel.slice(11) || '15:00'}</span>
                      </div>
                      {(rankData[dir] || []).length === 0 ? (
                        <div className="sff-state sff-state--inline">暂无当日分时走势记录</div>
                      ) : (
                        (rankData[dir] || []).map((row, i) => {
                          const maxAbs = Math.max(...rankData[dir].map((r) => Math.abs(r.value)), 0.01);
                          return (
                            <div key={`${dir}-${row.name}`} className="sff-rank-row">
                              <span className="sff-rank-idx">{i + 1}</span>
                              <span className="sff-rank-name">{row.name}</span>
                              <span className="sff-rank-track">
                                <i
                                  className={dir === 'up' ? 'up' : 'down'}
                                  style={{ width: `${Math.max(2, (Math.abs(row.value) / maxAbs) * 100)}%` }}
                                />
                              </span>
                              <span className={cn('sff-rank-value', trendClass(row.value))}>{fmtPct(row.value)}</span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ))}
                </div>
              ) : chartLoading ? (
                <div className="sff-state">正在加载{tab === 'sector' ? '板块' : '大盘'}分时走势...</div>
              ) : labels.length === 0 ? (
                <div className="sff-state">暂无当日分时走势记录</div>
              ) : (
                <Line data={chartData} options={chartOptions} />
              )}
            </div>

            <div className="sff-periods">
              {SECTOR_PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={cn('trend-range-btn', periodId === p.id && 'active')}
                  onClick={() => setPeriodId(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="sff-market">
          <div className="sff-pills">
            {marketTotals.map((s) => (
              <span key={s.key} className="sff-pill" style={{ '--c': s.color }}>
                <i aria-hidden="true" />
                {s.label}
                <strong>{formatFlowAmount(marketDaily ? s.total : s.latest)}</strong>
              </span>
            ))}
          </div>

          <div className="sff-toolbar">
            <div role="radiogroup" aria-label="展示方式" className="sff-seg">
              <button
                type="button"
                role="radio"
                aria-checked={!marketDaily}
                className={cn('sff-seg-btn', !marketDaily && 'is-active')}
                onClick={() => setMarketDaily(false)}
              >
                分时
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={marketDaily}
                className={cn('sff-seg-btn', marketDaily && 'is-active')}
                onClick={() => setMarketDaily(true)}
              >
                日线
              </button>
            </div>
            <span className="sff-date">
              {marketDaily
                ? String(marketQuery.data?.points?.slice(-1)[0]?.time || '').slice(0, 10)
                : String(marketQuery.data?.points?.slice(-1)[0]?.time || '').slice(0, 10)}
            </span>
          </div>

          <div className="sff-chart sff-chart--market">
            {marketQuery.isError ? (
              <div className="sff-state">
                <span>大盘资金流向获取失败，请稍后重试</span>
                <button type="button" className="sff-link" onClick={() => marketQuery.refetch()}>
                  重新加载
                </button>
              </div>
            ) : marketQuery.isLoading ? (
              <div className="sff-state">正在加载大盘分时流向...</div>
            ) : (
              <Line data={chartData} options={chartOptions} />
            )}
          </div>

          {marketDaily && (
            <div className="sff-periods">
              {MARKET_DAILY_PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={cn('trend-range-btn', marketPeriodId === p.id && 'active')}
                  onClick={() => setMarketPeriodId(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
