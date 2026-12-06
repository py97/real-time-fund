'use client';

import { memo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { THEMES } from '../lib/themes';

function PaletteIcon(props) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

/** 主题选择器：竖排列出全部主题，带色卡与说明 */
function ThemePicker({ theme, onChange }) {
  const current = THEMES.find((t) => t.id === theme) || THEMES[0];

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button className="icon-button" aria-label={`主题：${current.label}`}>
              <PaletteIcon />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>
          <p>主题</p>
        </TooltipContent>
      </Tooltip>

      <PopoverContent align="end" sideOffset={8} style={{ width: 260, padding: 8 }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--muted)',
            padding: '4px 8px 8px',
            letterSpacing: '.02em'
          }}
        >
          选择主题
        </div>

        {/* 竖排：每套主题一行，用内联样式避免被全局 button 规则覆盖 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange(t.id)}
                aria-pressed={active}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  width: '100%',
                  padding: '8px 10px',
                  textAlign: 'left',
                  background: active ? 'var(--table-row-hover-bg)' : 'transparent',
                  border: active ? '1px solid var(--primary)' : '1px solid transparent',
                  borderRadius: 8,
                  cursor: 'pointer',
                  color: active ? 'var(--text)' : 'var(--muted)',
                  font: 'inherit'
                }}
              >
                {/* 双色块预览 */}
                <span style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                  <span
                    style={{
                      display: 'block',
                      width: 12,
                      height: 20,
                      borderRadius: 3,
                      background: t.swatch[0],
                      border: '1px solid var(--border)'
                    }}
                  />
                  <span style={{ display: 'block', width: 12, height: 20, borderRadius: 3, background: t.swatch[1] }} />
                </span>

                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      lineHeight: 1.3,
                      color: active ? 'var(--text)' : 'inherit'
                    }}
                  >
                    {t.label}
                  </span>
                  <span style={{ fontSize: 11, lineHeight: 1.35, opacity: 0.72 }}>{t.desc}</span>
                </span>

                <span style={{ flexShrink: 0, width: 16, color: 'var(--primary)', opacity: active ? 1 : 0 }}>
                  <CheckIcon />
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default memo(ThemePicker);
