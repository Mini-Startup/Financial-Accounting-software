'use client';

import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { TradeFormModal } from './TradeFormModal';
import { TradeImportModal } from './TradeImportModal';
import { UniversalPageDropzone } from '../ui/UniversalPageDropzone';
import { TableToolbar, type TableDensity } from '../ui/TableToolbar';
import { FilterBar, type ActiveFilterChip } from '../ui/FilterBar';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { LoadingOverlay } from '../ui/LoadingOverlay';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { UniversalDateRangePicker } from '../ui/UniversalDateRangePicker';
import { UniversalTooltip } from '../ui/UniversalTooltip';
import { SegmentedControl } from '../ui/SegmentedControl';
import { KpiCard } from '../ui/KpiCard';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { apiFetch } from '@/utils/apiClient';
import { useTopBar } from '@/context/TopBarContext';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import {
  Trash2,
  Plus,
  UploadCloud,
  Pencil,
  Lock,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Calculator,
  Copy,
  Check,
  ArrowUpDown,
} from 'lucide-react';
import { notify } from '@/utils/toastNotify';
import { cn } from '@/utils/cn';
import {
  formatDisplayDate,
  formatDateForInput,
  formatMoney,
  formatQty,
  formatRate,
} from '@/utils/formatters';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import { formatExpiryToDDMMMYY } from '@/utils/securityName';
import type { ColumnDefinition } from '../ui/ColumnSettingsPopover';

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

function shortenTradeId(id?: string | null): string {
  if (!id) return '—';
  const s = String(id).trim();
  if (s.length <= 14) return s;
  return `${s.slice(0, 4)}…${s.slice(-6)}`;
}

const TRADE_COLUMNS: ColumnDefinition[] = [
  { key: 'tradeDate', label: 'Date & Trade ID', isDefault: true, required: true, preset: 'compact' },
  { key: 'securityName', label: 'Security', isDefault: true, required: true, preset: 'compact' },
  { key: 'expiry', label: 'Expiry', isDefault: true, preset: 'default' },
  { key: 'transactionType', label: 'Side / Flag', isDefault: true, required: true, preset: 'compact' },
  { key: 'quantity', label: 'Qty', isDefault: true, required: true, preset: 'compact' },
  { key: 'client', label: 'Client', isDefault: true, required: true, preset: 'compact' },
  { key: 'broker', label: 'Broker', isDefault: true, preset: 'default' },
  { key: 'price', label: 'Market Rate', isDefault: true, preset: 'compact' },
  { key: 'exchange.code', label: 'Exchange', isDefault: false, preset: 'all' },
  { key: 'clientRate', label: 'Client Rate', isDefault: false, preset: 'all' },
  { key: 'brokerRate', label: 'Broker Rate', isDefault: false, preset: 'all' },
  { key: 'clientBrokerage', label: 'Client Brk', isDefault: false, preset: 'all' },
  { key: 'brokerBrokerage', label: 'Broker Brk', isDefault: false, preset: 'all' },
  { key: 'tradeType', label: 'Trade Type', isDefault: false, preset: 'all' },
];

const DEFAULT_VISIBLE_COLUMNS = [
  'tradeDate',
  'securityName',
  'expiry',
  'transactionType',
  'quantity',
  'client',
  'broker',
  'price',
];

const DENSITY_PAD: Record<TableDensity, string> = {
  compact: 'py-1 px-3',
  default: 'py-2 px-3',
  comfortable: 'py-3 px-3',
};

