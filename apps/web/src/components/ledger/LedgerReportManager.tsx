'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { notify as toast } from '@/utils/toastNotify';
import {
  BookOpen,
  Search,
  ArrowUpRight,
  Printer,
  Download,
  RefreshCw,
  X,
  Wallet,
  Scale,
  ArrowDownLeft,
  ArrowUpRight as ArrowOut,
} from 'lucide-react';
import { apiFetch } from '@/utils/apiClient';
import {
  formatDisplayDate,
  formatDisplayDateRange,
  formatMoney,
  formatDrCr,
  getLocalISODate,
  replaceIsoDatesInText,
  EMPTY_PLACEHOLDER,
} from '@/utils/formatters';
import { UniversalDatePicker } from '@/components/ui/UniversalDatePicker';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { FilterBar } from '@/components/ui/FilterBar';
import { KpiCard } from '@/components/ui/KpiCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/EmptyState';
import { cn } from '@/utils/cn';

interface Account {
  id: string;
  code: string;
  name: string;
  group?: {
    name: string;
  };
}

interface LedgerTransaction {
  id?: string;
  date: string;
  particulars: string;
  type: string;
  entryType: string;
  referenceId?: string;
  settlementId?: string | null;
  settlementName?: string | null;
  amount: number;
  credit: number;
  debit: number;
  balance: number;
  runningBalance: number;
}

interface LedgerReportData {
  account: {
    id: string;
    code: string;
    name: string;
    group: string;
    openingBalance: number;
    currencyCode?: string;
  };
  period: {
    fromDate: string | null;
    toDate: string | null;
  };
  openingBalance: number;
  closingBalance: number;
  totalCredit: number;
  totalDebit: number;
  netMovement: number;
  transactions: LedgerTransaction[];
}

type DatePreset = 'ALL' | 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_FY';

