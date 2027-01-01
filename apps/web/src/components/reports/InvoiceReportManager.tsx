'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { notify as toast } from '@/utils/toastNotify';
import { 
  FileText, Search, User, Briefcase, ExternalLink, 
  RotateCcw, ArrowUpDown, ChevronDown, ChevronRight, CheckCircle2,
  Calendar, Download, Asterisk
} from 'lucide-react';
import { MarketLotFallbackAlert } from './MarketLotFallbackAlert';
import { ReportAccordionSkeleton } from '@/components/ui/Skeleton';
import { useTopBar } from '@/context/TopBarContext';
import { UniversalDropdown, type DropdownOption } from '@/components/ui/UniversalDropdown';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { apiFetch } from '@/utils/apiClient';
import { formatDateToDDMMYY, formatDateToDDMMMYYYY } from '@/utils/dateUtils';
import { formatCurrencySymbol } from '@/utils/currency';
import { cn } from '@/utils/cn';
import { downloadReportPdf, type PdfExportGroup, type PdfExportKpi } from '@/lib/pdf/reportPdfGenerator';
import { downloadReportExcel } from '@/lib/excel/reportExcelGenerator';
import type { 
  InvoiceReportResponse, 
  InvoiceEntityGroup, 
  InvoiceScriptGroup, 
  InvoiceTradeLeg 
} from './types';

