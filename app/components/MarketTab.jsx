'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Star,
  Filter,
  ChevronDown,
  ChevronRight,
  LogIn,
  Lock,
  TrendingUp,
  BarChart3,
  Activity,
  CheckCircle,
  PlusCircle,
  Thermometer
} from 'lucide-react';
import { isArray, isNumber } from 'lodash';
import { useQuery } from '@tanstack/react-query';
import { useReactTable, getCoreRowModel, flexRender } from '@tanstack/react-table';
import { fetchFundValuationRanking, fetchFundPeriodReturns, fetchEastmoneyAllSectors } from '../api/fund';
import * as qk from '../lib/query-keys';
import { cn } from '@/lib/utils';
import { useStorageStore, useUserStore, useModalStore } from '../stores';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Empty, EmptyTitle, EmptyDescription, EmptyContent, EmptyMedia } from '@/components/ui/empty';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '../hooks/useIsMobile';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import MobileFundCardDrawer from './MobileFundCardDrawer';
import FundCard from './FundCard';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination, PaginationContent, PaginationItem, PaginationLink } from '@/components/ui/pagination';
import SectorFundFlowPanel from './SectorFundFlowPanel';
import { getQueryClient } from '../lib/get-query-client';

/** 涨跌桶方向：负值绿、0 灰、正值红（对齐基估宝 .market-fund-distribution-column.is-*） */
const BREADTH_TONE_BY_KEY = {
  le5: 'down',
  m5m3: 'down',
  m3m1: 'down',
  m1z0: 'down',
  zero: 'flat',
  z0p1: 'up',
  p1p3: 'up',
  p3p5: 'up',
  ge5: 'up'
};
/** 服务端桶顺序固定为 ≤-5 … ≥5，key 变更时按位置兜底 */
const BREADTH_TONE_BY_INDEX = ['down', 'down', 'down', 'down', 'flat', 'up', 'up', 'up', 'up'];
const breadthToneOf = (bucket, index) => BREADTH_TONE_BY_KEY[bucket?.key] || BREADTH_TONE_BY_INDEX[index] || 'flat';

/** 情绪文案 → 胶囊色调：火热/偏暖为暖色，偏冷/冰冷为冷色，平稳为中性 */
const emotionOf = (mood) => {
  const text = String(mood || '').replace(/^情绪/, '');
  if (/火热|偏暖/.test(text)) return { tone: 'warm', label: text };
  if (/偏冷|冰冷/.test(text)) return { tone: 'cold', label: text };
  return { tone: '', label: text || '加载中' };
};

const toFallbackSector = (s) => ({
  id: s.code,
  sector_id: s.code,
  sector_name: s.name,
  // 开盘啦兜底是「题材/热点板块」，无行业/概念标记：归入行业视图，避免行业/概念两个 tab 出现同一份数据
  sector_type: 'industry',
  change_pct: null,
  net_inflow: null,
  limitUpCount: s.stockCount ?? null,
  fallback: true
});

/** 行业 + 概念板块行情（行情页热门板块、板块资金流向共用） */
const SECTOR_CACHE_KEY = 'hotSectorsCacheV1';

const readSectorCache = () => {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SECTOR_CACHE_KEY) || 'null');
    return Array.isArray(parsed?.rows) && parsed.rows.length ? parsed.rows : [];
  } catch {
    return [];
  }
};

const writeSectorCache = (rows) => {
  if (typeof window === 'undefined' || !isArray(rows) || !rows.length) return;
  try {
    window.localStorage.setItem(SECTOR_CACHE_KEY, JSON.stringify({ t: Date.now(), rows }));
  } catch {
    /* 超配额时忽略 */
  }
};

const loadAllSectors = async () => {
  try {
    const rows = await fetchEastmoneyAllSectors();
    if (isArray(rows) && rows.length) {
      writeSectorCache(rows);
      return rows;
    }
    // 东方财富线路不通/返回空 → 自动切到开盘啦数据兜底
    const { fetchPlateInfo } = await import('../lib/kaipanla');
    const info = await fetchPlateInfo();
    const fallback = (info?.sectors || []).map(toFallbackSector);
    if (fallback.length) writeSectorCache(fallback);
    return fallback.length ? fallback : readSectorCache();
  } catch (e) {
    console.error('Fetch hot sectors error:', e);
    try {
      const { fetchPlateInfo } = await import('../lib/kaipanla');
      const info = await fetchPlateInfo();
      const fallback = (info?.sectors || []).map(toFallbackSector);
      if (fallback.length) writeSectorCache(fallback);
      if (fallback.length) return fallback;
    } catch {
      /* 继续走本地缓存 */
    }
    // 两个上游都失败时用上次成功的列表，避免整块面板消失
    return readSectorCache();
  }
};