export function LedgerReportManager({ accounts }: { accounts: Account[] }) {
  const searchParams = useSearchParams();
  const accountIdParam = searchParams.get('accountId') || '';

  const [selectedAccountId, setSelectedAccountId] = useState<string>(accountIdParam);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [activePreset, setActivePreset] = useState<DatePreset>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [entryTypeFilter, setEntryTypeFilter] = useState<'ALL' | 'SETTLEMENT' | 'VOUCHER'>('ALL');

  const [loading, setLoading] = useState<boolean>(false);
  const [reportData, setReportData] = useState<LedgerReportData | null>(null);

  const accountOptions = useMemo(
    () =>
      accounts.map((acc) => ({
        value: acc.id,
        label: `${acc.code} — ${acc.name}`,
        sublabel: acc.group?.name || 'General',
      })),
    [accounts]
  );

  const fetchReport = useCallback(async (accountId: string, fDate?: string, tDate?: string) => {
    if (!accountId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ accountId });
      if (fDate) params.set('fromDate', fDate);
      if (tDate) params.set('toDate', tDate);

      // Fixed: use apiFetch instead of raw fetch so auth headers/errors stay consistent
      const res = await apiFetch(`/ledger-report?${params.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setReportData(data);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.message || 'Failed to fetch ledger report');
      }
    } catch {
      toast.error('Failed to connect to the server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (accountIdParam) {
      setSelectedAccountId(accountIdParam);
      fetchReport(accountIdParam);
    }
  }, [accountIdParam, fetchReport]);

  const handleAccountChange = (accountId: string) => {
    setSelectedAccountId(accountId);
    if (!accountId) {
      setReportData(null);
      return;
    }
    fetchReport(accountId, fromDate || undefined, toDate || undefined);
  };

  const handleDateChange = (newFromDate: string, newToDate: string) => {
    setFromDate(newFromDate);
    setToDate(newToDate);
    if (selectedAccountId) {
      fetchReport(selectedAccountId, newFromDate || undefined, newToDate || undefined);
    }
  };

  const handlePreset = (preset: DatePreset) => {
    setActivePreset(preset);
    const today = new Date();
    let f = '';
    let t = '';

    if (preset === 'THIS_MONTH') {
      f = getLocalISODate(new Date(today.getFullYear(), today.getMonth(), 1));
      t = getLocalISODate(today);
    } else if (preset === 'LAST_MONTH') {
      f = getLocalISODate(new Date(today.getFullYear(), today.getMonth() - 1, 1));
      t = getLocalISODate(new Date(today.getFullYear(), today.getMonth(), 0));
    } else if (preset === 'THIS_FY') {
      const curYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      f = `${curYear}-04-01`;
      t = `${curYear + 1}-03-31`;
    }

    handleDateChange(f, t);
  };

  const filteredTransactions = useMemo(() => {
    if (!reportData) return [];
    const q = searchQuery.toLowerCase();
    return reportData.transactions.filter((tx) => {
      const matchesSearch =
        !q ||
        tx.particulars.toLowerCase().includes(q) ||
        tx.type.toLowerCase().includes(q) ||
        (tx.referenceId && tx.referenceId.toLowerCase().includes(q)) ||
        Math.abs(tx.amount).toString().includes(q);

      const matchesType =
        entryTypeFilter === 'ALL' ||
        (entryTypeFilter === 'SETTLEMENT' &&
          (tx.entryType === 'SETTLEMENT' || tx.type === 'TRADE')) ||
        (entryTypeFilter === 'VOUCHER' &&
          (tx.entryType === 'VOUCHER' || (tx.type !== 'TRADE' && tx.entryType !== 'SETTLEMENT')));

      return matchesSearch && matchesType;
    });
  }, [reportData, searchQuery, entryTypeFilter]);

  const totals = useMemo(() => {
    let debits = 0;
    let credits = 0;
    for (const tx of filteredTransactions) {
      if (tx.amount < 0) debits += Math.abs(tx.amount);
      else credits += tx.amount;
    }
    return { debits, credits };
  }, [filteredTransactions]);

  const currencyCode = reportData?.account?.currencyCode || 'USD';

  const handleExportCSV = () => {
    if (!reportData) return;
    const rows = [
      ['Date', 'Particulars', 'Entry Type', 'Debit (Dr)', 'Credit (Cr)', 'Running Balance'],
      [
        reportData.period.fromDate ? formatDisplayDate(reportData.period.fromDate) : 'Initial',
        'Opening Balance Brought Forward',
        'OPENING',
        '',
        '',
        reportData.openingBalance.toFixed(2),
      ],
      ...filteredTransactions.map((tx) => [
        formatDisplayDate(tx.date),
        `"${replaceIsoDatesInText(tx.particulars).replace(/"/g, '""')}"`,
        tx.entryType || tx.type,
        tx.amount < 0 ? Math.abs(tx.amount).toFixed(2) : '',
        tx.amount > 0 ? tx.amount.toFixed(2) : '',
        (tx.balance ?? tx.runningBalance).toFixed(2),
      ]),
      [
        'Total',
        'Period Totals',
        '',
        totals.debits.toFixed(2),
        totals.credits.toFixed(2),
        reportData.closingBalance.toFixed(2),
      ],
    ];

    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Ledger_${reportData.account.code}_${getLocalISODate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Ledger statement exported as CSV');
  };

  // Strictly neutral Dr/Cr suffix; color only signed negative values (#B42318)
  const renderBalance = (amount: number, showSymbol = false) => {
    const formatted = formatDrCr(amount, {
      currencyCode,
      showSymbol,
      decimals: 2,
      negativeMeansDr: true,
    });
    if (formatted.isZero) {
      return <span className="tabular-nums text-[#64748B]">{formatted.amount}</span>;
    }
    return (
      <span className="inline-flex items-baseline gap-1 tabular-nums">
        <span className={cn('font-semibold', amount < 0 ? 'text-[#B42318]' : 'text-[#0F172A]')}>
          {formatted.amount}
        </span>
        {formatted.side && (
          <span className="text-[11px] font-medium text-[#64748B]">{formatted.side}</span>
        )}
      </span>
    );
  };

  const hasFilters = Boolean(fromDate || toDate || searchQuery || entryTypeFilter !== 'ALL');

  return (
    <div className="space-y-4 w-full max-w-[1600px] mx-auto print:p-0 print:space-y-3">
      {/* Top account selector bar (no duplicate H1 — AppHeader shows "Ledger Report") */}
      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden">
        <div className="flex-1 max-w-xl">
          <UniversalDropdown
            prefix="Account"
            options={accountOptions}
            value={selectedAccountId}
            onChange={(val) => handleAccountChange(val)}
            placeholder="Select client, broker, or account master…"
            disabled={loading}
          />
        </div>

        {reportData && (
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => fetchReport(selectedAccountId, fromDate || undefined, toDate || undefined)}
              disabled={loading}
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              <span>Refresh</span>
            </Button>
            <Button type="button" variant="secondary" size="md" onClick={handleExportCSV}>
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </Button>
            <Button type="button" variant="secondary" size="md" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </Button>
          </div>
        )}
      </div>

      {/* Print-only header */}
      {reportData && (
        <div className="hidden print:block border-b border-slate-300 pb-3">
          <h1 className="text-lg font-semibold text-black">
            Ledger Statement — {reportData.account.name} ({reportData.account.code})
          </h1>
          <p className="text-xs text-slate-600 tabular-nums">
            {reportData.period.fromDate
              ? formatDisplayDateRange(reportData.period.fromDate, reportData.period.toDate || new Date())
              : 'Complete account history'}
          </p>
        </div>
      )}

      {/* Initial loading */}
      {loading && !reportData && (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-14 text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-[#2358D5] animate-spin mx-auto" />
          <p className="text-[13px] font-medium text-[#475569]">Loading ledger statement…</p>
        </div>
      )}

      {/* Empty state */}
      {!selectedAccountId && !loading && (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="Select an account to view statement"
          description="Choose any client, broker, or general account above to view opening balances, settlements, and voucher postings."
        />
      )}

      {reportData && selectedAccountId && (
        <div className="space-y-4">
          {/* 4 Equalized KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Opening Balance"
              value={renderBalance(reportData.openingBalance)}
              icon={<Wallet className="w-4 h-4" />}
              subtext={
                reportData.period.fromDate
                  ? `Before ${formatDisplayDate(reportData.period.fromDate)}`
                  : `${reportData.account.name} · ${reportData.account.code}`
              }
            />

            <KpiCard
              label="Total Debits (Dr)"
              value={
                <span className="tabular-nums text-[#B42318]">
                  {formatMoney(totals.debits, currencyCode, { showSymbol: false })}
                </span>
              }
              icon={<ArrowDownLeft className="w-4 h-4 text-[#B42318]" />}
              subtext={`${filteredTransactions.filter((t) => t.amount < 0).length} debit entries`}
            />

            <KpiCard
              label="Total Credits (Cr)"
              value={
                <span className="tabular-nums text-[#0F172A]">
                  {formatMoney(totals.credits, currencyCode, { showSymbol: false })}
                </span>
              }
              icon={<ArrowOut className="w-4 h-4" />}
              subtext={`${filteredTransactions.filter((t) => t.amount > 0).length} credit entries`}
            />

            <KpiCard
              label="Closing Balance"
              value={renderBalance(reportData.closingBalance)}
              icon={<Scale className="w-4 h-4" />}
              subtext={
                reportData.period.toDate
                  ? `As of ${formatDisplayDate(reportData.period.toDate)}`
                  : reportData.account.group
              }
            />
          </div>

          {/* Flat FilterBar (no titled card box, SegmentedControl presets) */}
          <FilterBar className="print:hidden">
            <SegmentedControl
              aria-label="Date range preset"
              value={activePreset}
              onChange={(val) => handlePreset(val)}
              options={[
                { value: 'ALL', label: 'All Time' },
                { value: 'THIS_MONTH', label: 'This Month' },
                { value: 'LAST_MONTH', label: 'Last Month' },
                { value: 'THIS_FY', label: 'Financial Year' },
              ]}
            />

            <div className="w-[155px]">
              <UniversalDatePicker
                value={fromDate}
                onChange={(d) => {
                  setActivePreset('ALL');
                  handleDateChange(d, toDate);
                }}
                placeholder="From date"
              />
            </div>

            <div className="w-[155px]">
              <UniversalDatePicker
                value={toDate}
                onChange={(d) => {
                  setActivePreset('ALL');
                  handleDateChange(fromDate, d);
                }}
                placeholder="To date"
              />
            </div>

            <div className="w-44">
              <UniversalDropdown
                prefix="Type"
                options={[
                  { value: 'ALL', label: 'All Entries' },
                  { value: 'SETTLEMENT', label: 'Settlements' },
                  { value: 'VOUCHER', label: 'Vouchers' },
                ]}
                value={entryTypeFilter}
                onChange={(val) => setEntryTypeFilter(val as any)}
                placeholder="All Entries"
              />
            </div>

            <div className="flex-1 min-w-[200px] max-w-xs ml-auto">
              <Input
                data-table-filter-input="true"
                inputSize="md"
                prefix={<Search className="w-3.5 h-3.5 text-[#64748B]" />}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter rows…"
                suffix={
                  searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : undefined
                }
              />
            </div>

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => {
                  setSearchQuery('');
                  setEntryTypeFilter('ALL');
                  handlePreset('ALL');
                }}
                className="text-[#475569]"
              >
                Clear
              </Button>
            )}
          </FilterBar>

          {/* Transactions Passbook Table */}
          <div
            className={cn(
              'bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden',
              loading && 'opacity-60 transition-opacity'
            )}
          >
            <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#0F172A]">{reportData.account.name}</span>
                <span className="font-mono text-[#64748B]">{reportData.account.code}</span>
                <span className="text-[#CBD5E1]">·</span>
                <span className="text-[#64748B] tabular-nums">
                  {filteredTransactions.length} entr{filteredTransactions.length === 1 ? 'y' : 'ies'}
                </span>
                {reportData.period.fromDate && (
                  <>
                    <span className="text-[#CBD5E1]">·</span>
                    <span className="text-[#64748B] tabular-nums">
                      {formatDisplayDateRange(
                        reportData.period.fromDate,
                        reportData.period.toDate || new Date()
                      )}
                    </span>
                  </>
                )}
              </div>
              <div className="text-[#475569]">
                Closing: <strong className="text-[#0F172A]">{renderBalance(reportData.closingBalance)}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[#475569] font-semibold border-b border-[#CBD5E1] text-[11px] uppercase tracking-[0.04em] whitespace-nowrap">
                    <th className="py-2.5 px-4 text-left w-[124px]">Date</th>
                    <th className="py-2.5 px-3 text-left">Particulars</th>
                    <th className="py-2.5 px-3 text-center w-[116px]">Type</th>
                    <th className="py-2.5 px-3 text-right w-[140px]">Debit (Dr)</th>
                    <th className="py-2.5 px-3 text-right w-[140px]">Credit (Cr)</th>
                    <th className="py-2.5 px-4 text-right w-[168px]">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {/* Opening balance row — clean neutral styling (no italic) */}
                  <tr className="bg-[#F8FAFC] text-[#475569]">
                    <td className="py-2 px-4 tabular-nums text-[12px]">
                      {reportData.period.fromDate
                        ? formatDisplayDate(reportData.period.fromDate)
                        : EMPTY_PLACEHOLDER}
                    </td>
                    <td className="py-2 px-3 font-medium text-[#0F172A]" colSpan={2}>
                      Opening Balance Brought Forward
                    </td>
                    <td className="py-2 px-3 text-right text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</td>
                    <td className="py-2 px-3 text-right text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</td>
                    <td className="py-2 px-4 text-right">{renderBalance(reportData.openingBalance)}</td>
                  </tr>

                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[#64748B] text-[13px]">
                        No transactions recorded matching the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx, idx) => {
                      const isDr = tx.amount < 0;
                      const isCr = tx.amount > 0;
                      const cleanParticulars = replaceIsoDatesInText(tx.particulars);
                      const isSettlement =
                        tx.entryType === 'SETTLEMENT' || tx.type === 'TRADE';
                      const settlementHref = `/settlement?settlementId=${
                        tx.settlementId || tx.referenceId
                      }&search=${encodeURIComponent(reportData.account.code)}`;

                      return (
                        <tr key={tx.id || idx} className="hover:bg-[#F1F5F9]/60 transition-colors">
                          <td className="py-2 px-4 tabular-nums text-[#475569] whitespace-nowrap">
                            {formatDisplayDate(tx.date)}
                          </td>
                          <td className="py-2 px-3 text-[#0F172A] max-w-[440px]">
                            {/* Deduplicated: Link directly via text instead of repeating SETTLEMENT badge + chip */}
                            {isSettlement && (tx.settlementId || tx.referenceId) ? (
                              <Link
                                href={settlementHref}
                                className="inline-flex items-center gap-1 hover:text-[#2358D5] hover:underline font-medium transition-colors max-w-full"
                                title={cleanParticulars}
                              >
                                <span className="truncate">{cleanParticulars}</span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-[#64748B] shrink-0 print:hidden" />
                              </Link>
                            ) : tx.entryType === 'VOUCHER' && tx.referenceId ? (
                              <Link
                                href={`/vouchers?search=${encodeURIComponent(tx.referenceId)}`}
                                className="inline-flex items-center gap-1 hover:text-[#2358D5] hover:underline font-medium transition-colors max-w-full"
                                title={cleanParticulars}
                              >
                                <span className="truncate">{cleanParticulars}</span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-[#64748B] shrink-0 print:hidden" />
                              </Link>
                            ) : (
                              <span className="block truncate" title={cleanParticulars}>
                                {cleanParticulars}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <Badge variant={isSettlement ? 'flag' : 'category'}>
                              {tx.entryType || tx.type}
                            </Badge>
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-medium text-[#B42318]">
                            {isDr
                              ? formatMoney(Math.abs(tx.amount), currencyCode, { showSymbol: false })
                              : EMPTY_PLACEHOLDER}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-medium text-[#0F172A]">
                            {isCr
                              ? formatMoney(tx.amount, currencyCode, { showSymbol: false })
                              : EMPTY_PLACEHOLDER}
                          </td>
                          <td className="py-2 px-4 text-right">
                            {renderBalance(tx.balance ?? tx.runningBalance)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t border-[#CBD5E1] font-semibold text-[#0F172A]">
                    <td className="py-2.5 px-4 text-right text-[12px] uppercase tracking-[0.04em] text-[#475569]" colSpan={3}>
                      Period Totals
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#B42318]">
                      {formatMoney(totals.debits, currencyCode, { showSymbol: false })}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#0F172A]">
                      {formatMoney(totals.credits, currencyCode, { showSymbol: false })}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {renderBalance(reportData.closingBalance)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
