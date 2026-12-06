'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, CirclePlus, Globe, Moon, Sun, Sunrise } from 'lucide-react';
import { toast } from 'sonner';
import { fetchFundDataFallback, fetchFundValuationBySource } from '../api/fund';
import { useModalStore, useStorageStore } from '../stores';
import { isNil } from 'lodash';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import FundCard from './FundCard';

/**
 * 美股页（按 jigubao.app 实测结构 1:1 复刻）
 *
 * [315,76,800] .market-tab-container.us-stock-tab（800 居中，纵向 gap 14，底部留白 80）
 *   .us-stock-section-header 36 高：左侧「美股基金 / 全球产业」页签（gap 18）· 右侧「实时 / 收盘」（gap 8）
 *   .us-stock-overview 玻璃卡 800×92.5：4 列期货（label 15/600 + value 24/700）
 *   .us-stock-timeline 800×48：时间刻度 11px + 时段名 13px + 进度条（1.5px 底、2px 高亮、8px 圆点）
 *   .us-stock-panel-meta 800×24：共 25 只基金 · 更新于 MM/DD HH:00
 *   .us-stock-table-shell 玻璃卡：表头 sticky 40 高 #e2e8f0 13/700，列 60/20/20，行 54.4 隔行，
 *                              涨幅为 80×34 圆角 6 的淡色徽标（15/700）
 */
const US_SEGMENTS = [
  { key: 'after', label: '美股盘后', start: 5 * 60 + 1, end: 9 * 60, range: '05:01–09:00', Icon: Moon },
  { key: 'asia', label: '亚太股市', start: 9 * 60, end: 17 * 60, range: '09:00–17:00', Icon: Globe },
  { key: 'pre', label: '美股盘前', start: 17 * 60, end: 22 * 60 + 30, range: '17:00–22:30', Icon: Sunrise },
  { key: 'open', label: '美股盘中', start: 22 * 60 + 30, end: 24 * 60, range: '22:30–05:00', Icon: Sun }
];

const SEGMENT_TIMES = ['05:01', '09:00', '17:00', '22:30', '05:00'];

function resolveSegment(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < 5 * 60 + 1) return 'open';
  for (const s of US_SEGMENTS) {
    if (s.key === 'open') continue;
    if (m >= s.start && m < s.end) return s.key;
  }
  return 'open';
}

const FUTURES_META = [
  { key: 'nasdaq', label: '纳指期货' },
  { key: 'sp500', label: '标普期货' },
  { key: 'dow', label: '道指期货' },
  { key: 'fx', label: '汇率' }
];

/** 基估宝「美股基金估值列表」的 25 只海外 / QDII 基金（公开基金代码） */
const US_FUNDS = [
  { code: '012868', name: '易方达标普信息科技' },
  { code: '017204', name: '华宝海外科技' },
  { code: '017093', name: '景顺长城纳斯达克科技' },
  { code: '016668', name: '景顺长城全球半导体' },
  { code: '018230', name: '易方达全球优质企业' },
  { code: '024239', name: '华夏全球科技先锋' },
  { code: '016665', name: '天弘全球高端制造' },
  { code: '022184', name: '富国全球科技互联网' },
  { code: '017731', name: '嘉实全球产业升级' },
  { code: '021277', name: '广发全球精选' },
  { code: '019156', name: '易方达全球配置' },
  { code: '000043', name: '嘉实美国成长' },
  { code: '014127', name: '融通核心价值混合' },
  { code: '018036', name: '长城全球新能源汽车' },
  { code: '015202', name: '汇添富全球移动互联' },
  { code: '016823', name: '天弘全球新能源汽车' },
  { code: '021842', name: '国富全球科技' },
  { code: '017145', name: '华宝海外新能源汽车' },
  { code: '017437', name: '华宝纳斯达克精选' },
  { code: '014002', name: '浦银安盛全球科技' },
  { code: '018147', name: '建信新兴市场混合' },
  { code: '008254', name: '华宝致远混合' },
  { code: '002891', name: '华夏移动互联' },
  { code: '012922', name: '易方达全球成长精选' },
  { code: '016702', name: '银华海外数字经济' }
];