export function InvoiceReportManager() {
  // Filters & State (with smart pre-selected defaults)
  const [entityType, setEntityType] = useState<'CLIENT' | 'BROKER'>('CLIENT');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('ALL');
  const [selectedSettlementId, setSelectedSettlementId] = useState<string>('LATEST');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Data states
  const [invoiceData, setInvoiceData] = useState<InvoiceReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Accordion open state per entityId+settlementId & per script group (both collapsed by default)
  const [openInvoices, setOpenInvoices] = useState<Record<string, boolean>>({});
  const [openScripts, setOpenScripts] = useState<Record<string, boolean>>({});

  const { setTopBar, resetTopBar } = useTopBar();
  useEffect(() => {
    setTopBar({ title: 'Invoice Report' });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  const getInvoiceKey = (inv: InvoiceEntityGroup) =>
    `${inv.entityId}::${inv.settlementId || 'LATEST'}`;

  const toggleInvoice = (invoiceKey: string) => {
    setOpenInvoices((prev) => ({ ...prev, [invoiceKey]: !prev[invoiceKey] }));
  };

  const toggleScript = (key: string) => {
    setOpenScripts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAllInvoices = () => {
    const nextInv: Record<string, boolean> = {};
    for (const inv of filteredInvoices) {
      nextInv[getInvoiceKey(inv)] = true;
    }
    setOpenInvoices(nextInv);
  };

  const collapseAllInvoices = () => {
    setOpenInvoices({});
    setOpenScripts({});
  };

  // Options
  const [settlementOptions, setSettlementOptions] = useState<DropdownOption[]>([]);
  const [entityOptions, setEntityOptions] = useState<DropdownOption[]>([
    { value: 'ALL', label: 'All Clients' },
  ]);

  // Load settlements list
  useEffect(() => {
    async function loadSettlements() {
      try {
        const res = await apiFetch('/settlement/settlements');
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list) && list.length > 0) {
            const opts: DropdownOption[] = [
              { value: 'ALL', label: 'All Settlements' },
              {
                value: 'LATEST',
                label: `Latest (${list[0].name} — ${formatDateToDDMMMYYYY(list[0].fromDate)} – ${formatDateToDDMMMYYYY(list[0].toDate)})`,
              },
              ...list.map((s: any) => ({
                value: s.id,
                label: `${s.name} (${formatDateToDDMMMYYYY(s.fromDate)} – ${formatDateToDDMMMYYYY(s.toDate)})`,
              })),
            ];
            setSettlementOptions(opts);
          } else {
            setSettlementOptions([
              { value: 'LATEST', label: 'Live / Unsettled Trades' },
            ]);
          }
        }
      } catch (err) {
        console.warn('Failed to load settlements:', err);
      }
    }
    loadSettlements();
  }, []);

  // Load counterparty accounts (Clients = Sundry Debtors / Brokers = Sundry Creditors)
  useEffect(() => {
    async function loadAccounts() {
      try {
        const res = await apiFetch('/account-masters/options');
        if (res.ok) {
          const payload = await res.json();
          const accs = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
          if (Array.isArray(accs)) {
            const isBrokerAccount = (a: any) => {
              const g = (a.group?.name || '').toUpperCase();
              return g.includes('CREDITOR') || g.includes('BROKER');
            };
            const isClientAccount = (a: any) => {
              const g = (a.group?.name || '').toUpperCase();
              return g.includes('DEBTOR') || g.includes('CLIENT');
            };
            if (entityType === 'CLIENT') {
              const clients: DropdownOption[] = [
                { value: 'ALL', label: 'All Clients' },
                ...accs
                  .filter(isClientAccount)
                  .map((a: any) => ({
                    value: a.id,
                    label: `${a.code} - ${a.name}`,
                  })),
              ];
              setEntityOptions(clients);
            } else {
              const brokers: DropdownOption[] = [
                { value: 'ALL', label: 'All Brokers' },
                ...accs
                  .filter(isBrokerAccount)
                  .map((a: any) => ({
                    value: a.id,
                    label: `${a.code} - ${a.name}`,
                  })),
              ];
              setEntityOptions(brokers);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to load counterparty accounts:', err);
      }
    }
    loadAccounts();
  }, [entityType]);

  // Fetch invoice report data with pre-thought defaults
  const fetchInvoiceReport = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('entityType', entityType);
      if (selectedEntityId && selectedEntityId !== 'ALL') {
        params.set('entityId', selectedEntityId);
      }
      if (selectedSettlementId && selectedSettlementId !== 'LATEST') {
        params.set('settlementId', selectedSettlementId);
      }

      const res = await apiFetch(`/reports/invoice?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Server returned status ${res.status}`);
      }
      const data: InvoiceReportResponse = await res.json();
      setInvoiceData(data);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to load invoice report', {
        description: err.message || 'Error communicating with server.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [entityType, selectedEntityId, selectedSettlementId]);

  // Zero-click automatic initial loading
  useEffect(() => {
    fetchInvoiceReport();
  }, [fetchInvoiceReport]);

  // Handle "Preview Report" in standalone viewer
  const handlePreviewReport = useCallback(() => {
    const params = new URLSearchParams();
    params.set('type', 'invoice');
    params.set('entityType', entityType);
    if (selectedEntityId && selectedEntityId !== 'ALL') {
      params.set('entityId', selectedEntityId);
    }
    if (selectedSettlementId && selectedSettlementId !== 'LATEST') {
      params.set('settlementId', selectedSettlementId);
    }
    window.open(`/report-viewer?${params.toString()}`, '_blank');
  }, [entityType, selectedEntityId, selectedSettlementId]);

  // Handle direct PDF export
  const handleExportPdf = useCallback(() => {
    if (!invoiceData?.invoices || invoiceData.invoices.length === 0) {
      toast.error('No invoice data available to export');
      return;
    }

    const headers = [
      'Script / Instrument',
      'Buy Qty',
      'Buy Avg Rate',
      'Buy Amount',
      'Sell Qty',
      'Sell Avg Rate',
      'Sell Amount',
      'Net Qty',
      'Net Bill Amount',
    ];
    const groups: PdfExportGroup[] = invoiceData.invoices.map((inv) => ({
      groupTitle: `${entityType}: ${inv.entityCode} - ${inv.entityName} | Cycle: ${inv.settlementName || invoiceData.settlementName || 'Latest'}`,
      rows: inv.scripts.map((s) => [
        s.securityName,
        s.totalBuyQty,
        s.buyAvgRate.toFixed(4),
        s.totalBuyAmount.toFixed(2),
        s.totalSellQty,
        s.sellAvgRate.toFixed(4),
        s.totalSellAmount.toFixed(2),
        s.netQty,
        s.netAmount.toFixed(2),
      ]),
      subtotalRow: [
        `Total (${inv.entityName})`,
        inv.totalBuyQty,
        inv.buyAvgRate.toFixed(4),
        inv.totalBuyAmount.toFixed(2),
        inv.totalSellQty,
        inv.sellAvgRate.toFixed(4),
        inv.totalSellAmount.toFixed(2),
        inv.netQty,
        inv.netPayableOrReceivable.toFixed(2),
      ],
    }));

    const grandTotalRow = [
      'GRAND TOTAL',
      invoiceData.invoices.reduce((acc, inv) => acc + inv.totalBuyQty, 0),
      '—',
      invoiceData.invoices.reduce((acc, inv) => acc + inv.totalBuyAmount, 0).toFixed(2),
      invoiceData.invoices.reduce((acc, inv) => acc + inv.totalSellQty, 0),
      '—',
      invoiceData.invoices.reduce((acc, inv) => acc + inv.totalSellAmount, 0).toFixed(2),
      invoiceData.invoices.reduce((acc, inv) => acc + inv.netQty, 0),
      invoiceData.invoices.reduce((acc, inv) => acc + inv.netPayableOrReceivable, 0).toFixed(2),
    ];

    const kpis: PdfExportKpi[] = [
      { label: 'Total Entities', value: String(invoiceData.invoices.length) },
      { label: 'Settlement Cycle', value: invoiceData.settlementName || 'Latest' },
      {
        label: 'Total Net Settlement',
        value: invoiceData.invoices.reduce((acc, inv) => acc + inv.netPayableOrReceivable, 0).toLocaleString('en-US', { minimumFractionDigits: 2 }),
      },
    ];

    downloadReportPdf({
      reportTitle: 'Client & Broker Invoice Statement',
      reportSubtitle: `Settlement contract billing statement for ${entityType.toLowerCase()}s`,
      periodLabel: 'Settlement',
      asOfDate: invoiceData.settlementName || 'Latest',
      headers,
      groups,
      grandTotalRow,
      kpis,
      columnAlignments: ['left', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'right'],
    });
    toast.success('Invoice report downloaded as PDF');
  }, [invoiceData, entityType]);

  // Handle direct Excel export
  const handleExportCsv = useCallback(() => {
    if (!invoiceData?.invoices || invoiceData.invoices.length === 0) {
      toast.error('No invoice data available to export');
      return;
    }

    const headers = [
      'Script / Instrument',
      'Buy Qty',
      'Buy Avg Rate',
      'Buy Amount',
      'Sell Qty',
      'Sell Avg Rate',
      'Sell Amount',
      'Net Qty',
      'Net Bill Amount',
    ];
    const groups: PdfExportGroup[] = invoiceData.invoices.map((inv) => ({
      groupTitle: `${entityType}: ${inv.entityCode} - ${inv.entityName} | Cycle: ${inv.settlementName || invoiceData.settlementName || 'Latest'}`,
      rows: inv.scripts.map((s) => [
        s.securityName,
        s.totalBuyQty,
        s.buyAvgRate.toFixed(4),
        s.totalBuyAmount.toFixed(2),
        s.totalSellQty,
        s.sellAvgRate.toFixed(4),
        s.totalSellAmount.toFixed(2),
        s.netQty,
        s.netAmount.toFixed(2),
      ]),
      subtotalRow: [
        `Total (${inv.entityName})`,
        inv.totalBuyQty,
        inv.buyAvgRate.toFixed(4),
        inv.totalBuyAmount.toFixed(2),
        inv.totalSellQty,
        inv.sellAvgRate.toFixed(4),
        inv.totalSellAmount.toFixed(2),
        inv.netQty,
        inv.netPayableOrReceivable.toFixed(2),
      ],
    }));

    downloadReportExcel({
      reportTitle: 'Invoice Statement',
      reportSubtitle: `Bilateral billing statement for ${entityType.toLowerCase()}s`,
      periodLabel: 'Settlement',
      asOfDate: invoiceData.settlementName || 'Latest',
      headers,
      groups,
    });
    toast.success('Invoice report downloaded as Excel');
  }, [invoiceData, entityType]);

  // Filter invoices by search term
  const filteredInvoices = useMemo(() => {
    if (!invoiceData?.invoices) return [];
    if (!searchTerm.trim()) return invoiceData.invoices;

    const q = searchTerm.toLowerCase().trim();
    return invoiceData.invoices
      .map((inv) => {
        const matchesEntity =
          inv.entityCode.toLowerCase().includes(q) ||
          inv.entityName.toLowerCase().includes(q);

        const matchingScripts = inv.scripts.filter(
          (s) =>
            s.securityName.toLowerCase().includes(q) ||
            s.exchangeCode.toLowerCase().includes(q) ||
            s.trades.some((t) => t.scripName.toLowerCase().includes(q))
        );

        if (matchesEntity) return inv;
        if (matchingScripts.length > 0) {
          return {
            ...inv,
            scripts: matchingScripts,
          };
        }
        return null;
      })
      .filter(Boolean) as InvoiceEntityGroup[];
  }, [invoiceData, searchTerm]);

  // Formatting helpers
  const formatNum = (val: number | null | undefined, decimals = 2) => {
    if (val === null || val === undefined) return '—';
    return Number(val).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 p-3 overflow-hidden">
      <div className="shrink-0">
        <MarketLotFallbackAlert scripts={invoiceData?.lotFallbackScripts} />
      </div>

      {/* ── Control & Filter Toolbar (Pinned above scroll container) ─────── */}
      <div className="shrink-0 relative z-30 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/90 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Entity Type Toggle & Entity/Settlement Dropdowns */}
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 shadow-2xs shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEntityType('CLIENT');
                  setSelectedEntityId('ALL');
                }}
                className={cn(
                  'px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer flex items-center gap-1.5',
                  entityType === 'CLIENT'
                    ? 'bg-white text-[#2652C8] shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900'
                )}
              >
                <User className="w-3.5 h-3.5" />
                <span>Client</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntityType('BROKER');
                  setSelectedEntityId('ALL');
                }}
                className={cn(
                  'px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer flex items-center gap-1.5',
                  entityType === 'BROKER'
                    ? 'bg-white text-[#2652C8] shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900'
                )}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Broker</span>
              </button>
            </div>

            {/* Entity Selection Dropdown */}
            <div className="w-48 shrink-0">
              <UniversalDropdown
                value={selectedEntityId}
                options={entityOptions}
                onChange={(val) => setSelectedEntityId(val)}
                placeholder={entityType === 'CLIENT' ? 'Select Client' : 'Select Broker'}
              />
            </div>

            {/* Settlement Cycle Selector */}
            <div className="w-56 shrink-0">
              <UniversalDropdown
                value={selectedSettlementId}
                options={settlementOptions}
                onChange={(val) => setSelectedSettlementId(val)}
                placeholder="Settlement Cycle"
              />
            </div>
          </div>

          {/* Right: Search Input + Expand/Collapse All + Compact Actions */}
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <div className="relative w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search scrip, code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-8 text-xs pl-8 pr-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-[#2652C8] focus:bg-white transition-all font-medium text-slate-900 placeholder:text-slate-400"
              />
            </div>
            {filteredInvoices.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={expandAllInvoices}
                  className="h-8 px-2 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-[#2652C8] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Expand
                </button>
                <button
                  type="button"
                  onClick={collapseAllInvoices}
                  className="h-8 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Collapse
                </button>
              </>
            )}
            <UniversalTooltip content="Refresh invoice report">
              <button
                type="button"
                onClick={fetchInvoiceReport}
                disabled={isLoading}
                className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
                aria-label="Refresh invoice report"
              >
                <RotateCcw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
              </button>
            </UniversalTooltip>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={handlePreviewReport}
              className="h-8 px-2.5 rounded-lg bg-[#2652C8] hover:bg-[#1F42A3] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Main Invoices View (Independent Scroll Container) ──────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
      {isLoading ? (
        <ReportAccordionSkeleton groups={10} />
      ) : filteredInvoices.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2652C8] mx-auto shadow-2xs">
            <FileText className="w-6 h-6" />
          </div>
          <div className="text-base font-bold text-slate-900">No Settled Trades Found</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            No closed or settled trades matched the selected filters for this settlement period. Invoices exclusively reflect fully settled positions. Select another settlement cycle above or execute pending settlements to generate bilateral futures bills.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredInvoices.map((invoice) => {
            const invoiceKey = getInvoiceKey(invoice);
            const isExpanded = Boolean(openInvoices[invoiceKey]);
            return (
              <div
                key={invoiceKey}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden transition-all"
              >
                {/* Accordion Invoice Header (Summary visible even when collapsed) */}
                <button
                  type="button"
                  onClick={() => toggleInvoice(invoiceKey)}
                  className="w-full px-5 py-3.5 bg-slate-50/80 hover:bg-blue-50/40 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-[#2652C8] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#2652C8] font-bold text-xs font-mono whitespace-nowrap shrink-0">
                      {invoice.entityCode}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 truncate">{invoice.entityName}</h3>
                    {selectedSettlementId === 'ALL' && invoice.settlementName && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold whitespace-nowrap shrink-0">
                        {invoice.settlementName}
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-slate-500 shrink-0">
                      ({invoice.scripts.length} scrip{invoice.scripts.length === 1 ? '' : 's'})
                    </span>
                  </div>

                  <div className="flex items-center gap-4 flex-wrap shrink-0">
                    <div className="text-xs font-mono text-slate-600">
                      <span className="text-emerald-700 font-semibold">Buy: {formatNum(invoice.totalBuyQty, 0)}</span>
                      <span className="text-slate-400 ml-1">(@{formatNum(invoice.buyAvgRate, 2)})</span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="text-rose-700 font-semibold">Sell: {formatNum(invoice.totalSellQty, 0)}</span>
                      <span className="text-slate-400 ml-1">(@{formatNum(invoice.sellAvgRate, 2)})</span>
                    </div>

                    <div className={cn(
                      'text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg border shrink-0',
                      invoice.balanceType === 'Dr'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    )}>
                      {formatNum(invoice.netPayableOrReceivable, 2)} {invoice.balanceType}
                    </div>

                    <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-mono font-semibold text-slate-600 bg-white px-2.5 py-1 rounded-full border border-slate-200/80 shrink-0">
                      <Calendar className="w-3 h-3 text-[#2652C8]" />
                      <span>{invoice.settlementFromDate} – {invoice.settlementToDate}</span>
                    </div>
                  </div>
                </button>

                {isExpanded && (
                  <>
                    {/* Data Table: Script-by-Script Breakdown with Buy Qty/Rate/Amt + Sell Qty/Rate/Amt + Net */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 z-10 bg-slate-50">
                          <tr className="border-b border-slate-200 text-slate-700 font-bold uppercase text-[10.5px] tracking-wider select-none whitespace-nowrap">
                            <th className="py-2.5 px-3 text-left">Exch</th>
                            <th className="py-2.5 px-3 text-left">Exp. Date</th>
                            <th className="py-2.5 px-3 text-left">Scrip</th>
                            <th className="py-2.5 px-3 text-center w-12">Flag</th>
                            <th className="py-2.5 px-3 text-left">Date</th>
                            <th className="py-2.5 px-3 text-right font-mono text-emerald-700">Buy Qty</th>
                            <th className="py-2.5 px-3 text-right font-mono text-emerald-700">Buy Rate</th>
                            <th className="py-2.5 px-3 text-right font-mono text-emerald-700">Buy Amt</th>
                            <th className="py-2.5 px-3 text-right font-mono text-rose-700">Sell Qty</th>
                            <th className="py-2.5 px-3 text-right font-mono text-rose-700">Sell Rate</th>
                            <th className="py-2.5 px-3 text-right font-mono text-rose-700">Sell Amt</th>
                            <th className="py-2.5 px-3 text-right font-mono">Net Qty / Amt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {invoice.scripts.map((scriptGroup) => {
                            const scriptKey = `${invoiceKey}::${scriptGroup.securityName}`;
                            const isScriptOpen = Boolean(openScripts[scriptKey]);
                            const firstTrade = scriptGroup.trades[0];

                            return (
                              <React.Fragment key={scriptGroup.securityName}>
                                {/* Script Summary / Total Row (Collapsed by default; click to expand trades) */}
                                <tr
                                  onClick={() => toggleScript(scriptKey)}
                                  className="bg-slate-50/90 hover:bg-blue-50/50 font-bold border-t border-b border-slate-200 text-slate-900 whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  <td className="py-2.5 px-3 font-mono text-slate-600">
                                    <div className="inline-flex items-center gap-1.5">
                                      {isScriptOpen ? (
                                        <ChevronDown className="w-3.5 h-3.5 text-[#2652C8] shrink-0" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      )}
                                      <span>{scriptGroup.exchangeCode}</span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-600">
                                    {firstTrade?.expiryFormatted || '—'}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="inline-flex items-center gap-2">
                                      <span className="font-mono font-bold text-slate-900">
                                        {firstTrade?.scripName || scriptGroup.securityName}
                                      </span>
                                      <span className={cn(
                                        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border',
                                        scriptGroup.isNetZero
                                          ? 'bg-emerald-100/70 text-emerald-800 border-emerald-300/80'
                                          : 'bg-amber-50 text-amber-800 border-amber-200'
                                      )}>
                                        {scriptGroup.isNetZero && <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />}
                                        {scriptGroup.isNetZero ? 'Net = 0' : `Net: ${formatNum(scriptGroup.netQty, 0)}`}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-center align-middle">
                                    <div className="inline-flex items-center justify-center text-slate-400">
                                      <Asterisk className="w-2.5 h-2.5 stroke-[2.5]" />
                                      <Asterisk className="w-2.5 h-2.5 stroke-[2.5] -mx-0.5" />
                                      <Asterisk className="w-2.5 h-2.5 stroke-[2.5]" />
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-[10px] font-sans font-semibold text-slate-500">
                                    {scriptGroup.trades.length} trade{scriptGroup.trades.length === 1 ? '' : 's'} · Avg
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-800">
                                    {formatNum(scriptGroup.totalBuyQty, 0)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700">
                                    {scriptGroup.totalBuyQty > 0 ? formatNum(scriptGroup.buyAvgRate, 4) : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-800">
                                    {formatNum(scriptGroup.totalBuyAmount, 2)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-800">
                                    {formatNum(scriptGroup.totalSellQty, 0)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-700">
                                    {scriptGroup.totalSellQty > 0 ? formatNum(scriptGroup.sellAvgRate, 4) : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-800">
                                    {formatNum(scriptGroup.totalSellAmount, 2)}
                                  </td>
                                  <td className={cn(
                                    'py-2.5 px-3 text-right font-mono font-extrabold text-sm border-b-2',
                                    scriptGroup.netAmount < 0
                                      ? 'text-rose-700 border-rose-300'
                                      : 'text-emerald-700 border-emerald-300'
                                  )}>
                                    {formatNum(scriptGroup.netAmount, 2)}
                                  </td>
                                </tr>

                                {/* Trade Legs (only visible when this script row is clicked/expanded) */}
                                {isScriptOpen && scriptGroup.trades.map((trade, idx) => (
                                  <tr key={trade.id || idx} className="bg-white hover:bg-slate-50/70 transition-colors whitespace-nowrap">
                                    <td className="py-2 pl-8 pr-3 font-mono font-medium text-slate-500">
                                      {trade.exchangeCode}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-slate-500">
                                      {trade.expiryFormatted}
                                    </td>
                                    <td className="py-2 px-3 font-semibold text-slate-700 font-mono">
                                      {trade.scripName}
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      {trade.tradeTypeFlag === 'B' ? (
                                        <span className="inline-block px-2 py-0.5 bg-blue-100 text-blue-700 font-mono font-bold text-[10px] rounded-full border border-blue-200" title="Back Forwarded Trade">
                                          BF
                                        </span>
                                      ) : trade.tradeTypeFlag === 'C' ? (
                                        <span className="inline-block px-2 py-0.5 bg-amber-100 text-amber-700 font-mono font-bold text-[10px] rounded-full border border-amber-200" title="Carry Forwarded Trade">
                                          CF
                                        </span>
                                      ) : (
                                        <span className="text-slate-300 font-mono">-</span>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-slate-500">
                                      {trade.tradeDateFormatted}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono font-medium text-emerald-700">
                                      {trade.buyQty !== null ? formatNum(trade.buyQty, 0) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-slate-600">
                                      {trade.buyRate !== null ? formatNum(trade.buyRate, 4) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-emerald-700">
                                      {trade.buyAmount !== null ? formatNum(trade.buyAmount, 2) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono font-medium text-rose-700">
                                      {trade.sellQty !== null ? formatNum(trade.sellQty, 0) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-slate-600">
                                      {trade.sellRate !== null ? formatNum(trade.sellRate, 4) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-rose-700">
                                      {trade.sellAmount !== null ? formatNum(trade.sellAmount, 2) : '—'}
                                    </td>
                                    <td className={cn(
                                      'py-2 px-3 text-right font-mono font-semibold',
                                      trade.amount < 0 ? 'text-rose-600' : 'text-emerald-700'
                                    )}>
                                      {formatNum(trade.amount, 2)}
                                    </td>
                                  </tr>
                                ))}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Invoice Footer / Summary Card */}
                    <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="text-xs text-slate-500 font-medium">
                        Total {invoice.scripts.length} script position(s) · Net Qty: <span className="font-mono font-bold text-slate-800">{formatNum(invoice.netQty, 0)}</span>
                      </div>

                      <div className="flex items-center gap-6 flex-wrap">
                        <div className="text-right">
                          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Buy / Sell Totals &amp; Avg</div>
                          <div className="text-xs font-mono font-bold text-slate-900 mt-0.5">
                            Buy: {formatNum(invoice.totalBuyQty, 0)} (@{formatNum(invoice.buyAvgRate, 2)}) · {formatNum(invoice.totalBuyAmount, 2)}
                            <span className="mx-2 text-slate-300">|</span>
                            Sell: {formatNum(invoice.totalSellQty, 0)} (@{formatNum(invoice.sellAvgRate, 2)}) · {formatNum(invoice.totalSellAmount, 2)}
                          </div>
                        </div>

                        <div className="text-right pl-6 border-l border-slate-200">
                          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            {invoice.balanceType === 'Dr' ? 'Net Receivable (Dr.)' : 'Net Payable (Cr.)'}
                          </div>
                          <div className={cn(
                            'text-base font-mono font-extrabold mt-0.5',
                            invoice.balanceType === 'Dr' ? 'text-emerald-700' : 'text-rose-700'
                          )}>
                            {formatNum(invoice.netPayableOrReceivable, 2)} {invoice.balanceType}
                          </div>
                          <div className="text-[11px] font-mono font-semibold text-slate-500 mt-0.5">
                            + {formatNum(invoice.totalBrokerage ?? 0, 2)} Brokerage
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
