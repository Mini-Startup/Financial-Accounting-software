'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  ExternalLink,
  X,
  RefreshCw,
  Calendar,
  Globe,
  Coins,
  Percent,
  ScrollText,
  TrendingUp,
  Plus,
  ChevronDown,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { useRightPanel, type RightPanelKey } from '@/context/RightPanelContext';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { UniversalDatePicker } from '@/components/ui/UniversalDatePicker';
import { Skeleton } from '@/components/ui/Skeleton';
import { FormModal } from '@/components/accounts/FormModal';
import { ScriptFormModal } from '@/components/scripts/ScriptFormModal';
import { ExchangeFormModal } from '@/components/exchanges/ExchangeFormModal';
import { CurrencyFormModal } from '@/components/currencies/CurrencyFormModal';
import { BrokerageFormModal } from '@/components/brokerage/BrokerageFormModal';
import { ClosingRateFormModal } from '@/components/closing-rates/ClosingRateFormModal';
import { AccountMasterFormModal } from '@/components/account-master/AccountMasterFormModal';
import { apiFetch } from '@/utils/apiClient';
import { formatDateForInput, formatDateToDDMMMYYYY } from '@/utils/dateUtils';
import { formatCurrencySymbol } from '@/utils/currency';
import { notify as toast } from '@/utils/toastNotify';
import { cn } from '@/utils/cn';

const PANEL_META: Record<
  RightPanelKey,
  { title: string; addLabel: string; endpoint: string; fullRoute: string; placeholder: string }
> = {
  'clients-brokers': {
    title: 'Clients & Brokers',
    addLabel: 'Add',
    endpoint: '/account-masters',
    fullRoute: '/clients',
    placeholder: 'Search client or broker...',
  },
  scripts: {
    title: 'Scripts',
    addLabel: 'Add',
    endpoint: '/scripts',
    fullRoute: '/scripts',
    placeholder: 'Search short code or full name...',
  },
  exchanges: {
    title: 'Exchanges',
    addLabel: 'Add',
    endpoint: '/exchanges',
    fullRoute: '/exchanges',
    placeholder: 'Search exchange...',
  },
  currencies: {
    title: 'Currencies',
    addLabel: 'Add',
    endpoint: '/currencies',
    fullRoute: '/currencies',
    placeholder: 'Search currency code or name...',
  },
  'expiry-dates': {
    title: 'Expiry Dates',
    addLabel: 'Add',
    endpoint: '/expiry-dates',
    fullRoute: '/expiry-dates',
    placeholder: 'Search expiry date...',
  },
  brokerage: {
    title: 'Brokerage',
    addLabel: 'Add',
    endpoint: '/brokerages',
    fullRoute: '/brokerage',
    placeholder: 'Search brokerage rule...',
  },
  accounts: {
    title: 'Accounts',
    addLabel: 'Add',
    endpoint: '/account-masters?excludeGroups=Sundry%20Debtors,Sundry%20Creditors',
    fullRoute: '/account-master',
    placeholder: 'Search account code or name...',
  },
  'closing-rates': {
    title: 'Closing Rates',
    addLabel: 'Add',
    endpoint: '/closing-rates',
    fullRoute: '/closing-rates',
    placeholder: 'Search script or rate date...',
  },
};

