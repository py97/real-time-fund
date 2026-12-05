'use client';

import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '../hooks/useIsMobile';
import { cn } from '@/lib/utils';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

/** 滚动到选中项（滚轮） */
function useScrollToActive(open, value, ref) {
  useEffect(() => {
    if (!open || !ref.current) return;
    const idx = Math.max(0, HOURS.indexOf(String(value || '00').split(':')[0]));
    const row = 44;
    ref.current.scrollTop = Math.max(0, idx * row - (220 - row) / 2);
  }, [open, value, ref]);
}

/**
 * 北京时间选择器：PC 为两列下拉，手机为底部滚轮抽屉。
 * value 形如 '09:30'。
 */
export default function TimePicker({ value, onChange, label = '选择时间' }) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [hour, minute] = String(value || '00:00').split(':');
  const [draftHour, setDraftHour] = useState(hour || '00');
  const [draftMinute, setDraftMinute] = useState(minute || '00');
  const hourRef = useRef(null);
  const minuteRef = useRef(null);

  useScrollToActive(open, `${draftHour}:${draftMinute}`, hourRef);
  useEffect(() => {
    if (!open) return;
    setDraftHour(hour || '00');
    setDraftMinute(minute || '00');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const commit = () => {
    onChange(`${draftHour}:${draftMinute}`);
    setOpen(false);
  };

  const trigger = (
    <button type="button" className="tp-trigger" aria-label={label} onClick={() => setOpen(true)}>
      <span>{`${hour}:${minute}`}</span>
      <Clock size={14} aria-hidden="true" />
    </button>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent className="tp-drawer" defaultHeight="46vh" maxHeight="70vh">
            <DrawerTitle className="sr-only">{label}</DrawerTitle>
            <div className="tp-drawer-head">
              <button type="button" className="tp-drawer-action" onClick={() => setOpen(false)}>
                取消
              </button>
              <strong>{`${draftHour}:${draftMinute}`}</strong>
              <button type="button" className="tp-drawer-action tp-drawer-action--ok" onClick={commit}>
                确定
              </button>
            </div>
            <div className="tp-wheel-heads" aria-hidden="true">
              <span>时</span>
              <span />
              <span>分</span>
            </div>
            <div className="tp-wheels">
              <div className="tp-wheel" ref={hourRef}>
                <div className="tp-wheel-list">
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      className={cn('tp-wheel-option', h === draftHour && 'is-active')}
                      onClick={() => setDraftHour(h)}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ textAlign: 'center', alignSelf: 'center', color: 'var(--muted-foreground)' }}>:</div>
              <div className="tp-wheel" ref={minuteRef}>
                <div className="tp-wheel-list">
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={cn('tp-wheel-option', m === draftMinute && 'is-active')}
                      onClick={() => setDraftMinute(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="fa-hint" style={{ textAlign: 'center', padding: '8px 0 12px' }}>
              北京时间
            </p>
          </DrawerContent>
        </Drawer>
      </>
    );
  }

  return (
    <div style={{ position: 'relative' }}>
      {trigger}
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 55 }} aria-hidden="true" onClick={() => setOpen(false)} />
          <div className="tp-popover" role="dialog" aria-label={label}>
            <div className="tp-popover-head">
              <span>{label}</span>
              <strong>{`${draftHour}:${draftMinute}`}</strong>
            </div>
            <div className="tp-columns">
              <div className="tp-column">
                <div className="tp-column-head">时</div>
                {HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    className={cn('tp-option', h === draftHour && 'is-active')}
                    onClick={() => setDraftHour(h)}
                  >
                    {h}
                  </button>
                ))}
              </div>
              <div className="tp-column">
                <div className="tp-column-head">分</div>
                {MINUTES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={cn('tp-option', m === draftMinute && 'is-active')}
                    onClick={() => setDraftMinute(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="tp-popover-foot">
              <span>北京时间</span>
              <button type="button" className="tp-confirm" onClick={commit}>
                确定
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
