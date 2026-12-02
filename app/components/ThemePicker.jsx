'use client';

import { memo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { THEMES } from '../lib/themes';

function PaletteIcon(props) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.555C21.965 6.012 17.461 2 12 2z" />
    </svg>
  );
}

/** 主题选择器：6 套主题，带色卡预览 */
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
      <PopoverContent align="end" className="w-[268px] p-2">
        <div className="mb-2 px-2 pt-1 text-xs font-medium" style={{ color: 'var(--muted)' }}>
          选择主题
        </div>
        <div className="grid grid-cols-2 gap-1">
          {THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange(t.id)}
                title={t.desc}
                className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors"
                style={{
                  background: active ? 'var(--table-row-hover-bg)' : 'transparent',
                  color: active ? 'var(--text)' : 'var(--muted)',
                  border: active ? '1px solid var(--primary)' : '1px solid transparent',
                }}
              >
                <span className="flex shrink-0 gap-[2px]">
                  <span className="block h-4 w-[7px] rounded-sm" style={{ background: t.swatch[0], border: '1px solid var(--border)' }} />
                  <span className="block h-4 w-[7px] rounded-sm" style={{ background: t.swatch[1] }} />
                </span>
                <span className="truncate font-medium">{t.label}</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default memo(ThemePicker);
