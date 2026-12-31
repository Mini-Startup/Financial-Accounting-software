'use client';

import { useState, useMemo, useEffect, useCallback, useRef, Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { ClosingRateFormModal } from './ClosingRateFormModal';
import { TableToolbar } from '../ui/TableToolbar';
import { TableFilterOverlay } from '../ui/TableFilterOverlay';
import { TableColumnHeader } from '../ui/TableColumnHeader';
import { TableFooterBar } from '../ui/TableFooterBar';
import { RowContextMenu, type RowContextMenuState } from '../ui/RowContextMenu';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { notify as toast } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { sortRecords, type SortDirection, type AdvancedCondition } from '@/utils/tableFilter';
import { ChevronDown, ChevronRight, Calendar, Layers, Download, Loader2 } from 'lucide-react';
import { formatDateForInput, formatDateToDDMMMYYYY, formatMoneyNumber } from '@/utils/dateUtils';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { UniversalTooltip } from '../ui/UniversalTooltip';
import { formatCurrencySymbol } from '@/utils/currency';
import { useInfiniteTableData } from '@/hooks/useInfiniteTableData';
import { exportTableToExcel, type ExcelColumnSpec } from '@/lib/excel/tableExcelExport';
import type { PaginationMeta } from '@/types/api';
import type { ColumnDefinition } from '../ui/ColumnSettingsPopover';
import { cn } from '@/utils/cn';

const CLOSING_RATE_COLUMNS: ColumnDefinition[] = [
  { key: 'rateDate', label: 'Date', isDefault: true, required: true },
  { key: 'exchange.code', label: 'Exchange', isDefault: true },
  { key: 'securityName', label: 'Security Name', isDefault: true, required: true },
  { key: 'script.shortName', label: 'Short Code', isDefault: true },
  { key: 'expiry', label: 'Expiry', isDefault: true },
  { key: 'rate', label: 'Closing Rate', isDefault: true, required: true },
];

const DEFAULT_CLOSING_RATE_COLS = CLOSING_RATE_COLUMNS.map((c) => c.key);

export function ClosingRateDataTable({
  closingRates: initialClosingRates,
  initialMeta,
  exchanges,
  scripts,
  actionSlot,
}: {
  closingRates: any[];
  initialMeta?: PaginationMeta;
  exchanges: any[];
  scripts: any[];
  actionSlot?: React.ReactNode;
}) {
  const router = useRouter();
  void router;
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [visibleColumns, setVisibleColumns] = useState<string[]>(DEFAULT_CLOSING_RATE_COLS);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [contextMenu, setContextMenu] = useState<RowContextMenuState<any> | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(['ALL']);
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(-1);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('rateDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [dateFilter, setDateFilter] = useState<string[]>([]);
  const [exchangeFilter, setExchangeFilter] = useState<string[]>([]);
  const [scriptFilter, setScriptFilter] = useState<string[]>([]);
  const [securityNameFilter, setSecurityNameFilter] = useState<string[]>([]);
  const [expiryFilter, setExpiryFilter] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<'DATE' | 'SCRIPT' | 'NONE'>('DATE');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [filterOpts, setFilterOpts] = useState<{
    dates: string[];
    exchanges: Array<{ id: string; code: string; name: string | null }>;
    scripts: Array<{ id: string; shortName: string; fullName: string }>;
    securityNames: string[];
    expiries: string[];
  }>({ dates: [], exchanges: [], scripts: [], securityNames: [], expiries: [] });
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  useEffect(() => {
    let active = true;
    apiFetch('/closing-rates/filter-options')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setFilterOpts(data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const isInfiniteMode = pageSize === -1;

  const queryParams = useMemo(
    () => ({
      search: searchQuery.trim() || undefined,
      dates: dateFilter,
      exchangeIds: exchangeFilter,
      scriptIds: scriptFilter,
      securityNames: securityNameFilter,
      expiries: expiryFilter,
      groupBy,
    }),
    [searchQuery, dateFilter, exchangeFilter, scriptFilter, securityNameFilter, expiryFilter, groupBy]
  );

  const {
    items: ratesList,
    setItems: setRatesList,
    meta: ratesMeta,
    isLoading: isFetchingRates,
    isLoadingMore,
    sentinelRef,
    loadMore,
    refetch: refetchRates,
    fetchAllFiltered,
  } = useInfiniteTableData<any>({
    endpoint: '/closing-rates',
    params: queryParams,
    initialData: initialClosingRates,
    initialMeta,
    chunkSize: 100,
    infinite: isInfiniteMode,
    page: currentPage,
    pageSize: isInfiniteMode ? 100 : pageSize,
    scrollRootRef: scrollContainerRef,
  });

  useEffect(() => {
    setSelectedIds(new Set());
  }, [searchQuery, dateFilter, exchangeFilter, scriptFilter, securityNameFilter, expiryFilter]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'rateDate' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  const totalItems = ratesMeta.total ?? ratesList.length;
  const isAllVisibleSelected = ratesList.length > 0 && ratesList.every((r) => selectedIds.has(r.id));

  const handleToggleSelectAll = () => {
    if (isAllVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(ratesList.map((r) => r.id)));
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getCurrencySymbol = (item: any) =>
    formatCurrencySymbol(item?.script?.currency?.symbol, item?.script?.currency?.code || item?.currencyCode);

  const handleDelete = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Closing Rate',
      message: 'Move this closing rate to Recycle Bin?',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        setIsDeleting(true);
        try {
          const res = await apiFetch(`/closing-rates/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error('Delete failed');
          setRatesList((prev) => prev.filter((r) => r.id !== id));
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          void refetchRates();
          toast.success('Closing rate deleted.');
        } catch (err: any) {
          toast.error(err?.message || 'Failed to delete closing rate');
        } finally {
          setIsDeleting(false);
        }
      },
    });
  };

  const handleBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: `Delete ${ids.length} Closing Rates`,
      message: `Move ${ids.length} selected closing rates to Recycle Bin?`,
      confirmLabel: `Delete (${ids.length})`,
      onConfirm: async () => {
        setIsDeleting(true);
        try {
          const res = await apiFetch('/closing-rates/bulk-delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids }),
          });
          if (!res.ok) throw new Error('Bulk delete failed');
          setSelectedIds(new Set());
          void refetchRates();
          toast.success(`Deleted ${ids.length} closing rates.`);
        } catch (err: any) {
          toast.error(err?.message || 'Failed to bulk delete');
        } finally {
          setIsDeleting(false);
        }
      },
    });
  };

  const handleExportExcel = useCallback(async () => {
    setIsExporting(true);
    try {
      let rowsToExport: any[];
      let truncated = false;
      if (selectedIds.size > 0) {
        rowsToExport = ratesList.filter((r) => selectedIds.has(r.id));
      } else {
        const res = await fetchAllFiltered();
        rowsToExport = res.rows;
        truncated = res.truncated;
      }
      if (rowsToExport.length === 0) {
        toast.warning('No closing rates to export.');
        return;
      }
      const cols: ExcelColumnSpec<any>[] = [
        { key: 'rateDate', header: 'Date', width: 14, value: (r) => formatDateToDDMMMYYYY(r.rateDate) },
        { key: 'exchange', header: 'Exchange', width: 12, value: (r) => r.exchange?.code || '' },
        { key: 'securityName', header: 'Security Name', width: 30, value: (r) => r.securityName || r.script?.fullName || '' },
        { key: 'shortCode', header: 'Short Code', width: 14, value: (r) => r.script?.shortName || '' },
        { key: 'expiry', header: 'Expiry', width: 14, value: (r) => formatDateToDDMMMYYYY(r.expiry) || '' },
        { key: 'currency', header: 'Currency', width: 10, value: (r) => r.script?.currency?.code || r.currencyCode || '' },
        { key: 'rate', header: 'Closing Rate', width: 16, align: 'right', numFmt: '#,##0.00', value: (r) => Number(r.rate ?? 0) },
      ];
      await exportTableToExcel({
        filename: `FinTrack_Closing_Rates_${new Date().toISOString().split('T')[0]}.xlsx`,
        sheetName: 'Closing Rates',
        columns: cols,
        rows: rowsToExport,
      });
      if (truncated) toast.warning(`Export capped at ${rowsToExport.length.toLocaleString()} rows.`);
      else toast.success(`Exported ${rowsToExport.length.toLocaleString()} closing rates to Excel.`);
    } catch (err: any) {
      toast.error(err?.message || 'Excel export failed');
    } finally {
      setIsExporting(false);
    }
  }, [selectedIds, ratesList, fetchAllFiltered]);

  const dateFilterOptions = useMemo(() => {
    const src = filterOpts.dates.length > 0
      ? filterOpts.dates
      : Array.from(new Set(ratesList.map((r) => formatDateForInput(r.rateDate)).filter(Boolean))).sort().reverse();
    return src.map((iso) => ({ value: iso, label: formatDateToDDMMMYYYY(iso) }));
  }, [filterOpts.dates, ratesList]);

  const exchangeFilterOptions = useMemo(() => {
    const list = filterOpts.exchanges.length > 0 ? filterOpts.exchanges : exchanges || [];
    return list.map((ex: any) => ({ value: ex.id, label: ex.code, sublabel: ex.name || undefined }));
  }, [filterOpts.exchanges, exchanges]);

  const scriptFilterOptions = useMemo(() => {
    const list = filterOpts.scripts.length > 0 ? filterOpts.scripts : scripts || [];
    return list.map((s: any) => ({ value: s.id, label: s.shortName, sublabel: s.fullName || undefined }));
  }, [filterOpts.scripts, scripts]);

  const securityFilterOptions = useMemo(() => {
    const src = filterOpts.securityNames.length > 0
      ? filterOpts.securityNames
      : Array.from(new Set(ratesList.map((r) => r.securityName).filter(Boolean))).sort();
    return src.map((s) => ({ value: s, label: s }));
  }, [filterOpts.securityNames, ratesList]);

  const expiryFilterOptions = useMemo(() => {
    const src = filterOpts.expiries.length > 0
      ? filterOpts.expiries
      : Array.from(new Set(ratesList.map((r) => r.expiry).filter(Boolean))).sort();
    return src.map((e) => ({ value: e, label: formatDateToDDMMMYYYY(e) || e }));
  }, [filterOpts.expiries, ratesList]);

  // Instant in-memory sorting (zero loading state on sort!)
  const sortedRatesList = useMemo(
    () => (sortKey ? sortRecords(ratesList, sortKey, sortDir) : ratesList),
    [ratesList, sortKey, sortDir]
  );

  const groupedRates = useMemo(() => {
    if (groupBy === 'NONE') return [{ key: '__ALL__', label: '', items: sortedRatesList }];
    const map = new Map<string, { key: string; label: string; items: any[] }>();
    for (const item of sortedRatesList) {
      const k =
        groupBy === 'DATE'
          ? formatDateForInput(item.rateDate) || 'Unknown'
          : item.script?.shortName || item.securityName || 'Unknown';
      const label =
        groupBy === 'DATE'
          ? formatDateToDDMMMYYYY(item.rateDate) || 'Unknown Date'
          : k;
      if (!map.has(k)) map.set(k, { key: k, label, items: [] });
      map.get(k)!.items.push(item);
    }
    return Array.from(map.values());
  }, [sortedRatesList, groupBy]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="border border-slate-200/90 rounded-2xl shadow-xs bg-white overflow-hidden relative flex flex-col flex-1 min-h-0">
      <TableToolbar
        actionSlot={
          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <UniversalTooltip content={selectedIds.size > 0 ? `Export ${selectedIds.size} selected rates to Excel` : 'Export all filtered closing rates to Excel'}>
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={isExporting}
                className="h-8.5 px-2.5 bg-white hover:bg-emerald-50/70 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-lg shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Download className={cn('w-3.5 h-3.5 text-emerald-600', isExporting && 'animate-bounce')} />
                <span className="hidden xl:inline">{isExporting ? 'Exporting…' : selectedIds.size > 0 ? `Export (${selectedIds.size})` : 'Export'}</span>
              </button>
            </UniversalTooltip>
            {actionSlot}
          </div>
        }
        columnSettings={{
          columns: CLOSING_RATE_COLUMNS,
          visibleColumns,
          onChange: setVisibleColumns,
          storageKey: 'fintrack_closing_rates_visible_columns',
        }}
        className="border-0 rounded-none border-b border-slate-200/80 px-4 py-2 shrink-0"
        tableName="Closing Rates"
        records={ratesList}
        searchQuery={searchQuery}
        onSearchChange={(q) => { setSearchQuery(q); setCurrentPage(1); }}
        searchPlaceholder="Search closing rates by security, exchange, expiry..."
        columns={CLOSING_RATE_COLUMNS}
        searchColumn={searchColumn}
        onSearchColumnChange={(col) => { setSearchColumn(col); setCurrentPage(1); }}
        selectedColumns={selectedColumns}
        onSelectedColumnsChange={(cols) => { setSelectedColumns(cols); setCurrentPage(1); }}
        advancedConditions={advancedConditions}
        onAdvancedConditionsChange={(conds) => { setAdvancedConditions(conds); setCurrentPage(1); }}
        selectedCount={selectedIds.size}
        onBulkDelete={handleBulkDelete}
        onClearSelection={() => setSelectedIds(new Set())}
        isDeleting={isDeleting}
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        loadedCount={ratesList.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[25, 50, 100, 200, { value: -1, label: 'All' }]}
        filterSlot={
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
        }
      />

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <TableFilterOverlay visible={isFetchingRates} label="Applying filter…" />
        <div ref={scrollContainerRef} className="fin-table-scroll">
          <table className="data-table data-table-dense w-full">
          <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 shadow-2xs">
            <tr className="whitespace-nowrap">
              <th style={{ width: '40px' }} className="text-center">
                <CustomCheckbox checked={isAllVisibleSelected} onChange={handleToggleSelectAll} />
              </th>
              {visibleColumns.includes('rateDate') && (
                <th onClick={() => handleSort('rateDate')} className="group cursor-pointer hover:bg-slate-100 select-none">
                  <TableColumnHeader
                    label="Date"
                    sortKey="rateDate"
                    activeSortKey={sortKey}
                    sortDir={sortDir || 'desc'}
                    onSort={handleSort}
                    filter={{ label: 'Date', options: dateFilterOptions, selected: dateFilter, onChange: (n) => { setDateFilter(n); setCurrentPage(1); } }}
                  />
                </th>
              )}
              {visibleColumns.includes('exchange.code') && (
                <th onClick={() => handleSort('exchange.code')} className="group cursor-pointer hover:bg-slate-100 select-none">
                  <TableColumnHeader
                    label="Exchange"
                    sortKey="exchange.code"
                    activeSortKey={sortKey}
                    sortDir={sortDir || 'asc'}
                    onSort={handleSort}
                    filter={{ label: 'Exchange', options: exchangeFilterOptions, selected: exchangeFilter, onChange: (n) => { setExchangeFilter(n); setCurrentPage(1); } }}
                  />
                </th>
              )}
              {visibleColumns.includes('securityName') && (
                <th onClick={() => handleSort('securityName')} className="group cursor-pointer hover:bg-slate-100 select-none">
                  <TableColumnHeader
                    label="Security Name"
                    sortKey="securityName"
                    activeSortKey={sortKey}
                    sortDir={sortDir || 'asc'}
                    onSort={handleSort}
                    filter={{ label: 'Security', options: securityFilterOptions, selected: securityNameFilter, onChange: (n) => { setSecurityNameFilter(n); setCurrentPage(1); } }}
                  />
                </th>
              )}
              {visibleColumns.includes('script.shortName') && (
                <th onClick={() => handleSort('script.shortName')} className="group cursor-pointer hover:bg-slate-100 select-none">
                  <TableColumnHeader
                    label="Short Code"
                    sortKey="script.shortName"
                    activeSortKey={sortKey}
                    sortDir={sortDir || 'asc'}
                    onSort={handleSort}
                    filter={{ label: 'Script', options: scriptFilterOptions, selected: scriptFilter, onChange: (n) => { setScriptFilter(n); setCurrentPage(1); } }}
                  />
                </th>
              )}
              {visibleColumns.includes('expiry') && (
                <th onClick={() => handleSort('expiry')} className="group cursor-pointer hover:bg-slate-100 select-none">
                  <TableColumnHeader
                    label="Expiry"
                    sortKey="expiry"
                    activeSortKey={sortKey}
                    sortDir={sortDir || 'asc'}
                    onSort={handleSort}
                    filter={{ label: 'Expiry', options: expiryFilterOptions, selected: expiryFilter, onChange: (n) => { setExpiryFilter(n); setCurrentPage(1); } }}
                  />
                </th>
              )}
              {visibleColumns.includes('rate') && (
                <th onClick={() => handleSort('rate')} className="group text-right cursor-pointer hover:bg-slate-100 select-none">
                  <TableColumnHeader
                    label="Closing Rate"
                    sortKey="rate"
                    activeSortKey={sortKey}
                    sortDir={sortDir || 'desc'}
                    onSort={handleSort}
                    align="right"
                  />
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {isFetchingRates ? (
              Array.from({ length: 12 }).map((_, skIdx) => (
                <tr key={`filter-sk-${skIdx}`} className="pointer-events-none border-b border-slate-100">
                  <td className="text-center px-2 py-2.5">
                    <div className="h-3.5 w-3.5 mx-auto rounded bg-slate-200/80 animate-pulse" />
                  </td>
                  {visibleColumns.map((colKey) => (
                    <td key={colKey} className="px-3 py-2.5">
                      <div
                        className="h-3.5 rounded bg-slate-200/80 animate-pulse"
                        style={{
                          width: colKey === 'securityName' ? '75%' : colKey === 'rate' ? '45%' : '58%',
                        }}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : ratesList.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length + 1} className="py-12 text-center text-slate-400 text-xs">
                  No closing rates match your filters.
                </td>
              </tr>
            ) : (
              groupedRates.map((grp) => {
                const isCollapsed = collapsedGroups.has(grp.key);
                return (
                  <Fragment key={grp.key}>
                    {groupBy !== 'NONE' && (
                      <tr
                        onClick={() => toggleGroup(grp.key)}
                        className="bg-slate-100/80 hover:bg-slate-100 cursor-pointer border-y border-slate-200/80 select-none"
                      >
                        <td colSpan={visibleColumns.length + 1} className="py-1.5 px-3 text-xs font-semibold text-slate-700">
                          <div className="flex items-center gap-2">
                            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
                            {groupBy === 'DATE' ? <Calendar className="w-3.5 h-3.5 text-[#2652C8]" /> : <Layers className="w-3.5 h-3.5 text-[#2652C8]" />}
                            <span>{grp.label}</span>
                            <span className="text-[11px] font-normal text-slate-500">· {grp.items.length} rates</span>
                          </div>
                        </td>
                      </tr>
                    )}
                    {!isCollapsed &&
                      grp.items.map((item) => {
                        const isSelected = selectedIds.has(item.id);
                        return (
                          <tr
                            key={item.id}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setContextMenu({ x: e.clientX, y: e.clientY, row: item });
                            }}
                            className={cn(
                              'hover:bg-blue-50/40 transition-colors cursor-default whitespace-nowrap',
                              isSelected && 'bg-blue-50/60'
                            )}
                          >
                            <td className="text-center" onClick={(e) => e.stopPropagation()}>
                              <CustomCheckbox checked={isSelected} onChange={() => handleToggleSelect(item.id)} />
                            </td>
                            {visibleColumns.includes('rateDate') && (
                              <td className="font-mono text-slate-700">{formatDateToDDMMMYYYY(item.rateDate)}</td>
                            )}
                            {visibleColumns.includes('exchange.code') && (
                              <td className="font-mono text-xs font-medium text-slate-600">{item.exchange?.code || '—'}</td>
                            )}
                            {visibleColumns.includes('securityName') && (
                              <td className="font-medium text-slate-900">{item.securityName || item.script?.fullName || '—'}</td>
                            )}
                            {visibleColumns.includes('script.shortName') && (
                              <td className="font-mono font-medium text-slate-500">{item.script?.shortName || '—'}</td>
                            )}
                            {visibleColumns.includes('expiry') && (
                              <td className="font-mono text-slate-600">{formatDateToDDMMMYYYY(item.expiry) || '—'}</td>
                            )}
                            {visibleColumns.includes('rate') && (
                              <td className="font-semibold text-slate-900 font-mono text-right">
                                {getCurrencySymbol(item)}
                                {formatMoneyNumber(item.rate, item?.script?.currency?.code || item?.currencyCode, 2)}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                  </Fragment>
                );
              })
            )}
            {isInfiniteMode && ratesMeta.hasMore && (
              <>
                {isLoadingMore &&
                  [0, 1, 2].map((skIdx) => (
                    <tr key={`sk-more-${skIdx}`} className="bg-slate-50/40 pointer-events-none">
                      <td colSpan={visibleColumns.length + 1} className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="h-3.5 w-3.5 rounded bg-slate-200/80 animate-pulse shrink-0" />
                          <div className="h-3.5 w-24 rounded bg-slate-200/80 animate-pulse" />
                          <div className="h-3.5 flex-1 max-w-44 rounded bg-slate-200/70 animate-pulse" />
                          <div className="h-3.5 w-20 rounded bg-slate-200/60 animate-pulse hidden sm:block" />
                          <div className="h-3.5 w-24 rounded bg-slate-200/70 animate-pulse ml-auto" />
                        </div>
                      </td>
                    </tr>
                  ))}
                <tr ref={sentinelRef as React.RefObject<HTMLTableRowElement>}>
                  <td colSpan={visibleColumns.length + 1} className="py-3 text-center">
                    {isLoadingMore ? (
                      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-xs font-semibold text-[#2652C8] shadow-2xs">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Loading next 100 rates…</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={loadMore}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-xs font-semibold text-[#2652C8] transition-colors cursor-pointer shadow-2xs"
                      >
                        <span>Load more rates</span>
                      </button>
                    )}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>
        </div>
      </div>

      {/* Unified Footer Bar (NO Sum of Rates!) */}
      <TableFooterBar
        isLoadingMore={isLoadingMore}
        left={
          isInfiniteMode ? (
            <span>
              Total Records: <strong className="text-slate-900">{totalItems.toLocaleString()}</strong>{' '}
              <span className="font-normal text-slate-500">(Showing {ratesList.length.toLocaleString()})</span>
            </span>
          ) : (
            <span>
              Total Records: <strong className="text-slate-900">{totalItems.toLocaleString()}</strong>{' '}
              <span className="font-normal text-slate-500">(Page {currentPage} of {Math.max(1, Math.ceil(totalItems / pageSize))})</span>
            </span>
          )
        }
      />

      <RowContextMenu
        state={contextMenu}
        onClose={() => setContextMenu(null)}
        onEdit={(row) => setEditingItem(row)}
        onDelete={(row) => handleDelete(row.id)}
      />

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
