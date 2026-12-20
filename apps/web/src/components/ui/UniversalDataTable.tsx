'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Download,
  Trash2,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatQty, formatRate } from '@/utils/formatters';
import { parseSortableNumber } from '@/utils/tableFilter';
import { CustomCheckbox } from './CustomCheckbox';
import { CustomSelect } from './CustomSelect';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import type { TableDensity } from './TableToolbar';

export interface ColumnDef<T> {
  key: string;
  header: string;
  accessor?: (row: T) => any;
  sortable?: boolean;
  className?: string;
  headerClassName?: string;
  width?: string | number;
  render?: (row: T, index: number) => React.ReactNode;
  sum?: boolean;
  sumFormatter?: (total: number) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  isNumeric?: boolean;
  isCode?: boolean;
}

export interface UniversalDataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (row: T, index: number) => string;
  selectable?: boolean;
  selectedKeys?: Set<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  showTotalRow?: boolean;
  totalLabel?: string;
  /** Calculate totals across all filtered rows (default true) instead of current page */
  totalAllRows?: boolean;
  pageSize?: number;
  showPagination?: boolean;
  className?: string;
  /** Bounded scroll height so thead and tfoot stick properly */
  maxHeight?: string;
  density?: TableDensity;
  emptyMessage?: string;
  emptyState?: React.ReactNode;
  stickyHeader?: boolean;
  isLoading?: boolean;
  isRefetching?: boolean;
  rowActions?: (row: T) => ActionMenuItem[];
  onBulkExport?: (rows: T[]) => void;
  onBulkDelete?: (rows: T[]) => void;
  onRowDoubleClick?: (row: T) => void;
  onRowClick?: (row: T) => void;
  onRowEdit?: (row: T) => void;
}

const DENSITY_CELL_PADDING: Record<TableDensity, string> = {
  compact: 'py-1 px-3',
  default: 'py-2 px-3.5',
  comfortable: 'py-3 px-3.5',
};

const DENSITY_ROW_MIN_H: Record<TableDensity, string> = {
  compact: 'h-[32px]',
  default: 'h-[40px]',
  comfortable: 'h-[48px]',
};

