'use client';

import * as React from 'react';
import { cn } from '@/utils/cn';

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  count?: number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  'aria-label'?: string;
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  size = 'md',
  fullWidth = false,
  'aria-label': ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    for (let step = 1; step <= options.length; step++) {
      const nextIdx = (idx + dir * step + options.length) % options.length;
      if (!options[nextIdx].disabled) {
        onChange(options[nextIdx].value);
        break;
      }
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center p-0.5 rounded-[8px] bg-[#F1F5F9] border border-[#E2E8F0] gap-0.5',
        fullWidth && 'w-full',
        className
      )}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={opt.disabled}
            onClick={() => !opt.disabled && onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[6px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer select-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30',
              'disabled:opacity-45 disabled:cursor-not-allowed',
              size === 'sm' ? 'h-[24px] px-2.5 text-[12px]' : 'h-[30px] px-3 text-[13px]',
              fullWidth && 'flex-1',
              active
                ? 'bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                : 'text-[#475569] hover:text-[#0F172A]'
            )}
          >
            {opt.icon && <span className="shrink-0 inline-flex">{opt.icon}</span>}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={cn(
                  'inline-flex items-center justify-center min-w-[18px] h-[16px] px-1 rounded-[4px] text-[10px] font-semibold tabular-nums',
                  active ? 'bg-[#EAF0FD] text-[#2358D5]' : 'bg-[#E2E8F0] text-[#475569]'
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