function FundDetailDialog({ cardDialogRow, getFundCardProps, setCardDialogRow }) {
  const isAnySubModalOpen = useModalStore(
    (s) =>
      s.dataSourceModal.open ||
      s.tradeModal.open ||
      s.holdingModal.open ||
      s.dcaModal.open ||
      s.dividendMethodModal.open ||
      s.convertModal.open ||
      s.fundTagsEdit.open ||
      s.historyModal.open ||
      s.actionModal.open ||
      s.selectHoldingGroupModal.open ||
      s.addHistoryModal.open
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isAnySubModalOpen) setCardDialogRow(null);
      }}
    >
      <DialogContent
        className="sm:max-w-2xl max-h-[88vh] flex flex-col p-0 overflow-hidden"
        onPointerDownOutside={(e) => {
          if (isAnySubModalOpen) e.preventDefault();
        }}
      >
        <DialogHeader className="flex-shrink-0 flex flex-row items-center justify-between gap-2 space-y-0 px-6 pb-4 pt-6 text-left border-b border-[var(--border)]">
          <DialogTitle className="text-base font-semibold text-[var(--text)]">基金详情</DialogTitle>
        </DialogHeader>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 scrollbar-y-styled">
          {cardDialogRow && getFundCardProps ? (
            <FundCard {...getFundCardProps(cardDialogRow)} layoutMode="drawer" />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function MarketTab({ onAddFund, getFundCardProps, isActive }) {
  const [detailFund, setDetailFund] = useState(null);
  const [detailFundExtra, setDetailFundExtra] = useState(null);
  const [pageIndex, setPageIndex] = useState(1);

  useEffect(() => {
    if (detailFund) {
      setDetailFundExtra(null);
      fetchFundPeriodReturns(detailFund.bzdm)
        .then((data) => {
          setDetailFundExtra(data);
        })
        .catch(() => {});
    }
  }, [detailFund]);

  const [activeTab, setActiveTab] = useState('increase'); // increase, decrease, hot
  const [sectorFilter, setSectorFilter] = useState('industry'); // industry, concept
  const [sectorSort, setSectorSort] = useState('change_pct'); // change_pct, net_inflow
  const [sectorSortOrder, setSectorSortOrder] = useState('desc'); // desc, asc
  const user = useUserStore((s) => s.user);
  const isMobile = useIsMobile();

  // Storage for favorites and funds
  const favorites = useStorageStore((s) => s.favorites);
  const toggleFavorite = useStorageStore((s) => s.toggleFavorite);
  const funds = useStorageStore((s) => s.funds);

  // 热门板块行情：东方财富行业/概念板块实时数据
  const { data: sectorEstimates, isLoading: sectorsLoading } = useQuery({
    queryKey: qk.allSectors(),
    queryFn: loadAllSectors,
    enabled: !!isActive,
    staleTime: 120000
  });

  // 首页空闲时预取一次板块数据：切到行情页时热门板块 / 资金流向可直接出数据，不必再等代理请求
  useEffect(() => {
    if (isActive || typeof window === 'undefined') return undefined;
    const qc = getQueryClient();
    const prefetch = () => {
      qc.prefetchQuery({ queryKey: qk.allSectors(), queryFn: loadAllSectors, staleTime: 120000 }).catch(() => {});
    };
    if (isNumber(window.requestIdleCallback)) {
      const id = window.requestIdleCallback(prefetch, { timeout: 4000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(prefetch, 2500);
    return () => clearTimeout(timer);
  }, [isActive]);

  const filteredAndSortedSectors = useMemo(() => {
    if (!sectorEstimates) return [];

    let result = sectorEstimates;
    if (sectorFilter !== 'all') {
      result = result.filter((s) => s.sector_type === sectorFilter);
    }

    result = [...result].sort((a, b) => {
      const valA = a[sectorSort] || 0;
      const valB = b[sectorSort] || 0;
      return sectorSortOrder === 'desc' ? valB - valA : valA - valB;
    });

    return result.slice(0, isMobile ? 4 : 10);
  }, [sectorEstimates, sectorFilter, sectorSort, sectorSortOrder, isMobile]);

  // Query for Valuation Ranking
  const { data: rankingData, isLoading: rankingLoading } = useQuery({
    queryKey: ['valuationRanking', activeTab, pageIndex],
    queryFn: async () => {
      let sort = 3;
      let order = 'desc';

      if (activeTab === 'decrease') {
        sort = 3;
        order = 'asc';
      } else if (activeTab === 'hot') {
        sort = 4; // Using sort=4 for pseudo trading volume
        order = 'desc';
      } else if (activeTab === 'actual') {
        sort = 5;
        order = 'desc';
      }

      const res = await fetchFundValuationRanking(sort, order, pageIndex, 20);
      return res?.Data?.list || [];
    },
    enabled: !!isActive,
    staleTime: 120000
  });

  const formatPercent = (val) => {
    if (val === undefined || val === null || val === '---' || val === '') return '--';
    const num = parseFloat(val);
    if (!Number.isFinite(num)) return '0.00%';
    return `${num > 0 ? '+' : ''}${num.toFixed(2)}%`;
  };

  const getColorClass = (val) => {
    const num = parseFloat(val);
    if (!Number.isFinite(num) || num === 0) return 'text-[var(--foreground)]';
    return num > 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]';
  };

  const rankingTableColumns = useMemo(() => {
    const columns = [
      {
        accessorKey: 'bzdm',
        header: '基金名称',
        meta: { align: 'text-left', flex: 2 },
        cell: (info) => {
          const fund = info.row.original;
          const isAdded = funds?.some?.((f) => f.code === fund.bzdm);
          return (
            <div className="w-full">
              <div className="flex items-start gap-1.5 mb-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isAdded && onAddFund) {
                          onAddFund({ code: fund.bzdm, name: fund.jjjc });
                        }
                      }}
                      className={cn(
                        'focus:outline-none flex-shrink-0 mt-[2px]',
                        isAdded
                          ? 'text-[var(--success)] cursor-default'
                          : 'text-muted-foreground opacity-50 hover:opacity-100 hover:text-primary transition-colors cursor-pointer'
                      )}
                      disabled={isAdded}
                    >
                      {isAdded ? <CheckCircle size={16} /> : <PlusCircle size={16} />}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{isAdded ? '已添加' : '添加'}</p>
                  </TooltipContent>
                </Tooltip>
                <span
                  className="font-medium text-sm whitespace-normal break-all leading-snug cursor-pointer hover:text-primary transition-colors"
                  onClick={() => setDetailFund(fund)}
                >
                  {fund.jjjc}
                </span>
              </div>
              <div className="flex items-center gap-2 pl-5">
                <span className="text-xs opacity-50">#{fund.bzdm}</span>
                {fund.FType && (
                  <span className="fund-tag text-[10px] px-1 rounded-sm opacity-60 border border-current">
                    {fund.FType.split('-')[0]}
                  </span>
                )}
              </div>
            </div>
          );
        }
      },
      {
        accessorKey: 'jzzzl',
        header: '最新涨幅',
        meta: { align: 'text-right', flex: 1 },
        cell: (info) => {
          const fund = info.row.original;
          return (
            <div className="flex flex-col items-end justify-center w-full">
              <span className={cn('text-sm font-medium', getColorClass(fund.jzzzl))}>{formatPercent(fund.jzzzl)}</span>
              <span className="text-xs opacity-50 mt-0.5">{fund.gxrq?.slice(5)}</span>
            </div>
          );
        }
      }
    ];

    columns.push({
      accessorKey: 'gszzl',
      header: '估算涨幅',
      meta: { align: 'text-right', flex: 1 },
      cell: (info) => {
        const fund = info.row.original;
        return (
          <div className="flex flex-col items-end justify-center w-full">
            <span className={cn('text-sm font-bold', getColorClass(fund.gszzl))}>{formatPercent(fund.gszzl)}</span>
          </div>
        );
      }
    });

    return columns;
  }, [funds, onAddFund]);

  const rankingTable = useReactTable({
    data: rankingData || [],
    columns: rankingTableColumns,
    getCoreRowModel: getCoreRowModel()
  });

  // 市场基金涨跌分布（服务端聚合，全市场约 2.6 万只基金）
  const [marketBreadth, setMarketBreadth] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/fund-breadth', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (alive && json && json.buckets) setMarketBreadth(json);
      } catch {
        /* 静默：无代理环境（GitHub Pages）时保持占位 */
      }
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  // 柱高基准与通栏堆叠条占比（下跌 | 平 | 上涨）
  const breadthMax = useMemo(
    () => Math.max(0, ...(marketBreadth?.buckets || []).map((b) => Number(b.count) || 0)),
    [marketBreadth]
  );
  const breadthShare = useMemo(() => {
    const flat = Number((marketBreadth?.buckets || []).find((b) => b.key === 'zero')?.count) || 0;
    const down = Number(marketBreadth?.down) || 0;
    const up = Number(marketBreadth?.up) || 0;
    const total = down + flat + up;
    const pct = (v) => (total > 0 ? +((v / total) * 100).toFixed(2) : 0);
    return { down: pct(down), flat: pct(flat), up: pct(up) };
  }, [marketBreadth]);
  const emotion = useMemo(() => emotionOf(marketBreadth?.mood), [marketBreadth?.mood]);

  // 1:1 对齐 jigubao V3.5.4：原版行情页未登录也完整展示（情绪分布/热门板块/PRO 区块），
  // 因此这里不再用登录门禁拦截。保留门禁 UI 代码，置 false 即可恢复。
  const showLoginGate = false;
  // 基估宝行情页只有「指数 / 市场基金涨跌 / 热门板块 / 板块资金流」四块，没有榜单表格，
  // 这里默认隐藏，保留代码便于以后单独做「榜单」页面。
  const showMarketRanking = false;

  return (
    <div className="market-tab-container flex flex-col min-h-[60vh]">
      {showLoginGate && !user ? (
        <div className="flex-1 w-full flex flex-col items-center justify-start sm:justify-center px-4 pt-4 pb-12 sm:p-6 my-0">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className="glass max-w-md w-full p-6 sm:p-8 flex flex-col items-center text-center relative overflow-hidden"
          >
            {/* Removed background decorative blurs per user request */}

            <div className="size-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-6 shadow-inner ring-1 ring-primary/20 relative z-10">
              <Lock className="size-8" strokeWidth={1.5} />
            </div>

            <h3 className="text-xl font-semibold mb-2 text-foreground relative z-10 tracking-tight">
              需要登录解锁行情
            </h3>

            <p className="text-sm text-muted-foreground mb-8 relative z-10 leading-relaxed">
              登录后即可查看实时热门板块、资金流入排行及大盘估值数据，快来探索更多专属功能吧。
            </p>

            {/* Feature list */}
            <div className="w-full flex flex-col gap-3 mb-8 relative z-10 text-left">
              <div className="flex items-center gap-3 text-sm text-muted-foreground bg-foreground/5 p-3 rounded-xl border border-border/50">
                <div className="bg-background/80 p-1.5 rounded-lg shadow-sm border border-border/50">
                  <TrendingUp className="size-4 text-[var(--danger)]" />
                </div>
                <span>实时热门板块追踪</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-muted-foreground bg-foreground/5 p-3 rounded-xl border border-border/50">
                <div className="bg-background/80 p-1.5 rounded-lg shadow-sm border border-border/50">
                  <Activity className="size-4 text-blue-500" />
                </div>
                <span>主力资金流入分析</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-muted-foreground bg-foreground/5 p-3 rounded-xl border border-border/50">
                <div className="bg-background/80 p-1.5 rounded-lg shadow-sm border border-border/50">
                  <BarChart3 className="size-4 text-[var(--success)]" />
                </div>
                <span>全市场估值涨跌榜单</span>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full relative z-10 shadow-lg shadow-primary/20 transition-all duration-300 hover:shadow-primary/40 hover:-translate-y-0.5 rounded-xl h-12 text-base font-medium cursor-pointer"
              onClick={() => useModalStore.setState({ loginModalOpen: true })}
            >
              <LogIn className="size-5 mr-2" />
              立即登录 / 注册
            </Button>
          </motion.div>
        </div>
      ) : (
        <>
          {/* 市场基金涨跌（对齐基估宝 .market-fund-distribution：数字贴柱顶，柱高∝数量） */}
          <div className="market-section breadth-card" style={{ marginBottom: 12 }}>
            <div className="market-section-header market-fund-distribution-header">
              <h2 className="market-section-title whitespace-nowrap flex-shrink-0">市场基金涨跌</h2>
              <span className="market-fund-distribution-emotion" data-tone={emotion.tone || undefined}>
                <Thermometer size={14} aria-hidden="true" />
                <span className="market-fund-distribution-emotion-label">情绪</span>
                <strong className="market-fund-distribution-emotion-value">{emotion.label}</strong>
              </span>
            </div>
            <div className="market-fund-distribution" role="region" aria-label="市场基金涨跌分布">
              <div className="market-fund-distribution-content">
                <div className="market-fund-distribution-chart">
                  {(marketBreadth?.buckets || []).map((b, i) => {
                    const tone = breadthToneOf(b, i);
                    const ratio = breadthMax > 0 ? Math.min(1, (Number(b.count) || 0) / breadthMax) : 0;
                    const pctText = (ratio * 100).toFixed(2);
                    return (
                      <div key={b.key || b.label || i} className={`market-fund-distribution-column is-${tone}`}>
                        <div className="market-fund-distribution-bar-area">
                          <div className="market-fund-distribution-bar-track">
                            {ratio > 0 && (
                              <span
                                className="market-fund-distribution-count"
                                style={{ bottom: `calc(${pctText}% + 4px)` }}
                              >
                                {b.count}
                              </span>
                            )}
                            {ratio > 0 && (
                              <span className="market-fund-distribution-bar" style={{ height: `${pctText}%` }} />
                            )}
                          </div>
                        </div>
                        <div className="market-fund-distribution-label">{b.label}</div>
                      </div>
                    );
                  })}
                </div>
                <div className="market-fund-distribution-summary">
                  <div className="market-fund-distribution-summary-label is-down">
                    下跌 <strong>{marketBreadth?.down ?? '--'}</strong>
                  </div>
                  <div className="market-fund-distribution-summary-bar" aria-hidden="true">
                    <span className="is-down" style={{ width: `${breadthShare.down}%` }} />
                    <span className="is-flat" style={{ width: `${breadthShare.flat}%` }} />
                    <span className="is-up" style={{ width: `${breadthShare.up}%` }} />
                  </div>
                  <div className="market-fund-distribution-summary-label is-up">
                    <strong>{marketBreadth?.up ?? '--'}</strong> 上涨
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 热门板块 */}
          {(sectorsLoading || (sectorEstimates && sectorEstimates.length > 0)) && (
            <div className="market-section">
              <div className="market-section-header">
                <div className="flex items-center gap-2 sm:gap-3">
                  <h2 className="market-section-title whitespace-nowrap flex-shrink-0">热门板块</h2>
                  <ToggleGroup
                    type="single"
                    value={sectorFilter}
                    onValueChange={(v) => v && setSectorFilter(v)}
                    className="bg-black/5 dark:bg-white/10 p-0.5 rounded-md border border-black/5 dark:border-white/5 gap-0 shadow-inner"
                  >
                    <ToggleGroupItem
                      value="industry"
                      className="h-6 px-2 text-[10px] rounded-sm border-0 bg-transparent text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm transition-all cursor-pointer"
                    >
                      行业
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="concept"
                      className="h-6 px-2 text-[10px] rounded-sm border-0 bg-transparent text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm transition-all cursor-pointer"
                    >
                      概念
                    </ToggleGroupItem>
                  </ToggleGroup>

                  <ToggleGroup
                    type="single"
                    value={sectorSort}
                    onValueChange={(v) => {
                      if (!v) {
                        setSectorSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                      } else {
                        setSectorSort(v);
                        setSectorSortOrder('desc');
                      }
                    }}
                    className="bg-black/5 dark:bg-white/10 p-0.5 rounded-md border border-black/5 dark:border-white/5 gap-0 shadow-inner"
                  >
                    <ToggleGroupItem
                      value="change_pct"
                      className="h-6 px-2 text-[10px] flex items-center gap-0.5 rounded-sm border-0 bg-transparent text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm transition-all cursor-pointer"
                    >
                      按涨幅
                      <span
                        style={{
                          display: 'inline-flex',
                          flexDirection: 'column',
                          lineHeight: 1,
                          fontSize: '8px',
                          transform: 'scale(0.8)',
                          transformOrigin: 'center',
                          opacity: sectorSort === 'change_pct' ? 1 : 0.3
                        }}
                      >
                        <span style={{ opacity: sectorSort === 'change_pct' && sectorSortOrder === 'asc' ? 1 : 0.3 }}>
                          ▲
                        </span>
                        <span style={{ opacity: sectorSort === 'change_pct' && sectorSortOrder === 'desc' ? 1 : 0.3 }}>
                          ▼
                        </span>
                      </span>
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="net_inflow"
                      className="h-6 px-2 text-[10px] flex items-center gap-0.5 rounded-sm border-0 bg-transparent text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm transition-all cursor-pointer"
                    >
                      按资金流入
                      <span
                        style={{
                          display: 'inline-flex',
                          flexDirection: 'column',
                          lineHeight: 1,
                          fontSize: '8px',
                          transform: 'scale(0.8)',
                          transformOrigin: 'center',
                          opacity: sectorSort === 'net_inflow' ? 1 : 0.3
                        }}
                      >
                        <span style={{ opacity: sectorSort === 'net_inflow' && sectorSortOrder === 'asc' ? 1 : 0.3 }}>
                          ▲
                        </span>
                        <span style={{ opacity: sectorSort === 'net_inflow' && sectorSortOrder === 'desc' ? 1 : 0.3 }}>
                          ▼
                        </span>
                      </span>
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
                <button
                  className="market-section-more"
                  onClick={() =>
                    useModalStore.setState({
                      allSectorsModalOpen: true,
                      allSectorsFilter: sectorFilter,
                      allSectorsSort: sectorSort,
                      allSectorsSortOrder: sectorSortOrder
                    })
                  }
                >
                  全部 <ChevronRight size={14} />
                </button>
              </div>

              <motion.div layout className="market-sector-grid">
                <AnimatePresence mode="popLayout">
                  {sectorsLoading
                    ? Array.from({ length: isMobile ? 4 : 10 }).map((_, i) => (
                        <motion.div
                          key={`skeleton-sector-${i}`}
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ type: 'spring', stiffness: 250, damping: 25, mass: 1 }}
                          className="market-sector-card glass"
                        >
                          <div className="market-sector-main items-center mt-0.5">
                            <Skeleton className="h-5 w-16" />
                            <Skeleton className="h-4 w-12" />
                          </div>
                          <div className="market-sector-leader flex items-center mt-1 h-[18px]">
                            <Skeleton className="h-3 w-20" />
                          </div>
                        </motion.div>
                      ))
                    : filteredAndSortedSectors?.map((sector) => {
                        const pctStr = sector.change_pct != null ? String(sector.change_pct) : '0.00';
                        const pctNum = parseFloat(pctStr);
                        const isUp = pctNum > 0;
                        const isDown = pctNum < 0;

                        return (
                          <motion.div
                            layout
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            transition={{ type: 'spring', stiffness: 250, damping: 25, mass: 1 }}
                            key={sector.id || sector.sector_id}
                            className="market-sector-card glass"
                          >
                            <div className="market-sector-main">
                              <span className="market-sector-name">{sector.sector_name}</span>
                              {sector.fallback ? (
                                <span className="market-sector-pct" style={{ color: 'var(--muted)' }}>
                                  --
                                </span>
                              ) : sectorSort === 'change_pct' ? (
                                <span className={cn('market-sector-pct', getColorClass(pctStr))}>
                                  {formatPercent(pctStr)}
                                </span>
                              ) : (
                                <span className={cn('market-sector-pct', getColorClass(sector.net_inflow))}>
                                  {sector.net_inflow ? (sector.net_inflow / 100000000).toFixed(2) + '亿' : '--'}
                                </span>
                              )}
                            </div>
                            <div className="market-sector-leader">
                              {sector.fallback ? (
                                <>
                                  涨停 {sector.limitUpCount ?? '--'} 只
                                  <span style={{ marginLeft: 6, opacity: 0.7 }}>开盘啦</span>
                                </>
                              ) : sectorSort === 'change_pct' ? (
                                <>
                                  资金流入:{' '}
                                  {sector.net_inflow ? (sector.net_inflow / 100000000).toFixed(2) + '亿' : '--'}
                                </>
                              ) : (
                                <>
                                  涨跌幅: <span className={getColorClass(pctStr)}>{formatPercent(pctStr)}</span>
                                </>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                </AnimatePresence>
              </motion.div>
            </div>
          )}

          {/* 板块资金流向追踪（原 PRO 专享，本站全量开放） */}
          {sectorEstimates && sectorEstimates.length > 0 && (
            <SectorFundFlowPanel
              sectors={sectorEstimates}
              sectorType={sectorFilter}
              onSectorTypeChange={setSectorFilter}
              isActive={!!isActive}
            />
          )}

          {/* 榜单栏（基估宝行情页无此模块，默认关闭） */}
          {showMarketRanking && (
            <div className="market-ranking-section glass" id="market-ranking-section">
              <div className="market-ranking-tabs" style={{ padding: '8px 12px' }}>
                <div className="tabs-container">
                  <div className="tabs-scroll-area">
                    <div className="tabs">
                      <AnimatePresence mode="popLayout">
                        <motion.button
                          layout
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          key="increase"
                          className={cn('tab', activeTab === 'increase' && 'active')}
                          onClick={() => {
                            setActiveTab('increase');
                            setPageIndex(1);
                          }}
                          transition={{ type: 'spring', stiffness: 500, damping: 30, mass: 1 }}
                        >
                          估值涨幅
                        </motion.button>
                        <motion.button
                          layout
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          key="decrease"
                          className={cn('tab', activeTab === 'decrease' && 'active')}
                          onClick={() => {
                            setActiveTab('decrease');
                            setPageIndex(1);
                          }}
                          transition={{ type: 'spring', stiffness: 500, damping: 30, mass: 1 }}
                        >
                          估值跌幅
                        </motion.button>
                        <motion.button
                          layout
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          key="hot"
                          className={cn('tab', activeTab === 'hot' && 'active')}
                          onClick={() => {
                            setActiveTab('hot');
                            setPageIndex(1);
                          }}
                          transition={{ type: 'spring', stiffness: 500, damping: 30, mass: 1 }}
                        >
                          成交热度
                        </motion.button>
                        <motion.button
                          layout
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          key="actual"
                          className={cn('tab', activeTab === 'actual' && 'active')}
                          onClick={() => {
                            setActiveTab('actual');
                            setPageIndex(1);
                          }}
                          transition={{ type: 'spring', stiffness: 500, damping: 30, mass: 1 }}
                        >
                          实际涨幅
                        </motion.button>
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pc-fund-table" style={{ width: '100%', overflow: 'hidden' }}>
                <style>{`
                .market-ranking-table-row {
                  display: flex !important;
                  width: 100%;
                  gap: 0 !important;
                  padding: 12px 16px !important;
                  --row-bg: var(--bg);
                  background-color: var(--row-bg) !important;
                  transition: background-color 0.15s ease;
                  cursor: default;
                  border-bottom: none !important;
                }
                @media (min-width: 640px) {
                  .market-ranking-table-row:hover,
                  .market-ranking-table-row.row-even:hover {
                    --row-bg: var(--table-row-hover-bg);
                    background-color: var(--table-row-hover-bg) !important;
                  }
                }
                .market-ranking-table-row:nth-child(even),
                .market-ranking-table-row.row-even {
                  background-color: var(--table-row-alt-bg) !important;
                }
                .market-ranking-table-header {
                  display: flex !important;
                  width: 100%;
                  gap: 0 !important;
                  padding: 12px 16px !important;
                  background: rgba(255, 255, 255, 0.05);
                  border-bottom: 1px solid var(--border);
                }
                [data-theme="light"] .market-ranking-table-header {
                  background: rgba(0, 0, 0, 0.04) !important;
                }
              `}</style>

                {rankingTable.getHeaderGroups().map((hg) => (
                  <div key={hg.id} className="table-header-row market-ranking-table-header">
                    {hg.headers.map((header) => {
                      const align = header.column.columnDef.meta?.align || 'text-center';
                      const flex = header.column.columnDef.meta?.flex || 1;
                      const isRight = align === 'text-right';

                      return (
                        <div
                          key={header.id}
                          className={`table-header-cell ${align}`}
                          style={{
                            flex,
                            padding: '0 8px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: isRight ? 'flex-end' : 'flex-start'
                          }}
                        >
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 13,
                              fontWeight: 700,
                              letterSpacing: '0.5px'
                            }}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}

                <div className="market-ranking-list">
                  {rankingLoading ? (
                    Array.from({ length: 10 }).map((_, index) => (
                      <div
                        key={`skeleton-ranking-${index}`}
                        className={`table-row market-ranking-table-row ${index % 2 === 1 ? 'row-even' : ''}`}
                      >
                        <div
                          className="table-cell text-left"
                          style={{ flex: 2, padding: '0 8px', display: 'flex', alignItems: 'center' }}
                        >
                          <div className="w-full">
                            <div className="flex items-center gap-1.5 mb-1.5 mt-0.5">
                              <Skeleton className="size-4 rounded-full flex-shrink-0" />
                              <Skeleton className="h-[18px] w-28 sm:w-40" />
                            </div>
                            <div className="flex items-center gap-2 pl-5">
                              <Skeleton className="h-3 w-12" />
                              <Skeleton className="h-[14px] w-8" />
                            </div>
                          </div>
                        </div>
                        <div
                          className="table-cell text-right"
                          style={{
                            flex: 1,
                            padding: '0 8px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            justifyContent: 'center',
                            gap: '4px'
                          }}
                        >
                          <Skeleton className="h-[18px] w-14 sm:w-16" />
                          <Skeleton className="h-3 w-10 sm:w-12" />
                        </div>
                        <div
                          className="table-cell text-right"
                          style={{
                            flex: 1,
                            padding: '0 8px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            justifyContent: 'center'
                          }}
                        >
                          <Skeleton className="h-[18px] w-14 sm:w-16" />
                        </div>
                      </div>
                    ))
                  ) : rankingTable.getRowModel().rows.length > 0 ? (
                    rankingTable.getRowModel().rows.map((row, index) => (
                      <div
                        key={row.id}
                        className={`table-row market-ranking-table-row ${index % 2 === 1 ? 'row-even' : ''}`}
                      >
                        {row.getVisibleCells().map((cell) => {
                          const align = cell.column.columnDef.meta?.align || 'text-center';
                          const flex = cell.column.columnDef.meta?.flex || 1;
                          const isRight = align === 'text-right';

                          return (
                            <div
                              key={cell.id}
                              className={`table-cell ${align}`}
                              style={{
                                flex,
                                padding: '0 8px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: isRight ? 'flex-end' : 'flex-start'
                              }}
                            >
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </div>
                          );
                        })}
                      </div>
                    ))
                  ) : (
                    <div className="py-8 text-center text-sm opacity-50">暂无数据</div>
                  )}
                </div>

                <div className="py-5 flex justify-end border-t border-[var(--border)] pr-4">
                  <Pagination className="justify-end w-auto mx-0">
                    <PaginationContent>
                      {[1, 2, 3, 4, 5].map((p) => (
                        <PaginationItem key={p}>
                          <PaginationLink
                            onClick={(e) => {
                              e.preventDefault();
                              if (pageIndex !== p) {
                                setPageIndex(p);
                                // 延迟一点等待数据请求开始，同时滚动到表头
                                setTimeout(() => {
                                  const el = document.getElementById('market-ranking-section');
                                  if (el) {
                                    // 动态获取固定导航栏的高度，如果找不到则降级使用默认值 68px
                                    const navbar = document.querySelector('.navbar');
                                    const navHeight = navbar ? navbar.getBoundingClientRect().height : 68;

                                    // 动态获取大盘指数组件的高度
                                    const indexAccordion = document.querySelector('.market-index-accordion-root');
                                    const indexHeight = indexAccordion
                                      ? indexAccordion.getBoundingClientRect().height
                                      : 0;

                                    // 精准偏移：导航栏高度 + 指数组件高度 + 16px 的视觉留白
                                    const offset = navHeight + indexHeight + 16;

                                    const y = el.getBoundingClientRect().top + window.scrollY - offset;
                                    window.scrollTo({ top: y, behavior: 'smooth' });
                                  }
                                }, 10);
                              }
                            }}
                            isActive={pageIndex === p}
                          >
                            {p}
                          </PaginationLink>
                        </PaginationItem>
                      ))}
                    </PaginationContent>
                  </Pagination>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {/* 基金详情弹框 */}
      {(() => {
        const mappedFund = detailFund
          ? {
              code: detailFund.bzdm,
              name: detailFund.jjjc,
              dwjz: detailFund.dwjz === '---' || !detailFund.dwjz ? null : detailFund.dwjz,
              gsz: detailFund.gsz === '---' || !detailFund.gsz ? null : detailFund.gsz,
              gszzl: !isNaN(parseFloat(detailFund.gszzl)) ? parseFloat(detailFund.gszzl) : null,
              gztime: detailFund.gztime || null,
              jzrq: detailFund.gxrq || detailFund.jzrq || null,
              zzl: !isNaN(parseFloat(detailFund.jzzzl)) ? parseFloat(detailFund.jzzzl) : null,
              fundExtraData: detailFundExtra
            }
          : null;

        const detailCardProps = mappedFund && getFundCardProps ? getFundCardProps({ rawFund: mappedFund }) : null;

        return (
          detailFund &&
          detailCardProps &&
          (isMobile ? (
            <MobileFundCardDrawer
              open={!!detailFund}
              onOpenChange={(open) => !open && setDetailFund(null)}
              getFundCardProps={() => detailCardProps}
              cardSheetRow={mappedFund}
            />
          ) : (
            <FundDetailDialog
              cardDialogRow={mappedFund}
              getFundCardProps={() => detailCardProps}
              setCardDialogRow={(row) => setDetailFund(row)}
            />
          ))
        );
      })()}
    </div>
  );
}