/** 全球产业：26 个主题 + 代表美股/ETF（公开代码，一次批量取腾讯行情） */
const US_INDUSTRIES = [
  { name: '量子计算', symbols: ['IONQ', 'RGTI', 'QBTS'] },
  { name: '生物医药', symbols: ['XBI', 'IBB', 'LLY'] },
  { name: '油气', symbols: ['XLE', 'XOM', 'CVX', 'OXY'] },
  { name: '黄金矿业', symbols: ['GDX', 'NEM'] },
  { name: '消费', symbols: ['WMT', 'COST'] },
  { name: '军工', symbols: ['ITA', 'LMT'] },
  { name: '铜 / 有色', symbols: ['COPX', 'FCX'] },
  { name: '银行金融', symbols: ['XLF', 'JPM', 'BAC'] },
  { name: '云计算', symbols: ['SKYY', 'IGV'] },
  { name: '通信设备', symbols: ['CSCO', 'ANET'] },
  { name: '半导体', symbols: ['SOXX', 'SMH'] },
  { name: '存储', symbols: ['MU', 'WDC', 'STX'] },
  { name: '卫星', symbols: ['IRDM', 'VSAT'] },
  { name: '锂电池', symbols: ['LIT'] },
  { name: '机器人', symbols: ['BOTZ'] },
  { name: '核电', symbols: ['NLR'] },
  { name: '商业航天', symbols: ['ARKX'] },
  { name: '光伏', symbols: ['TAN'] },
  { name: '自动驾驶', symbols: ['ARKQ'] },
  { name: 'AI 应用', symbols: ['PLTR', 'CRM'] },
  { name: 'CPO', symbols: ['COHR', 'LITE'] },
  { name: 'AI 算力', symbols: ['NVDA', 'AMD', 'AVGO'] },
  { name: '数据中心', symbols: ['EQIX', 'DLR'] },
  { name: '电网', symbols: ['GRID'] },
  { name: '稀土', symbols: ['MP'] },
  { name: '区块链', symbols: ['COIN', 'MSTR'] }
];

/** 一次批量取腾讯美股行情：返回 { AAPL: 1.23, ... }（上涨为正，单位 %） */
async function fetchUsQuotesBatch(symbols) {
  const uniq = [...new Set(symbols.map((s) => String(s).toUpperCase()))];
  const out = {};
  for (let i = 0; i < uniq.length; i += 60) {
    const chunk = uniq.slice(i, i + 60).map((s) => 'us' + s);
    try {
      const res = await fetch('https://qt.gtimg.cn/q=' + chunk.join(','), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const text = new TextDecoder('gbk').decode(await res.arrayBuffer());
      for (const line of text.split(';')) {
        const m = line.match(/v_us(\w+)[^=]*="([^"]*)"/i);
        if (!m) continue;
        const f = m[2].split('~');
        const pct = parseFloat(f[32]);
        if (Number.isFinite(pct)) out[m[1].toUpperCase()] = pct;
      }
    } catch {
      /* 当前批次失败，跳过 */
    }
  }
  return out;
}

