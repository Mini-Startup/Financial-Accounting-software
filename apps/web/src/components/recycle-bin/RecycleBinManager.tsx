'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RotateCcw,
  Trash2,
  Search,
  RefreshCw,
  Building2,
  TrendingUp,
  Receipt,
  FileSpreadsheet,
  Layers,
  Layers2,
  Calendar,
  Percent,
  X,
  CheckCircle2,
  Clock,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CustomCheckbox } from '@/components/ui/CustomCheckbox';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { UniversalDatePicker } from '@/components/ui/UniversalDatePicker';
import { UniversalDateRangePicker } from '@/components/ui/UniversalDateRangePicker';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { useTopBar } from '@/context/TopBarContext';
import { notify as toast } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { formatDateForInput, formatDateToDDMMYY } from '@/utils/dateUtils';
import { cn } from '@/utils/cn';

export interface RecycleBinItem {
  id: string;
  entityType:
    | 'trade'
    | 'settlementTrade'
    | 'account'
    | 'closingRate'
    | 'script'
    | 'voucher'
    | 'brokerage'
    | 'expiryDate'
    | 'group';
  entityLabel: string;
  primaryIdentifier: string;
  secondaryIdentifier?: string;
  details: Record<string, any>;
  deletedAt: string;
  createdAt?: string;
}

interface RecycleBinCounts {
  all: number;
  trades: number;
  settlementTrades?: number;
  accounts: number;
  closingRates: number;
  scripts: number;
  vouchers: number;
  brokerages: number;
  expiryDates: number;
  groups: number;
}

interface RecycleBinManagerProps {
  initialData?: {
    items: RecycleBinItem[];
    counts: RecycleBinCounts;
  };
}

type SortMode = 'deleted_desc' | 'deleted_asc' | 'identifier_asc';

