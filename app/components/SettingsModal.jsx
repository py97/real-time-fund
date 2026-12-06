'use client';
import { useIsMobile } from '@/app/hooks/useIsMobile';

import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import ConfirmModal from './ConfirmModal';
import { CloseIcon, ResetIcon, SettingsIcon } from './Icons';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

export default function SettingsModal({
  onClose,
  tempSeconds,
  setTempSeconds,
  saveSettings,
  exportLocalData,
  importFileRef,
  handleImportFileChange,
  importMsg,
  containerWidth = 1200,
  setContainerWidth,
  onResetContainerWidth,
  showMarketIndexPc = true,
  showMarketIndexMobile = true,
  showGroupFundSearchPc = true,
  showGroupFundSearchMobile = true,
  dynamicStylePc = true,
  dynamicStyleMobile = true,
  showGroupDropdownPc = false,
  showGroupDropdownMobile = false
}) {
  const isMobile = useIsMobile();
  const [sliderDragging, setSliderDragging] = useState(false);
  const sliderDraggingRef = useRef(false);
  const [resetWidthConfirmOpen, setResetWidthConfirmOpen] = useState(false);
  const [localSeconds, setLocalSeconds] = useState(tempSeconds);
  const [localShowMarketIndexPc, setLocalShowMarketIndexPc] = useState(showMarketIndexPc);
  const [localShowMarketIndexMobile, setLocalShowMarketIndexMobile] = useState(showMarketIndexMobile);
  const [localShowGroupFundSearchPc, setLocalShowGroupFundSearchPc] = useState(showGroupFundSearchPc);
  const [localShowGroupFundSearchMobile, setLocalShowGroupFundSearchMobile] = useState(showGroupFundSearchMobile);
  const [localDynamicStylePc, setLocalDynamicStylePc] = useState(dynamicStylePc);
  const [localDynamicStyleMobile, setLocalDynamicStyleMobile] = useState(dynamicStyleMobile);
  const [localShowGroupDropdownPc, setLocalShowGroupDropdownPc] = useState(showGroupDropdownPc);
  const [localShowGroupDropdownMobile, setLocalShowGroupDropdownMobile] = useState(showGroupDropdownMobile);
  const [localContainerWidth, setLocalContainerWidth] = useState(containerWidth);
  const pageWidthTrackRef = useRef(null);
  const [viewWidth, setViewWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1200);
  const maxWidth = Math.max(viewWidth, 2000);

  useEffect(() => {
    const update = () => setViewWidth(window.innerWidth);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const clampedWidth = Math.min(maxWidth, Math.max(600, Number(localContainerWidth) || 1200));
  const widthRange = Math.max(1, maxWidth - 600);
  const pageWidthPercent = ((clampedWidth - 600) / widthRange) * 100;

  const updateWidthByClientX = (clientX) => {
    if (!pageWidthTrackRef.current || !setContainerWidth) return;
    const rect = pageWidthTrackRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = (clientX - rect.left) / rect.width;
    const clampedRatio = Math.min(1, Math.max(0, ratio));
    const rawWidth = 600 + clampedRatio * Math.max(0, maxWidth - 600);
    const snapped = Math.round(rawWidth / 10) * 10;
    setLocalContainerWidth(snapped);
    setContainerWidth(snapped);
  };

  useEffect(() => {
    if (!sliderDragging) return;
    const onPointerUp = () => {
      sliderDraggingRef.current = false;
      setSliderDragging(false);
    };
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerUp);
    return () => {
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerUp);
    };
  }, [sliderDragging]);

  // 外部的 tempSeconds 变更时，同步到本地显示，但不立即生效
  useEffect(() => {
    setLocalSeconds(tempSeconds);
  }, [tempSeconds]);

  useEffect(() => {
    setLocalShowMarketIndexPc(showMarketIndexPc);
  }, [showMarketIndexPc]);

  useEffect(() => {
    setLocalShowMarketIndexMobile(showMarketIndexMobile);
  }, [showMarketIndexMobile]);

  useEffect(() => {
    setLocalShowGroupFundSearchPc(showGroupFundSearchPc);
  }, [showGroupFundSearchPc]);

  useEffect(() => {
    setLocalShowGroupFundSearchMobile(showGroupFundSearchMobile);
  }, [showGroupFundSearchMobile]);

  useEffect(() => {
    setLocalDynamicStylePc(dynamicStylePc);
  }, [dynamicStylePc]);

  useEffect(() => {
    setLocalDynamicStyleMobile(dynamicStyleMobile);
  }, [dynamicStyleMobile]);

  useEffect(() => {
    setLocalShowGroupDropdownPc(showGroupDropdownPc);
  }, [showGroupDropdownPc]);

  useEffect(() => {
    setLocalShowGroupDropdownMobile(showGroupDropdownMobile);
  }, [showGroupDropdownMobile]);

  useEffect(() => {
    setLocalContainerWidth(containerWidth);
  }, [containerWidth]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose?.();
      }}
    >
      <DialogContent
        overlayClassName={`modal-overlay ${sliderDragging ? 'modal-overlay-translucent' : ''} z-[9999]`}
        className="!p-0 !w-auto !max-w-none !bg-transparent !border-0 !shadow-none z-[10000]"
        showCloseButton={false}
      >
        <div className="glass card modal settings-modal">
          <div className="settings-head">
            <div className="settings-title">
              <SettingsIcon width="18" height="18" />
              <DialogTitle asChild>
                <span>设置</span>
              </DialogTitle>
            </div>
            <button type="button" className="settings-close" aria-label="关闭设置" onClick={onClose}>
              <CloseIcon width="18" height="18" />
            </button>
          </div>

          <div className="settings-body">
            <div className="settings-section">常规设置</div>
            <div className="settings-group">
              <div className="settings-row">
                <span className="settings-label">刷新频率</span>
                <div className="settings-seg" role="group" aria-label="刷新频率">
                  {[30, 60, 120, 300].map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`settings-seg-btn ${localSeconds === s ? 'is-active' : ''}`}
                      onClick={() => setLocalSeconds(s)}
                      aria-pressed={localSeconds === s}
                    >
                      {s}秒
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-row settings-row--sub">
                <span className="settings-label settings-label--muted">自定义(秒)</span>
                <input
                  className="input settings-num"
                  type="number"
                  inputMode="numeric"
                  min="30"
                  step="5"
                  value={localSeconds}
                  onChange={(e) => setLocalSeconds(Number(e.target.value))}
                  aria-label="自定义刷新秒数"
                />
              </div>
              {localSeconds < 30 && <div className="error-text settings-error">最小 30 秒</div>}

              {!isMobile && setContainerWidth && (
                <div className="settings-row settings-row--width">
                  <span className="settings-label settings-label--inline">
                    页面宽度
                    {onResetContainerWidth && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="settings-reset"
                            onClick={() => setResetWidthConfirmOpen(true)}
                            aria-label="重置页面宽度"
                          >
                            <ResetIcon width="13" height="13" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>重置页面宽度</p>
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </span>
                  <div className="settings-width">
                    <div
                      ref={pageWidthTrackRef}
                      className="group relative settings-slider"
                      onPointerDown={(e) => {
                        sliderDraggingRef.current = true;
                        setSliderDragging(true);
                        updateWidthByClientX(e.clientX);
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        if (!sliderDraggingRef.current) return;
                        updateWidthByClientX(e.clientX);
                      }}
                    >
                      <Progress
                        value={pageWidthPercent}
                        indicatorClassName="!bg-none bg-[var(--primary)] dark:bg-[var(--primary)] !transition-none"
                      />
                      <div
                        className="pointer-events-none absolute top-1/2 -translate-y-1/2"
                        style={{ left: `${pageWidthPercent}%`, transform: 'translate(-50%, -50%)' }}
                      >
                        <div className="h-3 w-3 rounded-full bg-primary shadow-md shadow-primary/40" />
                      </div>
                    </div>
                    <span className="settings-width-value">{clampedWidth}px</span>
                  </div>
                </div>
              )}
            </div>

            <div className="settings-section">显示设置</div>
            <div className="settings-group">
              <div className="settings-row settings-row--toggle">
                <span className="settings-label">显示大盘指数</span>
                <Switch
                  checked={isMobile ? localShowMarketIndexMobile : localShowMarketIndexPc}
                  onCheckedChange={(checked) => {
                    const nextValue = Boolean(checked);
                    if (isMobile) setLocalShowMarketIndexMobile(nextValue);
                    else setLocalShowMarketIndexPc(nextValue);
                  }}
                  aria-label="显示大盘指数"
                />
              </div>
              <div className="settings-row settings-row--toggle">
                <span className="settings-label">显示分组内基金搜索</span>
                <Switch
                  checked={isMobile ? localShowGroupFundSearchMobile : localShowGroupFundSearchPc}
                  onCheckedChange={(checked) => {
                    const nextValue = Boolean(checked);
                    if (isMobile) setLocalShowGroupFundSearchMobile(nextValue);
                    else setLocalShowGroupFundSearchPc(nextValue);
                  }}
                  aria-label="显示分组内基金搜索"
                />
              </div>
              <div className="settings-row settings-row--toggle">
                <span className="settings-label">减少动态样式效果</span>
                <Switch
                  checked={isMobile ? !localDynamicStyleMobile : !localDynamicStylePc}
                  onCheckedChange={(checked) => {
                    const nextValue = !checked;
                    if (isMobile) setLocalDynamicStyleMobile(nextValue);
                    else setLocalDynamicStylePc(nextValue);
                  }}
                  aria-label="减少动态样式效果"
                />
              </div>
              <div className="settings-row settings-row--toggle">
                <span className="settings-label">下拉形式展示分组</span>
                <Switch
                  checked={isMobile ? localShowGroupDropdownMobile : localShowGroupDropdownPc}
                  onCheckedChange={(checked) => {
                    const nextValue = Boolean(checked);
                    if (isMobile) setLocalShowGroupDropdownMobile(nextValue);
                    else setLocalShowGroupDropdownPc(nextValue);
                  }}
                  aria-label="下拉形式展示分组"
                />
              </div>
            </div>

            <div className="settings-section settings-section--data">数据与安全</div>
            <div className="settings-group settings-group--data">
              <button type="button" className="settings-row settings-row--link" onClick={exportLocalData}>
                <span className="settings-label">导出配置</span>
                <span className="settings-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
              <button
                type="button"
                className="settings-row settings-row--link"
                onClick={() => importFileRef.current?.click?.()}
              >
                <span className="settings-label">导入配置</span>
                <span className="settings-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </div>
          </div>

          <div className="settings-foot">
            <div className="settings-foot-extra">
              <button type="button" className="settings-link" onClick={exportLocalData}>
                导出配置
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" className="settings-link" onClick={() => importFileRef.current?.click?.()}>
                导入配置
              </button>
              <input
                ref={importFileRef}
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={handleImportFileChange}
              />
              {importMsg && <span className="settings-import-msg">{importMsg}</span>}
            </div>
            <button
              className="button settings-save"
              onClick={(e) =>
                saveSettings(
                  e,
                  localSeconds,
                  isMobile ? localShowMarketIndexMobile : localShowMarketIndexPc,
                  isMobile ? localShowGroupFundSearchMobile : localShowGroupFundSearchPc,
                  isMobile,
                  isMobile ? localDynamicStyleMobile : localDynamicStylePc,
                  localContainerWidth,
                  isMobile ? localShowGroupDropdownMobile : localShowGroupDropdownPc
                )
              }
              disabled={localSeconds < 30}
            >
              保存并关闭
            </button>
          </div>
        </div>
        {resetWidthConfirmOpen && onResetContainerWidth && (
          <ConfirmModal
            title="重置页面宽度"
            message="是否重置页面宽度为默认值 1200px？"
            icon={<ResetIcon width="20" height="20" className="shrink-0 text-[var(--primary)]" />}
            confirmVariant="primary"
            onConfirm={() => {
              onResetContainerWidth();
              setLocalContainerWidth(1200);
              setResetWidthConfirmOpen(false);
            }}
            onCancel={() => setResetWidthConfirmOpen(false)}
            confirmText="重置"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
