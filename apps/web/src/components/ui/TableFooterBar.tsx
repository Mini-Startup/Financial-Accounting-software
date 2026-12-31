'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface TableFooterBarProps {
  /** Left side summary text (e.g. "Showing 100 of 5,531 trades") */
  left: React.ReactNode;
  /** Optional right side summary metrics (never stretches table columns!) */
  right?: React.ReactNode;
  /** Optional subtle loading-more pill shown beside `left` during infinite scroll */
  isLoadingMore?: boolean;
  className?: string;
}

/**
 * Dedicated sibling footer bar rendered OUTSIDE <table> below `.fin-table-scroll`.
 * Keeps summary stats (Buy/Sell/Net + Avg, Opening Balance, Lot Total, etc.)
 * perfectly pinned and aligned without stretching any table column.
 */
export function TableFooterBar({
  left,
  right,
  isLoadingMore = false,
  className,
}: TableFooterBarProps) {
  return (
    <div
      className={cn(
        'shrink-0 px-4 py-2 bg-slate-50/95 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 rounded-b-xl',
        className
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0 font-medium text-slate-700">
        <span className="whitespace-nowrap">{left}</span>
        {isLoadingMore && (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 text-[#2652C8] text-[11px] font-semibold">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Loading more…</span>
          </span>
        )}
      </div>
      {right && (
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {right}
        </div>
      )}
    </div>
  );
}