export function RecycleBinManager({ initialData }: RecycleBinManagerProps) {
  const { setTopBar, resetTopBar } = useTopBar();

  // Primary API-backed filters
  const [activeTab, setActiveTab] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [sortMode, setSortMode] = useState<SortMode>('deleted_desc');

  // Contextual entity-specific filters
  const [tradeFromDate, setTradeFromDate] = useState<string>('');
  const [tradeToDate, setTradeToDate] = useState<string>('');
  const [tradeClientFilter, setTradeClientFilter] = useState<string>('');
  const [tradeBrokerFilter, setTradeBrokerFilter] = useState<string>('');
  const [tradeScriptFilter, setTradeScriptFilter] = useState<string>('');
  const [tradeSideFilter, setTradeSideFilter] = useState<string>('');

  const [accountTypeFilter, setAccountTypeFilter] = useState<string>('');
  const [accountGroupFilter, setAccountGroupFilter] = useState<string>('');

  const [rateDateFilter, setRateDateFilter] = useState<string>('');
  const [exchangeFilter, setExchangeFilter] = useState<string>('');
  const [scriptFilter, setScriptFilter] = useState<string>('');

  const [voucherDateFilter, setVoucherDateFilter] = useState<string>('');
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<string>('');
  const [voucherAccountFilter, setVoucherAccountFilter] = useState<string>('');

  const [brokerageScopeFilter, setBrokerageScopeFilter] = useState<string>('');
  const [brokerageAppliesFilter, setBrokerageAppliesFilter] = useState<string>('');
  const [brokerageAccountFilter, setBrokerageAccountFilter] = useState<string>('');

  const [expiryDateFilter, setExpiryDateFilter] = useState<string>('');

  // Data & UI state
  const [items, setItems] = useState<RecycleBinItem[]>(initialData?.items || []);
  const [counts, setCounts] = useState<RecycleBinCounts>(
    initialData?.counts || {
      all: 0,
      trades: 0,
      accounts: 0,
      closingRates: 0,
      scripts: 0,
      vouchers: 0,
      brokerages: 0,
      expiryDates: 0,
      groups: 0,
    }
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number | 'ALL'>(20);

  // Restore & Permanent Delete modals state
  const [singleRestoreTarget, setSingleRestoreTarget] = useState<RecycleBinItem | null>(null);
  const [isBulkRestoreOpen, setIsBulkRestoreOpen] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [singleDeleteTarget, setSingleDeleteTarget] = useState<RecycleBinItem | null>(null);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState<boolean>(false);
  const [isDeletingPermanent, setIsDeletingPermanent] = useState<boolean>(false);

  const resetEntityFilters = useCallback(() => {
    setTradeFromDate('');
    setTradeToDate('');
    setTradeClientFilter('');
    setTradeBrokerFilter('');
    setTradeScriptFilter('');
    setTradeSideFilter('');
    setAccountTypeFilter('');
    setAccountGroupFilter('');
    setRateDateFilter('');
    setExchangeFilter('');
    setScriptFilter('');
    setVoucherDateFilter('');
    setVoucherTypeFilter('');
    setVoucherAccountFilter('');
    setBrokerageScopeFilter('');
    setBrokerageAppliesFilter('');
    setBrokerageAccountFilter('');
    setExpiryDateFilter('');
  }, []);

  const clearAllFilters = useCallback(() => {
    setSearchQuery('');
    setFromDate('');
    setToDate('');
    resetEntityFilters();
    setCurrentPage(1);
  }, [resetEntityFilters]);

  // Fetch Recycle Bin items from backend
  const fetchItems = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeTab !== 'all') params.set('type', activeTab);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate || fromDate) params.set('toDate', toDate || fromDate);
      if (activeTab === 'trades' || activeTab === 'settlementTrades') {
        if (tradeFromDate) params.set('tradeFromDate', tradeFromDate);
        if (tradeToDate || tradeFromDate) params.set('tradeToDate', tradeToDate || tradeFromDate);
      }
      const res = await apiFetch(`/recycle-bin?${params.toString()}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message || `Failed to fetch deleted items (${res.status})`);
      }
      const data = await res.json();
      setItems(data.items || []);
      setCurrentPage(1);
      if (data.counts) setCounts(data.counts);
      setSelectedIds(new Set());
    } catch (err: any) {
      console.error('Recycle bin error:', err);
      toast.error(err.message || 'Error fetching deleted items');
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, searchQuery, fromDate, toDate, tradeFromDate, tradeToDate]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Set TopBar header
  useEffect(() => {
    setTopBar({
      title: 'Recycle Bin & Recovery',
      actions: (
        <button
          type="button"
          onClick={fetchItems}
          disabled={isLoading}
          className="h-9 px-3.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={cn('w-3.5 h-3.5 text-slate-500', isLoading && 'animate-spin')} />
          <span>Refresh</span>
        </button>
      ),
    });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar, fetchItems, isLoading]);

  // Dynamic dropdown options derived from loaded items
  const filterOptions = useMemo(() => {
    const uniqueSorted = (vals: Array<string | undefined | null>) =>
      Array.from(new Set(vals.map((v) => (v || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })
      );

    const tradeItems = items.filter((i) => i.entityType === 'trade' || i.entityType === 'settlementTrade');
    const accountItems = items.filter((i) => i.entityType === 'account');
    const rateItems = items.filter((i) => i.entityType === 'closingRate');
    const scriptItems = items.filter((i) => i.entityType === 'script');
    const voucherItems = items.filter((i) => i.entityType === 'voucher');
    const brokerageItems = items.filter((i) => i.entityType === 'brokerage');

    return {
      tradeClients: uniqueSorted(
        tradeItems.map((i) =>
          i.details.accountCode
            ? `${i.details.accountCode} - ${i.details.accountName || ''}`
            : i.details.accountName
        )
      ),
      tradeBrokers: uniqueSorted(tradeItems.map((i) => i.details.brokerName)),
      tradeScripts: uniqueSorted(tradeItems.map((i) => i.details.script)),
      accountGroups: uniqueSorted(accountItems.map((i) => i.details.group)),
      exchanges: uniqueSorted([
        ...rateItems.map((i) => i.details.exchange),
        ...scriptItems.map((i) => i.details.exchange),
      ]),
      scripts: uniqueSorted([
        ...rateItems.map((i) => i.details.script),
        ...brokerageItems.map((i) => i.details.script),
      ]),
      voucherTypes: uniqueSorted(voucherItems.map((i) => i.details.type)),
      voucherAccounts: uniqueSorted(voucherItems.flatMap((i) => i.details.accounts || [])),
      brokerageScopes: uniqueSorted(brokerageItems.map((i) => i.details.scope)),
      brokerageApplies: uniqueSorted(brokerageItems.map((i) => i.details.appliesTo)),
      brokerageAccounts: uniqueSorted(brokerageItems.map((i) => i.details.accountName)),
    };
  }, [items]);

  // Apply contextual entity filters + sorting client-side
  const filteredItems = useMemo(() => {
    const result = items.filter((item) => {
      if (
        (activeTab === 'trades' && item.entityType === 'trade') ||
        (activeTab === 'settlementTrades' && item.entityType === 'settlementTrade')
      ) {
        const tDateIso = formatDateForInput(item.details.tradeDate);
        if (tradeFromDate && !tradeToDate) {
          if (tDateIso !== tradeFromDate) return false;
        } else {
          if (tradeFromDate && (!tDateIso || tDateIso < tradeFromDate)) return false;
          if (tradeToDate && (!tDateIso || tDateIso > tradeToDate)) return false;
        }
        if (tradeClientFilter) {
          const clientLabel = item.details.accountCode
            ? `${item.details.accountCode} - ${item.details.accountName || ''}`.trim()
            : (item.details.accountName || '').trim();
          if (clientLabel !== tradeClientFilter) return false;
        }
        if (tradeBrokerFilter && (item.details.brokerName || '').trim() !== tradeBrokerFilter) return false;
        if (tradeScriptFilter && (item.details.script || '').trim() !== tradeScriptFilter) return false;
        if (tradeSideFilter && (item.details.transactionType || '').toUpperCase() !== tradeSideFilter) {
          return false;
        }
      }

      if (activeTab === 'accounts' && item.entityType === 'account') {
        if (accountTypeFilter && item.entityLabel !== accountTypeFilter) return false;
        if (accountGroupFilter && (item.details.group || '') !== accountGroupFilter) return false;
      }

      if (activeTab === 'closingRates' && item.entityType === 'closingRate') {
        if (rateDateFilter && formatDateForInput(item.details.rateDate) !== rateDateFilter) return false;
        if (exchangeFilter && (item.details.exchange || '') !== exchangeFilter) return false;
        if (scriptFilter && (item.details.script || '') !== scriptFilter) return false;
      }

      if (activeTab === 'scripts' && item.entityType === 'script') {
        if (exchangeFilter && (item.details.exchange || '') !== exchangeFilter) return false;
      }

      if (activeTab === 'vouchers' && item.entityType === 'voucher') {
        if (voucherDateFilter && formatDateForInput(item.details.date) !== voucherDateFilter) return false;
        if (voucherTypeFilter && (item.details.type || '') !== voucherTypeFilter) return false;
        if (
          voucherAccountFilter &&
          !(item.details.accounts || []).includes(voucherAccountFilter)
        ) {
          return false;
        }
      }

      if (activeTab === 'brokerages' && item.entityType === 'brokerage') {
        if (brokerageScopeFilter && (item.details.scope || '') !== brokerageScopeFilter) return false;
        if (brokerageAppliesFilter && (item.details.appliesTo || '') !== brokerageAppliesFilter) return false;
        if (brokerageAccountFilter && (item.details.accountName || '') !== brokerageAccountFilter) return false;
        if (scriptFilter && (item.details.script || '') !== scriptFilter) return false;
      }

      if (activeTab === 'expiryDates' && item.entityType === 'expiryDate') {
        if (expiryDateFilter && formatDateForInput(item.details.date) !== expiryDateFilter) return false;
      }

      return true;
    });

    const sorted = [...result];
    if (sortMode === 'deleted_asc') {
      sorted.sort((a, b) => new Date(a.deletedAt).getTime() - new Date(b.deletedAt).getTime());
    } else if (sortMode === 'identifier_asc') {
      sorted.sort((a, b) =>
        a.primaryIdentifier.localeCompare(b.primaryIdentifier, undefined, {
          sensitivity: 'base',
          numeric: true,
        })
      );
    } else {
      sorted.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());
    }
    return sorted;
  }, [
    items,
    activeTab,
    sortMode,
    tradeFromDate,
    tradeToDate,
    tradeClientFilter,
    tradeBrokerFilter,
    tradeScriptFilter,
    tradeSideFilter,
    accountTypeFilter,
    accountGroupFilter,
    rateDateFilter,
    exchangeFilter,
    scriptFilter,
    voucherDateFilter,
    voucherTypeFilter,
    voucherAccountFilter,
    brokerageScopeFilter,
    brokerageAppliesFilter,
    brokerageAccountFilter,
    expiryDateFilter,
  ]);

  const hasAnyActiveFilter = Boolean(
    searchQuery ||
      fromDate ||
      toDate ||
      tradeFromDate ||
      tradeToDate ||
      tradeClientFilter ||
      tradeBrokerFilter ||
      tradeScriptFilter ||
      tradeSideFilter ||
      accountTypeFilter ||
      accountGroupFilter ||
      rateDateFilter ||
      exchangeFilter ||
      scriptFilter ||
      voucherDateFilter ||
      voucherTypeFilter ||
      voucherAccountFilter ||
      brokerageScopeFilter ||
      brokerageAppliesFilter ||
      brokerageAccountFilter ||
      expiryDateFilter
  );

  // Reset to page 1 when contextual filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    tradeFromDate,
    tradeToDate,
    tradeClientFilter,
    tradeBrokerFilter,
    tradeScriptFilter,
    tradeSideFilter,
    accountTypeFilter,
    accountGroupFilter,
    rateDateFilter,
    exchangeFilter,
    scriptFilter,
    voucherDateFilter,
    voucherTypeFilter,
    voucherAccountFilter,
    brokerageScopeFilter,
    brokerageAppliesFilter,
    brokerageAccountFilter,
    expiryDateFilter,
    sortMode,
  ]);

  // Selection Handlers (scoped to current visible page)
  const visibleItems = useMemo(
    () =>
      pageSize === 'ALL'
        ? filteredItems
        : filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredItems, currentPage, pageSize]
  );

  const handleSelectAll = () => {
    const allVisibleSelected =
      visibleItems.length > 0 && visibleItems.every((i) => selectedIds.has(i.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleItems.forEach((i) => next.delete(i.id));
      } else {
        visibleItems.forEach((i) => next.add(i.id));
      }
      return next;
    });
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Single Item Restore Handler
  const handleSingleRestore = async () => {
    if (!singleRestoreTarget) return;
    setIsRestoring(true);
    try {
      const res = await apiFetch('/recycle-bin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: singleRestoreTarget.entityType,
          id: singleRestoreTarget.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to restore item');
      }

      toast.success(`${singleRestoreTarget.entityLabel} "${singleRestoreTarget.primaryIdentifier}" restored`);
      setSingleRestoreTarget(null);
      await fetchItems();
    } catch (err: any) {
      toast.error(err.message || 'Restoration failed');
    } finally {
      setIsRestoring(false);
    }
  };

  // Bulk Items Restore Handler
  const handleBulkRestore = async () => {
    if (selectedIds.size === 0) return;
    setIsRestoring(true);
    try {
      const payload = items
        .filter((item) => selectedIds.has(item.id))
        .map((item) => ({ entityType: item.entityType, id: item.id }));

      const res = await apiFetch('/recycle-bin/restore-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: payload }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to restore selected items');
      }

      if (data.failedCount > 0) {
        toast.warning(`Restored ${data.restoredCount} items (${data.failedCount} failed due to conflicts)`);
      } else {
        toast.success(`Successfully restored ${data.restoredCount} records!`);
      }

      setIsBulkRestoreOpen(false);
      await fetchItems();
    } catch (err: any) {
      toast.error(err.message || 'Bulk restoration failed');
    } finally {
      setIsRestoring(false);
    }
  };

  // Single Item Permanent Delete Handler
  const handleSinglePermanentDelete = async () => {
    if (!singleDeleteTarget) return;
    setIsDeletingPermanent(true);
    try {
      const res = await apiFetch('/recycle-bin/permanent-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: singleDeleteTarget.entityType,
          id: singleDeleteTarget.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to permanently delete item');
      }

      toast.success(`${singleDeleteTarget.entityLabel} "${singleDeleteTarget.primaryIdentifier}" permanently deleted`);
      setSingleDeleteTarget(null);
      await fetchItems();
    } catch (err: any) {
      toast.error(err.message || 'Permanent deletion failed');
    } finally {
      setIsDeletingPermanent(false);
    }
  };

  // Bulk Items Permanent Delete Handler
  const handleBulkPermanentDelete = async () => {
    if (selectedIds.size === 0) return;
    setIsDeletingPermanent(true);
    try {
      const payload = items
        .filter((item) => selectedIds.has(item.id))
        .map((item) => ({ entityType: item.entityType, id: item.id }));

      const res = await apiFetch('/recycle-bin/permanent-delete-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: payload }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to permanently delete selected items');
      }

      if (data.failedCount > 0) {
        toast.warning(
          `Permanently deleted ${data.deletedCount} items (${data.failedCount} could not be deleted due to active references)`
        );
      } else {
        toast.success(`Permanently deleted ${data.deletedCount} records!`);
      }

      setIsBulkDeleteOpen(false);
      await fetchItems();
    } catch (err: any) {
      toast.error(err.message || 'Bulk permanent deletion failed');
    } finally {
      setIsDeletingPermanent(false);
    }
  };

  const formatDeletedDate = (isoStr: string) => {
    if (!isoStr) return '-';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = String(d.getFullYear()).slice(-2);
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${day}-${month}-${year} ${hours}:${minutes}`;
    } catch {
      return isoStr;
    }
  };

  const getEntityBadge = (type: string, label: string) => {
    const styles: Record<string, { cls: string; icon: React.ReactNode }> = {
      trade: {
        cls: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
        icon: <TrendingUp className="w-3 h-3 text-indigo-600" />,
      },
      settlementTrade: {
        cls: 'bg-amber-50 text-amber-800 border-amber-200/80',
        icon: <TrendingUp className="w-3 h-3 text-amber-600" />,
      },
      account: {
        cls: 'bg-blue-50 text-blue-700 border-blue-200/80',
        icon: <Building2 className="w-3 h-3 text-blue-600" />,
      },
      closingRate: {
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        icon: <FileSpreadsheet className="w-3 h-3 text-emerald-600" />,
      },
      script: {
        cls: 'bg-amber-50 text-amber-800 border-amber-200/80',
        icon: <Layers className="w-3 h-3 text-amber-600" />,
      },
      voucher: {
        cls: 'bg-purple-50 text-purple-700 border-purple-200/80',
        icon: <Receipt className="w-3 h-3 text-purple-600" />,
      },
      brokerage: {
        cls: 'bg-sky-50 text-sky-700 border-sky-200/80',
        icon: <Percent className="w-3 h-3 text-sky-600" />,
      },
      expiryDate: {
        cls: 'bg-orange-50 text-orange-700 border-orange-200/80',
        icon: <Calendar className="w-3 h-3 text-orange-600" />,
      },
      group: {
        cls: 'bg-slate-100 text-slate-700 border-slate-200',
        icon: <Layers2 className="w-3 h-3 text-slate-500" />,
      },
    };
    const cfg = styles[type] || { cls: 'bg-slate-100 text-slate-700 border-slate-200', icon: null };
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap',
          cfg.cls
        )}
      >
        {cfg.icon}
        <span>{label}</span>
      </span>
    );
  };

  const tabs = [
    { id: 'all', label: 'All Items', count: counts.all, icon: Trash2 },
    { id: 'trades', label: 'Trades', count: counts.trades, icon: TrendingUp },
    { id: 'settlementTrades', label: 'Deleted Settlement Trades', count: counts.settlementTrades || 0, icon: Layers2 },
    { id: 'accounts', label: 'Clients & Brokers', count: counts.accounts, icon: Building2 },
    { id: 'closingRates', label: 'Closing Rates', count: counts.closingRates, icon: FileSpreadsheet },
    { id: 'scripts', label: 'Scripts', count: counts.scripts, icon: Layers },
    { id: 'vouchers', label: 'Vouchers', count: counts.vouchers, icon: Receipt },
    { id: 'brokerages', label: 'Brokerages', count: counts.brokerages, icon: Percent },
    { id: 'expiryDates', label: 'Expiry Dates', count: counts.expiryDates, icon: Calendar },
    { id: 'groups', label: 'Groups', count: counts.groups, icon: Layers2 },
  ];

  const hasContextualFilters = activeTab !== 'all' && activeTab !== 'groups';
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const isAllSelected = visibleItems.length > 0 && visibleItems.every((i) => selectedIds.has(i.id));
  const isIndeterminate = !isAllSelected && visibleItems.some((i) => selectedIds.has(i.id));

  return (
    <div className="p-3 sm:p-5 w-full space-y-4">
      {/* ── Header + Category Quick-Switch Strip ───────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-[#2652C8] flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Recycle Bin & Data Recovery
                </h1>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  {counts.all} Archived
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick a category to unlock tailored filters (trade date, client, broker, rate date, exchange), inspect records, and restore in one click.
              </p>
            </div>
          </div>
        </div>

        {/* Category Pills — only show non-zero categories + All Items (plus activeTab if 0) */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
          {tabs
            .filter((t) => t.id === 'all' || t.count > 0 || t.id === activeTab)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    resetEntityFilters();
                    setCurrentPage(1);
                  }}
                  className={cn(
                    'h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-all cursor-pointer whitespace-nowrap',
                    isActive
                      ? 'bg-[#2652C8] text-white border-[#2652C8] shadow-xs'
                      : 'bg-slate-50/80 text-slate-600 border-slate-200/80 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-white' : 'text-slate-400')} />
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold',
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200/80'
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* ── Unified Filter Bar (Global + Contextual Entity Filters) ── */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs space-y-3">
        {/* Row 1: Search + Deleted Date Range + Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code, name, script, remarks..."
                className="w-full pl-9 pr-8 h-9 text-xs rounded-lg border border-slate-200 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#2652C8] focus:border-[#2652C8]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Dropdown */}
            <div className="w-44">
              <UniversalDropdown
                value={sortMode}
                preserveOrder={true}
                searchable={false}
                onChange={(val) => setSortMode((val as SortMode) || 'deleted_desc')}
                options={[
                  { value: 'deleted_desc', label: 'Newest Deleted' },
                  { value: 'deleted_asc', label: 'Oldest Deleted' },
                  { value: 'identifier_asc', label: 'Identifier (A–Z)' },
                ]}
                placeholder="Sort by..."
              />
            </div>
          </div>

          {/* Deleted Date Range & Reset */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              Deleted:
            </span>
            <div className="w-56">
              <UniversalDateRangePicker
                startDate={fromDate}
                endDate={toDate}
                onChange={({ startDate, endDate }) => {
                  setFromDate(startDate);
                  setToDate(endDate);
                  setCurrentPage(1);
                }}
                placeholder="Deleted Date / Range"
              />
            </div>

            {hasAnyActiveFilter && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="h-9 px-3 rounded-full text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Contextual Entity-Specific Filters */}
        {hasContextualFilters && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2652C8] mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{tabs.find((t) => t.id === activeTab)?.label} Filters:</span>
            </span>

            {(activeTab === 'trades' || activeTab === 'settlementTrades') && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Trade Date:</span>
                  <div className="w-56">
                    <UniversalDateRangePicker
                      startDate={tradeFromDate}
                      endDate={tradeToDate}
                      onChange={({ startDate, endDate }) => {
                        setTradeFromDate(startDate);
                        setTradeToDate(endDate);
                      }}
                      placeholder="Trade Date / Range"
                    />
                  </div>
                </div>
                <div className="w-48">
                  <UniversalDropdown
                    value={tradeClientFilter}
                    onChange={(val) => setTradeClientFilter(val)}
                    options={[
                      { value: '', label: 'All Clients' },
                      ...filterOptions.tradeClients.map((c) => ({ value: c, label: c })),
                    ]}
                    placeholder="All Clients"
                    searchable={true}
                  />
                </div>
                <div className="w-44">
                  <UniversalDropdown
                    value={tradeBrokerFilter}
                    onChange={(val) => setTradeBrokerFilter(val)}
                    options={[
                      { value: '', label: 'All Brokers' },
                      ...filterOptions.tradeBrokers.map((b) => ({ value: b, label: b })),
                    ]}
                    placeholder="All Brokers"
                    searchable={true}
                  />
                </div>
                <div className="w-36">
                  <UniversalDropdown
                    value={tradeScriptFilter}
                    onChange={(val) => setTradeScriptFilter(val)}
                    options={[
                      { value: '', label: 'All Scripts' },
                      ...filterOptions.tradeScripts.map((s) => ({ value: s, label: s })),
                    ]}
                    placeholder="All Scripts"
                    searchable={true}
                  />
                </div>
                <div className="w-28">
                  <UniversalDropdown
                    value={tradeSideFilter}
                    preserveOrder={true}
                    searchable={false}
                    onChange={(val) => setTradeSideFilter(val)}
                    options={[
                      { value: '', label: 'All Sides' },
                      { value: 'BUY', label: 'BUY' },
                      { value: 'SELL', label: 'SELL' },
                    ]}
                    placeholder="All Sides"
                  />
                </div>
              </>
            )}

            {activeTab === 'accounts' && (
              <>
                <div className="w-44">
                  <UniversalDropdown
                    value={accountTypeFilter}
                    preserveOrder={true}
                    searchable={false}
                    onChange={(val) => setAccountTypeFilter(val)}
                    options={[
                      { value: '', label: 'All Account Types' },
                      { value: 'Client Account', label: 'Client Account' },
                      { value: 'Broker Account', label: 'Broker Account' },
                    ]}
                    placeholder="All Account Types"
                  />
                </div>
                <div className="w-48">
                  <UniversalDropdown
                    value={accountGroupFilter}
                    onChange={(val) => setAccountGroupFilter(val)}
                    options={[
                      { value: '', label: 'All Groups' },
                      ...filterOptions.accountGroups.map((g) => ({ value: g, label: g })),
                    ]}
                    placeholder="All Groups"
                    searchable={true}
                  />
                </div>
              </>
            )}

            {activeTab === 'closingRates' && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">Rate Date:</span>
                  <div className="w-34">
                    <UniversalDatePicker
                      value={rateDateFilter}
                      onChange={(val) => setRateDateFilter(val || '')}
                      placeholder="Any Date"
                    />
                  </div>
                </div>
                <div className="w-40">
                  <UniversalDropdown
                    value={exchangeFilter}
                    onChange={(val) => setExchangeFilter(val)}
                    options={[
                      { value: '', label: 'All Exchanges' },
                      ...filterOptions.exchanges.map((ex) => ({ value: ex, label: ex })),
                    ]}
                    placeholder="All Exchanges"
                    searchable={true}
                  />
                </div>
                <div className="w-44">
                  <UniversalDropdown
                    value={scriptFilter}
                    onChange={(val) => setScriptFilter(val)}
                    options={[
                      { value: '', label: 'All Scripts' },
                      ...filterOptions.scripts.map((s) => ({ value: s, label: s })),
                    ]}
                    placeholder="All Scripts"
                    searchable={true}
                  />
                </div>
              </>
            )}

            {activeTab === 'scripts' && (
              <div className="w-44">
                <UniversalDropdown
                  value={exchangeFilter}
                  onChange={(val) => setExchangeFilter(val)}
                  options={[
                    { value: '', label: 'All Exchanges' },
                    ...filterOptions.exchanges.map((ex) => ({ value: ex, label: ex })),
                  ]}
                  placeholder="All Exchanges"
                  searchable={true}
                />
              </div>
            )}

            {activeTab === 'vouchers' && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">Voucher Date:</span>
                  <div className="w-34">
                    <UniversalDatePicker
                      value={voucherDateFilter}
                      onChange={(val) => setVoucherDateFilter(val || '')}
                      placeholder="Any Date"
                    />
                  </div>
                </div>
                <div className="w-40">
                  <UniversalDropdown
                    value={voucherTypeFilter}
                    onChange={(val) => setVoucherTypeFilter(val)}
                    options={[
                      { value: '', label: 'All Types' },
                      ...filterOptions.voucherTypes.map((vt) => ({ value: vt, label: vt })),
                    ]}
                    placeholder="All Types"
                    searchable={false}
                  />
                </div>
                <div className="w-52">
                  <UniversalDropdown
                    value={voucherAccountFilter}
                    onChange={(val) => setVoucherAccountFilter(val)}
                    options={[
                      { value: '', label: 'All Accounts' },
                      ...filterOptions.voucherAccounts.map((acc) => ({ value: acc, label: acc })),
                    ]}
                    placeholder="All Accounts"
                    searchable={true}
                  />
                </div>
              </>
            )}

            {activeTab === 'brokerages' && (
              <>
                <div className="w-40">
                  <UniversalDropdown
                    value={brokerageScopeFilter}
                    onChange={(val) => setBrokerageScopeFilter(val)}
                    options={[
                      { value: '', label: 'All Scopes' },
                      ...filterOptions.brokerageScopes.map((s) => ({ value: s, label: s })),
                    ]}
                    placeholder="All Scopes"
                  />
                </div>
                <div className="w-40">
                  <UniversalDropdown
                    value={brokerageAppliesFilter}
                    onChange={(val) => setBrokerageAppliesFilter(val)}
                    options={[
                      { value: '', label: 'All Targets' },
                      ...filterOptions.brokerageApplies.map((a) => ({ value: a, label: a })),
                    ]}
                    placeholder="All Targets"
                  />
                </div>
                <div className="w-48">
                  <UniversalDropdown
                    value={brokerageAccountFilter}
                    onChange={(val) => setBrokerageAccountFilter(val)}
                    options={[
                      { value: '', label: 'All Accounts' },
                      ...filterOptions.brokerageAccounts.map((a) => ({ value: a, label: a })),
                    ]}
                    placeholder="All Accounts"
                    searchable={true}
                  />
                </div>
                <div className="w-40">
                  <UniversalDropdown
                    value={scriptFilter}
                    onChange={(val) => setScriptFilter(val)}
                    options={[
                      { value: '', label: 'All Scripts' },
                      ...filterOptions.scripts.map((s) => ({ value: s, label: s })),
                    ]}
                    placeholder="All Scripts"
                    searchable={true}
                  />
                </div>
              </>
            )}

            {activeTab === 'expiryDates' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">Expiry Date:</span>
                <div className="w-36">
                  <UniversalDatePicker
                    value={expiryDateFilter}
                    onChange={(val) => setExpiryDateFilter(val || '')}
                    placeholder="Any Expiry"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Data Table Card ────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Bulk Selection Bar */}
        {selectedIds.size > 0 && (
          <div className="bg-blue-50/80 border-b border-blue-200/80 px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#2652C8]" />
              <span className="text-xs font-semibold text-blue-950">
                {selectedIds.size} {selectedIds.size === 1 ? 'record' : 'records'} selected
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="h-7 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 transition-colors cursor-pointer"
              >
                Clear
              </button>
              {items.some((i) => selectedIds.has(i.id) && i.entityType !== 'settlementTrade') && (
                <button
                  type="button"
                  onClick={() => setIsBulkRestoreOpen(true)}
                  className="h-7 px-3.5 bg-[#2652C8] hover:bg-[#1E42A8] text-white text-xs font-semibold rounded-full shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                >
                  <RotateCcw className="w-3 h-3 stroke-[2.5]" />
                  <span>Restore Selected</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsBulkDeleteOpen(true)}
                className="h-7 px-3.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-full shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <Trash2 className="w-3 h-3 stroke-[2.5]" />
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        )}

        {/* Top Pagination Bar */}
        {filteredItems.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Rows per page:</span>
              {[20, 50, 100, 'ALL'].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => {
                    setPageSize(size as number | 'ALL');
                    setCurrentPage(1);
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-full font-semibold transition-colors cursor-pointer border',
                    pageSize === size
                      ? 'bg-[#2652C8] text-white border-[#2652C8]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  )}
                >
                  {size === 'ALL' ? 'All' : size}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-slate-600 font-medium">
                Page {currentPage} of {totalPages} ({filteredItems.length} items)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-3 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-3 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/95 border-b border-slate-200 text-slate-500 font-semibold tracking-wider uppercase text-[11px]">
                <th className="py-3 px-4 w-10 text-center">
                  <CustomCheckbox
                    checked={isAllSelected}
                    onChange={handleSelectAll}
                  />
                </th>
                <th className="py-3 px-4 w-36">Entity Type</th>
                <th className="py-3 px-4 w-48">Identifier</th>
                <th className="py-3 px-4">Record Details</th>
                <th className="py-3 px-4 w-40">Deleted At</th>
                <th className="py-3 px-4 w-28 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#2652C8] mb-2" />
                    <p className="text-xs font-medium text-slate-600">Loading deleted records...</p>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                      <Trash2 className="w-6 h-6 stroke-[1.7]" />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-800">No Matching Deleted Records</h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                      {hasAnyActiveFilter
                        ? 'Try adjusting or clearing your filters to see other archived items.'
                        : 'This category has no deleted items. All records are currently active.'}
                    </p>
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={cn(
                        'hover:bg-slate-50/80 transition-colors group',
                        isSelected && 'bg-blue-50/40'
                      )}
                    >
                      <td className="py-3 px-4 text-center">
                        <CustomCheckbox
                          checked={isSelected}
                          onChange={() => handleToggleSelect(item.id)}
                        />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {getEntityBadge(item.entityType, item.entityLabel)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900">{item.primaryIdentifier}</div>
                        {item.secondaryIdentifier && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[230px]">
                            {item.secondaryIdentifier}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                          {(item.entityType === 'trade' || item.entityType === 'settlementTrade') && (
                            <>
                              {item.details.tradeDate && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px]">
                                  Date: {formatDateToDDMMYY(item.details.tradeDate)}
                                </span>
                              )}
                              {item.details.tradeType && item.details.tradeType !== 'INTERNAL' && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[10px] uppercase">
                                  {item.details.tradeType === 'CARRY_FORWARD'
                                    ? 'CF'
                                    : item.details.tradeType === 'BACK_FORWARD'
                                    ? 'BF'
                                    : item.details.tradeType}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 font-medium text-[11px]">
                                Client: {item.details.accountName} ({item.details.accountCode})
                              </span>
                              {item.details.brokerName && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px]">
                                  Broker: {item.details.brokerName}
                                </span>
                              )}
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded-full font-mono font-semibold text-[11px]',
                                  item.details.transactionType === 'BUY'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700'
                                )}
                              >
                                {item.details.transactionType} {item.details.quantity} {item.details.script} @ {item.details.rate}
                              </span>
                            </>
                          )}

                          {item.entityType === 'account' && (
                            <>
                              <span className="font-medium text-slate-800">{item.details.name}</span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px]">
                                Group: {item.details.group}
                              </span>
                              {item.details.mobileNumber && (
                                <span className="text-slate-500 text-[11px]">{item.details.mobileNumber}</span>
                              )}
                            </>
                          )}

                          {item.entityType === 'closingRate' && (
                            <>
                              {item.details.rateDate && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px]">
                                  Rate Date: {formatDateToDDMMYY(item.details.rateDate)}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono font-semibold text-[11px]">
                                Rate: {item.details.rate?.toFixed(2)}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px]">
                                Exchange: {item.details.exchange || '—'}
                              </span>
                            </>
                          )}

                          {item.entityType === 'script' && (
                            <>
                              <span className="font-medium text-slate-800">{item.details.fullName}</span>
                              {item.details.exchange && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px]">
                                  {item.details.exchange}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-mono text-[11px]">
                                Lot: {item.details.lotSize}
                              </span>
                            </>
                          )}

                          {item.entityType === 'voucher' && (
                            <>
                              {item.details.date && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px]">
                                  Date: {formatDateToDDMMYY(item.details.date)}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 font-semibold text-[11px]">
                                Total: {item.details.totalAmount?.toFixed(2)} ({item.details.lineCount} lines)
                              </span>
                              {item.details.remarks && (
                                <span className="text-slate-500 italic truncate max-w-xs text-[11px]">
                                  {item.details.remarks}
                                </span>
                              )}
                            </>
                          )}

                          {item.entityType === 'brokerage' && (
                            <>
                              <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px]">
                                {item.details.scope} • {item.details.appliesTo}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-mono font-semibold text-[11px]">
                                Tariff: {item.details.brokerage}
                              </span>
                            </>
                          )}

                          {item.entityType === 'expiryDate' && (
                            <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 font-mono text-[11px]">
                              Contract Expiry: {formatDateToDDMMYY(item.details.date)}
                            </span>
                          )}

                          {item.entityType === 'group' && (
                            <span className="text-slate-700 font-medium">
                              Account Master Group: {item.details.name}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                        {formatDeletedDate(item.deletedAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {item.entityType !== 'settlementTrade' && (
                            <UniversalTooltip content={`Restore ${item.primaryIdentifier} back to active records`}>
                              <button
                                type="button"
                                onClick={() => setSingleRestoreTarget(item)}
                                className="h-8 px-3 rounded-full border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#2652C8] text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />
                                <span>Restore</span>
                              </button>
                            </UniversalTooltip>
                          )}
                          <UniversalTooltip content={`Permanently delete ${item.primaryIdentifier} from database`}>
                            <button
                              type="button"
                              onClick={() => setSingleDeleteTarget(item)}
                              className="h-8 px-3 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 stroke-[2.2]" />
                              <span>Delete</span>
                            </button>
                          </UniversalTooltip>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Single Restore Confirmation Dialog ───────────────────── */}
      <ConfirmDialog
        isOpen={Boolean(singleRestoreTarget)}
        title="Restore Deleted Record"
        message={
          singleRestoreTarget ? (
            <div className="space-y-2 text-xs">
              <p>
                Are you sure you want to restore the deleted{' '}
                <strong className="text-slate-900 font-semibold">{singleRestoreTarget.entityLabel}</strong>:
              </p>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <div className="font-mono font-bold text-slate-900 text-sm">
                  {singleRestoreTarget.primaryIdentifier}
                </div>
                {singleRestoreTarget.secondaryIdentifier && (
                  <div className="text-slate-600">{singleRestoreTarget.secondaryIdentifier}</div>
                )}
                <div className="text-slate-400 text-[11px] pt-1">
                  Deleted at: {formatDeletedDate(singleRestoreTarget.deletedAt)}
                </div>
              </div>
              <p className="text-slate-500 pt-1">
                This record will be immediately returned to its active list and made available across reports and transactions.
              </p>
            </div>
          ) : (
            ''
          )
        }
        confirmLabel="Confirm & Restore"
        cancelLabel="Cancel"
        variant="success"
        isLoading={isRestoring}
        onConfirm={handleSingleRestore}
        onCancel={() => setSingleRestoreTarget(null)}
      />

      {/* ── Bulk Restore Confirmation Dialog ─────────────────────── */}
      <ConfirmDialog
        isOpen={isBulkRestoreOpen}
        title="Restore Selected Records"
        message={
          <div className="space-y-2 text-xs">
            <p>
              Are you sure you want to restore{' '}
              <strong className="text-slate-900 font-semibold">{selectedIds.size} selected records</strong>?
            </p>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 max-h-40 overflow-y-auto space-y-1">
              {items
                .filter((i) => selectedIds.has(i.id))
                .slice(0, 10)
                .map((i) => (
                  <div key={i.id} className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-semibold text-slate-800">{i.primaryIdentifier}</span>
                    <span className="text-slate-500">{i.entityLabel}</span>
                  </div>
                ))}
              {selectedIds.size > 10 && (
                <div className="text-[11px] text-slate-400 italic pt-1 text-center">
                  ...and {selectedIds.size - 10} more records
                </div>
              )}
            </div>
            <p className="text-slate-500 pt-1">
              All chosen records will be reactivated in their respective modules and ledger systems.
            </p>
          </div>
        }
        confirmLabel={`Restore ${selectedIds.size} Records`}
        cancelLabel="Cancel"
        variant="success"
        isLoading={isRestoring}
        onConfirm={handleBulkRestore}
        onCancel={() => setIsBulkRestoreOpen(false)}
      />

      {/* ── Single Permanent Delete Confirmation Dialog ──────────── */}
      <ConfirmDialog
        isOpen={Boolean(singleDeleteTarget)}
        title="Permanently Delete Record"
        message={
          singleDeleteTarget ? (
            <div className="space-y-2 text-xs">
              <p className="text-rose-700 font-semibold">
                Warning: This action cannot be undone. The record will be permanently erased from the database.
              </p>
              <div className="p-3 bg-rose-50/60 rounded-lg border border-rose-200 space-y-1">
                <div className="font-mono font-bold text-slate-900 text-sm">
                  {singleDeleteTarget.primaryIdentifier}
                </div>
                {singleDeleteTarget.secondaryIdentifier && (
                  <div className="text-slate-600">{singleDeleteTarget.secondaryIdentifier}</div>
                )}
                <div className="text-slate-400 text-[11px] pt-1">
                  Deleted at: {formatDeletedDate(singleDeleteTarget.deletedAt)}
                </div>
              </div>
            </div>
          ) : (
            ''
          )
        }
        confirmLabel="Delete Permanently"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeletingPermanent}
        onConfirm={handleSinglePermanentDelete}
        onCancel={() => setSingleDeleteTarget(null)}
      />

      {/* ── Bulk Permanent Delete Confirmation Dialog ────────────── */}
      <ConfirmDialog
        isOpen={isBulkDeleteOpen}
        title="Permanently Delete Selected Records"
        message={
          <div className="space-y-2 text-xs">
            <p className="text-rose-700 font-semibold">
              Warning: You are about to permanently erase{' '}
              <strong>{selectedIds.size} selected records</strong> from the database. This cannot be undone!
            </p>
            <div className="p-3 bg-rose-50/60 rounded-lg border border-rose-200 max-h-40 overflow-y-auto space-y-1">
              {items
                .filter((i) => selectedIds.has(i.id))
                .slice(0, 10)
                .map((i) => (
                  <div key={i.id} className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-semibold text-slate-800">{i.primaryIdentifier}</span>
                    <span className="text-slate-500">{i.entityLabel}</span>
                  </div>
                ))}
              {selectedIds.size > 10 && (
                <div className="text-[11px] text-slate-400 italic pt-1 text-center">
                  ...and {selectedIds.size - 10} more records
                </div>
              )}
            </div>
          </div>
        }
        confirmLabel={`Delete ${selectedIds.size} Permanently`}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeletingPermanent}
        onConfirm={handleBulkPermanentDelete}
        onCancel={() => setIsBulkDeleteOpen(false)}
      />
    </div>
  );
}
