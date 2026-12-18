'use client';

import { useState, useMemo, useEffect, Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { ClosingRateFormModal } from './ClosingRateFormModal';
import { TableToolbar } from '../ui/TableToolbar';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FindAndReplace } from '../ui/FindAndReplace';
import { notify as toast } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  replaceValueInRecords,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { ChevronUp, ChevronDown, ChevronRight, ChevronsUpDown, Pencil, Trash2, Calendar, Layers } from 'lucide-react';
import { formatDateForInput, formatDateToDDMMYY } from '@/utils/dateUtils';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { formatCurrencySymbol } from '@/utils/currency';
import { cn } from '@/utils/cn';

const CLOSING_RATE_COLUMNS = [
  { key: 'rateDate', label: 'Date' },
  { key: 'exchange.code', label: 'Exchange' },
  { key: 'securityName', label: 'Full Name' },
  { key: 'script.shortName', label: 'Short Code' },
  { key: 'rate', label: 'Closing Rate' },
];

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
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('rateDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [rateDateFilter, setRateDateFilter] = useState<string>('');
  const [groupBy, setGroupBy] = useState<'DATE' | 'SCRIPT' | 'NONE'>('DATE');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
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

  /* Find & Replace disabled outside import flows
  // Global Ctrl+F / Cmd+F keyboard shortcut to toggle Find & Replace
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        setIsFindReplaceOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  */

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc');
      if (sortDir === 'desc') setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const formatDate = (dateString: string) => formatDateToDDMMYY(dateString);

  const getCurrencySymbol = (item: any) => {
    const matchingScript = item.script || scripts.find((s) => s.id === item.scriptId);
    return formatCurrencySymbol(
      matchingScript?.currency?.symbol || item.currencySymbol,
      matchingScript?.currency?.code || item.currencyCode
    );
  };

  const rateDateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of ratesList || []) {
      const iso = formatDateForInput(r.rateDate);
      if (iso) counts.set(iso, (counts.get(iso) || 0) + 1);
    }
    const sorted = Array.from(counts.keys()).sort((a, b) => b.localeCompare(a));
    return [
      { value: '', label: 'All Rate Dates' },
      ...sorted.map((iso) => ({
        value: iso,
        label: `${formatDateToDDMMYY(iso)} (${counts.get(iso)})`,
      })),
    ];
  }, [ratesList]);

  // Search filter with column targeting + rate date filter + advanced conditions
  const filteredRates = useMemo(() => {
    const base = rateDateFilter
      ? ratesList.filter((r) => formatDateForInput(r.rateDate) === rateDateFilter)
      : ratesList;
    return filterRecordsWithAdvanced(base, searchQuery, searchColumn, advancedConditions, selectedColumns);
  }, [ratesList, rateDateFilter, searchQuery, searchColumn, advancedConditions, selectedColumns]);

  // Sorted and Paginated items
  const sortedRates = useMemo(() => {
    return sortRecords(filteredRates, sortKey, sortDir);
  }, [filteredRates, sortKey, sortDir]);

  const totalItems = sortedRates.length;
  const paginatedRates = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedRates.slice(start, start + pageSize);
  }, [sortedRates, currentPage, pageSize]);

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
            title: iso === 'unknown' ? 'Unknown Date' : formatDateToDDMMYY(iso),
            items: [],
          };
          map.set(iso, g);
          groups.push(g);
        }
        g.items.push(item);
      }
      return groups;
    }

    // Group by Script (across sortedRates when viewing script groups)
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

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const totalRateSum = useMemo(() => {
    return paginatedRates.reduce((sum, r) => sum + (Number(r.rate) || 0), 0);
  }, [paginatedRates]);

  const handleReplaceOne = (rowIndex: number, columnKey: string, newValue: string) => {
    const target = paginatedRates[rowIndex];
    if (!target) return;
    setRatesList((prev) =>
      prev.map((r) => (r.id === target.id ? { ...r, [columnKey]: newValue } : r))
    );
    toast.success(`Updated ${columnKey}`);
  };

  const handleReplaceAll = (columnKey: string, findVal: string, replaceVal: string) => {
    const { updatedRecords, count } = replaceValueInRecords(ratesList, columnKey, findVal, replaceVal, true);
    setRatesList(updatedRecords);
    toast.success(`Replaced ${count} occurrences in ${columnKey}`);
  };

  // Selection handlers
  const isAllVisibleSelected =
    paginatedRates.length > 0 &&
    paginatedRates.every((r) => selectedIds.has(r.id));

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        paginatedRates.forEach((r) => next.delete(r.id));
      } else {
        paginatedRates.forEach((r) => next.add(r.id));
      }
      return next;
    });
  };

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDelete = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Closing Rate',
      message: 'Are you sure you want to delete this closing rate?',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const res = await apiFetch(`/closing-rates/${id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            setRatesList((prev) => prev.filter((r) => r.id !== id));
            setSelectedIds((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
            toast.success('Closing rate deleted');
            router.refresh();
          } else {
            const err = await res.json().catch(() => ({}));
            toast.error(err.message || err.error || 'Failed to delete closing rate');
          }
        } catch {
          toast.error('Delete failed');
        }
      },
    });
  };

  const handleBulkDelete = () => {
    const count = selectedIds.size;
    if (count === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Selected Closing Rates',
      message: `Are you sure you want to delete all ${count} selected closing rates?`,
      confirmLabel: `Delete ${count} Rates`,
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
            throw new Error(err.message || err.error || 'Failed to delete selected closing rates');
          }
          const data = await res.json();
          const deletedSet = new Set(ids);
          setRatesList((prev) => prev.filter((r) => !deletedSet.has(r.id)));
          toast.success(`${data.deletedCount ?? count} closing rates deleted successfully`);
          setSelectedIds(new Set());
          router.refresh();
        } catch (err: any) {
          toast.error(err?.message || 'Failed to delete some records');
        } finally {
          setIsDeleting(false);
        }
      },
    });
  };

  return (
    <div className="border border-slate-200/90 rounded-2xl shadow-xs bg-white overflow-hidden relative">
      {/* Top Controls Toolbar */}
      <TableToolbar
        tableName="Closing Rates"
        records={ratesList}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search closing rates by security, exchange, date..."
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
        /* showFindReplaceButton={true}
        isFindReplaceOpen={isFindReplaceOpen}
        onToggleFindReplace={() => setIsFindReplaceOpen(!isFindReplaceOpen)} */
        selectedCount={selectedIds.size}
        onBulkDelete={handleBulkDelete}
        onClearSelection={() => setSelectedIds(new Set())}
        isDeleting={isDeleting}
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        filterSlot={
          <div className="flex items-center gap-2">
            <div className="w-44">
              <UniversalDropdown
                options={rateDateOptions}
                value={rateDateFilter}
                preserveOrder={true}
                onChange={(val) => {
                  setRateDateFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All Rate Dates"
                searchable={true}
              />
            </div>
            <div className="w-40">
              <UniversalDropdown
                options={[
                  { value: 'DATE', label: 'Group by Date' },
                  { value: 'SCRIPT', label: 'Group by Script' },
                  { value: 'NONE', label: 'Flat List' },
                ]}
                value={groupBy}
                preserveOrder={true}
                searchable={false}
                onChange={(val) => {
                  setGroupBy((val as 'DATE' | 'SCRIPT' | 'NONE') || 'DATE');
                  setCollapsedGroups(new Set());
                }}
                placeholder="Grouping..."
              />
            </div>
          </div>
        }
      />

      {/* Find & Replace Drawer - disabled outside import flows
      {isFindReplaceOpen && (
        <FindAndReplace
          data={paginatedRates}
          columns={CLOSING_RATE_COLUMNS}
          onReplaceOne={handleReplaceOne}
          onReplaceAll={handleReplaceAll}
          onClose={() => setIsFindReplaceOpen(false)}
        />
      )} */}

      {/* Main Table Card */}
      <div className="bg-white p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }} className="text-center">
                  <CustomCheckbox
                    checked={isAllVisibleSelected}
                    onChange={handleToggleSelectAll}
                  />
                </th>
                <th
                  style={{ width: '130px' }}
                  onClick={() => handleSort('rateDate')}
                  className="cursor-pointer hover:bg-slate-100 select-none"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Rate Date</span>
                    {sortKey === 'rateDate' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-blue-600" /> : <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </th>
                <th
                  style={{ width: '100px' }}
                  onClick={() => handleSort('exchange.code')}
                  className="cursor-pointer hover:bg-slate-100 select-none"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Exchange</span>
                    {sortKey === 'exchange.code' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-blue-600" /> : <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('securityName')}
                  className="cursor-pointer hover:bg-slate-100 select-none"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Security Name</span>
                    {sortKey === 'securityName' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-blue-600" /> : <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </th>
                <th
                  style={{ width: '140px' }}
                  onClick={() => handleSort('script.shortName')}
                  className="cursor-pointer hover:bg-slate-100 select-none"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Script</span>
                    {sortKey === 'script.shortName' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-blue-600" /> : <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </th>
                <th
                  style={{ width: '140px' }}
                  className="text-right cursor-pointer hover:bg-slate-100 select-none"
                  onClick={() => handleSort('rate')}
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Closing Rate</span>
                    {sortKey === 'rate' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-blue-600" /> : <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </th>
                <th style={{ width: '90px' }} className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRates.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400 font-medium">
                    No closing rates found matching your search.
                  </td>
                </tr>
              ) : groupBy !== 'NONE' ? (
                groupedPaginatedRates.map((group) => {
                  const isCollapsed = collapsedGroups.has(group.key);
                  const allGroupSelected =
                    group.items.length > 0 && group.items.every((item) => selectedIds.has(item.id));
                  const toggleGroupSelection = () => {
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (allGroupSelected) {
                        group.items.forEach((item) => next.delete(item.id));
                      } else {
                        group.items.forEach((item) => next.add(item.id));
                      }
                      return next;
                    });
                  };
                  return (
                    <Fragment key={`group-wrap-${group.key}`}>
                      <tr
                        key={`group-${group.key}`}
                        onClick={() => toggleGroup(group.key)}
                        className="bg-slate-50/95 hover:bg-slate-100/80 border-y border-slate-200/80 cursor-pointer select-none"
                      >
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          <CustomCheckbox checked={allGroupSelected} onChange={toggleGroupSelection} />
                        </td>
                        <td colSpan={6} className="py-2 px-3">
                          <div className="flex items-center gap-2.5">
                            {isCollapsed ? (
                              <ChevronRight className="w-4 h-4 text-slate-500" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-500" />
                            )}
                            {groupBy === 'DATE' ? (
                              <Calendar className="w-3.5 h-3.5 text-[#2652C8]" />
                            ) : (
                              <Layers className="w-3.5 h-3.5 text-[#2652C8]" />
                            )}
                            <span className="text-xs font-bold font-mono text-slate-900">
                              {group.title}
                            </span>
                            {group.subtitle && (
                              <span className="text-xs font-semibold text-slate-600">
                                — {group.subtitle}
                              </span>
                            )}
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-[#2652C8] border border-blue-200/80">
                              {group.items.length} {group.items.length === 1 ? 'rate' : 'rates'}
                            </span>
                          </div>
                        </td>
                      </tr>
                      {!isCollapsed &&
                        group.items.map((item) => {
                          const isSelected = selectedIds.has(item.id);
                          return (
                            <tr
                              key={item.id}
                              onClick={() => setEditingItem(item)}
                              className={cn(
                                'cursor-pointer transition-colors',
                                isSelected ? 'bg-emerald-50/40 hover:bg-emerald-50/60' : 'hover:bg-slate-50/70'
                              )}
                            >
                              <td className="text-center" onClick={(e) => e.stopPropagation()}>
                                <CustomCheckbox
                                  checked={isSelected}
                                  onChange={() => handleToggleRow(item.id)}
                                />
                              </td>
                              <td className="font-mono font-medium text-slate-800">
                                {formatDate(item.rateDate)}
                              </td>
                              <td className="font-medium text-slate-800">
                                {item.exchange?.code || '—'}
                              </td>
                              <td className="font-semibold text-slate-900">
                                {item.securityName || item.script?.fullName || item.script?.shortName || '—'}
                              </td>
                              <td className="font-mono font-medium text-slate-500">
                                {item.script?.shortName || '—'}
                              </td>
                              <td className="font-semibold text-slate-900 font-mono text-right">
                                {getCurrencySymbol(item)}
                                {item.rate.toLocaleString('en-IN', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </td>
                              <td className="text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => setEditingItem(item)}
                                    className="p-1.5 text-slate-400 hover:text-emerald-600 transition-colors rounded-md hover:bg-slate-100"
                                    title="Edit"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(item.id)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors rounded-md hover:bg-red-50"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </Fragment>
                  );
                })
              ) : (
                paginatedRates.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setEditingItem(item)}
                      className={cn(
                        'cursor-pointer transition-colors',
                        isSelected ? 'bg-emerald-50/40 hover:bg-emerald-50/60' : 'hover:bg-slate-50/70'
                      )}
                    >
                      <td className="text-center" onClick={(e) => e.stopPropagation()}>
                        <CustomCheckbox
                          checked={isSelected}
                          onChange={() => handleToggleRow(item.id)}
                        />
                      </td>
                      <td className="font-mono font-medium text-slate-800">
                        {formatDate(item.rateDate)}
                      </td>
                      <td className="font-medium text-slate-800">
                        {item.exchange?.code || '—'}
                      </td>
                      <td className="font-semibold text-slate-900">
                        {item.securityName || item.script?.fullName || item.script?.shortName || '—'}
                      </td>
                      <td className="font-mono font-medium text-slate-500">
                        {item.script?.shortName || '—'}
                      </td>
                      <td className="font-semibold text-slate-900 font-mono text-right">
                        {getCurrencySymbol(item)}
                        {item.rate.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setEditingItem(item)}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 transition-colors rounded-md hover:bg-slate-100"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors rounded-md hover:bg-red-50"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {/* Sticky Total / Summary Row */}
            <tfoot className="sticky bottom-0 bg-slate-100/95 border-t-2 border-slate-300 font-bold text-xs text-slate-800">
              <tr>
                <td className="py-2.5 px-4 text-center" colSpan={4}>
                  Total Records: {totalItems} (Visible: {paginatedRates.length}) | Page {currentPage} of {Math.max(1, Math.ceil(totalItems / pageSize))}
                </td>
                <td className="py-2.5 px-4 text-right text-slate-500 font-normal">
                  Sum of Rates:
                </td>
                <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                  {totalRateSum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-4"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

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