function fmtPct(pct) {
  if (!Number.isFinite(pct)) return '--';
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

function toneOf(pct) {
  if (!Number.isFinite(pct)) return 'flat';
  if (pct > 0) return 'up';
  if (pct < 0) return 'down';
  return 'flat';
}

function fmtStamp(ts) {
  if (!ts) return '--';
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function UsMarketPage() {
  const [view, setView] = useState('funds');
  const [mode, setMode] = useState('realtime');
  const [futures, setFutures] = useState(null);
  const [quotas, setQuotas] = useState({});
  const [valuations, setValuations] = useState({});
  const [valuationsAt, setValuationsAt] = useState(null);
  // 行内「查看详情」打开的基金抽屉（对齐基估宝行内操作）
  const [detailFund, setDetailFund] = useState(null);
  // 抽屉内的 FundCard 可能再打开持仓/交易等子弹框，此时禁止点外层关闭（同 MarketTab 约定）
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
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState('pct');
  const [sortAsc, setSortAsc] = useState(false);
  const [industryRows, setIndustryRows] = useState([]);
  const [industryUpdatedAt, setIndustryUpdatedAt] = useState(null);
  const [industrySortAsc, setIndustrySortAsc] = useState(false);

  const segment = resolveSegment();
  const segmentIndex = Math.max(
    0,
    US_SEGMENTS.findIndex((s) => s.key === segment)
  );

  // 期货条
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/us-futures', { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        if (alive) setFutures(json);
      } catch {
        if (alive) setFutures((v) => v || null);
      }
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  // 估值：25 只基金批量走天天基金估算，失败再回落到本地持仓加权
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const entries = await Promise.all(
        US_FUNDS.map(async (f) => {
          let v = null;
          try {
            v = await fetchFundValuationBySource(f.code, 1);
          } catch {
            v = null;
          }
          if (!v || (v.gszzl == null && v.gsz == null)) {
            try {
              v = await fetchFundValuationBySource(f.code, 5);
            } catch {
              v = null;
            }
          }
          return [f.code, v];
        })
      );
      if (!alive) return;
      setValuations(Object.fromEntries(entries));
      // 记录本轮估算完成时间：QDII 走持仓估算路径时无 gztime，用它给「更新于」兜底
      setValuationsAt(new Date());
      setLoading(false);
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  // 买入额度
  useEffect(() => {
    let alive = true;
    const codes = US_FUNDS.map((f) => f.code).join(',');
    const load = async () => {
      try {
        const res = await fetch(`/api/fund-quota?codes=${encodeURIComponent(codes)}`, { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (alive && json?.quotas) setQuotas(json.quotas);
      } catch {
        /* 本地无代理时保持 -- */
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  // 全球产业：26 个行业一次性批量取行情，按代表股票等权平均
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const symbols = US_INDUSTRIES.flatMap((g) => g.symbols);
      const quotes = await fetchUsQuotesBatch(symbols);
      if (!alive) return;
      const list = US_INDUSTRIES.map((g) => {
        const vals = g.symbols.map((sym) => quotes[sym.toUpperCase()]).filter((v) => Number.isFinite(v));
        return { name: g.name, pct: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
      }).sort((a, b) => (b.pct ?? -999) - (a.pct ?? -999));
      setIndustryRows(list);
      setIndustryUpdatedAt(Date.now());
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const rows = useMemo(() => {
    const list = US_FUNDS.map((f) => {
      const v = valuations[f.code];
      const pct = Number(v?.gszzl);
      const q = quotas[f.code];
      return {
        key: f.code,
        code: f.code,
        // 展示名以本站 curated 简称为准：估值接口的 SHORTNAME 是全称（如「华宝海外新能源汽车股票发起式(QDII)C」），
        // 会把简称盖掉，导致与基估宝的行内名称口径不一致
        name: f.name || v?.name,
        pct: Number.isFinite(pct) ? pct : null,
        // 与基估宝口径一致：暂停申购显示「暂停」
        quotaText: q?.text === '暂停申购' ? '暂停' : q?.text || '--',
        quota: Number(q?.maxsg) > 0 && Number(q?.maxsg) < 1e9 ? Number(q.maxsg) : null
      };
    });
    const dir = sortAsc ? 1 : -1;
    return list.sort((a, b) => {
      const va = sortKey === 'quota' ? a.quota : a.pct;
      const vb = sortKey === 'quota' ? b.quota : b.pct;
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va - vb) * dir;
    });
  }, [valuations, quotas, sortKey, sortAsc]);

  const updatedAt = useMemo(() => {
    const times = Object.values(valuations)
      .map((v) => v?.gztime)
      .filter(Boolean)
      .sort();
    if (times.length) return times[times.length - 1];
    // QDII 无估值时间（天天基金 GSZZL/GZTIME 均空，走持仓估算兜底），用估算完成时间顶上
    return valuationsAt;
  }, [valuations, valuationsAt]);

  const industryView = useMemo(() => {
    const list = [...industryRows].sort((a, b) => {
      const va = a.pct;
      const vb = b.pct;
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return industrySortAsc ? va - vb : vb - va;
    });
    const up = list.filter((r) => (r.pct ?? 0) > 0).length;
    const down = list.filter((r) => (r.pct ?? 0) < 0).length;
    return { list, up, down };
  }, [industryRows, industrySortAsc]);

  const toggleSort = (key) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const openFundDetail = async (code, name) => {
    setDetailFund({ code, name });
    try {
      const data = await fetchFundDataFallback(code);
      setDetailFund({ code, name, fallbackFund: { ...(data || {}), code, name: data?.name || name } });
    } catch {
      // 取数失败也保留抽屉，FundCard 内部会自行重试
    }
  };

  const addToHome = async (code, name) => {
    const state = useStorageStore.getState();
    const funds = state.funds || [];
    if (funds.some((f) => String(f.code) === String(code))) {
      toast.success('已在主页列表中');
      return;
    }
    try {
      const data = await fetchFundDataFallback(code);
      const fund = { ...(data || {}), code, name: data?.name || name };
      useStorageStore.getState().setFunds([...funds, fund]);
      toast.success('已添加到主页');
    } catch {
      toast.error('添加失败，请稍后重试');
    }
  };

  return (
    <div className="us-stock-page">
      <style jsx>{`
        .us-stock-page {
          width: 100%;
          max-width: 800px;
          /* 顶栏是 fixed（60px 高 + 12px 容器内边距），此处预留 72px；美股页不再显示市场指数条 */
          margin: 72px auto 0;
          padding-bottom: 80px;
        }
        .us-stock-tab {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .market-section.us-stock-tabs {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .us-stock-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          height: 36px;
          margin-bottom: 0;
        }
        .us-stock-view-tabs {
          display: inline-flex;
          align-items: center;
          gap: 18px;
        }
        .us-stock-view-tab {
          padding: 6px 2px;
          border: 0;
          border-bottom: 2px solid transparent;
          background: transparent;
          color: var(--muted-foreground);
          font-size: 15px;
          font-weight: 600;
          line-height: 1.4;
          cursor: pointer;
        }
        .us-stock-view-tab.is-active {
          border-bottom-color: var(--primary);
          color: var(--foreground);
        }
        .us-stock-actions {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .us-stock-actions button {
          height: 28px;
          padding: 0 12px;
          border: 1px solid var(--border);
          border-radius: 8px;
          background: transparent;
          color: var(--muted-foreground);
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
        }
        .us-stock-actions button.is-active {
          background: var(--background);
          color: var(--foreground);
        }
        .us-stock-tab-panel {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .us-stock-overview {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          border-radius: 16px;
        }
        .us-stock-overview-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 18px 16px;
          text-align: center;
        }
        .us-stock-overview-label {
          font-size: 15px;
          font-weight: 600;
          line-height: 1.5;
        }
        .us-stock-overview-value {
          font-size: 24px;
          font-weight: 700;
          line-height: 24px;
          font-variant-numeric: tabular-nums;
        }
        .us-stock-overview-value.is-up {
          color: var(--danger);
        }
        .us-stock-overview-value.is-down {
          color: var(--success);
        }
        .us-stock-overview-value.is-flat {
          color: var(--muted-foreground);
        }
        .us-stock-timeline {
          padding: 6px 20px 4px;
        }
        .us-stock-timeline-inner {
          position: relative;
        }
        .us-stock-timeline-labels {
          position: relative;
          height: 20px;
        }
        .us-stock-timeline-inline {
          display: none;
        }
        .us-stock-timeline-time {
          position: absolute;
          top: 0;
          transform: translateX(-50%);
          font-size: 11px;
          line-height: 20px;
          color: color-mix(in srgb, var(--muted) 75%, transparent);
          white-space: nowrap;
        }
        .us-stock-timeline-time.is-active {
          color: var(--primary);
          font-weight: 600;
        }
        .us-stock-timeline-name {
          position: absolute;
          top: 0;
          transform: translateX(-50%);
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 13px;
          font-weight: 500;
          line-height: 20px;
          color: var(--muted);
          white-space: nowrap;
        }
        .us-stock-timeline-name .us-stock-timeline-icon {
          width: 16px;
          height: 16px;
          flex-shrink: 0;
        }
        .us-stock-timeline-name.is-active {
          color: var(--primary);
          font-weight: 700;
        }
        .us-stock-timeline-track {
          position: relative;
          height: 12px;
          margin-top: 6px;
        }
        .us-stock-timeline-bar-bg {
          position: absolute;
          top: 50%;
          left: 0;
          right: 0;
          height: 1.5px;
          transform: translateY(-50%);
          border-radius: 999px;
          background: color-mix(in srgb, var(--muted) 20%, transparent);
        }
        .us-stock-timeline-bar-active {
          position: absolute;
          top: 50%;
          left: 0;
          height: 2px;
          transform: translateY(-50%);
          border-radius: 999px;
          background: var(--primary);
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--primary) 20%, transparent);
        }
        .us-stock-timeline-dot {
          position: absolute;
          top: 50%;
          width: 7px;
          height: 7px;
          transform: translate(-50%, -50%);
          border-radius: 50%;
          background: var(--background);
          border: 1px solid color-mix(in srgb, var(--muted) 40%, transparent);
        }
        .us-stock-timeline-dot.is-active {
          width: 8px;
          height: 8px;
          background: var(--primary);
          border-color: #fff;
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary) 22%, transparent);
        }
        .us-stock-panel-meta {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 0 2px;
          height: 24px;
        }
        .us-stock-meta-count,
        .us-stock-updated-at {
          font-size: 12px;
          color: var(--muted-foreground);
        }
        .us-stock-updated-at {
          margin-left: auto;
        }
        .us-stock-table-shell {
          border-radius: 16px;
          overflow: hidden;
        }
        .us-stock-table-scroll {
          overflow-x: auto;
        }
        .us-stock-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .us-stock-col-name {
          width: 60%;
        }
        .us-stock-col-limit {
          width: 20%;
        }
        .us-stock-col-change {
          width: 20%;
        }
        .us-stock-table thead {
          position: static;
        }
        .us-stock-table th {
          height: 40px;
          padding: 10px 14px;
          background: var(--table-pinned-header-bg, #e2e8f0);
          color: var(--foreground);
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.5px;
          white-space: nowrap;
          text-align: left;
        }
        .us-stock-table th.us-stock-header-center {
          text-align: center;
        }
        .us-stock-sort-button {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          border: 0;
          background: transparent;
          color: inherit;
          font: inherit;
          letter-spacing: inherit;
          cursor: pointer;
        }
        .us-stock-sort-arrows {
          display: inline-flex;
          flex-direction: column;
          line-height: 1;
          font-size: 8px;
          opacity: 0.3;
        }
        .us-stock-table tbody tr {
          height: 54.4px;
        }
        .us-stock-table tbody tr:nth-child(odd) {
          background: var(--background);
        }
        .us-stock-table tbody tr:nth-child(even) {
          background: var(--table-row-alt-bg, #f8fafc);
        }
        .us-stock-table td {
          padding: 8px 24px;
          font-size: 13px;
          vertical-align: middle;
        }
        .us-stock-table td.us-stock-name-cell {
          padding: 6px 24px 6px 14px;
        }
        .us-stock-fund-cell {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }
        .us-stock-fund-name-row {
          display: flex;
          align-items: center;
          gap: 6px;
          height: 20px;
          min-width: 0;
        }
        .us-stock-fund-status {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 18px;
          height: 18px;
          padding: 0;
          border: 0;
          background: transparent;
          color: var(--muted-foreground);
          cursor: pointer;
          flex-shrink: 0;
        }
        .us-stock-fund-status:hover {
          color: var(--primary);
        }
        .us-stock-fund-link {
          display: inline-block;
          max-width: 100%;
          padding: 0;
          border: 0;
          background: transparent;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          text-align: left;
          font: inherit;
          font-size: 16px;
          font-weight: 600;
          line-height: 1.25;
          color: var(--foreground);
          border-radius: 4px;
          cursor: pointer;
        }
        .us-stock-fund-link:hover {
          color: var(--primary);
        }
        .us-stock-fund-code {
          padding-left: 24px;
          font-size: 12px;
          color: var(--muted-foreground);
          font-variant-numeric: tabular-nums;
          line-height: 1.5;
        }
        .us-stock-table td.us-stock-limit {
          text-align: center;
          color: var(--muted-foreground);
        }
        .us-stock-table td.us-stock-change-cell {
          text-align: center;
        }
        .us-stock-table td.us-stock-action-cell {
          text-align: center;
        }
        .us-stock-detail-button {
          padding: 4px 10px;
          border: 1px solid var(--border);
          border-radius: 6px;
          background: transparent;
          color: var(--foreground);
          font-size: 12px;
          line-height: 1.5;
          cursor: pointer;
          transition:
            background 0.2s ease,
            color 0.2s ease;
        }
        .us-stock-detail-button:hover {
          background: color-mix(in srgb, var(--foreground) 8%, transparent);
        }
        .us-stock-change {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 80px;
          height: 34px;
          border-radius: 6px;
          font-size: 15px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .us-stock-change.is-up {
          color: var(--danger);
          background: color-mix(in srgb, var(--danger) 12%, transparent);
        }
        .us-stock-change.is-down {
          color: var(--success);
          background: color-mix(in srgb, var(--success) 12%, transparent);
        }
        .us-stock-change.is-flat {
          color: var(--muted-foreground);
          background: color-mix(in srgb, var(--muted) 12%, transparent);
        }
        .us-stock-industry-meta {
          height: 30px;
          padding: 0 2px;
          justify-content: space-between;
        }
        .us-stock-industry-meta-left {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .us-stock-industry-summary {
          font-size: 12px;
          font-weight: 600;
          color: var(--foreground);
        }
        .us-stock-industry-summary .is-up {
          color: var(--danger);
        }
        .us-stock-industry-summary .is-down {
          color: var(--success);
        }
        .us-stock-industry-meta-right {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .us-stock-industry-sort {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          height: 30px;
          padding: 2px;
          border-radius: 8px;
          background: rgba(0, 0, 0, 0.05);
        }
        .us-stock-industry-sort span {
          padding: 0 6px;
          font-size: 12px;
          color: var(--muted-foreground);
        }
        .us-stock-industry-sort button {
          height: 26px;
          padding: 0 8px;
          border: 0;
          border-radius: 6px;
          background: transparent;
          color: var(--muted-foreground);
          font-size: 12px;
          cursor: pointer;
        }
        .us-stock-industry-sort button.is-active {
          background: var(--background);
          color: var(--foreground);
        }
        .us-stock-industry-shell {
          border-radius: 16px;
          overflow: hidden;
        }
        .us-stock-industry-dist {
          display: flex;
          height: 3px;
          background: color-mix(in srgb, var(--border) 50%, transparent);
        }
        .us-stock-industry-dist-seg.is-up {
          background: var(--danger);
        }
        .us-stock-industry-dist-seg.is-down {
          background: var(--success);
        }
        .us-stock-industry-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin: 0;
          padding: 12px;
          list-style: none;
        }
        .us-stock-industry-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          height: 46px;
          padding: 8px 10px;
          border-radius: 10px;
          background: rgba(247, 248, 252, 0.8);
        }
        .us-stock-industry-name {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 13px;
          font-weight: 500;
          color: var(--foreground);
        }
        .us-stock-industry-change {
          flex-shrink: 0;
          font-size: 13px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .us-stock-industry-change.is-up {
          color: var(--danger);
        }
        .us-stock-industry-change.is-down {
          color: var(--success);
        }
        .us-stock-industry-change.is-flat {
          color: var(--muted-foreground);
        }
        .us-stock-empty {
          padding: 48px 24px;
          border: 1px dashed var(--border);
          border-radius: 12px;
          color: var(--muted-foreground);
          font-size: 13px;
          text-align: center;
        }
        @media (max-width: 640px) {
          .us-stock-page {
            margin-top: 72px;
            padding-bottom: calc(80px + env(safe-area-inset-bottom, 0px));
          }
          .us-stock-overview {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            border-radius: 16px;
          }
          .us-stock-overview-item {
            padding: 14px 5px;
            gap: 4px;
          }
          .us-stock-overview-label {
            font-size: 10.3px;
            line-height: 1.5;
          }
          .us-stock-overview-value {
            font-size: 15.9px;
            line-height: 17px;
          }
          .us-stock-section-header {
            height: 40px;
          }
          .us-stock-timeline {
            padding: 6px 12px 4px;
          }
          .us-stock-timeline-time {
            font-size: 9px;
          }
          /* 手机端按基估宝改成单行「时间 时段名」序列，隐藏桌面端的绝对定位名称层 */
          .us-stock-timeline-labels {
            display: none;
          }
          .us-stock-timeline-inline {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 2px;
            height: 20px;
            padding: 0 2px;
            font-size: 11px;
            line-height: 20px;
            white-space: nowrap;
            color: color-mix(in srgb, var(--muted) 78%, transparent);
            font-variant-numeric: tabular-nums;
          }
          .us-stock-timeline-inline-name {
            font-weight: 500;
          }
          .us-stock-timeline-inline-time.is-active,
          .us-stock-timeline-inline-name.is-active {
            color: var(--primary);
            font-weight: 700;
          }
          .us-stock-panel-meta {
            height: 20px;
          }
          .us-stock-meta-count,
          .us-stock-updated-at {
            font-size: 11px;
          }
          .us-stock-table thead {
            top: 60px;
          }
          .us-stock-table th {
            height: 36px;
            padding: 8px 10px;
            font-size: 12px;
          }
          .us-stock-table tbody tr {
            height: 50px;
          }
          .us-stock-table td {
            padding: 8px 10px;
          }
          .us-stock-table td.us-stock-name-cell {
            padding: 6px 8px 6px 12px;
          }
          .us-stock-fund-link {
            font-size: 12px;
          }
          .us-stock-fund-code {
            padding-left: 24px;
            font-size: 10px;
          }
          .us-stock-table td.us-stock-limit {
            font-size: 12px;
          }
          .us-stock-detail-button {
            padding: 3px 8px;
            font-size: 10px;
          }
          .us-stock-change {
            width: 64px;
            height: 28px;
            font-size: 13px;
          }
          .us-stock-industry-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
            padding: 10px;
          }
          .us-stock-industry-card {
            height: 42px;
            padding: 6px 8px;
          }
          .us-stock-industry-name,
          .us-stock-industry-change {
            font-size: 12px;
          }
        }
      `}</style>

      <div className="us-stock-tab">
        <div className="market-section us-stock-tabs">
          <div className="us-stock-section-header">
            <div className="us-stock-view-tabs" role="tablist" aria-label="美股内容视图切换">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'funds'}
                className={cn('us-stock-view-tab', view === 'funds' && 'is-active')}
                onClick={() => setView('funds')}
              >
                美股基金
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'industry'}
                className={cn('us-stock-view-tab', view === 'industry' && 'is-active')}
                onClick={() => setView('industry')}
              >
                全球产业
              </button>
            </div>
            <div className="us-stock-actions" role="radiogroup" aria-label="行情口径">
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'realtime'}
                className={cn(mode === 'realtime' && 'is-active')}
                onClick={() => setMode('realtime')}
              >
                实时
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'close'}
                className={cn(mode === 'close' && 'is-active')}
                onClick={() => setMode('close')}
              >
                收盘
              </button>
            </div>
          </div>

          {view === 'funds' ? (
            <div className="us-stock-tab-panel">
              <section className="glass us-stock-overview" aria-label="美股市场概览">
                {FUTURES_META.map((item) => {
                  const raw = futures?.[item.key];
                  // 缺数据（nil）必须落到 --，不能被 Number(null)=0 变成假 +0.00%
                  const pct = isNil(raw) ? NaN : Number(raw?.pct ?? raw);
                  const tone = toneOf(pct);
                  return (
                    <div key={item.key} className="us-stock-overview-item">
                      <span className="us-stock-overview-label">{item.label}</span>
                      <strong className={cn('us-stock-overview-value', `is-${tone}`)}>
                        {Number.isFinite(pct) ? fmtPct(pct) : '--'}
                      </strong>
                    </div>
                  );
                })}
              </section>

              <section className="us-stock-timeline" aria-label="美股交易时段时间轴">
                <div className="sr-only">
                  当前时段：{US_SEGMENTS[segmentIndex]?.label}
                  。交易时段分为：美股盘后（05:01–09:00）、亚太股市（09:00–17:00）、美股盘前（17:00–22:30）、美股盘中（22:30–05:00）。
                </div>
                <div className="us-stock-timeline-inner">
                  <div className="us-stock-timeline-inline" aria-hidden="true">
                    {SEGMENT_TIMES.map((t, i) => (
                      <Fragment key={t}>
                        <span className={cn('us-stock-timeline-inline-time', i === segmentIndex && 'is-active')}>
                          {t}
                        </span>
                        {US_SEGMENTS[i] && (
                          <span
                            className={cn(
                              'us-stock-timeline-inline-name',
                              segment === US_SEGMENTS[i].key && 'is-active'
                            )}
                          >
                            {US_SEGMENTS[i].label}
                          </span>
                        )}
                      </Fragment>
                    ))}
                  </div>
                  <div className="us-stock-timeline-labels">
                    {SEGMENT_TIMES.map((t, i) => (
                      <span
                        key={t}
                        className={cn(
                          'us-stock-timeline-time',
                          (i === segmentIndex || i === segmentIndex + 1) && 'is-active'
                        )}
                        style={{ left: `${i * 25}%` }}
                      >
                        {t}
                      </span>
                    ))}
                    {US_SEGMENTS.map((s, i) => (
                      <span
                        key={s.key}
                        className={cn('us-stock-timeline-name', segment === s.key && 'is-active')}
                        style={{ left: `${i * 25 + 12.5}%` }}
                      >
                        <s.Icon size={24} className="us-stock-timeline-icon" aria-hidden="true" />
                        {s.label}
                      </span>
                    ))}
                  </div>
                  <div className="us-stock-timeline-track">
                    <div className="us-stock-timeline-bar-bg" />
                    <div className="us-stock-timeline-bar-active" style={{ width: `${(segmentIndex + 1) * 25}%` }} />
                    {SEGMENT_TIMES.map((t, i) => (
                      <span
                        key={t}
                        className={cn('us-stock-timeline-dot', i <= segmentIndex + 1 && 'is-active')}
                        style={{ left: `${i * 25}%` }}
                      />
                    ))}
                  </div>
                </div>
              </section>

              <div className="us-stock-panel-meta">
                <span className="us-stock-meta-count">
                  共 {rows.length} 只基金{loading ? '（加载中）' : ''}
                </span>
                <span className="us-stock-updated-at">更新于 {fmtStamp(updatedAt)}</span>
              </div>

              <div className="glass us-stock-table-shell">
                <div className="us-stock-table-scroll">
                  <table className="us-stock-table" aria-label="美股基金估值列表">
                    <caption className="sr-only">美股基金估值列表</caption>
                    <colgroup>
                      <col className="us-stock-col-name" />
                      <col className="us-stock-col-limit" />
                      <col className="us-stock-col-change" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th className="us-stock-header-name">基金名称</th>
                        <th className="us-stock-header-center">
                          <button type="button" className="us-stock-sort-button" onClick={() => toggleSort('quota')}>
                            买入额度
                            {sortKey === 'quota' ? (
                              sortAsc ? (
                                <ChevronUp size={12} aria-hidden="true" />
                              ) : (
                                <ChevronDown size={12} aria-hidden="true" />
                              )
                            ) : (
                              <span className="us-stock-sort-arrows" aria-hidden="true">
                                <span>▲</span>
                                <span>▼</span>
                              </span>
                            )}
                          </button>
                        </th>
                        <th className="us-stock-header-center">
                          <button type="button" className="us-stock-sort-button" onClick={() => toggleSort('pct')}>
                            估算涨幅
                            {sortKey === 'pct' ? (
                              sortAsc ? (
                                <ChevronUp size={12} aria-hidden="true" />
                              ) : (
                                <ChevronDown size={12} aria-hidden="true" />
                              )
                            ) : (
                              <span className="us-stock-sort-arrows" aria-hidden="true">
                                <span>▲</span>
                                <span>▼</span>
                              </span>
                            )}
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const tone = toneOf(r.pct);
                        return (
                          <tr key={r.key}>
                            <td className="us-stock-name-cell">
                              <div className="us-stock-fund-cell">
                                <div className="us-stock-fund-name-row">
                                  <button
                                    type="button"
                                    className="us-stock-fund-status"
                                    aria-label={`添加${r.name}到主页`}
                                    title="添加到主页"
                                    onClick={() => addToHome(r.code, r.name)}
                                  >
                                    <CirclePlus size={16} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className="us-stock-fund-link"
                                    aria-label={`查看${r.name}基金详情`}
                                    title={`查看${r.name}基金详情`}
                                    onClick={() => openFundDetail(r.code, r.name)}
                                  >
                                    {r.name}
                                  </button>
                                </div>
                                <span className="us-stock-fund-code">#{r.code}</span>
                              </div>
                            </td>
                            <td className="us-stock-limit">{r.quotaText}</td>
                            <td className="us-stock-change-cell">
                              <span className={cn('us-stock-change', `is-${tone}`)}>
                                {Number.isFinite(r.pct) ? fmtPct(r.pct) : '--'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="us-stock-tab-panel">
              <div className="us-stock-panel-meta us-stock-industry-meta">
                <div className="us-stock-industry-meta-left">
                  <span className="us-stock-industry-summary">
                    涨 <strong className="is-up">{industryView.up}</strong> 跌{' '}
                    <strong className="is-down">{industryView.down}</strong>
                  </span>
                </div>
                <div className="us-stock-industry-meta-right">
                  <div className="us-stock-industry-sort" role="group" aria-label="行业排序">
                    <span>排序</span>
                    <button
                      type="button"
                      aria-label="按涨幅从高到低"
                      className={cn(!industrySortAsc && 'is-active')}
                      onClick={() => setIndustrySortAsc(false)}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      aria-label="按涨幅从低到高"
                      className={cn(industrySortAsc && 'is-active')}
                      onClick={() => setIndustrySortAsc(true)}
                    >
                      ▼
                    </button>
                  </div>
                  <span className="us-stock-updated-at">更新于 {fmtStamp(industryUpdatedAt)}</span>
                </div>
              </div>
              <div className="glass us-stock-industry-shell">
                <div className="us-stock-industry-dist" aria-hidden="true">
                  <span
                    className="us-stock-industry-dist-seg is-up"
                    style={{
                      width:
                        ((industryView.up / Math.max(1, industryView.up + industryView.down)) * 100).toFixed(2) + '%'
                    }}
                  />
                  <span
                    className="us-stock-industry-dist-seg is-down"
                    style={{
                      width:
                        ((industryView.down / Math.max(1, industryView.up + industryView.down)) * 100).toFixed(2) + '%'
                    }}
                  />
                </div>
                <ul className="us-stock-industry-grid">
                  {industryView.list.map((r) => {
                    const tone = toneOf(r.pct);
                    return (
                      <li key={r.name} className="us-stock-industry-card">
                        <span className="us-stock-industry-name">{r.name}</span>
                        <span className={'us-stock-industry-change is-' + tone}>
                          {Number.isFinite(r.pct) ? fmtPct(r.pct) : '--'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {detailFund ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setDetailFund(null);
          }}
        >
          <DialogContent
            className="sm:max-w-2xl max-h-[88vh] flex flex-col p-0 overflow-hidden"
            onPointerDownOutside={(e) => {
              if (isAnySubModalOpen) e.preventDefault();
            }}
          >
            <DialogHeader className="flex-shrink-0 flex flex-row items-center justify-between gap-2 space-0 px-6 pb-4 pt-6 text-left border-b border-[var(--border)]">
              <DialogTitle className="text-base font-semibold text-[var(--text)]">基金详情</DialogTitle>
            </DialogHeader>
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 scrollbar-y-styled">
              <FundCard
                fundCode={detailFund.code}
                fallbackFund={detailFund.fallbackFund || { code: detailFund.code, name: detailFund.name }}
                layoutMode="drawer"
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