function ExpiryQuickModal({
  initialData,
  onClose,
  onSaved,
}: {
  initialData?: any;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(initialData?.id);
  const rawDate = initialData?.expiryDate || initialData?.date || '';
  const [dateValue, setDateValue] = useState(rawDate ? formatDateForInput(rawDate) : '');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateValue) {
      toast.error('Date Required', 'Please select or enter an expiry date.');
      return;
    }
    setIsSaving(true);
    try {
      const res = await apiFetch(
        isEdit ? `/expiry-dates/${initialData.id}` : '/expiry-dates',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date: dateValue }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || err?.message || `HTTP ${res.status}`);
      }
      toast.success(isEdit ? 'Expiry Updated' : 'Expiry Added', formatDateToDDMMMYYYY(dateValue));
      onSaved();
      onClose();
    } catch (err: any) {
      toast.error('Save Failed', err?.message || 'Unable to save expiry date.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {isEdit ? 'Edit Expiry Date' : 'Add Expiry Date'}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isEdit ? 'Update master expiry entry' : 'Create a new contract expiry date'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Expiry Date <span className="text-rose-500">*</span>
            </label>
            <UniversalDatePicker
              value={dateValue}
              onChange={(val) => setDateValue(val)}
              placeholder="DD-MM-YY"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#2652C8] hover:bg-[#1E42A8] disabled:opacity-60 cursor-pointer"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEdit ? 'Update' : 'Add Expiry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RightQuickPanel() {
  const router = useRouter();
  const { activePanel, closePanel } = useRightPanel();
  const [items, setItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [partyFilter, setPartyFilter] = useState<'ALL' | 'CLIENT' | 'BROKER'>('ALL');
  const [exchangeFilter, setExchangeFilter] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [groupClosingByDate, setGroupClosingByDate] = useState(true);
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [reloadNonce, setReloadNonce] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Quick add/edit modal state (null = closed; undefined = Add new; object = Edit)
  const [modalState, setModalState] = useState<{
    panel: RightPanelKey;
    item: any | null;
  } | null>(null);

  // Lazy reference data for modals & filters
  const [refExchanges, setRefExchanges] = useState<any[]>([]);
  const [refCurrencies, setRefCurrencies] = useState<any[]>([]);
  const [refScripts, setRefScripts] = useState<any[]>([]);
  const [refAccounts, setRefAccounts] = useState<any[]>([]);
  const [refGroups, setRefGroups] = useState<any[]>([]);
  const loadedRefs = useRef<Set<string>>(new Set());

  const meta = activePanel ? PANEL_META[activePanel] : null;

  const refreshList = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const ensureRef = useCallback(async (key: 'exchanges' | 'currencies' | 'scripts' | 'accounts' | 'groups') => {
    if (loadedRefs.current.has(key)) return;
    loadedRefs.current.add(key);
    const endpointMap = {
      exchanges: '/exchanges?limit=500',
      currencies: '/currencies?limit=500',
      scripts: '/scripts/options',
      accounts: '/account-masters/options',
      groups: '/groups',
    };
    try {
      const res = await apiFetch(endpointMap[key]);
      if (!res.ok) return;
      const data = await res.json();
      const arr = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
      if (key === 'exchanges') setRefExchanges(arr);
      if (key === 'currencies') setRefCurrencies(arr);
      if (key === 'scripts') setRefScripts(arr);
      if (key === 'accounts') setRefAccounts(arr);
      if (key === 'groups') setRefGroups(arr);
    } catch {
      loadedRefs.current.delete(key);
    }
  }, []);

  useEffect(() => {
    setQuery('');
    setPartyFilter('ALL');
    setExchangeFilter('');
    setDateFilter('');
    setGroupClosingByDate(true);
    setCollapsedDates({});
    setSearchOpen(true);
    setError(null);
  }, [activePanel]);

  useEffect(() => {
    if (!activePanel || !meta) return;
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    apiFetch(meta.endpoint, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!controller.signal.aborted) {
          setItems(Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []);
        }
      })
      .catch((err: any) => {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Failed to load data');
        setItems([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    // Preload lightweight filter/modal refs
    if (activePanel === 'scripts') {
      ensureRef('exchanges');
      ensureRef('currencies');
    } else if (activePanel === 'closing-rates') {
      ensureRef('exchanges');
      ensureRef('scripts');
    } else if (activePanel === 'brokerage') {
      ensureRef('accounts');
      ensureRef('scripts');
    } else if (activePanel === 'accounts') {
      ensureRef('groups');
      ensureRef('accounts');
    } else if (activePanel === 'clients-brokers') {
      ensureRef('accounts');
    }

    return () => controller.abort();
  }, [activePanel, meta, reloadNonce, ensureRef]);

  const exchangeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const ex of refExchanges) {
      if (ex?.code) map.set(ex.code, ex.code);
    }
    for (const item of items) {
      const code = item?.exchange?.code;
      if (code) map.set(code, code);
    }
    return [
      { value: '', label: 'All Exchanges' },
      ...Array.from(map.keys())
        .sort()
        .map((c) => ({ value: c, label: c })),
    ];
  }, [refExchanges, items]);

  const filteredItems = useMemo(() => {
    if (!activePanel) return [];
    const q = query.trim().toLowerCase();

    let list = items;

    if (activePanel === 'clients-brokers') {
      list = list.filter((a) => {
        const gName = (a.group?.name || '').toLowerCase();
        const isClient = gName.includes('debtor') || gName.includes('client');
        const isBroker = gName.includes('creditor') || gName.includes('broker');
        if (!isClient && !isBroker) return false;
        if (partyFilter === 'CLIENT') return isClient;
        if (partyFilter === 'BROKER') return isBroker;
        return true;
      });
    }

    if (activePanel === 'brokerage' && partyFilter !== 'ALL') {
      list = list.filter((item) => {
        const target = (item.appliesTo || item.account?.group?.name || '').toUpperCase();
        if (partyFilter === 'CLIENT') return target.includes('CLIENT') || target.includes('DEBTOR');
        return target.includes('BROKER') || target.includes('CREDITOR');
      });
    }

    if ((activePanel === 'scripts' || activePanel === 'closing-rates') && exchangeFilter) {
      list = list.filter((item) => (item.exchange?.code || '').toUpperCase() === exchangeFilter.toUpperCase());
    }

    if (activePanel === 'closing-rates' && dateFilter) {
      const targetIso = formatDateForInput(dateFilter);
      if (targetIso) {
        list = list.filter((item) => formatDateForInput(item.rateDate) === targetIso);
      }
    }

    if (q) {
      list = list.filter((item) => {
        const text = [
          item.code,
          item.name,
          item.shortName,
          item.fullName,
          item.securityName,
          item.symbol,
          item.group?.name,
          item.exchange?.code,
          item.exchange?.name,
          item.script?.shortName,
          item.script?.fullName,
          item.account?.name,
          item.account?.code,
          item.date ? formatDateToDDMMMYYYY(item.date) : '',
          item.expiryDate ? formatDateToDDMMMYYYY(item.expiryDate) : '',
          item.rateDate ? formatDateToDDMMMYYYY(item.rateDate) : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return text.includes(q);
      });
    }

    if (activePanel === 'closing-rates') {
      return [...list]
        .sort((a, b) => {
          const da = formatDateForInput(a.rateDate) || '';
          const db = formatDateForInput(b.rateDate) || '';
          if (da !== db) return db.localeCompare(da);
          return String(a.securityName || '').localeCompare(String(b.securityName || ''));
        })
        .slice(0, 250);
    }

    return list;
  }, [activePanel, items, query, partyFilter, exchangeFilter, dateFilter]);

  const groupedClosingRates = useMemo(() => {
    if (activePanel !== 'closing-rates' || !groupClosingByDate) return [];
    const groups = new Map<string, any[]>();
    for (const item of filteredItems) {
      const key = formatDateForInput(item.rateDate) || 'Unknown';
      const arr = groups.get(key) || [];
      arr.push(item);
      groups.set(key, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [activePanel, groupClosingByDate, filteredItems]);

  const handleOpenAdd = () => {
    if (!activePanel) return;
    setModalState({ panel: activePanel, item: null });
  };

  const handleOpenEdit = (item: any) => {
    if (!activePanel) return;
    setModalState({ panel: activePanel, item });
  };

  const handleOpenFullPage = (targetRoute?: string) => {
    if (!meta) return;
    closePanel();
    router.push(targetRoute || meta.fullRoute);
  };

  const handleModalSaved = () => {
    refreshList();
    if (activePanel === 'exchanges') {
      loadedRefs.current.delete('exchanges');
      ensureRef('exchanges');
    } else if (activePanel === 'currencies') {
      loadedRefs.current.delete('currencies');
      ensureRef('currencies');
    } else if (activePanel === 'scripts') {
      loadedRefs.current.delete('scripts');
      ensureRef('scripts');
    } else if (activePanel === 'clients-brokers' || activePanel === 'accounts') {
      loadedRefs.current.delete('accounts');
      ensureRef('accounts');
    }
  };

  if (!activePanel || !meta) return null;

  const fullPageRoute =
    activePanel === 'clients-brokers' && partyFilter === 'BROKER'
      ? '/brokers'
      : meta.fullRoute;

  const showFilterArea =
    searchOpen ||
    activePanel === 'clients-brokers' ||
    activePanel === 'brokerage' ||
    activePanel === 'scripts' ||
    activePanel === 'closing-rates';

  const renderClosingRateRow = (item: any, idx: number) => (
    <button
      key={item.id || idx}
      type="button"
      onClick={() => handleOpenEdit(item)}
      className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
    >
      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
        <TrendingUp className="w-3.5 h-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#2652C8]">
            {item.securityName || item.script?.fullName || 'Rate'}
          </span>
          <span className="font-mono text-xs font-bold text-[#2652C8] shrink-0">
            {Number(item.rate || 0).toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5">
          <span>{item.rateDate ? formatDateToDDMMMYYYY(item.rateDate) : '—'}</span>
          <span>{item.exchange?.code || ''}</span>
        </div>
      </div>
    </button>
  );

  // Determine props for FormModal when editing/adding a client or broker
  const clientBrokerGroupName = (() => {
    const gName = (modalState?.item?.group?.name || '').toLowerCase();
    if (gName.includes('creditor') || gName.includes('broker')) return 'Sundry Creditors';
    if (gName.includes('debtor') || gName.includes('client')) return 'Sundry Debtors';
    return partyFilter === 'BROKER' ? 'Sundry Creditors' : 'Sundry Debtors';
  })();
  const clientBrokerLabel = clientBrokerGroupName === 'Sundry Creditors' ? 'Broker' : 'Client';

  return (
    <>
      <aside
        aria-label={`${meta.title} Quick Panel`}
        className="hidden md:flex flex-col w-80 shrink-0 h-full bg-white rounded-2xl border border-white/25 shadow-2xl overflow-clip animate-in slide-in-from-right-4 fade-in duration-200"
      >
        {/* Compact Header */}
        <div className="px-4 py-3 border-b border-slate-200/90 flex items-center justify-between gap-2 shrink-0 bg-white">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate leading-tight">
              {meta.title}
            </h2>
            <p className="text-[11px] text-slate-400 font-medium leading-tight mt-0.5">
              {isLoading ? 'Loading…' : `${filteredItems.length} records`}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#2652C8] hover:bg-[#1E42A8] text-white text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              {meta.addLabel}
            </button>

            <UniversalTooltip content="Search" side="bottom" delayMs={150}>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  setTimeout(() => searchInputRef.current?.focus(), 40);
                }}
                className={cn(
                  'w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer',
                  searchOpen
                    ? 'bg-blue-50 text-[#2652C8]'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                )}
                aria-label="Toggle search"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </UniversalTooltip>

            <UniversalTooltip content="Open full page" side="bottom" delayMs={150}>
              <button
                type="button"
                onClick={() => handleOpenFullPage(fullPageRoute)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-[#2652C8] transition-colors cursor-pointer"
                aria-label="Open full page"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </UniversalTooltip>

            <UniversalTooltip content="Close panel" side="bottom" delayMs={150}>
              <button
                type="button"
                onClick={closePanel}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </UniversalTooltip>
          </div>
        </div>

        {/* Inline Search + Contextual Filters */}
        {showFilterArea && (
          <div className="px-3 py-2.5 border-b border-slate-100 bg-slate-50/70 space-y-2 shrink-0">
            {searchOpen && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={meta.placeholder}
                  className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-[#2652C8] text-slate-800 placeholder:text-slate-400"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {(activePanel === 'clients-brokers' || activePanel === 'brokerage') && (
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-200/70 rounded-lg text-[11px] font-semibold">
                {(['ALL', 'CLIENT', 'BROKER'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setPartyFilter(tab)}
                    className={cn(
                      'py-1 rounded-md transition-all cursor-pointer',
                      partyFilter === tab
                        ? 'bg-white text-[#2652C8] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {tab === 'ALL' ? 'All' : tab === 'CLIENT' ? 'Clients' : 'Brokers'}
                  </button>
                ))}
              </div>
            )}

            {activePanel === 'scripts' && (
              <UniversalDropdown
                value={exchangeFilter}
                options={exchangeOptions}
                onChange={(val) => setExchangeFilter(val)}
                placeholder="All Exchanges"
              />
            )}

            {activePanel === 'closing-rates' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <UniversalDatePicker
                    value={dateFilter}
                    onChange={(val) => setDateFilter(val)}
                    placeholder="Filter date"
                  />
                  <UniversalDropdown
                    value={exchangeFilter}
                    options={exchangeOptions}
                    onChange={(val) => setExchangeFilter(val)}
                    placeholder="All Exchanges"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => setGroupClosingByDate((v) => !v)}
                    className={cn(
                      'px-2 py-1 rounded-md font-semibold border transition-colors cursor-pointer',
                      groupClosingByDate
                        ? 'bg-blue-50 text-[#2652C8] border-blue-200'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    )}
                  >
                    {groupClosingByDate ? 'Grouped by date' : 'Flat list'}
                  </button>
                  {(dateFilter || exchangeFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFilter('');
                        setExchangeFilter('');
                      }}
                      className="text-slate-500 hover:text-rose-600 font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Compact Mobile-Style List */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
          {isLoading ? (
            <div className="p-3 space-y-2.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-2">
                  <Skeleton className="w-8 h-8 rounded-full shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-2/3" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-6 text-center space-y-2.5">
              <p className="text-xs font-semibold text-rose-600">{error}</p>
              <button
                type="button"
                onClick={refreshList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs font-medium text-slate-500">No matching records</p>
            </div>
          ) : activePanel === 'closing-rates' && groupClosingByDate ? (
            groupedClosingRates.map(([dateKey, rows]) => {
              const isCollapsed = Boolean(collapsedDates[dateKey]);
              return (
                <div key={dateKey} className="divide-y divide-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedDates((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }))
                    }
                    className="sticky top-0 z-10 w-full px-3.5 py-1.5 bg-slate-100/95 backdrop-blur-xs border-b border-slate-200/80 flex items-center justify-between text-[11px] font-bold text-slate-700 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      {dateKey === 'Unknown' ? 'Unknown date' : formatDateToDDMMMYYYY(dateKey)}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{rows.length}</span>
                  </button>
                  {!isCollapsed && rows.map((item, idx) => renderClosingRateRow(item, idx))}
                </div>
              );
            })
          ) : (
            filteredItems.map((item, idx) => {
              if (activePanel === 'clients-brokers' || activePanel === 'accounts') {
                const gName = (item.group?.name || '').toLowerCase();
                const isBroker = gName.includes('creditor') || gName.includes('broker');
                const isClient = gName.includes('debtor') || gName.includes('client');
                const initials = (item.name || item.code || '?')
                  .trim()
                  .slice(0, 2)
                  .toUpperCase();
                const bal = Number(item.openingBalance || 0);

                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
                  >
                    <div
                      className={cn(
                        'w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0',
                        activePanel === 'accounts'
                          ? 'bg-slate-100 text-slate-700'
                          : isBroker
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-blue-100 text-[#2652C8]'
                      )}
                    >
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#2652C8]">
                          {item.name}
                        </span>
                        {activePanel === 'clients-brokers' && (
                          <span
                            className={cn(
                              'text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0',
                              isBroker
                                ? 'bg-purple-50 text-purple-700 border border-purple-200/70'
                                : isClient
                                ? 'bg-blue-50 text-[#2652C8] border border-blue-200/70'
                                : 'bg-slate-100 text-slate-600'
                            )}
                          >
                            {isBroker ? 'Broker' : 'Client'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono truncate">{item.code}</span>
                        <span className="font-mono text-[10px] shrink-0">
                          {bal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              }

              if (activePanel === 'scripts') {
                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/70 text-amber-700 flex items-center justify-center shrink-0">
                      <ScrollText className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#2652C8]">
                          {item.fullName || item.shortName}
                        </span>
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                          {item.shortName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5">
                        <span className="truncate">{item.exchange?.code || '—'}</span>
                        <span className="font-mono text-[10px] shrink-0">Lot: {item.lotSize ?? '—'}</span>
                      </div>
                    </div>
                  </button>
                );
              }

              if (activePanel === 'exchanges') {
                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200/70 text-[#2652C8] flex items-center justify-center shrink-0">
                      <Globe className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#2652C8]">
                          {item.name}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#2652C8] shrink-0">
                          {item.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {item.isActive === false ? 'Inactive' : 'Active exchange'}
                      </div>
                    </div>
                  </button>
                );
              }

              if (activePanel === 'currencies') {
                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
                  >
                    <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 flex items-center justify-center text-xs font-bold shrink-0">
                      {formatCurrencySymbol(item.symbol, item.code).trim() || <Coins className="w-3.5 h-3.5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#2652C8]">
                          {item.name}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-slate-600 shrink-0">
                          {item.code}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              }

              if (activePanel === 'expiry-dates') {
                const dateVal = item.expiryDate || item.date;
                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200/70 text-indigo-700 flex items-center justify-center shrink-0">
                      <Calendar className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 group-hover:text-[#2652C8]">
                          {dateVal ? formatDateToDDMMMYYYY(dateVal) : item.label || '—'}
                        </span>
                        <span
                          className={cn(
                            'text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0',
                            item.isActive === false
                              ? 'bg-slate-100 text-slate-500'
                              : 'bg-emerald-50 text-emerald-700'
                          )}
                        >
                          {item.isActive === false ? 'Inactive' : 'Active'}
                        </span>
                      </div>
                      {item.description && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.description}
                        </div>
                      )}
                    </div>
                  </button>
                );
              }

              if (activePanel === 'brokerage') {
                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200/70 text-[#2652C8] flex items-center justify-center shrink-0">
                      <Percent className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#2652C8]">
                        {item.account?.name || item.script?.shortName || item.name || 'Rule'}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5">
                        <span className="truncate">{item.exchange?.code || item.script?.shortName || 'All'}</span>
                        <span className="font-mono font-semibold text-slate-700 shrink-0">
                          {item.rate ?? item.buyRate ?? '—'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              }

              return renderClosingRateRow(item, idx);
            })
          )}
        </div>

        {/* Subtle Footer */}
        <div className="px-3.5 py-2 border-t border-slate-100 bg-slate-50/60 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenFullPage(fullPageRoute)}
            className="w-full py-1.5 rounded-lg text-[11px] font-semibold text-[#2652C8] hover:bg-blue-50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Manage in {meta.title}</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </aside>

      {/* Quick Add / Edit Modals — never navigates away from current page */}
      {modalState?.panel === 'clients-brokers' && (
        <FormModal
          initialData={modalState.item || undefined}
          entityLabel={clientBrokerLabel}
          groupName={clientBrokerGroupName}
          accounts={refAccounts}
          onClose={() => setModalState(null)}
          onSuccess={() => {
            handleModalSaved();
            setModalState(null);
          }}
        />
      )}

      {modalState?.panel === 'scripts' && (
        <ScriptFormModal
          initialData={modalState.item || undefined}
          exchanges={refExchanges}
          currencies={refCurrencies}
          scripts={items}
          onClose={() => setModalState(null)}
          onSuccess={() => {
            handleModalSaved();
            setModalState(null);
          }}
        />
      )}

      {modalState?.panel === 'exchanges' && (
        <ExchangeFormModal
          initialData={modalState.item || undefined}
          onClose={() => setModalState(null)}
          onSuccess={() => {
            handleModalSaved();
            setModalState(null);
          }}
        />
      )}

      {modalState?.panel === 'currencies' && (
        <CurrencyFormModal
          initialData={modalState.item || undefined}
          onClose={() => setModalState(null)}
          onSuccess={() => {
            handleModalSaved();
            setModalState(null);
          }}
        />
      )}

      {modalState?.panel === 'expiry-dates' && (
        <ExpiryQuickModal
          initialData={modalState.item || undefined}
          onClose={() => setModalState(null)}
          onSaved={handleModalSaved}
        />
      )}

      {modalState?.panel === 'brokerage' && (
        <BrokerageFormModal
          accounts={refAccounts}
          scripts={refScripts}
          initialRule={modalState.item || undefined}
          onClose={() => {
            setModalState(null);
            handleModalSaved();
          }}
        />
      )}

      {modalState?.panel === 'closing-rates' && (
        <ClosingRateFormModal
          initialData={modalState.item || undefined}
          exchanges={refExchanges}
          scripts={refScripts}
          onClose={() => setModalState(null)}
          onSuccess={() => {
            handleModalSaved();
            setModalState(null);
          }}
        />
      )}

      {modalState?.panel === 'accounts' && (
        <AccountMasterFormModal
          initialData={modalState.item || undefined}
          groups={refGroups}
          accounts={refAccounts}
          onClose={() => setModalState(null)}
          onSave={() => {
            handleModalSaved();
            setModalState(null);
          }}
        />
      )}
    </>
  );
}
