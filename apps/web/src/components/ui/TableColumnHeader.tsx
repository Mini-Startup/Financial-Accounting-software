'use client';

import React from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import {
  ColumnFilterPopover,
  type ColumnFilterOption,
  type ColumnFilterSection,
} from './ColumnFilterPopover';
import { cn } from '@/utils/cn';

export type TableSortDir = 'asc' | 'desc';

export interface TableColumnHeaderProps {
  /** Visible column title */
  label: string;
  /** Optional sort key; omit to disable sorting on this column */
  sortKey?: string;
  /** Currently active sort key */
  activeSortKey?: string | null;
  /** Current sort direction */
  sortDir?: TableSortDir;
  /** Called when the user clicks the column header to toggle sorting */
  onSort?: (key: string) => void;
  /** Single-list filter configuration (optional) */
  filter?: {
    label?: string;
    options: ColumnFilterOption[];
    selected: string[];
    onChange: (next: string[]) => void;
  };
  /** Compound multi-section filter configuration (optional, takes precedence over `filter`) */
  filterSections?: ColumnFilterSection[];
  /** Horizontal alignment */
  align?: 'left' | 'center' | 'right';
  className?: string;
}

/**
 * Shared column header content enforcing FinTrack's universal table convention:
 *   [Label] [Filter Icon (1st)] [Sort Arrow (2nd)]
 * with a single unified active blue (#2652C8) and hover-only inactive icons.
 */
export function TableColumnHeader({
  label,
  sortKey,
  activeSortKey,
  sortDir = 'asc',
  onSort,
  filter,
  filterSections,
  align = 'left',
  className,
}: TableColumnHeaderProps) {
  const isSortable = Boolean(sortKey && onSort);
  const isSorted = Boolean(isSortable && activeSortKey === sortKey);
  const hasFilterPopover = Boolean(
    (filterSections && filterSections.length > 0) || filter
  );

  const alignClass =
    align === 'right'
      ? 'justify-end'
      : align === 'center'
        ? 'justify-center'
        : 'justify-start';

  const sortIcon = isSortable ? (
    <span className="inline-flex items-center justify-center shrink-0">
      {isSorted ? (
        sortDir === 'asc' ? (
          <ChevronUp className="w-3.5 h-3.5 text-[#2652C8]" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-[#2652C8]" />
        )
      ) : (
        <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
      )}
    </span>
  ) : null;

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap select-none w-full',
        alignClass,
        className
      )}
    >
      <span className="truncate">{label}</span>
      {hasFilterPopover && (
        <ColumnFilterPopover
          label={filter?.label || label}
          options={filter?.options}
          selected={filter?.selected}
          onChange={filter?.onChange}
          sections={filterSections}
          variant="icon"
        />
      )}
      {sortIcon}
    </div>
  );
}
