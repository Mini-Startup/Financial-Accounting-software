'use client';

import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { TradeFormModal } from './TradeFormModal';
import { TradeImportModal } from './TradeImportModal';
import { UniversalPageDropzone } from '../ui/UniversalPageDropzone';
import { TableToolbar } from '../ui/TableToolbar';
import { TableFilterOverlay } from '../ui/TableFilterOverlay';
import { ColumnFilterPopover } from '../ui/ColumnFilterPopover';
import { TableColumnHeader } from '../ui/TableColumnHeader';
import { TableFooterBar } from '../ui/TableFooterBar';
import { RowContextMenu, type RowContextMenuState } from '../ui/RowContextMenu';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { LoadingOverlay } from '../ui/LoadingOverlay';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { UniversalDateRangePicker } from '../ui/UniversalDateRangePicker';
import { UniversalTooltip } from '../ui/UniversalTooltip';
import { apiFetch } from '@/utils/apiClient';
import { useTopBar } from '@/context/TopBarContext';
import { FindAndReplace, type FindReplaceMatchState } from '../ui/FindAndReplace';
import {
  sortRecords,
  replaceValueInRecords,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { Trash2, Plus, UploadCloud, Download, X, Calculator, RefreshCw } from 'lucide-react';
import { notify } from '@/utils/toastNotify';
import { cn } from '@/utils/cn';
import {
  formatDateToDDMMMYYYY,
  formatDateForInput,
  formatSettlementLabel,
  formatShortSettlementCode,
  formatDateRangeDDMMMYYYY,
} from '@/utils/dateUtils';
import { formatCurrencySymbol } from '@/utils/currency';
import { useInfiniteTableData } from '@/hooks/useInfiniteTableData';
import { exportTableToExcel, type ExcelColumnSpec } from '@/lib/excel/tableExcelExport';
import type { PaginationMeta, TradeSummaryStats } from '@/types/api';
import type { ColumnDefinition } from '../ui/ColumnSettingsPopover';

type DateFilterMode = 'ALL' | 'DATE' | 'MONTH' | 'RANGE';

function parseTradeDateString(dateVal: any): { yyyyMmDd: string; yyyyMm: string; time: number } | null {
  if (!dateVal) return null;
  const iso = formatDateForInput(dateVal);
  if (iso) {
    const parts = iso.split('-');
    return {
      yyyyMmDd: iso,
      yyyyMm: `${parts[0]}-${parts[1]}`,
      time: new Date(`${iso}T00:00:00Z`).getTime(),
    };
  }
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return null;
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const yyyyMmDd = `${yyyy}-${mm}-${dd}`;
  return {
    yyyyMmDd,
    yyyyMm: `${yyyy}-${mm}`,
    time: d.getTime(),
  };
}

const TRADE_COLUMNS: ColumnDefinition[] = [
  { key: 'tradeDate', label: 'Date & Trade No', isDefault: true, required: true },
  { key: 'securityName', label: 'Security & Symbol', isDefault: true, required: true },
  { key: 'expiry', label: 'Expiry', isDefault: true, required: true },
  { key: 'transactionType', label: 'Side / Type', isDefault: true, required: true },
  { key: 'quantity', label: 'Quantity', isDefault: true, required: true },
  { key: 'client', label: 'Client & Rate', isDefault: true, required: true },
  { key: 'broker', label: 'Broker', isDefault: true, required: true },
  { key: 'brokerBrokerage', label: 'Broker Brk', isDefault: true },
  { key: 'rate', label: 'Market Rate', isDefault: true },
  { key: 'exchange.code', label: 'Exchange', isDefault: false },
  { key: 'clientRate', label: 'Client Rate', isDefault: false },
  { key: 'brokerRate', label: 'Broker Rate', isDefault: false },
  { key: 'clientBrokerage', label: 'Client Brk', isDefault: false },
  { key: 'tradeType', label: 'Trade Type', isDefault: false },
];

const DEFAULT_VISIBLE_COLUMNS = [
  'tradeDate',
  'securityName',
  'expiry',
  'transactionType',
  'quantity',
  'client',
  'broker',
  'brokerBrokerage',
  'rate',
];

export function TradesPageManager({
  exchanges,
  accounts,
  scripts,
  initialTrades,
  initialMeta,
  initialSummary,
  settlements = [],
  initialExpiries = [],
}: {
  exchanges: any[];
  accounts: any[];
  scripts: any[];
  initialTrades: any[];
  initialMeta?: PaginationMeta;
  initialSummary?: TradeSummaryStats;
  settlements?: any[];
  initialExpiries?: any[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isImportParam = searchParams.get('import') === 'true';
  const isAddParam = searchParams.get('action') === 'add';

  const [isImportModalOpen, setIsImportModalOpen] = useState(isImportParam);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [isAdding, setIsAdding] = useState(isAddParam);
  const [editingTrade, setEditingTrade] = useState<any | null>(null);
  const [viewingTrade, setViewingTrade] = useState<any | null>(null);

  const removeQueryParam = useCallback((paramKey: string) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has(paramKey)) {
      url.searchParams.delete(paramKey);
      const cleanUrl = url.pathname + (url.search ? url.search : '');
      window.history.pushState({}, '', cleanUrl);
    }
  }, []);

  const handleCloseAdd = useCallback(() => {
    setIsAdding(false);
    removeQueryParam('action');
  }, [removeQueryParam]);

  const handleCloseImport = useCallback(() => {
    setIsImportModalOpen(false);
    setDroppedFile(null);
    removeQueryParam('import');
  }, [removeQueryParam]);

  // Synchronize when searchParams change or custom event is received
  useEffect(() => {
    if (isAddParam) {
      setIsAdding(true);
    }
    if (isImportParam) {
      setIsImportModalOpen(true);
    }
  }, [isAddParam, isImportParam]);

  useEffect(() => {
    const handleOpenAdd = () => {
      setIsAdding(true);
    };
    window.addEventListener('fintrack-open-add-trade', handleOpenAdd);
    return () => window.removeEventListener('fintrack-open-add-trade', handleOpenAdd);
  }, []);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [visibleColumns, setVisibleColumns] = useState<string[]>(DEFAULT_VISIBLE_COLUMNS);
  const [expiryList, setExpiryList] = useState<any[]>(initialExpiries || []);
  const [expiryFilter, setExpiryFilter] = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  // Primary business filters (multi-select arrays; empty = All)
  const [settlementFilter, setSettlementFilter] = useState<string>('OPEN');
  const [clientFilter, setClientFilter] = useState<string[]>(() => {
    const v = searchParams.get('clientId');
    return v ? [v] : [];
  });
  const [brokerFilter, setBrokerFilter] = useState<string[]>(() => {
    const v = searchParams.get('brokerId');
    return v ? [v] : [];
  });
  const [scriptFilter, setScriptFilter] = useState<string[]>(() => {
    const v = searchParams.get('scriptId');
    return v ? [v] : [];
  });
  const [contextMenu, setContextMenu] = useState<RowContextMenuState<any> | null>(null);

  const [selectedTrade, setSelectedTrade] = useState<any | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'warning' | 'info' | 'success' | 'security';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    variant: 'danger',
    onConfirm: () => {},
  });
  const [isRecalculating, setIsRecalculating] = useState(false);

  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(['ALL']);
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [exchangeFilter, setExchangeFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [tradeTypeFilter, setTradeTypeFilter] = useState<string[]>([]);
  const [findReplaceMatch, setFindReplaceMatch] = useState<FindReplaceMatchState | null>(null);

  const isOpenTrade = (t: any) =>
    !t.settlementId && !(t.source === 'SYSTEM' && t.tradeType === 'SETTLEMENT');

  // Default date filters unbounded under server pagination so older open trades are never hidden
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Sorting & Pagination (-1 = All with dynamic infinite scroll, 100 rows per fetch)
  const [sortKey, setSortKey] = useState<string | null>('tradeDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(-1);
  const [isDeleting, setIsDeleting] = useState(false);

  const isInfiniteMode = pageSize === -1;

  // Map exchange codes selected in UI to IDs for backend query
  const exchangeIdsForApi = useMemo(() => {
    if (exchangeFilter.length === 0) return [];
    const codeSet = new Set(exchangeFilter.map((c) => c.toUpperCase()));
    return (exchanges || [])
      .filter((ex) => codeSet.has(String(ex.code).toUpperCase()))
      .map((ex) => ex.id);
  }, [exchangeFilter, exchanges]);

  const queryParams = useMemo(
    () => ({
      settlementId: settlementFilter || 'OPEN',
      accountIds: clientFilter,
      brokerIds: brokerFilter,
      scriptIds: scriptFilter,
      exchangeIds: exchangeIdsForApi,
      sides: typeFilter,
      tradeTypes: tradeTypeFilter,
      sources: sourceFilter,
      expiries: expiryFilter,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      search: searchQuery.trim() || undefined,
      advancedConditions:
        advancedConditions.length > 0 ? JSON.stringify(advancedConditions) : undefined,
    }),
    [
      settlementFilter,
      clientFilter,
      brokerFilter,
      scriptFilter,
      exchangeIdsForApi,
      typeFilter,
      tradeTypeFilter,
      sourceFilter,
      expiryFilter,
      fromDate,
      toDate,
      searchQuery,
      advancedConditions,
    ]
  );

  const {
    items: trades,
    setItems: setTrades,
    meta: tradesMeta,
    summary: tradesSummary,
    isLoading: isFetchingTrades,
    isLoadingMore,
    sentinelRef,
    loadMore,
    refetch: refetchTrades,
    fetchAllFiltered,
  } = useInfiniteTableData<any, TradeSummaryStats>({
    endpoint: '/trades',
    params: queryParams,
    initialData: initialTrades,
    initialMeta,
    initialSummary,
    chunkSize: 100,
    infinite: isInfiniteMode,
    page: currentPage,
    pageSize: isInfiniteMode ? 100 : pageSize,
    scrollRootRef: scrollContainerRef,
  });

  // Compatibility shims for existing handlers
  const addEntity = useCallback((item: any) => {
    setTrades((prev) => [item, ...prev]);
    void refetchTrades();
  }, [setTrades, refetchTrades]);
  const updateEntity = useCallback((id: string, item: any) => {
    setTrades((prev) => prev.map((t) => (t.id === id ? item : t)));
    void refetchTrades();
  }, [setTrades, refetchTrades]);
  const removeEntity = useCallback((id: string) => {
    setTrades((prev) => prev.filter((t) => t.id !== id));
    void refetchTrades();
  }, [setTrades, refetchTrades]);
  const syncWithServer = useCallback((next?: any[]) => {
    if (Array.isArray(next)) setTrades(next);
    void refetchTrades();
  }, [setTrades, refetchTrades]);

  // Clear stale selections whenever filters/search change
  useEffect(() => {
    setSelectedIds(new Set());
  }, [settlementFilter, clientFilter, brokerFilter, scriptFilter, exchangeFilter, typeFilter, tradeTypeFilter, sourceFilter, expiryFilter, fromDate, toDate, searchQuery]);
  const [batchDeleteModal, setBatchDeleteModal] = useState<{
    isOpen: boolean;
    total: number;
    deleted: number;
    phase: 'CONFIRM' | 'DELETING' | 'DONE';
    error?: string;
  } | null>(null);

  const { setTopBar, resetTopBar } = useTopBar();

  const handleRecalculateBrokerage = useCallback(() => {
    setConfirmDialog({
      isOpen: true,
      title: 'Recalculate Open Positions Brokerage',
      message:
        'Recalculate client brokerage, client net rate, and profit total for all unsettled Open Position trades using your latest Brokerage Rules? Carry Forward, Backforward, and settled trades will remain untouched.',
      confirmLabel: 'Recalculate Now',
      variant: 'info',
      onConfirm: async () => {
        setIsRecalculating(true);
        try {
          const res = await apiFetch('/trades/recalculate-brokerage', {
            method: 'POST',
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.message || data.error || 'Failed to recalculate brokerage');
          }
          const tradesRes = await apiFetch('/trades');
          if (tradesRes.ok) {
            const freshTrades = await tradesRes.json();
            if (Array.isArray(freshTrades)) {
              syncWithServer(freshTrades);
            }
          }
          router.refresh();
          notify.success(
            `Recalculated brokerage across ${data.totalProcessed || 0} open trades (${data.updatedCount || 0} updated).`
          );
        } catch (err: any) {
          notify.error(err.message || 'Failed to recalculate brokerage');
        } finally {
          setIsRecalculating(false);
        }
      },
    });
  }, [router, syncWithServer]);

  // Keep unified TopBar clean with just the page title; action buttons live inside the main TableToolbar header
  useEffect(() => {
    setTopBar({
      title: 'Trades',
    });

    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  // Sync state with query parameters (e.g. sidebar links)
  useEffect(() => {
    if (isImportParam) {
      setIsImportModalOpen(true);
    }
  }, [isImportParam]);

  // Update local trades list when initialTrades changes
  useEffect(() => {
    syncWithServer(initialTrades);
  }, [initialTrades, syncWithServer]);

  // Load active contract expiries from ExpiryDate master
  const fetchExpiries = useCallback(async () => {
    try {
      const res = await apiFetch('/expiry-dates?activeOnly=true');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setExpiryList(data);
        }
      }
    } catch (err) {
      console.error('Failed to load active expiry dates:', err);
    }
  }, []);

  useEffect(() => {
    fetchExpiries();
    const handleExpiriesUpdated = () => {
      fetchExpiries();
    };
    window.addEventListener('expiry-dates-updated', handleExpiriesUpdated);
    return () => window.removeEventListener('expiry-dates-updated', handleExpiriesUpdated);
  }, [fetchExpiries]);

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

  const clients = useMemo(
    () =>
      (accounts || []).filter((a) => {
        const name = (a.group?.name || a.groupName || (typeof a.group === 'string' ? a.group : '') || '').toLowerCase().trim();
        return name === 'sundry debtors';
      }),
    [accounts]
  );
  const brokers = useMemo(
    () =>
      (accounts || []).filter((a) => {
        const name = (a.group?.name || a.groupName || (typeof a.group === 'string' ? a.group : '') || '').toLowerCase().trim();
        return name === 'sundry creditors';
      }),
    [accounts]
  );

  const exchangeOptions = useMemo(() => [
    { value: '', label: 'All Exchanges' },
    ...exchanges.map((ex) => ({ value: ex.code, label: ex.code })),
  ], [exchanges]);

  const settlementOptions = useMemo(() => [
    { value: 'OPEN', label: 'Open Positions' },
    { value: 'ALL', label: 'All Trades' },
    ...(settlements || []).map((s: any) => ({
      value: s.id,
      label: formatSettlementLabel(s),
    })),
  ], [settlements]);

  const scriptOptions = useMemo(() => [
    { value: '', label: 'All Scripts' },
    ...(scripts || []).map((s: any) => ({
      value: s.id,
      label: `${s.fullName || s.shortName} (${s.shortName})`,
    })),
  ], [scripts]);

  const clientOptions = useMemo(() => [
    { value: '', label: 'All Clients' },
    ...clients.map((c: any) => ({
      value: c.id,
      label: `${c.name} (${c.code})`,
    })),
  ], [clients]);

  const brokerOptions = useMemo(() => [
    { value: '', label: 'All Brokers' },
    ...brokers.map((b: any) => ({
      value: b.id,
      label: `${b.name} (${b.code})`,
    })),
  ], [brokers]);

  const expiryFilterOptions = useMemo(() => {
    const byIso = new Map<string, string>();
    for (const exp of expiryList || []) {
      const iso = formatDateForInput(exp.normalizedDate || exp.expiryDate || exp.date);
      if (iso && !byIso.has(iso)) byIso.set(iso, iso);
    }
    for (const t of trades || []) {
      if (t.expiry) {
        const iso = formatDateForInput(t.expiry);
        if (iso && !byIso.has(iso)) byIso.set(iso, iso);
      }
    }
    const sortedIsos = Array.from(byIso.keys()).sort((a, b) => b.localeCompare(a));
    return [
      { value: '', label: 'All Expiries' },
      ...sortedIsos.map((iso) => ({
        value: iso,
        label: formatDateToDDMMMYYYY(iso),
      })),
    ];
  }, [expiryList, trades]);

  const typeOptions = useMemo(() => [
    { value: '', label: 'All' },
    { value: 'BUY', label: 'BUY' },
    { value: 'SELL', label: 'SELL' },
  ], []);

  const tradeTypeOptions = useMemo(() => [
    { value: '', label: 'All Trade Types' },
    { value: 'INTERNAL', label: 'Internal' },
    { value: 'CARRY_FORWARD', label: 'Carry Forward' },
    { value: 'BACK_FORWARD', label: 'Back Forward' },
    { value: 'SETTLEMENT', label: 'Settlement' },
  ], []);

  const sourceOptions = useMemo(() => [
    { value: 'IMPORT', label: 'Import' },
    { value: 'MANUAL', label: 'Manual' },
    { value: 'SYSTEM', label: 'System' },
  ], []);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc');
      if (sortDir === 'desc') setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  // Server-backed filters + instant client-side sorting (zero loading flash on sort!)
  const filteredTrades = trades;
  const totalItems = tradesMeta.total ?? trades.length;
  const paginatedTrades = useMemo(
    () => (sortKey ? sortRecords(trades, sortKey, sortDir) : trades),
    [trades, sortKey, sortDir]
  );

  // DB-wide summary stats (clientRate ONLY; falls back cleanly if summary absent)
  const visibleStats = useMemo(() => {
    if (tradesSummary) {
      return {
        buyQty: tradesSummary.buyQty,
        sellQty: tradesSummary.sellQty,
        buyAvg: tradesSummary.buyAvg,
        sellAvg: tradesSummary.sellAvg,
        netQty: tradesSummary.netQty,
        netAvg: tradesSummary.netAvg,
        totalProfit: 0,
        count: tradesSummary.count,
      };
    }
    let buyQty = 0;
    let sellQty = 0;
    let buyValue = 0;
    let sellValue = 0;
    let totalProfit = 0;

    for (const t of trades) {
      const qty = Math.abs(Number(t.quantity) || 0);
      const rate = Number(t.clientRate) || 0;
      if (t.transactionType === 'BUY') {
        buyQty += qty;
        buyValue += qty * rate;
      } else {
        sellQty += qty;
        sellValue += qty * rate;
      }
      totalProfit += Number(t.profitTotal) || 0;
    }
    const netQty = buyQty - sellQty;
    return {
      buyQty,
      sellQty,
      buyAvg: buyQty > 0 ? buyValue / buyQty : 0,
      sellAvg: sellQty > 0 ? sellValue / sellQty : 0,
      netQty,
      netAvg: netQty !== 0 ? Math.abs((buyValue - sellValue) / netQty) : null,
      totalProfit,
      count: totalItems,
    };
  }, [tradesSummary, trades, totalItems]);

  // Export selected rows OR all matching DB rows to Excel (.xlsx)
  const handleExportExcel = useCallback(async () => {
    setIsExporting(true);
    try {
      let rowsToExport: any[];
      let truncated = false;
      if (selectedIds.size > 0) {
        rowsToExport = trades.filter((t) => selectedIds.has(t.id));
      } else {
        const result = await fetchAllFiltered();
        rowsToExport = result.rows;
        truncated = result.truncated;
      }

      if (rowsToExport.length === 0) {
        notify.warning('No trades to export.');
        return;
      }

      const colSpecs: ExcelColumnSpec<any>[] = [
        { key: 'tradeDate', header: 'Trade Date', width: 14, value: (t) => formatDateToDDMMMYYYY(t.tradeDate) },
        { key: 'tradeNumber', header: 'Trade No', width: 22, value: (t) => t.tradeNumber || '' },
        { key: 'securityName', header: 'Security Name', width: 28, value: (t) => t.securityName || t.script?.fullName || t.script?.shortName || '' },
        { key: 'symbol', header: 'Short Code', width: 12, value: (t) => t.script?.shortName || '' },
        { key: 'exchange', header: 'Exchange', width: 12, value: (t) => t.exchange?.code || '' },
        { key: 'expiry', header: 'Expiry', width: 14, value: (t) => formatDateToDDMMMYYYY(t.expiry) || '' },
        { key: 'side', header: 'Side', width: 8, align: 'center', value: (t) => t.transactionType },
        { key: 'tradeType', header: 'Trade Type', width: 15, value: (t) => t.tradeType || '' },
        { key: 'source', header: 'Source', width: 10, value: (t) => t.source || '' },
        { key: 'quantity', header: 'Quantity', width: 12, align: 'right', numFmt: '#,##0', value: (t) => Math.abs(Number(t.quantity) || 0) },
        { key: 'client', header: 'Client', width: 18, value: (t) => t.account?.code || t.account?.name || '' },
        { key: 'clientRate', header: 'Client Rate', width: 14, align: 'right', numFmt: '#,##0.00', value: (t) => t.clientRate ?? null },
        { key: 'broker', header: 'Broker', width: 18, value: (t) => t.broker?.code || t.broker?.name || '' },
        { key: 'brokerBrokerage', header: 'Broker Brk', width: 14, align: 'right', numFmt: '#,##0.00', value: (t) => t.brokerBrokerage ?? 0 },
        { key: 'rate', header: 'Market Rate', width: 14, align: 'right', numFmt: '#,##0.00', value: (t) => t.rate ?? 0 },
        { key: 'brokerRate', header: 'Broker Rate', width: 14, align: 'right', numFmt: '#,##0.00', value: (t) => t.brokerRate ?? null },
        { key: 'clientBrokerage', header: 'Client Brk', width: 14, align: 'right', numFmt: '#,##0.00', value: (t) => t.clientBrokerage ?? 0 },
      ];

      await exportTableToExcel({
        filename: `FinTrack_Trades_${new Date().toISOString().split('T')[0]}.xlsx`,
        sheetName: 'Trades',
        columns: colSpecs,
        rows: rowsToExport,
        summaryLines: [
          { label: 'Total Trades Exported', value: rowsToExport.length },
          { label: 'Buy Qty', value: visibleStats.buyQty },
          { label: 'Sell Qty', value: visibleStats.sellQty },
          { label: 'Net Qty', value: visibleStats.netQty },
          { label: 'Buy Avg (Client Rate)', value: Number(visibleStats.buyAvg.toFixed(2)) },
          { label: 'Sell Avg (Client Rate)', value: Number(visibleStats.sellAvg.toFixed(2)) },
          { label: 'Net Avg', value: visibleStats.netAvg != null ? Number(visibleStats.netAvg.toFixed(2)) : '—' },
        ],
      });

      if (truncated) {
        notify.warning(`Export capped at ${rowsToExport.length.toLocaleString()} rows.`);
      } else {
        notify.success(`Exported ${rowsToExport.length.toLocaleString()} trades to Excel.`);
      }
    } catch (err: any) {
      notify.error(err?.message || 'Excel export failed');
    } finally {
      setIsExporting(false);
    }
  }, [selectedIds, trades, fetchAllFiltered, visibleStats]);

  // Find & Replace handlers
  const handleReplaceOne = (rowIndex: number, columnKey: string, newValue: string) => {
    const target = paginatedTrades[rowIndex];
    if (!target) return;
    setTrades((prev) =>
      prev.map((t) => (t.id === target.id ? { ...t, [columnKey]: newValue } : t))
    );
    notify.success(`Updated ${columnKey}`);
  };

  const handleReplaceAll = (columnKey: string, findVal: string, replaceVal: string) => {
    const { updatedRecords, count } = replaceValueInRecords(trades, columnKey, findVal, replaceVal, true);
    setTrades(updatedRecords);
    notify.success(`Replaced ${count} occurrences in ${columnKey}`);
  };

  // Selection handlers
  const isAllVisibleSelected =
    paginatedTrades.length > 0 &&
    paginatedTrades.every((t) => selectedIds.has(t.id));

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        paginatedTrades.forEach((t) => next.delete(t.id));
      } else {
        paginatedTrades.forEach((t) => next.add(t.id));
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
    const tradeToDelete = trades.find((t) => t.id === id);
    const isLocked = Boolean(
      tradeToDelete?.settlementId != null ||
      (tradeToDelete?.source === 'SYSTEM' && (
        tradeToDelete?.tradeType === 'CARRY_FORWARD' ||
        tradeToDelete?.tradeType === 'BACK_FORWARD' ||
        tradeToDelete?.tradeType === 'SETTLEMENT'
      ))
    );
    if (isLocked) {
      notify.error('Locked Trade', {
        description: 'Settlement-generated trades are locked and cannot be deleted.',
      });
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Trade',
      message: 'Are you sure you want to delete this trade?',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const res = await apiFetch(`/trades/${id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            removeEntity(id);
            notify.success('Trade deleted successfully');
          } else {
            const err = await res.json().catch(() => ({}));
            notify.error(err.message || 'Server failed to delete trade');
          }
        } catch (e: any) {
          notify.error(e.message || 'Failed to sync deletion with server');
        }
      },
    });
  };

  const handleBulkDelete = () => {
    const count = selectedIds.size;
    if (count === 0) return;

    // Check if any selected trade is locked
    const lockedCount = trades.filter(
      (t) =>
        selectedIds.has(t.id) &&
        (t.settlementId != null || (t.source === 'SYSTEM' && ['CARRY_FORWARD', 'BACK_FORWARD', 'SETTLEMENT'].includes(t.tradeType)))
    ).length;

    if (lockedCount > 0) {
      notify.error('Locked Trades Selected', {
        description: `Cannot delete selection: ${lockedCount} settlement trade(s) are locked.`,
      });
      return;
    }

    setBatchDeleteModal({
      isOpen: true,
      total: count,
      deleted: 0,
      phase: 'CONFIRM',
    });
  };

  const executeBatchDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setIsDeleting(true);
    setBatchDeleteModal({
      isOpen: true,
      total: ids.length,
      deleted: 0,
      phase: 'DELETING',
    });

    const CHUNK_SIZE = 100;
    const deletedSet = new Set<string>();
    let totalDeleted = 0;

    try {
      for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
        const chunk = ids.slice(i, i + CHUNK_SIZE);
        const res = await apiFetch('/trades/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: chunk }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'Batch delete failed');
        }

        const data = await res.json();
        const chunkDeletedIds: string[] = Array.isArray(data.deletedIds) ? data.deletedIds : chunk;
        chunkDeletedIds.forEach((id) => deletedSet.add(id));
        totalDeleted += data.deletedCount ?? chunkDeletedIds.length;

        setBatchDeleteModal({
          isOpen: true,
          total: ids.length,
          deleted: Math.min(ids.length, totalDeleted),
          phase: 'DELETING',
        });
      }

      if (deletedSet.size > 0) {
        setTrades((prev) => prev.filter((t) => !deletedSet.has(t.id)));
      }
      setSelectedIds(new Set());
      setBatchDeleteModal({
        isOpen: true,
        total: ids.length,
        deleted: totalDeleted,
        phase: 'DONE',
      });
      notify.success(`${totalDeleted} trades deleted successfully`);
      setTimeout(() => {
        setBatchDeleteModal(null);
      }, 900);
    } catch (err: any) {
      setBatchDeleteModal((prev) =>
        prev
          ? { ...prev, phase: 'CONFIRM', error: err.message || 'Failed to delete some trades on server' }
          : null
      );
      if (deletedSet.size > 0) {
        setTrades((prev) => prev.filter((t) => !deletedSet.has(t.id)));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          deletedSet.forEach((id) => next.delete(id));
          return next;
        });
      }
      notify.error(err.message || 'Failed to delete selected trades');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = (savedTrade?: any) => {
    if (savedTrade && savedTrade.id) {
      if (editingTrade || viewingTrade) {
        updateEntity(savedTrade.id, savedTrade);
      } else {
        addEntity(savedTrade);
      }
    }
  };

  const renderWithDiff = (colKey: string, currentVal: any, isActiveMatch: boolean) => {
    const rawText = String(currentVal ?? '');
    if (!isActiveMatch || findReplaceMatch?.targetColumn !== colKey || !findReplaceMatch?.findText.trim()) {
      return currentVal;
    }
    const isReplaceActive = Boolean(findReplaceMatch.replaceText && findReplaceMatch.replaceText.trim().length > 0);
    if (!isReplaceActive) {
      return (
        <span className="bg-amber-200 text-amber-950 font-bold px-1.5 py-0.5 rounded shadow-2xs">
          {rawText || '—'}
        </span>
      );
    }
    let preview = rawText;
    try {
      const regex = new RegExp(findReplaceMatch.findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      preview = rawText.replace(regex, findReplaceMatch.replaceText);
    } catch {
      preview = findReplaceMatch.replaceText;
    }
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs">
        <span className="line-through text-red-600 bg-red-50 px-1 py-0.5 rounded opacity-75">{rawText || '—'}</span>
        <span className="text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded font-bold shadow-2xs">→ {preview}</span>
      </span>
    );
  };

  return (
    <div className="relative h-[calc(100vh-4.25rem)] flex flex-col">
      {isDeleting && <LoadingOverlay message="Deleting selected trades..." />}

      {/* Table Container Card (Sticky Toolbar -> Sticky Filters -> Scrollable Rows -> Sticky Footer) */}
      <div className="border border-slate-200/90 rounded-2xl shadow-xs bg-white overflow-hidden relative flex flex-col flex-1 min-h-0">
        <TableToolbar
          tableName="Trades"
          records={trades}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setCurrentPage(1);
          }}
          searchPlaceholder="Search trades (supports OR via comma/space: e.g. TCS, INFY)..."
          columns={TRADE_COLUMNS}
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
          columnSettings={{
            columns: TRADE_COLUMNS,
            visibleColumns,
            onChange: setVisibleColumns,
            storageKey: 'fintrack_trades_visible_columns',
          }}
          selectedCount={selectedIds.size}
          onBulkDelete={handleBulkDelete}
          onClearSelection={() => setSelectedIds(new Set())}
          isDeleting={isDeleting}
          compactSearch={true}
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          loadedCount={trades.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[25, 50, 100, 200, { value: -1, label: 'All' }]}
          className="border-0 rounded-none border-b border-slate-200/80 px-4 py-2 shrink-0"
          actionSlot={
            <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <UniversalTooltip content={selectedIds.size > 0 ? `Export ${selectedIds.size} selected trades to Excel` : 'Export all filtered trades to Excel'}>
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
              <UniversalTooltip content="Recalculate client brokerage on all Open Position trades">
                <button
                  type="button"
                  onClick={handleRecalculateBrokerage}
                  disabled={isRecalculating}
                  className="h-8.5 px-2.5 bg-white hover:bg-blue-50/70 text-[#2652C8] border border-blue-200 text-xs font-semibold rounded-lg shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Calculator className={cn('w-3.5 h-3.5 text-[#2652C8]', isRecalculating && 'animate-spin')} />
                  <span className="hidden 2xl:inline">{isRecalculating ? 'Recalculating…' : 'Recalculate Brk'}</span>
                  <span className="2xl:hidden hidden xl:inline">{isRecalculating ? '…' : 'Recalc'}</span>
                </button>
              </UniversalTooltip>
              <UniversalTooltip content="Bulk import trades from Excel or CSV file">
                <button
                  type="button"
                  onClick={() => {
                    const url = new URL(window.location.href);
                    url.searchParams.set('import', 'true');
                    window.history.pushState({}, '', url.toString());
                    setIsImportModalOpen(true);
                  }}
                  className="h-8.5 px-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden xl:inline">Import</span>
                </button>
              </UniversalTooltip>
              <UniversalTooltip content="Add a new trade entry (Alt+N)">
                <button
                  type="button"
                  onClick={() => setIsAdding(true)}
                  className="h-8.5 px-3 bg-[#2652C8] hover:bg-[#1F42A3] text-white text-xs font-semibold rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Add Trade</span>
                </button>
              </UniversalTooltip>
            </div>
          }
        />

        {/* Secondary Multi-Select Filter Shelf: Single crisp row — zero clutter, zero wasted space */}
        <div className="px-4 py-1.5 bg-slate-50/70 border-b border-slate-200/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {/* 1-Click Side Segmented Control: All / BUY / SELL */}
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200/80 shrink-0 select-none">
            <UniversalTooltip content="Show all BUY and SELL trades">
              <button
                type="button"
                onClick={() => {
                  setTypeFilter([]);
                  setCurrentPage(1);
                }}
                className={cn(
                  'px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer',
                  typeFilter.length === 0
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900'
                )}
              >
                All
              </button>
            </UniversalTooltip>
            <UniversalTooltip content="Filter only BUY trades">
              <button
                type="button"
                onClick={() => {
                  setTypeFilter(['BUY']);
                  setCurrentPage(1);
                }}
                className={cn(
                  'px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer',
                  typeFilter.length === 1 && typeFilter[0] === 'BUY'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-emerald-700 hover:bg-emerald-50'
                )}
              >
                BUY
              </button>
            </UniversalTooltip>
            <UniversalTooltip content="Filter only SELL trades">
              <button
                type="button"
                onClick={() => {
                  setTypeFilter(['SELL']);
                  setCurrentPage(1);
                }}
                className={cn(
                  'px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer',
                  typeFilter.length === 1 && typeFilter[0] === 'SELL'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-rose-700 hover:bg-rose-50'
                )}
              >
                SELL
              </button>
            </UniversalTooltip>
          </div>

          {/* Settlement Dropdown */}
          <div className="w-36 shrink-0">
            <UniversalDropdown
              options={settlementOptions}
              value={settlementFilter}
              onChange={(val) => {
                const nextVal = val || 'OPEN';
                setSettlementFilter(nextVal);
                if (nextVal !== 'OPEN') {
                  setFromDate('');
                  setToDate('');
                } else {
                  const openTrades = (trades || []).filter((t: any) => isOpenTrade(t) && t.tradeDate);
                  if (openTrades.length > 0) {
                    setFromDate(
                      openTrades.reduce((min: string, t: any) => {
                        const parts = parseTradeDateString(t.tradeDate);
                        if (!parts) return min;
                        return !min || parts.yyyyMmDd < min ? parts.yyyyMmDd : min;
                      }, '')
                    );
                    setToDate(
                      openTrades.reduce((max: string, t: any) => {
                        const parts = parseTradeDateString(t.tradeDate);
                        if (!parts) return max;
                        return !max || parts.yyyyMmDd > max ? parts.yyyyMmDd : max;
                      }, '')
                    );
                  } else {
                    setFromDate('');
                    setToDate('');
                  }
                }
                setCurrentPage(1);
              }}
              placeholder="Settlement"
              searchable={true}
            />
          </div>

          <div className="h-4 w-px bg-slate-200 mx-0.5 shrink-0" />

          <ColumnFilterPopover
            variant="button"
            label="Exchange"
            placeholder="Exchange"
            options={exchangeOptions.filter((o) => o.value !== '')}
            selected={exchangeFilter}
            onChange={(next) => {
              setExchangeFilter(next);
              setCurrentPage(1);
            }}
          />
          <ColumnFilterPopover
            variant="button"
            label="Expiry"
            placeholder="Expiry"
            options={expiryFilterOptions.filter((o) => o.value !== '')}
            selected={expiryFilter}
            onChange={(next) => {
              setExpiryFilter(next);
              setCurrentPage(1);
            }}
          />
          <ColumnFilterPopover
            variant="button"
            label="Script"
            placeholder="Script"
            options={scriptOptions.filter((o) => o.value !== '')}
            selected={scriptFilter}
            onChange={(next) => {
              setScriptFilter(next);
              setCurrentPage(1);
            }}
          />
          <ColumnFilterPopover
            variant="button"
            label="Client"
            placeholder="Client"
            options={clientOptions.filter((o) => o.value !== '')}
            selected={clientFilter}
            onChange={(next) => {
              setClientFilter(next);
              setCurrentPage(1);
            }}
          />
          <ColumnFilterPopover
            variant="button"
            label="Broker"
            placeholder="Broker"
            options={brokerOptions.filter((o) => o.value !== '')}
            selected={brokerFilter}
            onChange={(next) => {
              setBrokerFilter(next);
              setCurrentPage(1);
            }}
          />
          <ColumnFilterPopover
            variant="button"
            label="Flags"
            placeholder="Flags"
            options={tradeTypeOptions.filter((o) => o.value !== '')}
            selected={tradeTypeFilter}
            onChange={(next) => {
              setTradeTypeFilter(next);
              setCurrentPage(1);
            }}
          />
          <div className="w-52 shrink-0 ml-auto">
            <UniversalDateRangePicker
              startDate={fromDate}
              endDate={toDate}
              onChange={({ startDate, endDate }) => {
                setFromDate(startDate);
                setToDate(endDate);
                setCurrentPage(1);
              }}
              placeholder="Date Range"
              compact={true}
            />
          </div>

          {(settlementFilter !== 'OPEN' || clientFilter.length > 0 || brokerFilter.length > 0 || scriptFilter.length > 0 || exchangeFilter.length > 0 || typeFilter.length > 0 || tradeTypeFilter.length > 0 || expiryFilter.length > 0 || fromDate || toDate) && (
            <UniversalTooltip content="Reset all active filters to default">
              <button
                type="button"
                onClick={() => {
                  setSettlementFilter('OPEN');
                  setClientFilter([]);
                  setBrokerFilter([]);
                  setScriptFilter([]);
                  setExchangeFilter([]);
                  setTypeFilter([]);
                  setTradeTypeFilter([]);
                  setExpiryFilter([]);
                  setFromDate('');
                  setToDate('');
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="h-8 px-2.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 flex items-center gap-1 cursor-pointer transition shrink-0 whitespace-nowrap"
              >
                <X className="w-3 h-3 text-slate-400" />
                <span>Reset</span>
              </button>
            </UniversalTooltip>
          )}
        </div>

        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
          <TableFilterOverlay visible={isFetchingTrades} label="Applying filter…" />
          <div ref={scrollContainerRef} className="fin-table-scroll">
            <table className="data-table data-table-dense w-full text-xs">
            <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 shadow-2xs">
              <tr className="whitespace-nowrap">
                <th style={{ width: '36px' }} className="text-center">
                  <CustomCheckbox
                    checked={isAllVisibleSelected}
                    onChange={handleToggleSelectAll}
                  />
                </th>
                {visibleColumns.includes('tradeDate') && (
                  <th
                    onClick={() => handleSort('tradeDate')}
                    className="group cursor-pointer hover:bg-slate-100 select-none"
                  >
                    <TableColumnHeader
                      label="Date & Trade No"
                      sortKey="tradeDate"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                    />
                  </th>
                )}
                {visibleColumns.includes('exchange.code') && (
                  <th
                    onClick={() => handleSort('exchange.code')}
                    className="group cursor-pointer hover:bg-slate-100 select-none"
                  >
                    <TableColumnHeader
                      label="Exchange"
                      sortKey="exchange.code"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      filter={{
                        label: 'Exchange',
                        options: exchangeOptions.filter((o) => o.value !== ''),
                        selected: exchangeFilter,
                        onChange: (next) => { setExchangeFilter(next); setCurrentPage(1); },
                      }}
                    />
                  </th>
                )}
                {visibleColumns.includes('securityName') && (
                  <th
                    onClick={() => handleSort('securityName')}
                    className="group cursor-pointer hover:bg-slate-100 select-none"
                  >
                    <TableColumnHeader
                      label="Security & Symbol"
                      sortKey="securityName"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      filterSections={[
                        {
                          id: 'script',
                          label: 'Script',
                          options: scriptOptions.filter((o) => o.value !== ''),
                          selected: scriptFilter,
                          onChange: (next) => { setScriptFilter(next); setCurrentPage(1); },
                        },
                        {
                          id: 'exchange',
                          label: 'Exchange',
                          options: exchangeOptions.filter((o) => o.value !== ''),
                          selected: exchangeFilter,
                          onChange: (next) => { setExchangeFilter(next); setCurrentPage(1); },
                        },
                      ]}
                    />
                  </th>
                )}
                {visibleColumns.includes('expiry') && (
                  <th
                    onClick={() => handleSort('expiry')}
                    className="group cursor-pointer hover:bg-slate-100 select-none"
                  >
                    <TableColumnHeader
                      label="Expiry"
                      sortKey="expiry"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      filter={{
                        label: 'Expiry',
                        options: expiryFilterOptions.filter((o) => o.value !== ''),
                        selected: expiryFilter,
                        onChange: (next) => { setExpiryFilter(next); setCurrentPage(1); },
                      }}
                    />
                  </th>
                )}
                {visibleColumns.includes('transactionType') && (
                  <th
                    onClick={() => handleSort('transactionType')}
                    className="group cursor-pointer hover:bg-slate-100 select-none"
                  >
                    <TableColumnHeader
                      label="Side / Type"
                      sortKey="transactionType"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      filterSections={[
                        {
                          id: 'side',
                          label: 'Side',
                          options: typeOptions.filter((o) => o.value !== ''),
                          selected: typeFilter,
                          onChange: (next) => { setTypeFilter(next); setCurrentPage(1); },
                        },
                        {
                          id: 'type',
                          label: 'Type',
                          options: tradeTypeOptions.filter((o) => o.value !== ''),
                          selected: tradeTypeFilter,
                          onChange: (next) => { setTradeTypeFilter(next); setCurrentPage(1); },
                        },
                        {
                          id: 'source',
                          label: 'Source',
                          options: sourceOptions,
                          selected: sourceFilter,
                          onChange: (next) => { setSourceFilter(next); setCurrentPage(1); },
                        },
                      ]}
                    />
                  </th>
                )}
                {visibleColumns.includes('quantity') && (
                  <th
                    className="group text-left cursor-pointer hover:bg-slate-100 select-none"
                    onClick={() => handleSort('quantity')}
                  >
                    <TableColumnHeader
                      label="Quantity"
                      sortKey="quantity"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                    />
                  </th>
                )}
                {visibleColumns.includes('client') && (
                  <th
                    onClick={() => handleSort('account.code')}
                    className="group cursor-pointer hover:bg-slate-100 select-none"
                  >
                    <TableColumnHeader
                      label="Client & Rate"
                      sortKey="account.code"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      filter={{
                        label: 'Client',
                        options: clientOptions.filter((o) => o.value !== ''),
                        selected: clientFilter,
                        onChange: (next) => { setClientFilter(next); setCurrentPage(1); },
                      }}
                    />
                  </th>
                )}
                {visibleColumns.includes('broker') && (
                  <th
                    onClick={() => handleSort('broker.code')}
                    className="group cursor-pointer hover:bg-slate-100 select-none"
                  >
                    <TableColumnHeader
                      label="Broker"
                      sortKey="broker.code"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      filter={{
                        label: 'Broker',
                        options: brokerOptions.filter((o) => o.value !== ''),
                        selected: brokerFilter,
                        onChange: (next) => { setBrokerFilter(next); setCurrentPage(1); },
                      }}
                    />
                  </th>
                )}
                {visibleColumns.includes('brokerBrokerage') && (
                  <th
                    className="group text-left cursor-pointer hover:bg-slate-100 select-none font-semibold text-slate-600"
                    onClick={() => handleSort('brokerBrokerage')}
                  >
                    <TableColumnHeader
                      label="Broker Brk"
                      sortKey="brokerBrokerage"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                    />
                  </th>
                )}
                {visibleColumns.includes('rate') && (
                  <th
                    className="group text-left cursor-pointer hover:bg-slate-100 select-none font-semibold text-slate-700"
                    onClick={() => handleSort('rate')}
                  >
                    <TableColumnHeader
                      label="Market Rate"
                      sortKey="rate"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                    />
                  </th>
                )}
                {visibleColumns.includes('clientRate') && (
                  <th
                    className="group text-right cursor-pointer hover:bg-slate-100 select-none font-semibold text-slate-600"
                    onClick={() => handleSort('clientRate')}
                  >
                    <TableColumnHeader
                      label="Client Rate"
                      sortKey="clientRate"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      align="right"
                    />
                  </th>
                )}
                {visibleColumns.includes('brokerRate') && (
                  <th
                    className="group text-right cursor-pointer hover:bg-slate-100 select-none font-semibold text-slate-600"
                    onClick={() => handleSort('brokerRate')}
                  >
                    <TableColumnHeader
                      label="Broker Rate"
                      sortKey="brokerRate"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      align="right"
                    />
                  </th>
                )}
                {visibleColumns.includes('clientBrokerage') && (
                  <th
                    className="group text-left cursor-pointer hover:bg-slate-100 select-none font-semibold text-slate-600"
                    onClick={() => handleSort('clientBrokerage')}
                  >
                    <TableColumnHeader
                      label="Client Brk"
                      sortKey="clientBrokerage"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                    />
                  </th>
                )}
                {visibleColumns.includes('tradeType') && (
                  <th className="group select-none">
                    <TableColumnHeader
                      label="Trade Type"
                      sortKey="tradeType"
                      activeSortKey={sortKey}
                      sortDir={sortDir || 'desc'}
                      onSort={handleSort}
                      filter={{
                        label: 'Flags',
                        options: tradeTypeOptions.filter((o) => o.value !== ''),
                        selected: tradeTypeFilter,
                        onChange: (next) => { setTradeTypeFilter(next); setCurrentPage(1); },
                      }}
                    />
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {isFetchingTrades ? (
                Array.from({ length: 14 }).map((_, skIdx) => (
                  <tr key={`filter-sk-${skIdx}`} className="pointer-events-none">
                    <td className="text-center px-2 py-2.5">
                      <div className="h-3.5 w-3.5 mx-auto rounded bg-slate-200/80 animate-pulse" />
                    </td>
                    {visibleColumns.map((colKey) => (
                      <td key={colKey} className="px-3 py-2.5">
                        <div
                          className="h-3.5 rounded bg-slate-200/80 animate-pulse"
                          style={{
                            width:
                              colKey === 'securityName'
                                ? '78%'
                                : colKey === 'tradeDate'
                                  ? '68%'
                                  : colKey === 'quantity'
                                    ? '42%'
                                    : '58%',
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
              <>
              {paginatedTrades.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + 1} className="py-12 text-center text-slate font-medium">
                    No trades match your search criteria.
                  </td>
                </tr>
              ) : null}
              {paginatedTrades.map((t, index) => {
                const secName = t.securityName || t.script?.fullName || t.script?.shortName || '—';
                const isSelected = selectedIds.has(t.id);
                const isMatched = findReplaceMatch?.matchedRowIndices.includes(index);
                const isActiveMatch = findReplaceMatch?.activeRowIndex === index;
                
                // Dynamic currency symbol resolution
                const currSym = formatCurrencySymbol(
                  t.script?.currency?.symbol,
                  t.script?.currency?.code || t.currencyCode
                );

                return (
                  <tr
                    key={t.id}
                    ref={(el) => {
                      if (isActiveMatch && el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }
                    }}
                    onClick={() => setViewingTrade(t)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenu({ row: t, x: e.clientX, y: e.clientY });
                    }}
                    className={cn(
                      'transition-colors cursor-pointer select-none whitespace-nowrap',
                      isSelected && 'bg-blue-50/60 hover:bg-blue-50/80',
                      !isSelected && isMatched && !isActiveMatch && 'bg-amber-50/60 hover:bg-amber-100/60',
                      isActiveMatch && 'bg-amber-100/90 ring-2 ring-amber-400 font-semibold shadow-xs',
                      !isSelected && !isMatched && !isActiveMatch && 'hover:bg-slate-50'
                    )}
                  >
                    <td
                      className="text-center whitespace-nowrap"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleRow(t.id);
                      }}
                    >
                      <CustomCheckbox
                        checked={isSelected}
                        onChange={() => handleToggleRow(t.id)}
                      />
                    </td>
                    {visibleColumns.includes('tradeDate') && (
                      <td className="text-slate text-xs whitespace-nowrap">
                        <div className="font-mono font-medium text-slate-800">
                          {renderWithDiff('tradeDate', formatDateToDDMMMYYYY(t.tradeDate), isActiveMatch)}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                          <span>{t.tradeNumber || '—'}</span>
                          {(() => {
                            const settledObj = t.settlement || (t.settlementId ? settlements.find((s: any) => s.id === t.settlementId) : null);
                            const originObj = t.originSettlement || (t.originSettlementId ? settlements.find((s: any) => s.id === t.originSettlementId) : null);
                            const primary = settledObj || originObj;
                            if (!primary) return null;
                            const badgeCode = formatShortSettlementCode(primary.name);
                            const primaryRange = formatDateRangeDDMMMYYYY(primary.fromDate, primary.toDate);
                            const tooltipParts = [
                              settledObj ? `Settled in ${settledObj.name}${primaryRange ? ` · ${primaryRange}` : ''}` : `Created in ${originObj.name}${primaryRange ? ` · ${primaryRange}` : ''}`,
                            ];
                            if (settledObj && originObj && settledObj.id !== originObj.id) {
                              const origRange = formatDateRangeDDMMMYYYY(originObj.fromDate, originObj.toDate);
                              tooltipParts.push(`(origin: ${originObj.name}${origRange ? ` · ${origRange}` : ''})`);
                            }
                            return (
                              <span
                                className="inline-flex items-center px-1.5 py-0.2 rounded bg-blue-50 text-[#2652C8] border border-blue-200/80 text-[9px] font-sans font-bold tracking-tight"
                                title={tooltipParts.join(' ')}
                              >
                                {badgeCode || 'ST'}
                              </span>
                            );
                          })()}
                        </div>
                      </td>
                    )}
                    {visibleColumns.includes('exchange.code') && (
                      <td className="font-medium text-slate-600 text-xs whitespace-nowrap">
                        {renderWithDiff('exchange.code', t.exchange?.code || '—', isActiveMatch)}
                      </td>
                    )}

                    {visibleColumns.includes('securityName') && (
                      <td className="max-w-65 truncate whitespace-nowrap">
                        <div className="font-medium text-slate-800 text-xs truncate">
                          {renderWithDiff('securityName', secName, isActiveMatch)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-normal flex items-center gap-1.5 mt-0.5">
                          <span>{t.script?.shortName || '—'}</span>
                          {t.exchange?.code && (
                            <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono">
                              {t.exchange.code}
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {visibleColumns.includes('expiry') && (
                      <td className="font-mono text-xs text-slate-600 whitespace-nowrap font-normal">
                        {renderWithDiff('expiry', formatDateToDDMMMYYYY(t.expiry) || '—', isActiveMatch)}
                      </td>
                    )}

                    {visibleColumns.includes('transactionType') && (
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isActiveMatch && findReplaceMatch?.targetColumn === 'transactionType' ? (
                            renderWithDiff('transactionType', t.transactionType, true)
                          ) : (
                            <span
                              className={cn(
                                'inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap',
                                t.transactionType === 'BUY'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              )}
                            >
                              {t.transactionType}
                            </span>
                          )}
                          {t.tradeType && t.tradeType !== 'INTERNAL' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              {t.tradeType === 'CARRY_FORWARD' ? 'CF' : t.tradeType === 'BACK_FORWARD' ? 'BF' : t.tradeType === 'SETTLEMENT' ? 'SETTL' : t.tradeType}
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {visibleColumns.includes('quantity') && (
                      <td className="font-mono font-medium text-left whitespace-nowrap text-slate-800">
                        {Math.abs(t.quantity).toLocaleString()}
                      </td>
                    )}

                    {visibleColumns.includes('client') && (
                      <td className="font-mono text-xs whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {renderWithDiff('account.code', t.account?.code || t.account?.name || '—', isActiveMatch)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {(() => {
                            const rateVal = t.clientRate != null ? t.clientRate : t.rate;
                            const brk = t.clientBrokerage ?? 0;
                            if (brk > 0) {
                              return `Rate: ${currSym}${rateVal.toFixed(2)} (+${currSym}${brk.toFixed(2)})`;
                            }
                            return `Rate: ${currSym}${rateVal.toFixed(2)}`;
                          })()}
                        </div>
                      </td>
                    )}

                    {visibleColumns.includes('broker') && (
                      <td className="font-mono text-xs whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {renderWithDiff('broker.code', t.broker?.code || t.broker?.name || '—', isActiveMatch)}
                        </div>
                      </td>
                    )}

                    {visibleColumns.includes('brokerBrokerage') && (
                      <td className="font-mono text-left text-xs whitespace-nowrap font-normal text-slate-700">
                        {t.brokerBrokerage != null && t.brokerBrokerage > 0 ? `${currSym}${t.brokerBrokerage.toFixed(2)}` : `${currSym}0.00`}
                      </td>
                    )}

                    {/* Market Rate & Optional Rate/Brokerage Columns */}
                    {visibleColumns.includes('rate') && (
                      <td className="font-mono text-left text-xs whitespace-nowrap font-semibold text-slate-900">
                        {currSym}{t.rate.toFixed(2)}
                      </td>
                    )}
                    {visibleColumns.includes('clientRate') && (
                      <td className="font-mono text-right text-xs whitespace-nowrap font-normal text-slate-700">
                        {t.clientRate != null ? `${currSym}${t.clientRate.toFixed(2)}` : '—'}
                      </td>
                    )}
                    {visibleColumns.includes('brokerRate') && (
                      <td className="font-mono text-right text-xs whitespace-nowrap font-normal text-slate-700">
                        {t.brokerRate != null ? `${currSym}${t.brokerRate.toFixed(2)}` : '—'}
                      </td>
                    )}
                    {visibleColumns.includes('clientBrokerage') && (
                      <td className="font-mono text-left text-xs whitespace-nowrap font-normal text-slate-500">
                        {t.clientBrokerage != null && t.clientBrokerage > 0 ? `${currSym}${t.clientBrokerage.toFixed(2)}` : `${currSym}0.00`}
                      </td>
                    )}

                    {visibleColumns.includes('tradeType') && (
                      <td className="whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap',
                            t.tradeType === 'CARRY_FORWARD' && 'bg-amber-50 text-amber-800 border-amber-200',
                            t.tradeType === 'BACK_FORWARD' && 'bg-indigo-50 text-indigo-800 border-indigo-200',
                            t.tradeType === 'SETTLEMENT' && 'bg-blue-50 text-blue-800 border-blue-200',
                            t.tradeType === 'INTERNAL' && 'bg-blue-50 text-blue-700 border-blue-200',
                            (!t.tradeType || t.tradeType === 'INTERNAL') &&
                              (t.source === 'MANUAL'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-purple-50 text-purple-700 border-purple-200')
                          )}
                        >
                          {t.tradeType === 'CARRY_FORWARD'
                            ? 'Carry Forward'
                            : t.tradeType === 'BACK_FORWARD'
                            ? 'Backforward'
                            : t.tradeType === 'SETTLEMENT'
                            ? 'Settlement'
                            : t.tradeType === 'INTERNAL'
                            ? 'Internal Trade'
                            : t.tradeType && t.tradeType !== 'INTERNAL'
                            ? t.tradeType
                            : t.source}
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
              </>
              )}
              {/* Infinite Scroll Sentinel */}
              {isInfiniteMode && tradesMeta.hasMore && (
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
                            <div className="h-3.5 w-16 rounded bg-slate-200/60 animate-pulse hidden md:block" />
                            <div className="h-3.5 w-24 rounded bg-slate-200/70 animate-pulse ml-auto" />
                          </div>
                        </td>
                      </tr>
                    ))}
                  <tr ref={sentinelRef as React.RefObject<HTMLTableRowElement>}>
                    <td colSpan={visibleColumns.length + 1} className="py-3 text-center">
                      {isLoadingMore ? (
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-xs font-semibold text-[#2652C8] shadow-2xs">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Loading next 100 trades…</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={loadMore}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-xs font-semibold text-[#2652C8] transition-colors cursor-pointer shadow-2xs"
                        >
                          <span>Load more trades</span>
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
        {/* Dedicated Sibling Footer Bar (Never stretches Broker or any column!) */}
        <TableFooterBar
          isLoadingMore={isLoadingMore}
          left={
            isInfiniteMode ? (
              <span>
                Showing <strong className="text-slate-900">{trades.length.toLocaleString()}</strong> of{' '}
                <strong className="text-slate-900">{totalItems.toLocaleString()}</strong> trades
              </span>
            ) : (
              <span>
                Showing <strong className="text-slate-900">{trades.length.toLocaleString()}</strong> of{' '}
                <strong className="text-slate-900">{totalItems.toLocaleString()}</strong> trades (Page {currentPage} of {Math.max(1, Math.ceil(totalItems / pageSize))})
              </span>
            )
          }
          right={
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                <span className="font-sans font-semibold text-emerald-700">Buy:</span>
                <strong>{visibleStats.buyQty.toLocaleString()}</strong>
                <span className="text-emerald-600">
                  (Avg: {visibleStats.buyAvg.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                </span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200/80">
                <span className="font-sans font-semibold text-rose-700">Sell:</span>
                <strong>{visibleStats.sellQty.toLocaleString()}</strong>
                <span className="text-rose-600">
                  (Avg: {visibleStats.sellAvg.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                </span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 border border-slate-300/90 font-semibold">
                <span className="font-sans text-slate-600">Net:</span>
                <strong>{visibleStats.netQty > 0 ? `+${visibleStats.netQty.toLocaleString()}` : visibleStats.netQty.toLocaleString()}</strong>
                <span className="text-slate-600 font-medium">
                  (Avg: {visibleStats.netAvg != null ? visibleStats.netAvg.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'})
                </span>
              </span>
            </div>
          }
        />
      </div>

      {/* Unified Right-Click Context Menu */}
      <RowContextMenu
        state={contextMenu}
        onClose={() => setContextMenu(null)}
        onEdit={(row) => setEditingTrade(row)}
        onDelete={(row) => handleDelete(row.id)}
        editDisabled={Boolean(contextMenu?.row?.settlementId)}
        deleteDisabled={Boolean(contextMenu?.row?.settlementId)}
        disabledReason="Settled trades are locked"
      />

      {/* Floating Find & Replace Overlay Widget - disabled outside import flows
      {isFindReplaceOpen && (
        <FindAndReplace
          data={paginatedTrades}
          columns={TRADE_COLUMNS}
          onReplaceOne={handleReplaceOne}
          onReplaceAll={handleReplaceAll}
          onClose={() => {
            setIsFindReplaceOpen(false);
            setFindReplaceMatch(null);
          }}
          onMatchChange={setFindReplaceMatch}
        />
      )} */}

      {/* Batch Delete Progress Modal */}
      {batchDeleteModal?.isOpen && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && batchDeleteModal.phase !== 'DELETING') {
              setBatchDeleteModal(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200/70">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900 tracking-tight">Batch Delete Trades</h2>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                      {batchDeleteModal.total} selected
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {batchDeleteModal.phase === 'CONFIRM'
                      ? 'Confirm permanent soft-deletion to Recycle Bin'
                      : batchDeleteModal.phase === 'DELETING'
                        ? 'Processing batch deletion on server…'
                        : 'Batch deletion complete'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {batchDeleteModal.phase === 'CONFIRM' ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Are you sure you want to delete <strong className="text-slate-900">{batchDeleteModal.total} selected trades</strong>? Deleted trades can be recovered later from the Recycle Bin.
                  </p>
                  {batchDeleteModal.error && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                      {batchDeleteModal.error}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-600">
                      {batchDeleteModal.phase === 'DONE' ? 'Completed' : 'Deleting trades…'}
                    </span>
                    <span className="font-mono text-slate-900">
                      {batchDeleteModal.deleted} / {batchDeleteModal.total} (
                      {Math.round((batchDeleteModal.deleted / Math.max(1, batchDeleteModal.total)) * 100)}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/80">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-200 ease-out',
                        batchDeleteModal.phase === 'DONE' ? 'bg-emerald-500' : 'bg-[#2652C8]'
                      )}
                      style={{
                        width: `${Math.min(100, Math.round((batchDeleteModal.deleted / Math.max(1, batchDeleteModal.total)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-end gap-2.5">
              {batchDeleteModal.phase === 'CONFIRM' && (
                <>
                  <button
                    type="button"
                    onClick={() => setBatchDeleteModal(null)}
                    className="h-9 px-4 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={executeBatchDelete}
                    className="h-9 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete {batchDeleteModal.total} Trades</span>
                  </button>
                </>
              )}
              {batchDeleteModal.phase === 'DELETING' && (
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#2652C8]" />
                  <span>Please wait…</span>
                </span>
              )}
              {batchDeleteModal.phase === 'DONE' && (
                <button
                  type="button"
                  onClick={() => setBatchDeleteModal(null)}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#2652C8] hover:bg-[#1E42A8] rounded-lg transition-colors cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Entry Form Modal */}
      {isAdding && (
        <TradeFormModal
          exchanges={exchanges}
          scripts={scripts}
          clients={clients}
          brokers={brokers}
          initialMode="edit"
          onClose={handleCloseAdd}
          onSave={(saved, keepOpen) => {
            handleSave(saved);
            if (!keepOpen) {
              handleCloseAdd();
            }
          }}
        />
      )}

      {/* Unified View / Edit / Delete Modal */}
      {viewingTrade && (
        <TradeFormModal
          exchanges={exchanges}
          scripts={scripts}
          clients={clients}
          brokers={brokers}
          initialTrade={viewingTrade}
          initialMode="view"
          onClose={() => setViewingTrade(null)}
          onSave={(saved) => {
            handleSave(saved);
            setViewingTrade(null);
          }}
          onDelete={async (id) => {
            removeEntity(id);
            setViewingTrade(null);
            notify.success('Trade deleted successfully');
            try {
              const res = await apiFetch(`/trades/${id}`, {
                method: 'DELETE',
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                notify.error(err.message || 'Failed to sync deletion with server');
              }
            } catch {
              notify.error('Failed to sync deletion with server');
            }
          }}
        />
      )}

      {/* Universal Drag & Drop File Listener (Activates when dragging trade files anywhere on the page) */}
      <UniversalPageDropzone
        onFileDrop={(file) => {
          setDroppedFile(file);
          setIsImportModalOpen(true);
        }}
        title="Drop Trade File to Import"
        subtitle="Drop your CSV or Excel trades file anywhere to parse and validate automatically"
      />

      {/* Bulk Trade Import Modal (Preserves parsed state across open/close) */}
      <TradeImportModal
        isOpen={isImportModalOpen}
        onClose={handleCloseImport}
        initialFile={droppedFile}
        onComplete={() => {
          handleCloseImport();
          router.refresh();
        }}
      />

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        variant={confirmDialog.variant || 'danger'}
        isLoading={isDeleting || isRecalculating}
        onConfirm={async () => {
          await confirmDialog.onConfirm();
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
