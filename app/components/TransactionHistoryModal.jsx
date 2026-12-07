'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { CloseIcon } from './Icons';
import ConfirmModal from './ConfirmModal';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { formatMoney } from '@/lib/utils';

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'buy', label: '加仓' },
  { key: 'sell', label: '减仓' },
  { key: 'dca', label: '定投' },
  { key: 'done', label: '已成交' },
  { key: 'pending', label: '待处理' }
];

const TYPE_LABEL = { buy: '加仓', sell: '减仓' };

function sortValue(item, key, currentNav) {
  if (key === 'amount') return Number(item.amount) || 0;
  if (key === 'change') {
    const price = Number(item.price);
    return price > 0 && currentNav > 0 ? (currentNav - price) / price : null;
  }
  return item.timestamp || (item.date ? new Date(item.date).getTime() : 0);
}

export default function TransactionHistoryModal({
  fund,
  transactions = [],
  pendingTransactions = [],
  nestedModalOpen = false,
  onClose,
  onDeleteTransaction,
  onDeletePending,
  onAddHistory,
  onMergeAllGroups,
  canMergeAllGroups = false
}) {
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { type: 'pending' | 'history', item }
  const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' });
  const ignoreDialogCloseUntilRef = useRef(0);
  const prevNestedModalOpenRef = useRef(false);

  const effectiveNestedModalOpen = nestedModalOpen || !!deleteConfirm || mergeConfirmOpen;
  const currentNav = Number(fund?.gsz) || Number(fund?.dwjz) || 0;

  useEffect(() => {
    if (effectiveNestedModalOpen) {
      ignoreDialogCloseUntilRef.current = Date.now() + 1200;
    } else if (prevNestedModalOpenRef.current) {
      ignoreDialogCloseUntilRef.current = Date.now() + 1200;
    }
    prevNestedModalOpenRef.current = effectiveNestedModalOpen;
  }, [effectiveNestedModalOpen]);

  const allItems = useMemo(
    () => [
      ...pendingTransactions.map((item) => ({ ...item, status: 'pending' })),
      ...transactions.map((item) => ({ ...item, status: 'done' }))
    ],
    [transactions, pendingTransactions]
  );

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (filter === 'done' || filter === 'pending') return item.status === filter;
      if (filter === 'dca') return item.isDca;
      if (filter === 'buy' || filter === 'sell') return item.type === filter;
      return true;
    });
  }, [allItems, filter]);

  const sortedItems = useMemo(() => {
    const list = [...filteredItems];
    list.sort((a, b) => {
      const av = sortValue(a, sort.key, currentNav);
      const bv = sortValue(b, sort.key, currentNav);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return sort.dir === 'asc' ? av - bv : bv - av;
    });
    return list;
  }, [filteredItems, sort, currentNav]);

  const toggleSort = (key) => {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }));
  };

  const renderSortIcon = (key) => {
    if (sort.key !== key) return <span className="tx2-sort-idle">↕</span>;
    return sort.dir === 'asc' ? (
      <ChevronUp width={12} height={12} strokeWidth={2.2} />
    ) : (
      <ChevronDown width={12} height={12} strokeWidth={2.2} />
    );
  };

  const handleDeleteClick = (item, type) => {
    setDeleteConfirm({ type, item });
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirm) return;
    const { type, item } = deleteConfirm;
    if (type === 'pending') {
      onDeletePending(item.id);
    } else {
      onDeleteTransaction(item.id);
    }
    setDeleteConfirm(null);
  };

  const handleCloseClick = (event) => {
    event.stopPropagation();
    onClose?.();
  };

  const handleOpenChange = (open) => {
    if (!open && (effectiveNestedModalOpen || Date.now() < ignoreDialogCloseUntilRef.current)) return;
    if (!open) {
      onClose?.();
    }
  };

  const emptyText = filter === 'pending' ? '暂无待处理交易' : '暂无交易记录';

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="glass card modal tx2-modal"
        overlayClassName="modal-overlay"
        overlayStyle={{ zIndex: 998 }}
        onPointerDownOutside={(event) => {
          if (effectiveNestedModalOpen || Date.now() < ignoreDialogCloseUntilRef.current) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (effectiveNestedModalOpen || Date.now() < ignoreDialogCloseUntilRef.current) event.preventDefault();
        }}
        style={{
          maxWidth: '800px',
          width: '92vw',
          maxHeight: '82vh',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 999,
          padding: 0,
          overflow: 'hidden'
        }}
      >
        <DialogTitle className="sr-only">交易记录</DialogTitle>

        <div className="tx2-head">
          <div className="tx2-head-left">
            <span className="tx2-head-icon">
              <ReceiptText width={20} height={20} strokeWidth={1.8} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="tx2-title">交易记录</div>
              <div className="tx2-sub">
                {fund?.name}
                {fund?.code ? ` · ${fund.code}` : ''}
              </div>
            </div>
          </div>
          <div className="tx2-head-actions">
            {canMergeAllGroups && (
              <button type="button" className="button secondary tx2-merge" onClick={() => setMergeConfirmOpen(true)}>
                从全部分组合并
              </button>
            )}
            <button type="button" className="button tx2-add" onClick={onAddHistory}>
              <Plus width={15} height={15} strokeWidth={2.4} />
              <span>添加记录</span>
            </button>
            <button type="button" className="icon-button tx2-close" onClick={handleCloseClick} aria-label="关闭">
              <CloseIcon width="20" height="20" />
            </button>
          </div>
        </div>

        <div className="tx2-filters scrollbar-none">
          <div className="tx2-filter-group">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`tx2-filter ${filter === item.key ? 'active' : ''}`}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="tx2-table-scroll">
          <table className="tx2-table">
            <colgroup>
              <col style={{ width: '21%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '21%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '17%' }} />
              <col style={{ width: '13%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>
                  <button type="button" className="tx2-th-btn" onClick={() => toggleSort('date')}>
                    交易日期 {renderSortIcon('date')}
                  </button>
                </th>
                <th>类型</th>
                <th>
                  <button type="button" className="tx2-th-btn" onClick={() => toggleSort('amount')}>
                    金额 / 份额 {renderSortIcon('amount')}
                  </button>
                </th>
                <th>成交净值</th>
                <th>
                  <button type="button" className="tx2-th-btn" onClick={() => toggleSort('change')}>
                    交易后净值涨跌 {renderSortIcon('change')}
                  </button>
                </th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {sortedItems.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="tx2-empty">
                      <div className="tx2-empty-title">{emptyText}</div>
                      <div className="tx2-empty-desc">记录会在这里按交易日期排列</div>
                    </div>
                  </td>
                </tr>
              ) : (
                sortedItems.map((item) => {
                  const isDca = item.isDca;
                  const type = isDca ? 'dca' : item.type;
                  const typeLabel = isDca ? '定投' : TYPE_LABEL[item.type] || item.type;
                  const price = Number(item.price);
                  const change = price > 0 && currentNav > 0 ? ((currentNav - price) / price) * 100 : null;
                  return (
                    <tr key={item.id} className={item.status === 'pending' ? 'tx2-row-pending' : undefined}>
                      <td className="tx2-date">{item.date}</td>
                      <td>
                        <div className="tx2-type-wrap">
                          <span className={`tx2-type tx2-type-${type}`}>{typeLabel}</span>
                          {item.status === 'pending' && <span className="tx2-status-pending">待处理</span>}
                        </div>
                      </td>
                      <td>
                        <div className="tx2-money">{formatMoney(item.amount)}</div>
                        {item.share ? <div className="tx2-share">{Number(item.share).toFixed(2)} 份</div> : null}
                      </td>
                      <td className="tx2-nav">{price > 0 ? price.toFixed(4) : '—'}</td>
                      <td>
                        {change == null ? (
                          <span className="tx2-change-empty">—</span>
                        ) : (
                          <span className={`tx2-change ${change >= 0 ? 'up' : 'down'}`}>
                            {change >= 0 ? '+' : ''}
                            {change.toFixed(2)}%
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="tx2-delete"
                          aria-label={item.status === 'pending' ? '撤销交易' : '删除记录'}
                          onClick={() => handleDeleteClick(item, item.status === 'pending' ? 'pending' : 'history')}
                        >
                          <Trash2 width={15} height={15} strokeWidth={1.8} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="tx2-foot">
          <span>
            显示 {sortedItems.length} / {allItems.length} 条记录
          </span>
          <span>净值变化未计分红和手续费</span>
        </div>

        <AnimatePresence>
          {deleteConfirm && (
            <ConfirmModal
              key="delete-confirm"
              title={deleteConfirm.type === 'pending' ? '撤销交易' : '删除记录'}
              message={
                deleteConfirm.type === 'pending'
                  ? '确定要撤销这笔待处理交易吗？'
                  : '确定要删除这条交易记录吗？\n注意：删除记录不会恢复已变更的持仓数据。'
              }
              onConfirm={handleConfirmDelete}
              onCancel={() => setDeleteConfirm(null)}
              confirmText="确认删除"
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {mergeConfirmOpen && (
            <ConfirmModal
              key="merge-all-groups-confirm"
              title="从全部分组合并"
              message={
                '是否确认从全部分组复制合并该基金交易记录至当前分组？\n将同时复制「待处理队列」与「历史记录」，原分组数据不受影响。'
              }
              onConfirm={() => {
                onMergeAllGroups?.();
                setMergeConfirmOpen(false);
              }}
              onCancel={() => setMergeConfirmOpen(false)}
              confirmText="确定"
            />
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