function exportTradesCsv(rows: any[], filename = 'trades-export.csv') {
  if (!rows.length) return;
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'Trade Date',
    'Trade ID',
    'Security',
    'Script',
    'Exchange',
    'Expiry',
    'Side',
    'Trade Type',
    'Qty',
    'Client Name',
    'Client Code',
    'Broker Name',
    'Broker Code',
    'Market Rate',
    'Client Rate',
    'Broker Rate',
    'Client Brk',
    'Broker Brk',
  ];
  const lines = rows.map((t) =>
    [
      formatDisplayDate(t.tradeDate, ''),
      t.tradeNumber || '',
      t.securityName || t.script?.fullName || t.script?.shortName || '',
      t.script?.shortName || '',
      t.exchange?.code || '',
      formatDisplayDate(t.expiry, ''),
      t.transactionType || '',
      t.tradeType || 'REGULAR',
      t.quantity ?? '',
      t.account?.name || '',
      t.account?.code || '',
      t.broker?.name || '',
      t.broker?.code || '',
      t.rate ?? '',
      t.clientRate ?? '',
      t.brokerRate ?? '',
      t.clientBrokerage ?? '',
      t.brokerBrokerage ?? '',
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
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function TradesPageManager({
  exchanges,
  accounts,
  scripts,
  initialTrades,
  settlements = [],
  initialExpiries = [],
}: {
  exchanges: any[];
  accounts: any[];
  scripts: any[];
  initialTrades: any[];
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
  const [viewingTrade, setViewingTrade] = useState<any | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [density, setDensity] = useState<TableDensity>('default');
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [contextMenu, setContextMenu] = useState<{
    trade: any;
    x: number;
    y: number;
  } | null>(null);
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([]);
  const pendingDeletesRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const removeQueryParam = useCallback((paramKey: string) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has(paramKey)) {
      url.searchParams.delete(paramKey);
      window.history.pushState({}, '', url.pathname + url.search);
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

  useEffect(() => {
    if (isAddParam) setIsAdding(true);
    if (isImportParam) setIsImportModalOpen(true);
  }, [isAddParam, isImportParam]);

  useEffect(() => {
    const handleOpenAdd = () => setIsAdding(true);
    window.addEventListener('fintrack-open-add-trade', handleOpenAdd);
    return () => window.removeEventListener('fintrack-open-add-trade', handleOpenAdd);
  }, []);

  // Cleanup pending delete timers on unmount
  useEffect(() => {
    const timers = pendingDeletesRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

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

  const {
    items: trades,
    setItems: setTrades,
    addEntity,
    updateEntity,
    removeEntity,
    syncWithServer,
  } = useOptimisticEntityList<any>(initialTrades);

  const [visibleColumns, setVisibleColumns] = useState<string[]>(DEFAULT_VISIBLE_COLUMNS);
  const [expiryList, setExpiryList] = useState<any[]>(initialExpiries || []);
  const [expiryFilter, setExpiryFilter] = useState('');

  const [settlementFilter, setSettlementFilter] = useState<string>('OPEN');
  const [clientFilter, setClientFilter] = useState<string>(() => searchParams.get('clientId') || '');
  const [brokerFilter, setBrokerFilter] = useState<string>(() => searchParams.get('brokerId') || '');
  const [scriptFilter, setScriptFilter] = useState<string>(() => searchParams.get('scriptId') || '');
  const [exchangeFilter, setExchangeFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [tradeTypeFilter, setTradeTypeFilter] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(['ALL']);
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);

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

  const [fromDate, setFromDate] = useState<string>(() => {
    const openTrades = (initialTrades || []).filter(
      (t: any) => !t.settlementId && t.tradeType !== 'SETTLEMENT' && t.tradeDate
    );
    if (openTrades.length === 0) return '';
    return openTrades.reduce((min: string, t: any) => {
      const parts = parseTradeDateString(t.tradeDate);
      if (!parts) return min;
      return !min || parts.yyyyMmDd < min ? parts.yyyyMmDd : min;
    }, '');
  });
  const [toDate, setToDate] = useState<string>(() => {
    const openTrades = (initialTrades || []).filter(
      (t: any) => !t.settlementId && t.tradeType !== 'SETTLEMENT' && t.tradeDate
    );
    if (openTrades.length === 0) return '';
    return openTrades.reduce((max: string, t: any) => {
      const parts = parseTradeDateString(t.tradeDate);
      if (!parts) return max;
      return !max || parts.yyyyMmDd > max ? parts.yyyyMmDd : max;
    }, '');
  });

  const [sortKey, setSortKey] = useState<string | null>('tradeDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [isDeleting, setIsDeleting] = useState(false);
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
      title: 'Recalculate open positions brokerage',
      message:
        'Recalculate client brokerage, net rate, and profit total for all unsettled Open Position trades using your latest Brokerage Rules? Carry Forward, Backforward, and settled trades will remain untouched.',
      confirmLabel: 'Recalculate',
      variant: 'info',
      onConfirm: async () => {
        setIsRecalculating(true);
        try {
          const res = await apiFetch('/trades/recalculate-brokerage', { method: 'POST' });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.message || data.error || 'Failed to recalculate brokerage');
          }
          const tradesRes = await apiFetch('/trades');
          if (tradesRes.ok) {
            const freshTrades = await tradesRes.json();
            if (Array.isArray(freshTrades)) syncWithServer(freshTrades);
          }
          router.refresh();
          notify.success(
            `Recalculated ${data.totalProcessed || 0} open trades (${data.updatedCount || 0} updated).`
          );
        } catch (err: any) {
          notify.error(err.message || 'Failed to recalculate brokerage');
        } finally {
          setIsRecalculating(false);
        }
      },
    });
  }, [router, syncWithServer]);

  // Unified TopBar (demoted Recalculate Brk to neutral secondary)
  useEffect(() => {
    setTopBar({
      title: 'Trades',
      actions: (
        <div className="flex items-center gap-2">
          <UniversalTooltip content="Recalculate client brokerage on open positions">
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={isRecalculating}
              loadingText="Recalculating…"
              onClick={handleRecalculateBrokerage}
              icon={<Calculator className="w-3.5 h-3.5 text-[#475569]" />}
            >
              Recalculate Brk
            </Button>
          </UniversalTooltip>
          <UniversalTooltip content="Bulk import trades from Excel or CSV">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.set('import', 'true');
                window.history.pushState({}, '', url.toString());
                setIsImportModalOpen(true);
              }}
              icon={<UploadCloud className="w-3.5 h-3.5 text-[#475569]" />}
            >
              Import file
            </Button>
          </UniversalTooltip>
          <UniversalTooltip content="Add a new manual trade" shortcut="Alt+N">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => setIsAdding(true)}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Add trade
            </Button>
          </UniversalTooltip>
        </div>
      ),
    });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar, handleRecalculateBrokerage, isRecalculating]);

  useEffect(() => {
    syncWithServer(initialTrades);
  }, [initialTrades, syncWithServer]);

  const fetchExpiries = useCallback(async () => {
    try {
      const res = await apiFetch('/expiry-dates?activeOnly=true');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setExpiryList(data);
      }
    } catch (err) {
      console.error('Failed to load active expiry dates:', err);
    }
  }, []);

  useEffect(() => {
    fetchExpiries();
    const handleExpiriesUpdated = () => fetchExpiries();
    window.addEventListener('expiry-dates-updated', handleExpiriesUpdated);
    return () => window.removeEventListener('expiry-dates-updated', handleExpiriesUpdated);
  }, [fetchExpiries]);

  const clients = useMemo(
    () =>
      (accounts || []).filter((a) => {
        const name = (
          a.group?.name ||
          a.groupName ||
          (typeof a.group === 'string' ? a.group : '') ||
          ''
        )
          .toLowerCase()
          .trim();
        return name === 'sundry debtors';
      }),
    [accounts]
  );

  const brokers = useMemo(
    () =>
      (accounts || []).filter((a) => {
        const name = (
          a.group?.name ||
          a.groupName ||
          (typeof a.group === 'string' ? a.group : '') ||
          ''
        )
          .toLowerCase()
          .trim();
        return name === 'sundry creditors';
      }),
    [accounts]
  );

  const exchangeOptions = useMemo(
    () => [
      { value: '', label: 'All exchanges' },
      ...exchanges.map((ex) => ({ value: ex.code, label: ex.code })),
    ],
    [exchanges]
  );

  const settlementOptions = useMemo(
    () => [
      { value: 'OPEN', label: 'Open positions' },
      { value: 'ALL', label: 'All trades' },
      ...(settlements || []).map((s: any) => ({
        value: s.id,
        label: s.name || `Settlement (${formatDisplayDate(s.toDate)})`,
      })),
    ],
    [settlements]
  );

  const scriptOptions = useMemo(
    () => [
      { value: '', label: 'All scripts' },
      ...(scripts || []).map((s: any) => ({
        value: s.id,
        label: s.fullName || s.shortName,
        sublabel: s.shortName,
      })),
    ],
    [scripts]
  );

  const clientOptions = useMemo(
    () => [
      { value: '', label: 'All clients' },
      ...clients.map((c: any) => ({
        value: c.id,
        label: c.name || c.code,
        sublabel: c.code,
      })),
    ],
    [clients]
  );

  const brokerOptions = useMemo(
    () => [
      { value: '', label: 'All brokers' },
      ...brokers.map((b: any) => ({
        value: b.id,
        label: b.name || b.code,
        sublabel: b.code,
      })),
    ],
    [brokers]
  );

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
      { value: '', label: 'All expiries' },
      ...sortedIsos.map((iso) => ({
        value: iso,
        label: formatDisplayDate(iso),
        sublabel: formatExpiryToDDMMMYY(iso) || undefined,
      })),
    ];
  }, [expiryList, trades]);

  const tradeTypeOptions = useMemo(
    () => [
      { value: '', label: 'All flags' },
      { value: 'REGULAR', label: 'Regular' },
      { value: 'INTERNAL', label: 'Internal' },
      { value: 'CARRY_FORWARD', label: 'Carry forward (CF)' },
      { value: 'BACK_FORWARD', label: 'Back forward (BF)' },
      { value: 'SETTLEMENT', label: 'Settlement' },
    ],
    []
  );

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

  const filteredTrades = useMemo(() => {
    let list = filterRecordsWithAdvanced(
      trades,
      searchQuery,
      searchColumn,
      advancedConditions,
      selectedColumns
    );

    if (settlementFilter === 'OPEN') {
      list = list.filter((t) => !t.settlementId && t.tradeType !== 'SETTLEMENT');
    } else if (settlementFilter && settlementFilter !== 'ALL') {
      list = list.filter((t) => t.settlementId === settlementFilter);
    }

    if (clientFilter) list = list.filter((t) => t.accountId === clientFilter);
    if (brokerFilter) list = list.filter((t) => t.brokerId === brokerFilter);
    if (scriptFilter) list = list.filter((t) => t.scriptId === scriptFilter);
    if (exchangeFilter) list = list.filter((t) => t.exchange?.code === exchangeFilter);
    if (typeFilter) list = list.filter((t) => t.transactionType === typeFilter);
    if (tradeTypeFilter) {
      list = list.filter((t) =>
        tradeTypeFilter === 'REGULAR'
          ? !t.tradeType || t.tradeType === 'REGULAR'
          : t.tradeType === tradeTypeFilter
      );
    }
    if (expiryFilter) {
      list = list.filter((t) => formatDateForInput(t.expiry) === expiryFilter);
    }
    if (fromDate || toDate) {
      const from = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
      const to = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;
      list = list.filter((t) => {
        const parts = parseTradeDateString(t.tradeDate);
        if (!parts) return false;
        if (from !== null && parts.time < from) return false;
        if (to !== null && parts.time > to) return false;
        return true;
      });
    }
    return list;
  }, [
    trades,
    searchQuery,
    searchColumn,
    selectedColumns,
    advancedConditions,
    settlementFilter,
    clientFilter,
    brokerFilter,
    scriptFilter,
    exchangeFilter,
    typeFilter,
    tradeTypeFilter,
    fromDate,
    toDate,
    expiryFilter,
  ]);

  const sortedTrades = useMemo(
    () => sortRecords(filteredTrades, sortKey, sortDir),
    [filteredTrades, sortKey, sortDir]
  );

  const totalItems = sortedTrades.length;
  const paginatedTrades = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedTrades.slice(start, start + pageSize);
  }, [sortedTrades, currentPage, pageSize]);

  // Summary totals strictly over ALL filteredTrades (fixes B7)
  const summaryStats = useMemo(() => {
    let buyQty = 0;
    let sellQty = 0;
    let buyVal = 0;
    let sellVal = 0;
    let openCount = 0;
    const currencyCounts: Record<string, number> = {};

    for (const t of filteredTrades) {
      const qty = Math.abs(Number(t.quantity) || 0);
      const rate = Number(t.rate) || 0;
      const val = qty * rate;
      const cCode = t.script?.currency?.code || t.currencyCode || 'USD';
      currencyCounts[cCode] = (currencyCounts[cCode] || 0) + 1;
      if (t.transactionType === 'BUY') {
        buyQty += qty;
        buyVal += val;
      } else {
        sellQty += qty;
        sellVal += val;
      }
      if (!t.settlementId && t.tradeType !== 'SETTLEMENT') openCount += 1;
    }

    const primaryCurrency =
      Object.entries(currencyCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'USD';

    return {
      totalCount: filteredTrades.length,
      buyQty,
      sellQty,
      netQty: buyQty - sellQty,
      buyVal,
      sellVal,
      openCount,
      primaryCurrency,
    };
  }, [filteredTrades]);

  const handleResetFilters = () => {
    setSettlementFilter('OPEN');
    setClientFilter('');
    setBrokerFilter('');
    setScriptFilter('');
    setExchangeFilter('');
    setTypeFilter('');
    setTradeTypeFilter('');
    setExpiryFilter('');
    setFromDate('');
    setToDate('');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const activeFilters: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (settlementFilter !== 'OPEN') {
      const label =
        settlementFilter === 'ALL'
          ? 'All trades'
          : settlements.find((s: any) => s.id === settlementFilter)?.name || 'Settled cycle';
      chips.push({
        key: 'settlement',
        label: 'Settlement',
        value: label,
        onRemove: () => {
          setSettlementFilter('OPEN');
          setCurrentPage(1);
        },
      });
    }
    if (typeFilter) {
      chips.push({
        key: 'side',
        label: 'Side',
        value: typeFilter,
        onRemove: () => {
          setTypeFilter('');
          setCurrentPage(1);
        },
      });
    }
    if (tradeTypeFilter) {
      chips.push({
        key: 'tradeType',
        label: 'Flag',
        value: tradeTypeOptions.find((o) => o.value === tradeTypeFilter)?.label || tradeTypeFilter,
        onRemove: () => {
          setTradeTypeFilter('');
          setCurrentPage(1);
        },
      });
    }
    if (exchangeFilter) {
      chips.push({
        key: 'exchange',
        label: 'Exchange',
        value: exchangeFilter,
        onRemove: () => {
          setExchangeFilter('');
          setCurrentPage(1);
        },
      });
    }
    if (expiryFilter) {
      chips.push({
        key: 'expiry',
        label: 'Expiry',
        value: formatDisplayDate(expiryFilter),
        onRemove: () => {
          setExpiryFilter('');
          setCurrentPage(1);
        },
      });
    }
    if (scriptFilter) {
      const s = scripts.find((x: any) => x.id === scriptFilter);
      chips.push({
        key: 'script',
        label: 'Script',
        value: s?.shortName || s?.fullName || scriptFilter,
        onRemove: () => {
          setScriptFilter('');
          setCurrentPage(1);
        },
      });
    }
    if (clientFilter) {
      const c = clients.find((x: any) => x.id === clientFilter);
      chips.push({
        key: 'client',
        label: 'Client',
        value: c?.name || c?.code || clientFilter,
        onRemove: () => {
          setClientFilter('');
          setCurrentPage(1);
        },
      });
    }
    if (brokerFilter) {
      const b = brokers.find((x: any) => x.id === brokerFilter);
      chips.push({
        key: 'broker',
        label: 'Broker',
        value: b?.name || b?.code || brokerFilter,
        onRemove: () => {
          setBrokerFilter('');
          setCurrentPage(1);
        },
      });
    }
    if (fromDate || toDate) {
      chips.push({
        key: 'dateRange',
        label: 'Dates',
        value: `${fromDate ? formatDisplayDate(fromDate) : 'Start'} – ${toDate ? formatDisplayDate(toDate) : 'End'}`,
        onRemove: () => {
          setFromDate('');
          setToDate('');
          setCurrentPage(1);
        },
      });
    }
    return chips;
  }, [
    settlementFilter,
    settlements,
    typeFilter,
    tradeTypeFilter,
    tradeTypeOptions,
    exchangeFilter,
    expiryFilter,
    scriptFilter,
    scripts,
    clientFilter,
    clients,
    brokerFilter,
    brokers,
    fromDate,
    toDate,
  ]);

  const isLockedTrade = (t: any) =>
    Boolean(
      t?.settlementId != null ||
        (t?.source === 'SYSTEM' &&
          ['CARRY_FORWARD', 'BACK_FORWARD', 'SETTLEMENT'].includes(t?.tradeType))
    );

  // Soft-delete with immediate optimistic removal + 4.5s Undo window
  const handleDeleteWithUndo = useCallback(
    (trade: any) => {
      if (isLockedTrade(trade)) {
        notify.error('Locked trade', {
          description: 'Settlement-generated trades cannot be deleted.',
        });
        return;
      }
      const id = trade.id;
      const idx = trades.findIndex((x) => x.id === id);
      removeEntity(id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      const existingTimer = pendingDeletesRef.current.get(id);
      if (existingTimer) clearTimeout(existingTimer);

      const toastId = `delete-trade-${id}`;
      const timer = setTimeout(async () => {
        pendingDeletesRef.current.delete(id);
        try {
          const res = await apiFetch(`/trades/${id}`, { method: 'DELETE' });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || 'Server failed to delete trade');
          }
        } catch (e: any) {
          setTrades((prev) => {
            if (prev.some((x) => x.id === id)) return prev;
            const copy = [...prev];
            copy.splice(Math.max(0, idx), 0, trade);
            return copy;
          });
          notify.error(e.message || 'Failed to delete trade');
        }
      }, 4500);

      pendingDeletesRef.current.set(id, timer);

      notify.info(`Deleted trade ${shortenTradeId(trade.tradeNumber)}`, {
        id: toastId,
        duration: 4500,
        actionLabel: 'Undo',
        onAction: () => {
          const pending = pendingDeletesRef.current.get(id);
          if (pending) {
            clearTimeout(pending);
            pendingDeletesRef.current.delete(id);
          }
          setTrades((prev) => {
            if (prev.some((x) => x.id === id)) return prev;
            const copy = [...prev];
            copy.splice(Math.max(0, idx), 0, trade);
            return copy;
          });
          notify.dismiss(toastId);
        },
      });
    },
    [trades, removeEntity, setTrades]
  );

  const handleCopyId = async (tradeNo: string) => {
    if (!tradeNo) return;
    try {
      await navigator.clipboard.writeText(tradeNo);
      setCopiedId(tradeNo);
      setTimeout(() => setCopiedId((prev) => (prev === tradeNo ? null : prev)), 1500);
      notify.success('Copied trade ID');
    } catch {
      notify.error('Could not copy trade ID');
    }
  };

  const getRowActions = useCallback(
    (t: any): ActionMenuItem[] => {
      const locked = isLockedTrade(t);
      return [
        {
          id: 'edit',
          label: locked ? 'View details' : 'Edit trade',
          icon: <Pencil className="w-3.5 h-3.5" />,
          shortcut: 'Enter',
          onSelect: () => setViewingTrade(t),
        },
        ...(t.tradeNumber
          ? [
              {
                id: 'copy',
                label: 'Copy trade ID',
                icon: <Copy className="w-3.5 h-3.5" />,
                onSelect: () => handleCopyId(t.tradeNumber),
              },
            ]
          : []),
        {
          id: 'delete',
          label: 'Delete trade',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          variant: 'danger' as const,
          dividerBefore: true,
          disabled: locked,
          disabledReason: locked ? 'Settled trades are locked' : undefined,
          onSelect: () => handleDeleteWithUndo(t),
        },
      ];
    },
    [handleDeleteWithUndo]
  );

  const isAllVisibleSelected =
    paginatedTrades.length > 0 && paginatedTrades.every((t) => selectedIds.has(t.id));
  const selectedVisibleCount = paginatedTrades.filter((t) => selectedIds.has(t.id)).length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && !isAllVisibleSelected;

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) paginatedTrades.forEach((t) => next.delete(t.id));
      else paginatedTrades.forEach((t) => next.add(t.id));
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

  const handleBulkDelete = () => {
    const count = selectedIds.size;
    if (count === 0) return;
    const lockedCount = trades.filter((t) => selectedIds.has(t.id) && isLockedTrade(t)).length;
    if (lockedCount > 0) {
      notify.error('Locked trades selected', {
        description: `Cannot delete: ${lockedCount} settlement trade(s) are locked.`,
      });
      return;
    }
    setBatchDeleteModal({ isOpen: true, total: count, deleted: 0, phase: 'CONFIRM' });
  };

  const executeBatchDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsDeleting(true);
    setBatchDeleteModal({ isOpen: true, total: ids.length, deleted: 0, phase: 'DELETING' });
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
      setBatchDeleteModal({ isOpen: true, total: ids.length, deleted: totalDeleted, phase: 'DONE' });
      notify.success(`Deleted ${totalDeleted} trades`);
      setTimeout(() => setBatchDeleteModal(null), 800);
    } catch (err: any) {
      setBatchDeleteModal((prev) =>
        prev ? { ...prev, phase: 'CONFIRM', error: err.message || 'Batch delete failed' } : null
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
      if (viewingTrade) updateEntity(savedTrade);
      else addEntity(savedTrade);
    }
  };

  const handleTableKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return;
    if (paginatedTrades.length === 0) return;

    if (e.key === 'j' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(paginatedTrades.length - 1, focusedIndex < 0 ? 0 : focusedIndex + 1);
      setFocusedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'k' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(0, focusedIndex < 0 ? 0 : focusedIndex - 1);
      setFocusedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === ' ' && focusedIndex >= 0) {
      e.preventDefault();
      handleToggleRow(paginatedTrades[focusedIndex].id);
    } else if ((e.key === 'Enter' || e.key === 'F2') && focusedIndex >= 0) {
      e.preventDefault();
      setViewingTrade(paginatedTrades[focusedIndex]);
    } else if (e.key === 'F10' && e.shiftKey && focusedIndex >= 0) {
      e.preventDefault();
      const rect = rowRefs.current[focusedIndex]?.getBoundingClientRect();
      if (rect) {
        setContextMenu({
          trade: paginatedTrades[focusedIndex],
          x: Math.min(window.innerWidth - 210, rect.left + 120),
          y: Math.min(window.innerHeight - 200, rect.bottom),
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

  // Exact total table columns (checkbox + visibleColumns + actions) — fixes B7 off-by-1 colSpan
  const totalColCount = visibleColumns.length + 2;

  return (
    <div className="p-4 sm:p-5 space-y-4 relative">
      {isDeleting && <LoadingOverlay message="Deleting selected trades…" />}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Total trades"
          value={formatQty(summaryStats.totalCount)}
          subtext={
            settlementFilter === 'OPEN'
              ? 'Filtered open positions'
              : `Page ${currentPage} of ${Math.max(1, Math.ceil(totalItems / pageSize))}`
          }
        />
        <KpiCard
          label="Net qty"
          value={
            <span className={summaryStats.netQty < 0 ? 'text-[#B42318]' : undefined}>
              {formatQty(summaryStats.netQty, { showPlus: summaryStats.netQty > 0 })}
            </span>
          }
          subtext={`Buy ${formatQty(summaryStats.buyQty)} · Sell ${formatQty(summaryStats.sellQty)}`}
        />
        <KpiCard
          label="Buy / Sell value"
          value={formatMoney(summaryStats.buyVal + summaryStats.sellVal, summaryStats.primaryCurrency, { decimals: 0 })}
          subtext={`Buy ${formatMoney(summaryStats.buyVal, summaryStats.primaryCurrency, { decimals: 0 })} · Sell ${formatMoney(summaryStats.sellVal, summaryStats.primaryCurrency, { decimals: 0 })}`}
        />
        <KpiCard
          label="Open positions"
          value={formatQty(summaryStats.openCount)}
          subtext="Unsettled trades in view"
        />
      </div>

      {/* Unified Card: Toolbar + 2-Row FilterBar + Bounded Sticky Table */}
      <div
        tabIndex={0}
        onKeyDown={handleTableKeyDown}
        className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-clip outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/20"
      >
        <TableToolbar
          tableName="Trades"
          records={sortedTrades}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setCurrentPage(1);
          }}
          searchPlaceholder="Filter rows…"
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
          density={density}
          onDensityChange={setDensity}
          densityStorageKey="fintrack_trades_density"
          onExportCsv={() => exportTradesCsv(sortedTrades)}
          columnSettings={{
            columns: TRADE_COLUMNS,
            visibleColumns,
            onChange: setVisibleColumns,
            storageKey: 'fintrack_trades_visible_columns',
            allowReorder: false,
          }}
          selectedCount={selectedIds.size}
          onBulkExport={() =>
            exportTradesCsv(
              sortedTrades.filter((t) => selectedIds.has(t.id)),
              'trades-selected.csv'
            )
          }
          onBulkDelete={handleBulkDelete}
          onClearSelection={() => setSelectedIds(new Set())}
          isDeleting={isDeleting}
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[25, 50, 100, 200, { value: 999999, label: 'All' }]}
          className="rounded-none"
        />

        {/* 2-Row FilterBar with active chips */}
        <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
          <FilterBar activeFilters={activeFilters} onClearAll={handleResetFilters}>
            <SegmentedControl<string>
              size="sm"
              value={typeFilter}
              onChange={(v) => {
                setTypeFilter(v);
                setCurrentPage(1);
              }}
              options={[
                { value: '', label: 'All' },
                { value: 'BUY', label: 'BUY' },
                { value: 'SELL', label: 'SELL' },
              ]}
              aria-label="Filter by side"
            />
            <div className="w-40">
              <UniversalDropdown
                options={settlementOptions}
                value={settlementFilter}
                onChange={(val) => {
                  const nextVal = val || 'OPEN';
                  setSettlementFilter(nextVal);
                  if (nextVal !== 'OPEN') {
                    setFromDate('');
                    setToDate('');
                  }
                  setCurrentPage(1);
                }}
                placeholder="Settlement"
                searchable={true}
                triggerClassName="h-[32px] min-h-[32px] text-[12px]"
              />
            </div>
            <div className="w-32">
              <UniversalDropdown
                options={exchangeOptions}
                value={exchangeFilter}
                onChange={(val) => {
                  setExchangeFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All exchanges"
                searchable={true}
                triggerClassName="h-[32px] min-h-[32px] text-[12px] min-w-[116px]"
              />
            </div>
            <div className="w-36">
              <UniversalDropdown
                options={expiryFilterOptions}
                value={expiryFilter}
                preserveOrder={true}
                onChange={(val) => {
                  setExpiryFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All expiries"
                searchable={true}
                triggerClassName="h-[32px] min-h-[32px] text-[12px]"
              />
            </div>
            <div className="w-36">
              <UniversalDropdown
                options={scriptOptions}
                value={scriptFilter}
                onChange={(val) => {
                  setScriptFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All scripts"
                searchable={true}
                triggerClassName="h-[32px] min-h-[32px] text-[12px]"
              />
            </div>
            <div className="w-36">
              <UniversalDropdown
                options={clientOptions}
                value={clientFilter}
                onChange={(val) => {
                  setClientFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All clients"
                searchable={true}
                triggerClassName="h-[32px] min-h-[32px] text-[12px]"
              />
            </div>
            <div className="w-36">
              <UniversalDropdown
                options={brokerOptions}
                value={brokerFilter}
                onChange={(val) => {
                  setBrokerFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All brokers"
                searchable={true}
                triggerClassName="h-[32px] min-h-[32px] text-[12px]"
              />
            </div>
            <div className="w-36">
              <UniversalDropdown
                options={tradeTypeOptions}
                value={tradeTypeFilter}
                preserveOrder={true}
                searchable={false}
                onChange={(val) => {
                  setTradeTypeFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="All flags"
                triggerClassName="h-[32px] min-h-[32px] text-[12px]"
              />
            </div>
            <div className="w-56">
              <UniversalDateRangePicker
                startDate={fromDate}
                endDate={toDate}
                onChange={({ startDate, endDate }) => {
                  setFromDate(startDate);
                  setToDate(endDate);
                  setCurrentPage(1);
                }}
                placeholder="Date range"
                compact={true}
              />
            </div>
          </FilterBar>
        </div>

        {/* Bounded Scroll Container for TRUE sticky thead + tfoot */}
        <div className="overflow-auto max-h-[calc(100vh-340px)]">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1] text-[#475569] text-[11px] font-semibold uppercase tracking-[0.04em] select-none">
              <tr className="whitespace-nowrap">
                <th className="w-10 px-3 h-[36px] text-center border-b border-[#CBD5E1]">
                  <CustomCheckbox
                    checked={isAllVisibleSelected}
                    indeterminate={isSomeVisibleSelected}
                    onChange={handleToggleSelectAll}
                    aria-label="Select all visible trades"
                  />
                </th>
                {visibleColumns.includes('tradeDate') && (
                  <th
                    onClick={() => handleSort('tradeDate')}
                    className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Date &amp; ID</span>
                      {renderSortIcon('tradeDate')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('exchange.code') && (
                  <th
                    onClick={() => handleSort('exchange.code')}
                    className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Exchange</span>
                      {renderSortIcon('exchange.code')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('securityName') && (
                  <th
                    onClick={() => handleSort('securityName')}
                    className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Security</span>
                      {renderSortIcon('securityName')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('expiry') && (
                  <th
                    onClick={() => handleSort('expiry')}
                    className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Expiry</span>
                      {renderSortIcon('expiry')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('transactionType') && (
                  <th
                    onClick={() => handleSort('transactionType')}
                    className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Side</span>
                      {renderSortIcon('transactionType')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('quantity') && (
                  <th
                    onClick={() => handleSort('quantity')}
                    className="group px-3 h-[36px] text-right cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center justify-end gap-1 w-full">
                      <span>Qty</span>
                      {renderSortIcon('quantity')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('client') && (
                  <th
                    onClick={() => handleSort('account.name')}
                    className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Client</span>
                      {renderSortIcon('account.name')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('broker') && (
                  <th
                    onClick={() => handleSort('broker.name')}
                    className="group px-3 h-[36px] cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Broker</span>
                      {renderSortIcon('broker.name')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('price') && (
                  <th
                    onClick={() => handleSort('rate')}
                    className="group px-3 h-[36px] text-right cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center justify-end gap-1 w-full">
                      <span>Market rate</span>
                      {renderSortIcon('rate')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('clientRate') && (
                  <th
                    onClick={() => handleSort('clientRate')}
                    className="group px-3 h-[36px] text-right cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center justify-end gap-1 w-full">
                      <span>Client rate</span>
                      {renderSortIcon('clientRate')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('brokerRate') && (
                  <th
                    onClick={() => handleSort('brokerRate')}
                    className="group px-3 h-[36px] text-right cursor-pointer hover:text-[#0F172A] border-b border-[#CBD5E1]"
                  >
                    <div className="inline-flex items-center justify-end gap-1 w-full">
                      <span>Broker rate</span>
                      {renderSortIcon('brokerRate')}
                    </div>
                  </th>
                )}
                {visibleColumns.includes('clientBrokerage') && (
                  <th className="px-3 h-[36px] text-right border-b border-[#CBD5E1]">
                    Client brk
                  </th>
                )}
                {visibleColumns.includes('brokerBrokerage') && (
                  <th className="px-3 h-[36px] text-right border-b border-[#CBD5E1]">
                    Broker brk
                  </th>
                )}
                {visibleColumns.includes('tradeType') && (
                  <th className="px-3 h-[36px] border-b border-[#CBD5E1]">Flag</th>
                )}
                <th className="w-10 px-2 h-[36px] text-right border-b border-[#CBD5E1]">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E2E8F0]">
              {paginatedTrades.length === 0 ? (
                <tr>
                  <td colSpan={totalColCount} className="py-10">
                    <EmptyState
                      compact
                      icon={<ArrowUpDown className="w-5 h-5" />}
                      title="No trades match your filters"
                      description="Try clearing filters or import a new trade file."
                      action={
                        activeFilters.length > 0 || searchQuery ? (
                          <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                            Clear filters
                          </Button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                paginatedTrades.map((t, idx) => {
                  const secName = t.securityName || t.script?.fullName || t.script?.shortName || '—';
                  const shortCode = t.script?.shortName || '';
                  const exchCode = t.exchange?.code || '';
                  const currCode = t.script?.currency?.code || t.currencyCode || 'USD';
                  const isSelected = selectedIds.has(t.id);
                  const isFocused = focusedIndex === idx;
                  const locked = isLockedTrade(t);
                  const rowActions = getRowActions(t);
                  const flagLabel =
                    t.tradeType === 'CARRY_FORWARD'
                      ? 'CF'
                      : t.tradeType === 'BACK_FORWARD'
                        ? 'BF'
                        : t.tradeType === 'SETTLEMENT'
                          ? 'SETTL'
                          : null;

                  return (
                    <tr
                      key={t.id}
                      ref={(el) => {
                        rowRefs.current[idx] = el;
                      }}
                      onClick={() => {
                        setFocusedIndex(idx);
                        setViewingTrade(t);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setFocusedIndex(idx);
                        setContextMenu({
                          trade: t,
                          x: Math.min(window.innerWidth - 210, e.clientX),
                          y: Math.min(window.innerHeight - 200, e.clientY),
                        });
                      }}
                      style={isSelected ? { boxShadow: 'inset 2px 0 0 #2358D5' } : undefined}
                      className={cn(
                        'transition-colors duration-100 cursor-pointer whitespace-nowrap',
                        isSelected
                          ? 'bg-[#EAF0FD]/55 hover:bg-[#EAF0FD]/80'
                          : 'hover:bg-[#F8FAFC]',
                        isFocused && !isSelected && 'bg-[#F8FAFC] ring-1 ring-inset ring-[#2358D5]/30'
                      )}
                    >
                      <td
                        className={cn('text-center', DENSITY_PAD[density])}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleRow(t.id);
                        }}
                      >
                        <CustomCheckbox
                          checked={isSelected}
                          onChange={() => handleToggleRow(t.id)}
                          aria-label={`Select trade ${t.tradeNumber || idx + 1}`}
                        />
                      </td>

                      {visibleColumns.includes('tradeDate') && (
                        <td className={cn('tabular-nums', DENSITY_PAD[density])}>
                          <div className="font-medium text-[#0F172A] leading-tight">
                            {formatDisplayDate(t.tradeDate)}
                          </div>
                          <div className="flex items-center gap-1 mt-0.5">
                            {t.tradeNumber ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyId(t.tradeNumber);
                                }}
                                title={`Copy ${t.tradeNumber}`}
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-[#64748B] hover:text-[#2358D5] cursor-pointer transition-colors"
                              >
                                <span>{shortenTradeId(t.tradeNumber)}</span>
                                {copiedId === t.tradeNumber ? (
                                  <Check className="w-2.5 h-2.5 text-[#067647]" />
                                ) : (
                                  <Copy className="w-2.5 h-2.5 opacity-50" />
                                )}
                              </button>
                            ) : (
                              <span className="font-mono text-[11px] text-[#94A3B8]">—</span>
                            )}
                            {locked && (
                              <UniversalTooltip content="Locked settlement trade">
                                <Lock className="w-2.5 h-2.5 text-[#64748B]" />
                              </UniversalTooltip>
                            )}
                          </div>
                        </td>
                      )}

                      {visibleColumns.includes('exchange.code') && (
                        <td className={cn('font-mono text-[12px] text-[#475569]', DENSITY_PAD[density])}>
                          {exchCode || '—'}
                        </td>
                      )}

                      {visibleColumns.includes('securityName') && (
                        <td className={cn('max-w-[260px]', DENSITY_PAD[density])}>
                          <div className="font-medium text-[#0F172A] truncate leading-tight" title={secName}>
                            {secName}
                          </div>
                          {(shortCode || exchCode) && (
                            <span className="inline-flex items-center mt-0.5 px-1.5 py-0.5 rounded-[4px] bg-[#F1F5F9] text-[#475569] font-mono text-[10.5px] leading-none">
                              {[shortCode, exchCode].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </td>
                      )}

                      {visibleColumns.includes('expiry') && (
                        <td className={cn('text-[#475569] tabular-nums', DENSITY_PAD[density])}>
                          {formatDisplayDate(t.expiry)}
                        </td>
                      )}

                      {visibleColumns.includes('transactionType') && (
                        <td className={DENSITY_PAD[density]}>
                          <div className="inline-flex items-center gap-1.5">
                            <Badge variant={t.transactionType === 'BUY' ? 'buy' : 'sell'} uppercase>
                              {t.transactionType}
                            </Badge>
                            {flagLabel && <Badge variant="flag">{flagLabel}</Badge>}
                          </div>
                        </td>
                      )}

                      {visibleColumns.includes('quantity') && (
                        <td className={cn('text-right font-medium text-[#0F172A] tabular-nums', DENSITY_PAD[density])}>
                          {formatQty(Math.abs(Number(t.quantity) || 0))}
                        </td>
                      )}

                      {visibleColumns.includes('client') && (
                        <td className={cn('max-w-[190px]', DENSITY_PAD[density])}>
                          <div className="font-medium text-[#0F172A] truncate leading-tight" title={t.account?.name || t.account?.code}>
                            {t.account?.name || t.account?.code || '—'}
                          </div>
                          {t.account?.code && t.account?.name && (
                            <div className="font-mono text-[11px] text-[#64748B] leading-tight mt-0.5">
                              {t.account.code}
                            </div>
                          )}
                        </td>
                      )}

                      {visibleColumns.includes('broker') && (
                        <td className={cn('max-w-[190px]', DENSITY_PAD[density])}>
                          <div className="font-medium text-[#0F172A] truncate leading-tight" title={t.broker?.name || t.broker?.code}>
                            {t.broker?.name || t.broker?.code || '—'}
                          </div>
                          {t.broker?.code && t.broker?.name && (
                            <div className="font-mono text-[11px] text-[#64748B] leading-tight mt-0.5">
                              {t.broker.code}
                            </div>
                          )}
                        </td>
                      )}

                      {visibleColumns.includes('price') && (
                        <td className={cn('text-right font-medium text-[#0F172A] tabular-nums', DENSITY_PAD[density])}>
                          {formatRate(t.rate, { currencyCode: currCode })}
                        </td>
                      )}

                      {visibleColumns.includes('clientRate') && (
                        <td className={cn('text-right text-[#475569] tabular-nums', DENSITY_PAD[density])}>
                          {t.clientRate != null ? formatRate(t.clientRate, { currencyCode: currCode }) : '—'}
                        </td>
                      )}

                      {visibleColumns.includes('brokerRate') && (
                        <td className={cn('text-right text-[#475569] tabular-nums', DENSITY_PAD[density])}>
                          {t.brokerRate != null ? formatRate(t.brokerRate, { currencyCode: currCode }) : '—'}
                        </td>
                      )}

                      {visibleColumns.includes('clientBrokerage') && (
                        <td className={cn('text-right text-[#64748B] tabular-nums', DENSITY_PAD[density])}>
                          {formatRate(t.clientBrokerage ?? 0, { currencyCode: currCode })}
                        </td>
                      )}

                      {visibleColumns.includes('brokerBrokerage') && (
                        <td className={cn('text-right text-[#64748B] tabular-nums', DENSITY_PAD[density])}>
                          {formatRate(t.brokerBrokerage ?? 0, { currencyCode: currCode })}
                        </td>
                      )}

                      {visibleColumns.includes('tradeType') && (
                        <td className={DENSITY_PAD[density]}>
                          <Badge
                            variant={
                              t.tradeType === 'CARRY_FORWARD' || t.tradeType === 'BACK_FORWARD'
                                ? 'flag'
                                : 'category'
                            }
                          >
                            {t.tradeType === 'CARRY_FORWARD'
                              ? 'Carry forward'
                              : t.tradeType === 'BACK_FORWARD'
                                ? 'Back forward'
                                : t.tradeType === 'SETTLEMENT'
                                  ? 'Settlement'
                                  : t.tradeType === 'INTERNAL'
                                    ? 'Internal'
                                    : t.source || 'Regular'}
                          </Badge>
                        </td>
                      )}

                      <td
                        className="px-2 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ActionMenu items={rowActions} align="right" menuWidth={184} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Sticky Footer Total Row — exact colSpan & ALL filteredTrades (fixes B7) */}
            {filteredTrades.length > 0 && (
              <tfoot className="sticky bottom-0 z-10 bg-[#F8FAFC] border-t border-[#CBD5E1] text-[12px] font-medium text-[#0F172A] tabular-nums">
                <tr>
                  <td
                    colSpan={totalColCount}
                    className="px-4 py-2 border-t border-[#CBD5E1]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[#475569]">
                        Filtered totals:{' '}
                        <strong className="text-[#0F172A] font-semibold">
                          {formatQty(summaryStats.totalCount)}
                        </strong>{' '}
                        trades
                      </span>
                      <div className="flex flex-wrap items-center gap-4">
                        <span>
                          Buy qty:{' '}
                          <strong className="font-semibold">{formatQty(summaryStats.buyQty)}</strong>
                        </span>
                        <span>
                          Sell qty:{' '}
                          <strong className="font-semibold">{formatQty(summaryStats.sellQty)}</strong>
                        </span>
                        <span>
                          Net qty:{' '}
                          <strong
                            className={cn(
                              'font-semibold',
                              summaryStats.netQty < 0 && 'text-[#B42318]'
                            )}
                          >
                            {formatQty(summaryStats.netQty, {
                              showPlus: summaryStats.netQty > 0,
                            })}
                          </strong>
                        </span>
                        <span>
                          Turnover:{' '}
                          <strong className="font-semibold">
                            {formatMoney(
                              summaryStats.buyVal + summaryStats.sellVal,
                              summaryStats.primaryCurrency,
                              { decimals: 0 }
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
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
            {getRowActions(contextMenu.trade).map((item) => (
              <div key={item.id}>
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
                    'w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-[8px] text-[12.5px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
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

      {/* Batch Delete Modal */}
      {batchDeleteModal?.isOpen && (
        <Modal
          isOpen={true}
          size="sm"
          title="Delete selected trades"
          description={`${batchDeleteModal.total} trades selected`}
          preventClose={batchDeleteModal.phase === 'DELETING'}
          onClose={() => setBatchDeleteModal(null)}
          footer={
            <div className="w-full flex items-center justify-end gap-2">
              {batchDeleteModal.phase === 'CONFIRM' && (
                <>
                  <Button variant="secondary" size="md" onClick={() => setBatchDeleteModal(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    size="md"
                    onClick={executeBatchDelete}
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    Delete {batchDeleteModal.total} trades
                  </Button>
                </>
              )}
              {batchDeleteModal.phase === 'DONE' && (
                <Button variant="primary" size="md" onClick={() => setBatchDeleteModal(null)}>
                  Done
                </Button>
              )}
            </div>
          }
        >
          {batchDeleteModal.phase === 'CONFIRM' ? (
            <div className="space-y-2.5 text-[13px] text-[#475569]">
              <p>
                Soft-delete <strong className="text-[#0F172A]">{batchDeleteModal.total}</strong>{' '}
                selected trades? They can be restored from the Recycle Bin.
              </p>
              {batchDeleteModal.error && (
                <p className="text-[12.5px] text-[#B42318] bg-[#FDECEA] border border-[#F5C2BE] px-3 py-2 rounded-[8px]">
                  {batchDeleteModal.error}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[12.5px] tabular-nums">
                <span className="text-[#475569]">
                  {batchDeleteModal.phase === 'DONE' ? 'Completed' : 'Deleting…'}
                </span>
                <span className="font-medium text-[#0F172A]">
                  {batchDeleteModal.deleted} / {batchDeleteModal.total}
                </span>
              </div>
              <div className="w-full h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full transition-all duration-200',
                    batchDeleteModal.phase === 'DONE' ? 'bg-[#067647]' : 'bg-[#2358D5]'
                  )}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((batchDeleteModal.deleted / Math.max(1, batchDeleteModal.total)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Manual Trade Entry Modal */}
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
            if (!keepOpen) handleCloseAdd();
          }}
        />
      )}

      {/* View / Edit / Delete Modal */}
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
            const res = await apiFetch(`/trades/${id}`, { method: 'DELETE' });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.message || 'Failed to delete trade');
            }
            removeEntity(id);
            setViewingTrade(null);
            notify.success('Trade deleted');
          }}
        />
      )}

      <UniversalPageDropzone
        onFileDrop={(file) => {
          setDroppedFile(file);
          setIsImportModalOpen(true);
        }}
        title="Drop trade file to import"
        subtitle="Drop a CSV or Excel trades file anywhere to parse and validate"
      />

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