export function UniversalDataTable<T>({
  data,
  columns,
  keyExtractor,
  selectable = false,
  selectedKeys = new Set(),
  onSelectionChange,
  showTotalRow = true,
  totalLabel = 'Total',
  totalAllRows = true,
  pageSize = 50,
  showPagination = true,
  className,
  maxHeight = 'calc(100vh - 260px)',
  density = 'default',
  emptyMessage = 'No records found matching criteria',
  emptyState,
  stickyHeader = true,
  isLoading = false,
  isRefetching = false,
  rowActions,
  onBulkExport,
  onBulkDelete,
  onRowDoubleClick,
  onRowClick,
  onRowEdit,
}: UniversalDataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [currentPageSize, setCurrentPageSize] = useState(pageSize);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [contextMenu, setContextMenu] = useState<{
    row: T;
    x: number;
    y: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([]);

  // Close context menu on outside click / Esc / scroll
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  // Sorting (algebraic numeric parser + date + natural string)
  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return data;

    return [...data].sort((a, b) => {
      const aVal = col.accessor ? col.accessor(a) : (a as any)[sortKey];
      const bVal = col.accessor ? col.accessor(b) : (b as any)[sortKey];

      if (aVal === bVal) return 0;
      if (aVal == null || aVal === '') return sortDir === 'asc' ? 1 : -1;
      if (bVal == null || bVal === '') return sortDir === 'asc' ? -1 : 1;

      const numA = parseSortableNumber(aVal);
      const numB = parseSortableNumber(bVal);
      if (numA !== null && numB !== null) {
        return sortDir === 'asc' ? numA - numB : numB - numA;
      }

      const aStr = String(aVal);
      const bStr = String(bVal);
      const cmp = aStr.localeCompare(bStr, undefined, { sensitivity: 'base', numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [data, sortKey, sortDir, columns]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedData.length / currentPageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = useMemo(() => {
    if (!showPagination) return sortedData;
    const start = (safePage - 1) * currentPageSize;
    return sortedData.slice(start, start + currentPageSize);
  }, [sortedData, safePage, currentPageSize, showPagination]);

  const visibleData = showPagination ? paginatedData : sortedData;
  const totalSource = totalAllRows ? sortedData : visibleData;

  const totals = useMemo(() => {
    const res: Record<string, number> = {};
    columns.forEach((col) => {
      if (col.sum) {
        let sum = 0;
        totalSource.forEach((row) => {
          const val = col.accessor ? col.accessor(row) : (row as any)[col.key];
          const num = parseSortableNumber(val);
          if (num !== null) sum += num;
        });
        res[col.key] = sum;
      }
    });
    return res;
  }, [columns, totalSource]);

  const hasSummableColumn = columns.some((c) => c.sum);

  const visibleKeys = useMemo(
    () => visibleData.map((row, idx) => keyExtractor(row, idx)),
    [visibleData, keyExtractor]
  );

  const selectedVisibleCount = visibleKeys.filter((k) => selectedKeys.has(k)).length;
  const isAllVisibleSelected = visibleKeys.length > 0 && selectedVisibleCount === visibleKeys.length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && !isAllVisibleSelected;

  const handleToggleAll = (checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedKeys);
    if (checked) visibleKeys.forEach((k) => next.add(k));
    else visibleKeys.forEach((k) => next.delete(k));
    onSelectionChange(next);
  };

  const handleToggleRow = useCallback(
    (key: string, checked?: boolean) => {
      if (!onSelectionChange) return;
      const next = new Set(selectedKeys);
      const shouldSelect = checked !== undefined ? checked : !next.has(key);
      if (shouldSelect) next.add(key);
      else next.delete(key);
      onSelectionChange(next);
    },
    [onSelectionChange, selectedKeys]
  );

  const handleSort = (key: string) => {
    if (sortKey === key) {
      if (sortDir === 'asc') setSortDir('desc');
      else {
        setSortKey(null);
        setSortDir('asc');
      }
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleTableKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return;
    if (visibleData.length === 0) return;

    if (e.key === 'j' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(visibleData.length - 1, focusedIndex < 0 ? 0 : focusedIndex + 1);
      setFocusedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'k' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(0, focusedIndex < 0 ? 0 : focusedIndex - 1);
      setFocusedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === ' ' && focusedIndex >= 0 && selectable) {
      e.preventDefault();
      const key = keyExtractor(visibleData[focusedIndex], focusedIndex);
      handleToggleRow(key);
    } else if (e.key === 'Enter' && focusedIndex >= 0) {
      e.preventDefault();
      onRowClick?.(visibleData[focusedIndex]);
    } else if (e.key === 'F2' && focusedIndex >= 0) {
      e.preventDefault();
      onRowEdit?.(visibleData[focusedIndex]);
    } else if (e.key === 'F10' && e.shiftKey && focusedIndex >= 0 && rowActions) {
      e.preventDefault();
      const rect = rowRefs.current[focusedIndex]?.getBoundingClientRect();
      if (rect) {
        setContextMenu({
          row: visibleData[focusedIndex],
          x: Math.min(window.innerWidth - 210, rect.left + 120),
          y: Math.min(window.innerHeight - 200, rect.bottom),
        });
      }
    }
  };

  const selectedRows = useMemo(
    () => sortedData.filter((row, idx) => selectedKeys.has(keyExtractor(row, idx))),
    [sortedData, selectedKeys, keyExtractor]
  );

  const colCount = columns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleTableKeyDown}
      className={cn(
        'relative flex flex-col bg-white border border-[#E2E8F0] rounded-[12px] overflow-clip outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/20',
        className
      )}
    >
      {/* Top progress bar during refetch */}
      {(isRefetching || isLoading) && (
        <div className="absolute top-0 left-0 right-0 h-[2px] z-30 overflow-hidden bg-[#EAF0FD]">
          <div className="h-full w-1/3 bg-[#2358D5] animate-[pulse_1.2s_ease-in-out_infinite]" />
        </div>
      )}

      {/* Bulk-action bar */}
      {selectable && selectedKeys.size > 0 && (onBulkExport || onBulkDelete) && (
        <div className="flex items-center justify-between gap-2 px-4 py-2 bg-[#EAF0FD] border-b border-[#C8DCFC] text-[12.5px]">
          <span className="font-semibold text-[#1849A9] tabular-nums">
            {selectedKeys.size} selected
          </span>
          <div className="flex items-center gap-2">
            {onBulkExport && (
              <button
                type="button"
                onClick={() => onBulkExport(selectedRows)}
                className="h-[28px] px-2.5 inline-flex items-center gap-1.5 rounded-[6px] bg-white border border-[#C8DCFC] text-[#1849A9] text-[12px] font-medium hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            )}
            {onBulkDelete && (
              <button
                type="button"
                onClick={() => onBulkDelete(selectedRows)}
                className="h-[28px] px-2.5 inline-flex items-center gap-1.5 rounded-[6px] bg-[#FDECEA] border border-[#F5C2BE] text-[#B42318] text-[12px] font-medium hover:bg-[#FADBD8] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectionChange?.(new Set())}
              className="h-[28px] px-2.5 rounded-[6px] text-[#475569] hover:text-[#0F172A] hover:bg-white/70 text-[12px] font-medium cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Bounded Scroll Container for TRUE sticky thead & tfoot */}
      <div
        className={cn(
          'overflow-auto relative transition-opacity duration-150',
          (isRefetching || isLoading) && 'opacity-60 pointer-events-none'
        )}
        style={{ maxHeight }}
      >
        <table className="w-full text-left border-collapse text-[13px]">
          <thead
            className={cn(
              'bg-[#F8FAFC] text-[#475569] border-b border-[#CBD5E1] select-none',
              stickyHeader && 'sticky top-0 z-10'
            )}
          >
            <tr>
              {selectable && (
                <th className="w-10 px-3 h-[36px] text-center border-b border-[#CBD5E1]">
                  <CustomCheckbox
                    checked={isAllVisibleSelected}
                    indeterminate={isSomeVisibleSelected}
                    onChange={handleToggleAll}
                    aria-label="Select all visible rows"
                  />
                </th>
              )}
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const canSort = col.sortable !== false;

                return (
                  <th
                    key={col.key}
                    style={col.width ? { width: col.width } : undefined}
                    onClick={() => canSort && handleSort(col.key)}
                    className={cn(
                      'group px-3.5 h-[36px] font-semibold uppercase tracking-[0.04em] text-[11px] whitespace-nowrap border-b border-[#CBD5E1]',
                      col.align === 'right' || col.isNumeric ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                      canSort && 'cursor-pointer hover:text-[#0F172A] transition-colors',
                      col.headerClassName
                    )}
                  >
                    <div
                      className={cn(
                        'inline-flex items-center gap-1',
                        (col.align === 'right' || col.isNumeric) && 'justify-end w-full',
                        col.align === 'center' && 'justify-center w-full'
                      )}
                    >
                      <span>{col.header}</span>
                      {canSort && (
                        <span
                          className={cn(
                            'shrink-0 transition-opacity duration-100',
                            isSorted ? 'opacity-100 text-[#2358D5]' : 'opacity-0 group-hover:opacity-60 text-[#64748B]'
                          )}
                        >
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )
                          ) : (
                            <ChevronsUpDown className="w-3 h-3" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
              {rowActions && (
                <th className="w-10 px-2 h-[36px] text-right border-b border-[#CBD5E1]">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E2E8F0]">
            {visibleData.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="py-12 text-center text-[#64748B]">
                  {emptyState || (
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Inbox className="w-7 h-7 text-[#94A3B8] stroke-[1.5]" />
                      <p className="text-[13px] font-medium">{emptyMessage}</p>
                    </div>
                  )}
                </td>
              </tr>
            ) : (
              visibleData.map((row, idx) => {
                const key = keyExtractor(row, idx);
                const isSelected = selectedKeys.has(key);
                const isFocused = focusedIndex === idx;
                const actions = rowActions ? rowActions(row) : [];

                return (
                  <tr
                    key={key}
                    ref={(el) => {
                      rowRefs.current[idx] = el;
                    }}
                    onClick={() => {
                      setFocusedIndex(idx);
                      onRowClick?.(row);
                    }}
                    onDoubleClick={() => onRowDoubleClick?.(row)}
                    onContextMenu={(e) => {
                      if (!rowActions || actions.length === 0) return;
                      e.preventDefault();
                      setFocusedIndex(idx);
                      setContextMenu({
                        row,
                        x: Math.min(window.innerWidth - 210, e.clientX),
                        y: Math.min(window.innerHeight - 200, e.clientY),
                      });
                    }}
                    style={
                      isSelected
                        ? { boxShadow: 'inset 2px 0 0 #2358D5' }
                        : undefined
                    }
                    className={cn(
                      'transition-colors duration-100',
                      DENSITY_ROW_MIN_H[density],
                      isSelected
                        ? 'bg-[#EAF0FD]/55 hover:bg-[#EAF0FD]/80'
                        : 'hover:bg-[#F8FAFC]',
                      isFocused && !isSelected && 'bg-[#F8FAFC] ring-1 ring-inset ring-[#2358D5]/30',
                      (onRowClick || onRowDoubleClick) && 'cursor-pointer'
                    )}
                  >
                    {selectable && (
                      <td
                        className={cn('px-3 text-center', DENSITY_CELL_PADDING[density])}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <CustomCheckbox
                          checked={isSelected}
                          onChange={(chk) => handleToggleRow(key, chk)}
                          aria-label={`Select row ${idx + 1}`}
                        />
                      </td>
                    )}
                    {columns.map((col) => {
                      const val = col.accessor ? col.accessor(row) : (row as any)[col.key];
                      const rendered = col.render ? col.render(row, idx) : val;
                      const numeric = col.isNumeric || typeof val === 'number';

                      return (
                        <td
                          key={col.key}
                          className={cn(
                            'text-[#0F172A] tabular-nums',
                            DENSITY_CELL_PADDING[density],
                            col.align === 'right' || numeric
                              ? 'text-right'
                              : col.align === 'center'
                                ? 'text-center'
                                : 'text-left',
                            col.isCode && 'font-mono text-[12px]',
                            col.className
                          )}
                        >
                          {rendered != null && rendered !== '' ? rendered : '—'}
                        </td>
                      );
                    })}
                    {rowActions && (
                      <td
                        className="px-2 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ActionMenu items={actions} align="right" menuWidth={184} />
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>

          {/* Sticky Summary Row */}
          {showTotalRow && hasSummableColumn && visibleData.length > 0 && (
            <tfoot className="bg-[#F8FAFC] font-semibold border-t border-[#CBD5E1] text-[12.5px] text-[#0F172A] sticky bottom-0 z-10">
              <tr>
                {selectable && <td className="px-3 py-2 border-t border-[#CBD5E1]" />}
                {columns.map((col, idx) => {
                  if (col.sum) {
                    const totalVal = totals[col.key] || 0;
                    const content = col.sumFormatter
                      ? col.sumFormatter(totalVal)
                      : Number.isInteger(totalVal)
                        ? formatQty(totalVal)
                        : formatRate(totalVal);
                    return (
                      <td
                        key={col.key}
                        className={cn(
                          'px-3.5 py-2 tabular-nums font-semibold text-[#0F172A] border-t border-[#CBD5E1]',
                          col.align === 'right' || col.isNumeric
                            ? 'text-right'
                            : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                        )}
                      >
                        {content}
                      </td>
                    );
                  }
                  if (idx === 0) {
                    return (
                      <td
                        key={col.key}
                        className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569] border-t border-[#CBD5E1]"
                      >
                        {totalLabel}
                      </td>
                    );
                  }
                  return <td key={col.key} className="px-3.5 py-2 border-t border-[#CBD5E1]" />;
                })}
                {rowActions && <td className="px-2 py-2 border-t border-[#CBD5E1]" />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination Footer */}
      {showPagination && sortedData.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-t border-[#E2E8F0] bg-white text-[12px] text-[#475569] tabular-nums select-none">
          <div className="flex items-center gap-2">
            <span>Rows</span>
            <CustomSelect<number>
              value={currentPageSize}
              options={[25, 50, 100, 250]}
              onChange={(val) => {
                setCurrentPageSize(Number(val));
                setCurrentPage(1);
              }}
              size="xs"
              menuWidth={76}
            />
            <span className="text-[#CBD5E1]">|</span>
            <span>
              <strong className="text-[#0F172A] font-semibold">
                {Math.min((safePage - 1) * currentPageSize + 1, sortedData.length)}
              </strong>
              –
              <strong className="text-[#0F172A] font-semibold">
                {Math.min(safePage * currentPageSize, sortedData.length)}
              </strong>{' '}
              of <strong className="text-[#0F172A] font-semibold">{sortedData.length}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              aria-label="Previous page"
              className="w-7 h-7 inline-flex items-center justify-center border border-[#E2E8F0] rounded-[6px] hover:bg-[#F8FAFC] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-medium text-[#0F172A]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              aria-label="Next page"
              className="w-7 h-7 inline-flex items-center justify-center border border-[#E2E8F0] rounded-[6px] hover:bg-[#F8FAFC] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Right-click / Shift+F10 Context Menu */}
      {contextMenu &&
        rowActions &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-portal="action-menu"
            role="menu"
            onMouseDown={(e) => e.stopPropagation()}
            style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, zIndex: 999999 }}
            className="min-w-[196px] bg-white border border-[#E2E8F0] rounded-[12px] shadow-[0_12px_28px_rgba(15,23,42,0.14)] p-1"
          >
            {rowActions(contextMenu.row).map((item) => (
              <React.Fragment key={item.id}>
                {item.dividerBefore && <div className="my-1 border-t border-[#E2E8F0]" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.disabled ? item.disabledReason : undefined}
                  onClick={() => {
                    if (item.disabled) return;
                    setContextMenu(null);
                    item.onSelect();
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-[8px] text-[12.5px] font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                    item.variant === 'danger'
                      ? 'text-[#B42318] hover:bg-[#FDECEA]'
                      : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <kbd className="text-[10px] font-mono text-[#64748B] px-1 py-0.5 rounded bg-[#F1F5F9]">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              </React.Fragment>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
