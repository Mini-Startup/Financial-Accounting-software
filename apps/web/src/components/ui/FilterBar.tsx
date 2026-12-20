'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface ActiveFilterChip {
  key: string;
  label: string;
  value: string;
  onRemove: () => void;
}

export interface FilterBarProps {
  /** Row 1: search input, dropdowns, date pickers, right-aligned actions */
  children: React.ReactNode;
  /** Row 2: active filter chips shown beneath controls when non-empty */
  activeFilters?: ActiveFilterChip[];
  onClearAll?: () => void;
  clearAllLabel?: string;
  className?: string;
  rowClassName?: string;
}

export function FilterBar({
  children,
  activeFilters = [],
  onClearAll,
  clearAllLabel = 'Clear all',
  className,
  rowClassName,
}: FilterBarProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {/* Row 1: Controls */}
      <div className={cn('flex flex-wrap items-center gap-2', rowClassName)}>
        {children}
      </div>

      {/* Row 2: Active Filter Chips */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] font-medium text-[#64748B] mr-0.5">
            Active filters:
          </span>
          {activeFilters.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 h-[24px] pl-2 pr-1 rounded-[6px] bg-[#EAF0FD] border border-[#C8DCFC] text-[12px] text-[#1849A9]"
            >
              <span className="text-[#475569]">{chip.label}:</span>
              <span className="font-medium truncate max-w-[180px]">{chip.value}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove ${chip.label} filter`}
                className="inline-flex items-center justify-center w-4 h-4 rounded-[4px] text-[#1849A9] hover:bg-[#D4E3FC] cursor-pointer transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-[12px] font-medium text-[#475569] hover:text-[#B42318] px-1.5 py-0.5 rounded-[4px] hover:bg-[#FDECEA]/60 cursor-pointer transition-colors"
            >
              {clearAllLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
