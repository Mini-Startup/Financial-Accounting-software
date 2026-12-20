'use client';

import { useState, useMemo, useEffect, useRef, useCallback, Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { ClosingRateFormModal } from './ClosingRateFormModal';
import { TableToolbar, type TableDensity } from '../ui/TableToolbar';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { EmptyState } from '../ui/EmptyState';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import {
  ChevronUp,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Pencil,
  Trash2,
  Calendar,
  Layers,
  ChevronsDownUp,
  ChevronsUpDown as ExpandAllIcon,
  TrendingUp,
} from 'lucide-react';
import {
  formatDisplayDate,
  formatDateForInput,
  formatRate,
  formatDelta,
  formatQty,
} from '@/utils/formatters';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { cn } from '@/utils/cn';

const CLOSING_RATE_COLUMNS = [
  { key: 'rateDate', label: 'Rate Date' },
  { key: 'exchange.code', label: 'Exchange' },
  { key: 'securityName', label: 'Security Name' },
  { key: 'script.shortName', label: 'Script' },
  { key: 'rate', label: 'Closing Rate' },
  { key: 'prevRate', label: 'Prev Rate' },
  { key: 'delta', label: 'Change' },
];

const DENSITY_PAD: Record<TableDensity, string> = {
  compact: 'py-1 px-3',
  default: 'py-2 px-3',
  comfortable: 'py-3 px-3',
};

function exportClosingRatesCsv(rows: any[]) {
  if (!rows.length) return;
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Rate Date', 'Exchange', 'Security Name', 'Script', 'Closing Rate', 'Prev Rate', 'Delta', 'Delta %'];
  const lines = rows.map((r) =>
    [
      formatDisplayDate(r.rateDate, ''),
      r.exchange?.code || '',
      r.securityName || r.script?.fullName || '',
      r.script?.shortName || '',
      r.rate ?? '',
      r.prevRate ?? '',
      r.delta ?? '',
      r.deltaPct ?? '',
    ]
      .map(esc)
      .join(',')
  );
  const blob = new Blob([[header.join(','), ...lines].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'closing-rates.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ClosingRateDataTable({
  closingRates: initialClosingRates,
  exchanges,
  scripts,
}: {
  closingRates: any[];
  exchanges: any[];
  scripts: any[];
}) {
  const router = useRouter();
  const [ratesList, setRatesList] = useState<any[]>(initialClosingRates);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(['ALL']);
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [density, setDensity] = useState<TableDensity>('default');
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('rateDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [rateDateFilter, setRateDateFilter] = useState<string>('');
  const [groupBy, setGroupBy] = useState<'DATE' | 'SCRIPT' | 'NONE'>('DATE');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [contextMenu, setContextMenu] = useState<{ item: any; x: number; y: number } | null>(null);

  // Inline rate editing state
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditValue, setInlineEditValue] = useState<string>('');
  const [isSavingInline, setIsSavingInline] = useState(false);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([]);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  useEffect(() => {
    setRatesList(initialClosingRates);
  }, [initialClosingRates]);

  useEffect(() => {
    if (inlineEditId) {
      inlineInputRef.current?.focus();
      inlineInputRef.current?.select();
    }
  }, [inlineEditId]);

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

  const handleSort = (key: string) => {
    if (sortKey === key) {
      const next = sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc';
      setSortDir(next);
      if (next === null) setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const getCurrencyCode = useCallback(
    (item: any) => {
      const matchingScript = item.script || scripts.find((s) => s.id === item.scriptId);
      return matchingScript?.currency?.code || item.currencyCode || 'USD';
    },
    [scripts]
  );

  const rateDateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of ratesList || []) {
      const iso = formatDateForInput(r.rateDate);
      if (iso) counts.set(iso, (counts.get(iso) || 0) + 1);
    }
    const sorted = Array.from(counts.keys()).sort((a, b) => b.localeCompare(a));
    return [
      { value: '', label: 'All rate dates' },
      ...sorted.map((iso) => ({
        value: iso,
        label: `${formatDisplayDate(iso)} (${counts.get(iso)})`,
      })),
    ];
  }, [ratesList]);

  const filteredRates = useMemo(() => {
    const base = rateDateFilter
      ? ratesList.filter((r) => formatDateForInput(r.rateDate) === rateDateFilter)
      : ratesList;
    return filterRecordsWithAdvanced(base, searchQuery, searchColumn, advancedConditions, selectedColumns);
  }, [ratesList, rateDateFilter, searchQuery, searchColumn, advancedConditions, selectedColumns]);

  const sortedRates = useMemo(
    () => sortRecords(filteredRates, sortKey, sortDir),
    [filteredRates, sortKey, sortDir]
  );

  const totalItems = sortedRates.length;
  const paginatedRates = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedRates.slice(start, start + pageSize);
  }, [sortedRates, currentPage, pageSize]);

  const uniqueDatesCount = useMemo(() => {
    const s = new Set<string>();
    for (const r of filteredRates) {
      const iso = formatDateForInput(r.rateDate);
      if (iso) s.add(iso);
    }
    return s.size;
  }, [filteredRates]);

  const uniqueScriptsCount = useMemo(() => {
    const s = new Set<string>();
    for (const r of filteredRates) {
      const key = r.scriptId || r.script?.shortName || r.securityName;
      if (key) s.add(key);
    }
    return s.size;
  }, [filteredRates]);

  const groupedPaginatedRates = useMemo(() => {
    if (groupBy === 'NONE') return [];
    const groups: Array<{ key: string; title: string; subtitle?: string; items: any[] }> = [];
    const map = new Map<string, { key: string; title: string; subtitle?: string; items: any[] }>();

    if (groupBy === 'DATE') {
      for (const item of paginatedRates) {
        const iso = formatDateForInput(item.rateDate) || 'unknown';
        let g = map.get(iso);
        if (!g) {
          g = {
            key: iso,
            title: iso === 'unknown' ? 'Unknown date' : formatDisplayDate(iso),
            items: [],
          };
          map.set(iso, g);
          groups.push(g);
        }
        g.items.push(item);
      }
      return groups;
    }

    for (const item of paginatedRates) {
      const shortCode = item.script?.shortName || item.securityName || '—';
      const fullName = item.script?.fullName || item.securityName || '';
      const key = item.scriptId || shortCode;
      let g = map.get(key);
      if (!g) {
        g = {
          key,
          title: shortCode,
          subtitle: fullName && fullName !== shortCode ? fullName : undefined,
          items: [],
        };
        map.set(key, g);
        groups.push(g);
      }
      g.items.push(item);
    }

    groups.sort(
      (a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }) ||
        (a.subtitle || '').localeCompare(b.subtitle || '', undefined, { sensitivity: 'base', numeric: true })
    );
    for (const g of groups) {
      g.items.sort((a, b) => new Date(b.rateDate).getTime() - new Date(a.rateDate).getTime());
    }
    return groups;
  }, [paginatedRates, groupBy]);

  const allGroupKeys = useMemo(
    () => groupedPaginatedRates.map((g) => g.key),
    [groupedPaginatedRates]
  );
  const areAllCollapsed =
    allGroupKeys.length > 0 && allGroupKeys.every((k) => collapsedGroups.has(k));

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleCollapseAll = () => {
    if (areAllCollapsed) setCollapsedGroups(new Set());
    else setCollapsedGroups(new Set(allGroupKeys));
  };

  // Inline Edit Helpers
  const startInlineEdit = useCallback((item: any) => {
    setInlineEditId(item.id);
    setInlineEditValue(String(item.rate ?? ''));
  }, []);

  const cancelInlineEdit = useCallback(() => {
    setInlineEditId(null);
    setInlineEditValue('');
  }, []);

  const commitInlineEdit = useCallback(
    async (item: any) => {
      if (isSavingInline) return;
      const newRate = parseFloat(inlineEditValue);
      if (isNaN(newRate) || newRate <= 0) {
        notify.error('Closing rate must be greater than zero');
        return;
      }
      const prevRate = Number(item.rate);
      if (Math.abs(newRate - prevRate) < 1e-9) {
        cancelInlineEdit();
        return;
      }
      setIsSavingInline(true);
      const currCode = getCurrencyCode(item);
      // Optimistic update (recompute delta against prevRate if present)
      const recompute = (r: any, val: number) => {
        const p = r.prevRate != null ? Number(r.prevRate) : null;
        const delta = p != null ? Number((val - p).toFixed(6)) : null;
        const deltaPct = p != null && p !== 0 ? Number((((val - p) / p) * 100).toFixed(4)) : null;
        return { ...r, rate: val, delta, deltaPct };
      };
      setRatesList((prev) => prev.map((r) => (r.id === item.id ? recompute(r, newRate) : r)));
      cancelInlineEdit();

      try {
        const res = await apiFetch(`/closing-rates/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rate: newRate }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || err.error || 'Failed to update rate');
        }
        const toastId = `rate-edit-${item.id}`;
        notify.success(`Updated rate to ${formatRate(newRate, { currencyCode: currCode })}`, {
          id: toastId,
          duration: 5000,
          actionLabel: 'Undo',
          onAction: async () => {
            setRatesList((prev) => prev.map((r) => (r.id === item.id ? recompute(r, prevRate) : r)));
            try {
              const undoRes = await apiFetch(`/closing-rates/${item.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rate: prevRate }),
              });
              if (!undoRes.ok) throw new Error('Failed to revert rate');
              notify.dismiss(toastId);
              router.refresh();
            } catch {
              notify.error('Could not undo rate update');
            }
          },
        });
        router.refresh();
      } catch (err: any) {
        setRatesList((prev) => prev.map((r) => (r.id === item.id ? recompute(r, prevRate) : r)));
        notify.error(err?.message || 'Failed to update closing rate');
      } finally {
        setIsSavingInline(false);
      }
    },
    [inlineEditValue, isSavingInline, cancelInlineEdit, getCurrencyCode, router]
  );

  const isAllVisibleSelected =
    paginatedRates.length > 0 && paginatedRates.every((r) => selectedIds.has(r.id));
  const selectedVisibleCount = paginatedRates.filter((r) => selectedIds.has(r.id)).length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && !isAllVisibleSelected;

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) paginatedRates.forEach((r) => next.delete(r.id));
      else paginatedRates.forEach((r) => next.add(r.id));
      return next;
    });
  };

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDelete = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Delete closing rate',
      message: 'Are you sure you want to delete this closing rate?',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const res = await apiFetch(`/closing-rates/${id}`, { method: 'DELETE' });
          if (res.ok) {
            setRatesList((prev) => prev.filter((r) => r.id !== id));
            setSelectedIds((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
            notify.success('Closing rate deleted');
            router.refresh();
          } else {
            const err = await res.json().catch(() => ({}));
            notify.error(err.message || err.error || 'Failed to delete closing rate');
          }
        } catch {
          notify.error('Delete failed');
        }
      },
    });
  };

  const handleBulkDelete = () => {
    const count = selectedIds.size;
    if (count === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete selected closing rates',
      message: `Are you sure you want to delete all ${count} selected closing rates?`,
      confirmLabel: `Delete ${count} rates`,
      onConfirm: async () => {
        setIsDeleting(true);
        try {
          const ids = Array.from(selectedIds);
          const res = await apiFetch('/closing-rates/bulk-delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || err.error || 'Failed to delete selected rates');
          }
          const data = await res.json();
          const deletedSet = new Set(ids);
          setRatesList((prev) => prev.filter((r) => !deletedSet.has(r.id)));
          notify.success(`Deleted ${data.deletedCount ?? count} closing rates`);
          setSelectedIds(new Set());
          router.refresh();
        } catch (err: any) {
          notify.error(err?.message || 'Failed to delete selected rates');
        } finally {
          setIsDeleting(false);
        }
      },
    });
  };

  const getRowActions = useCallback(
    (item: any): ActionMenuItem[] => [
      {
        id: 'inline-edit',
        label: 'Quick edit rate',
        icon: <Pencil className="w-3.5 h-3.5" />,
        shortcut: 'F2',
        onSelect: () => startInlineEdit(item),
      },
      {
        id: 'edit-modal',
        label: 'Edit details',
        icon: <TrendingUp className="w-3.5 h-3.5" />,
        shortcut: 'Enter',
        onSelect: () => setEditingItem(item),
      },
      {
        id: 'delete',
        label: 'Delete rate',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        variant: 'danger',
        dividerBefore: true,
        onSelect: () => handleDelete(item.id),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startInlineEdit]
  );

  const visibleFlatItems = useMemo(() => {
    if (groupBy === 'NONE') return paginatedRates;
    return groupedPaginatedRates.flatMap((g) => (collapsedGroups.has(g.key) ? [] : g.items));
  }, [groupBy, paginatedRates, groupedPaginatedRates, collapsedGroups]);

  const handleTableKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return;
    if (visibleFlatItems.length === 0) return;

    if (e.key === 'j' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(visibleFlatItems.length - 1, focusedIndex < 0 ? 0 : focusedIndex + 1);
      setFocusedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'k' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(0, focusedIndex < 0 ? 0 : focusedIndex - 1);
      setFocusedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === ' ' && focusedIndex >= 0) {
      e.preventDefault();
      handleToggleRow(visibleFlatItems[focusedIndex].id);
    } else if (e.key === 'Enter' && focusedIndex >= 0) {
      e.preventDefault();
      setEditingItem(visibleFlatItems[focusedIndex]);
    } else if (e.key === 'F2' && focusedIndex >= 0) {
      e.preventDefault();
      startInlineEdit(visibleFlatItems[focusedIndex]);
    } else if (e.key === 'F10' && e.shiftKey && focusedIndex >= 0) {
      e.preventDefault();
      const rect = rowRefs.current[focusedIndex]?.getBoundingClientRect();
      if (rect) {
        setContextMenu({
          item: visibleFlatItems[focusedIndex],
          x: Math.min(window.innerWidth - 210, rect.left + 120),
          y: Math.min(window.innerHeight - 180, rect.bottom),
        });
      }
    }
  };

  const renderSortIcon = (key: string) => {
    const isSorted = sortKey === key;
    return (
      <span
        className={cn(
          'shrink-0 transition-opacity duration-100',
          isSorted ? 'opacity-100 text-[#2358D5]' : 'opacity-0 group-hover:opacity-60 text-[#64748B]'
        )}
      >
        {isSorted ? (
          sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
        ) : (
          <ChevronsUpDown className="w-3 h-3" />
        )}
      </span>
    );
  };

  const renderRateRow = (item: any, flatIdx: number) => {
    const isSelected = selectedIds.has(item.id);
    const isFocused = focusedIndex === flatIdx;
    const isEditingInline = inlineEditId === item.id;
    const currCode = getCurrencyCode(item);
    const secName = item.securityName || item.script?.fullName || item.script?.shortName || '—';
    const hasDelta = item.delta != null && Number.isFinite(Number(item.delta));
    const deltaVal = hasDelta ? Number(item.delta) : null;
    const isUp = deltaVal !== null && deltaVal > 0;
    const isDown = deltaVal !== null && deltaVal < 0;

    return (
      <tr
        key={item.id}
        ref={(el) => {
          rowRefs.current[flatIdx] = el;
        }}
        onClick={() => {
          setFocusedIndex(flatIdx);
        }}
        onDoubleClick={() => startInlineEdit(item)}
        onContextMenu={(e) => {
          e.preventDefault();
          setFocusedIndex(flatIdx);
          setContextMenu({
            item,
            x: Math.min(window.innerWidth - 210, e.clientX),
            y: Math.min(window.innerHeight - 180, e.clientY),
          });
        }}
        style={isSelected ? { boxShadow: 'inset 2px 0 0 #2358D5' } : undefined}
        className={cn(
          'transition-colors duration-100 whitespace-nowrap',
          isSelected
            ? 'bg-[#EAF0FD]/55 hover:bg-[#EAF0FD]/80'
            : 'hover:bg-[#F8FAFC]',
          isFocused && !isSelected && 'bg-[#F8FAFC] ring-1 ring-inset ring-[#2358D5]/30'
        )}
      >
        <td className={cn('text-center', DENSITY_PAD[density])} onClick={(e) => e.stopPropagation()}>
          <CustomCheckbox
            checked={isSelected}
            onChange={() => handleToggleRow(item.id)}
            aria-label={`Select rate ${secName}`}
          />
        </td>
        <td className={cn('text-[#475569] tabular-nums', DENSITY_PAD[density])}>
          {formatDisplayDate(item.rateDate)}
        </td>
        <td className={cn('font-mono text-[12px] text-[#475569]', DENSITY_PAD[density])}>
          {item.exchange?.code || '—'}
        </td>
        <td className={cn('max-w-[280px]', DENSITY_PAD[density])}>
          <div className="font-medium text-[#0F172A] truncate" title={secName}>
            {secName}
          </div>
        </td>
        <td className={cn('font-mono text-[12px] text-[#64748B]', DENSITY_PAD[density])}>
          {item.script?.shortName || '—'}
        </td>
        <td
          className={cn('text-right font-medium text-[#0F172A] tabular-nums', DENSITY_PAD[density])}
          title="Double-click or press F2 to quick edit"
        >
          {isEditingInline ? (
            <input
              ref={inlineInputRef}
              type="number"
              step="0.0001"
              min="0"
              value={inlineEditValue}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setInlineEditValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitInlineEdit(item);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelInlineEdit();
                }
              }}
              onBlur={() => commitInlineEdit(item)}
              className="w-28 h-[28px] px-2 text-right text-[12.5px] font-medium tabular-nums bg-white border border-[#2358D5] rounded-[6px] ring-2 ring-[#2358D5]/20 outline-none"
            />
          ) : (
            formatRate(item.rate, { currencyCode: currCode })
          )}
        </td>
        <td className={cn('text-right text-[#64748B] tabular-nums', DENSITY_PAD[density])}>
          {item.prevRate != null ? formatRate(item.prevRate, { currencyCode: currCode }) : '—'}
        </td>
        <td className={cn('text-right tabular-nums', DENSITY_PAD[density])}>
          {deltaVal === null ? (
            <span className="text-[#94A3B8]">—</span>
          ) : (
            <span
              className={cn(
                'inline-flex items-center justify-end gap-1 font-medium',
                isUp && 'text-[#067647]',
                isDown && 'text-[#B42318]',
                !isUp && !isDown && 'text-[#64748B]'
              )}
            >
              {isUp && <span aria-hidden="true">▲</span>}
              {isDown && <span aria-hidden="true">▼</span>}
              <span>
                {formatDelta(deltaVal, {
                  pct: item.deltaPct,
                  decimals: 2,
                  pctDecimals: 2,
                  showSymbol: false,
                })}
              </span>
            </span>
          )}
        </td>
        <td className="px-2 text-right" onClick={(e) => e.stopPropagation()}>
          <ActionMenu items={getRowActions(item)} align="right" menuWidth={184} />
        </td>
      </tr>
    );
  };

  let flatCursor = 0;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleTableKeyDown}
      className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-clip outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/20"
    >
      <TableToolbar
        tableName="Closing Rates"
        records={sortedRates}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Filter rows…"
        columns={CLOSING_RATE_COLUMNS}
        searchColumn={searchColumn}
        onSearchColumnChange={(col) => {
          setSearchColumn(col);
          setCurrentPage(1);
        }}
        selectedColumns={selectedColumns}
        onSelectedColumnsChange={(cols) => {
          setSelectedColumns(cols);
          setCurrentPage(1);
        }}
        advancedConditions={advancedConditions}
        onAdvancedConditionsChange={(conds) => {
          setAdvancedConditions(conds);
          setCurrentPage(1);
        }}
        density={density}
        onDensityChange={setDensity}
        densityStorageKey="fintrack_closing_rates_density"
        onExportCsv={() => exportClosingRatesCsv(sortedRates)}
        selectedCount={selectedIds.size}
        onBulkExport={() => exportClosingRatesCsv(sortedRates.filter((r) => selectedIds.has(r.id)))}
        onBulkDelete={handleBulkDelete}
        onClearSelection={() => setSelectedIds(new Set())}
        isDeleting={isDeleting}
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        className="rounded-none"
        filterSlot={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-44">
              <UniversalDropdown
                options={rateDateOptions}
                value={rateDateFilter}
                preserveOrder={true}
                onChange={(val) => {
                  setRateDateFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All rate dates"
                searchable={true}
                triggerClassName="h-[36px] min-h-[36px] text-[12px]"
              />
            </div>
            <div className="w-36">
              <UniversalDropdown
                options={[
                  { value: 'DATE', label: 'Group by date' },
                  { value: 'SCRIPT', label: 'Group by script' },
                  { value: 'NONE', label: 'Flat list' },
                ]}
                value={groupBy}
                preserveOrder={true}
                searchable={false}
                onChange={(val) => {
                  setGroupBy((val as 'DATE' | 'SCRIPT' | 'NONE') || 'DATE');
                  setCollapsedGroups(new Set());
                }}
                placeholder="Grouping…"
                triggerClassName="h-[36px] min-h-[36px] text-[12px]"
              />
            </div>
            {groupBy !== 'NONE' && allGroupKeys.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleToggleCollapseAll}
                className="h-[36px]"
                icon={
                  areAllCollapsed ? (
                    <ExpandAllIcon className="w-3.5 h-3.5 text-[#475569]" />
                  ) : (
                    <ChevronsDownUp className="w-3.5 h-3.5 text-[#475569]" />
                  )
                }
              >
                {areAllCollapsed ? 'Expand all' : 'Collapse all'}
              </Button>
            )}
          </div>
        }
      />

      {/* Bounded Scroll Container for TRUE sticky thead + tfoot */}
      <div className="overflow-auto max-h-[calc(100vh-240px)]">
        <table className="w-full text-left border-collapse text-[12.5px]">
          <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1] text-[#475569] text-[11px] font-semibold uppercase tracking-[0.04em] select-none">
            <tr className="whitespace-nowrap">
              <th className="w-10 px-3 h-[36px] text-center border-b border-[#CBD5E1]">
                <CustomCheckbox
                  checked={isAllVisibleSelected}
                  indeterminate={isSomeVisibleSelected}
                  onChange={handleToggleSelectAll}
                  aria-label="Select all visible closing rates"
                />
              </th>
              <th
                onClick={() => handleSort('rateDate')}
                className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Rate date</span>
                  {renderSortIcon('rateDate')}
                </div>
              </th>
              <th
                onClick={() => handleSort('exchange.code')}
                className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Exchange</span>
                  {renderSortIcon('exchange.code')}
                </div>
              </th>
              <th
                onClick={() => handleSort('securityName')}
                className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Security name</span>
                  {renderSortIcon('securityName')}
                </div>
              </th>
              <th
                onClick={() => handleSort('script.shortName')}
                className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Script</span>
                  {renderSortIcon('script.shortName')}
                </div>
              </th>
              <th
                onClick={() => handleSort('rate')}
                className="group px-3 h-[36px] text-right cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
              >
                <div className="inline-flex items-center justify-end gap-1 w-full">
                  <span>Closing rate</span>
                  {renderSortIcon('rate')}
                </div>
              </th>
              <th className="px-3 h-[36px] text-right border-b border-[#CBD5E1]">
                Prev rate
              </th>
              <th
                onClick={() => handleSort('deltaPct')}
                className="group px-3 h-[36px] text-right cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
              >
                <div className="inline-flex items-center justify-end gap-1 w-full">
                  <span>Change vs prev</span>
                  {renderSortIcon('deltaPct')}
                </div>
              </th>
              <th className="w-10 px-2 h-[36px] text-right border-b border-[#CBD5E1]">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E2E8F0]">
            {paginatedRates.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10">
                  <EmptyState
                    compact
                    icon={<TrendingUp className="w-5 h-5" />}
                    title="No closing rates found"
                    description="Adjust filters or import a daily open position file."
                  />
                </td>
              </tr>
            ) : groupBy !== 'NONE' ? (
              groupedPaginatedRates.map((group) => {
                const isCollapsed = collapsedGroups.has(group.key);
                const allGroupSelected =
                  group.items.length > 0 && group.items.every((i) => selectedIds.has(i.id));
                const someGroupSelected =
                  !allGroupSelected && group.items.some((i) => selectedIds.has(i.id));
                const toggleGroupSelection = () => {
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    if (allGroupSelected) group.items.forEach((i) => next.delete(i.id));
                    else group.items.forEach((i) => next.add(i.id));
                    return next;
                  });
                };

                return (
                  <Fragment key={`group-${group.key}`}>
                    <tr
                      onClick={() => toggleGroup(group.key)}
                      className="bg-[#F8FAFC] hover:bg-[#F1F5F9] border-y border-[#E2E8F0] cursor-pointer select-none"
                    >
                      <td className="text-center py-2 px-3" onClick={(e) => e.stopPropagation()}>
                        <CustomCheckbox
                          checked={allGroupSelected}
                          indeterminate={someGroupSelected}
                          onChange={toggleGroupSelection}
                          aria-label={`Select group ${group.title}`}
                        />
                      </td>
                      <td colSpan={8} className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
                          )}
                          {groupBy === 'DATE' ? (
                            <Calendar className="w-3.5 h-3.5 text-[#2358D5]" />
                          ) : (
                            <Layers className="w-3.5 h-3.5 text-[#2358D5]" />
                          )}
                          <span
                            className={cn(
                              'text-[12.5px] font-semibold text-[#0F172A]',
                              groupBy === 'SCRIPT' ? 'font-mono' : 'tabular-nums'
                            )}
                          >
                            {group.title}
                          </span>
                          {group.subtitle && (
                            <span className="text-[12px] text-[#64748B] truncate max-w-[300px]">
                              {group.subtitle}
                            </span>
                          )}
                          <Badge variant="category">
                            {group.items.length} {group.items.length === 1 ? 'rate' : 'rates'}
                          </Badge>
                        </div>
                      </td>
                    </tr>
                    {!isCollapsed && group.items.map((item) => renderRateRow(item, flatCursor++))}
                  </Fragment>
                );
              })
            ) : (
              paginatedRates.map((item, idx) => renderRateRow(item, idx))
            )}
          </tbody>

          {/* Meaningful Summary Footer (fixes B6 — NO meaningless cross-currency "Sum of Rates") */}
          {filteredRates.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-[#F8FAFC] border-t border-[#CBD5E1] text-[12px] text-[#475569] tabular-nums">
              <tr>
                <td colSpan={9} className="px-4 py-2 border-t border-[#CBD5E1]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong className="font-semibold text-[#0F172A]">{formatQty(totalItems)}</strong>{' '}
                      rates across{' '}
                      <strong className="font-semibold text-[#0F172A]">{formatQty(uniqueDatesCount)}</strong>{' '}
                      {uniqueDatesCount === 1 ? 'date' : 'dates'} ·{' '}
                      <strong className="font-semibold text-[#0F172A]">{formatQty(uniqueScriptsCount)}</strong>{' '}
                      {uniqueScriptsCount === 1 ? 'script' : 'scripts'}
                    </span>
                    <span className="text-[11.5px] text-[#64748B]">
                      Double-click a rate or press F2 to edit inline
                    </span>
                  </div>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Right-click / Shift+F10 Context Menu */}
      {contextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-portal="action-menu"
            role="menu"
            onMouseDown={(e) => e.stopPropagation()}
            style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, zIndex: 999999 }}
            className="min-w-[184px] bg-white border border-[#E2E8F0] rounded-[12px] shadow-[0_12px_28px_rgba(15,23,42,0.14)] p-1"
          >
            {getRowActions(contextMenu.item).map((item) => (
              <div key={item.id}>
                {item.dividerBefore && <div className="my-1 border-t border-[#E2E8F0]" />}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    item.onSelect();
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-[8px] text-[12.5px] font-medium cursor-pointer',
                    item.variant === 'danger'
                      ? 'text-[#B42318] hover:bg-[#FDECEA]'
                      : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                  )}
                >
                  <span className="flex items-center gap-2">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <kbd className="text-[10px] font-mono text-[#64748B] px-1 py-0.5 rounded bg-[#F1F5F9]">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              </div>
            ))}
          </div>,
          document.body
        )}

      {editingItem && (
        <ClosingRateFormModal
          initialData={editingItem}
          exchanges={exchanges}
          scripts={scripts}
          onClose={() => setEditingItem(null)}
        />
      )}

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={async () => {
          await confirmDialog.onConfirm();
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
