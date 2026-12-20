'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Layers,
  ScrollText,
  TrendingUp,
} from 'lucide-react';
import { useRightPanel, type RightPanelKey } from '@/context/RightPanelContext';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiFetch } from '@/utils/apiClient';
import { formatDisplayDate, formatMoney, formatRate } from '@/utils/formatters';
import { formatCurrencySymbol } from '@/utils/currency';
import { cn } from '@/utils/cn';

const PANEL_META: Record<
  RightPanelKey,
  { title: string; endpoint: string; fullRoute: string; placeholder: string }
> = {
  'clients-brokers': {
    title: 'Clients & Brokers',
    endpoint: '/account-masters',
    fullRoute: '/clients',
    placeholder: 'Search client or broker...',
  },
  scripts: {
    title: 'Scripts',
    endpoint: '/scripts',
    fullRoute: '/scripts',
    placeholder: 'Search short code or full name...',
  },
  exchanges: {
    title: 'Exchanges',
    endpoint: '/exchanges',
    fullRoute: '/exchanges',
    placeholder: 'Search exchange...',
  },
  currencies: {
    title: 'Currencies',
    endpoint: '/currencies',
    fullRoute: '/currencies',
    placeholder: 'Search currency code or name...',
  },
  'expiry-dates': {
    title: 'Expiry Dates',
    endpoint: '/expiry-dates',
    fullRoute: '/expiry-dates',
    placeholder: 'Search expiry date...',
  },
  brokerage: {
    title: 'Brokerage',
    endpoint: '/brokerages',
    fullRoute: '/brokerage',
    placeholder: 'Search brokerage rule...',
  },
  accounts: {
    title: 'Accounts',
    endpoint: '/account-masters?excludeGroups=Sundry%20Debtors,Sundry%20Creditors',
    fullRoute: '/account-master',
    placeholder: 'Search account code or name...',
  },
  'closing-rates': {
    title: 'Closing Rates',
    endpoint: '/closing-rates',
    fullRoute: '/closing-rates',
    placeholder: 'Search script or rate date...',
  },
};

export function RightQuickPanel() {
  const router = useRouter();
  const { activePanel, closePanel } = useRightPanel();
  const [items, setItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [partyFilter, setPartyFilter] = useState<'ALL' | 'CLIENT' | 'BROKER'>('ALL');
  const [reloadNonce, setReloadNonce] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const meta = activePanel ? PANEL_META[activePanel] : null;

  useEffect(() => {
    setQuery('');
    setPartyFilter('ALL');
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
          setItems(Array.isArray(data) ? data : []);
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

    return () => controller.abort();
  }, [activePanel, meta, reloadNonce]);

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
          item.date ? formatDisplayDate(item.date, '') : '',
          item.expiryDate ? formatDisplayDate(item.expiryDate, '') : '',
          item.rateDate ? formatDisplayDate(item.rateDate, '') : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return text.includes(q);
      });
    }

    // Limit closing rates preview cleanly to latest 150 matching rows for crisp scrolling
    if (activePanel === 'closing-rates') {
      return list.slice(0, 150);
    }

    return list;
  }, [activePanel, items, query, partyFilter]);

  const handleOpenFullPage = (targetRoute?: string, searchToken?: string) => {
    if (!meta) return;
    const base = targetRoute || meta.fullRoute;
    const url = searchToken ? `${base}?search=${encodeURIComponent(searchToken)}` : base;
    closePanel();
    router.push(url);
  };

  // Close panel on Escape when no modal dialog is open
  useEffect(() => {
    if (!activePanel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) {
        closePanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePanel, closePanel]);

  if (!activePanel || !meta) return null;

  const fullPageRoute =
    activePanel === 'clients-brokers' && partyFilter === 'BROKER'
      ? '/brokers'
      : meta.fullRoute;

  return (
    <aside
      aria-label={`${meta.title} Quick Panel`}
      className="hidden md:flex flex-col w-80 shrink-0 h-full bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_8px_24px_rgba(15,23,42,0.12)] overflow-clip animate-in slide-in-from-right-4 fade-in duration-200 max-[1439px]:fixed max-[1439px]:top-14 max-[1439px]:right-12 max-[1439px]:bottom-2 max-[1439px]:h-auto max-[1439px]:z-40"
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

        <div className="flex items-center gap-0.5 shrink-0">
          <UniversalTooltip content="Search" side="bottom">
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

          <UniversalTooltip content="Open full page" side="bottom">
            <button
              type="button"
              onClick={() => handleOpenFullPage(fullPageRoute)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-[#2652C8] transition-colors cursor-pointer"
              aria-label="Open full page"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </UniversalTooltip>

          <UniversalTooltip content="Close panel" shortcut="Esc" side="bottom">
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

      {/* Inline Search + Clients/Brokers Filter */}
      {(searchOpen || activePanel === 'clients-brokers') && (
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

          {activePanel === 'clients-brokers' && (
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
              onClick={() => setReloadNonce((n) => n + 1)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-[0.97] text-slate-700 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              <RefreshCw className={cn('w-3 h-3', isLoading && 'animate-spin')} />
              {isLoading ? 'Retrying…' : 'Retry'}
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-xs font-medium text-slate-500">No matching records</p>
          </div>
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
              const target =
                activePanel === 'accounts'
                  ? '/account-master'
                  : isBroker
                  ? '/brokers'
                  : '/clients';
              const bal = Number(item.openingBalance || 0);

              return (
                <button
                  key={item.id || idx}
                  type="button"
                  onClick={() => handleOpenFullPage(target, item.code || item.name)}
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
                      <span className="tabular-nums text-[11px] font-medium shrink-0 text-[#475569]">
                        {formatMoney(bal, item.currency?.code || 'INR', { showSymbol: true })}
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
                  onClick={() => handleOpenFullPage('/scripts', item.shortName || item.fullName)}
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
                  onClick={() => handleOpenFullPage('/exchanges', item.code || item.name)}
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
                  onClick={() => handleOpenFullPage('/currencies', item.code || item.name)}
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
                  onClick={() => handleOpenFullPage('/expiry-dates', dateVal ? formatDisplayDate(dateVal, '') : '')}
                  className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-blue-50/60 transition-colors text-left cursor-pointer group"
                >
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200/70 text-indigo-700 flex items-center justify-center shrink-0">
                    <Calendar className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tabular-nums text-[#0F172A] group-hover:text-[#2358D5]">
                        {dateVal ? formatDisplayDate(dateVal) : item.label || '—'}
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
                  onClick={() =>
                    handleOpenFullPage('/brokerage', item.account?.code || item.script?.shortName || '')
                  }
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

            // closing-rates
            return (
              <button
                key={item.id || idx}
                type="button"
                onClick={() =>
                  handleOpenFullPage('/closing-rates', item.script?.shortName || item.securityName || '')
                }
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
                    <span className="tabular-nums text-xs font-semibold text-[#2358D5] shrink-0">
                      {formatRate(item.rate, { currencyCode: item.currency?.code || item.script?.currency?.code })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5">
                    <span className="tabular-nums">{item.rateDate ? formatDisplayDate(item.rateDate) : '—'}</span>
                    <span>{item.exchange?.code || ''}</span>
                  </div>
                </div>
              </button>
            );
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
  );
}
