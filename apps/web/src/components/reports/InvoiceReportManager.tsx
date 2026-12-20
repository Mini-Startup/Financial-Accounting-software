'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { notify as toast } from '@/utils/toastNotify';
import { FileText, Search, User, Briefcase, CheckCircle2, Calendar } from 'lucide-react';
import { ReportHeader } from './ReportHeader';
import { MarketLotFallbackAlert } from './MarketLotFallbackAlert';
import { UniversalDropdown, type DropdownOption } from '@/components/ui/UniversalDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { FilterBar } from '@/components/ui/FilterBar';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { apiFetch } from '@/utils/apiClient';
import {
  formatDisplayDate,
  formatDisplayDateRange,
  formatMoney,
  formatRate,
  formatQty,
  formatDrCr,
  EMPTY_PLACEHOLDER,
} from '@/utils/formatters';
import { cn } from '@/utils/cn';
import { Skeleton } from '@/components/ui/Skeleton';
import { downloadReportPdf, type PdfExportGroup, type PdfExportKpi } from '@/lib/pdf/reportPdfGenerator';
import { downloadReportExcel } from '@/lib/excel/reportExcelGenerator';
import type { InvoiceReportResponse, InvoiceEntityGroup } from './types';

export function InvoiceReportManager() {
  const [entityType, setEntityType] = useState<'CLIENT' | 'BROKER'>('CLIENT');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('ALL');
  const [selectedSettlementId, setSelectedSettlementId] = useState<string>('LATEST');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [invoiceData, setInvoiceData] = useState<InvoiceReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [settlementOptions, setSettlementOptions] = useState<DropdownOption[]>([]);
  const [entityOptions, setEntityOptions] = useState<DropdownOption[]>([
    { value: 'ALL', label: 'All Clients' },
  ]);

  useEffect(() => {
    async function loadSettlements() {
      try {
        const res = await apiFetch('/settlement/settlements');
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list) && list.length > 0) {
            const opts: DropdownOption[] = [
              { value: 'LATEST', label: `Latest (${list[0].name})` },
              ...list.map((s: any) => ({
                value: s.id,
                label: `${s.name} (${formatDisplayDateRange(s.fromDate, s.toDate)})`,
              })),
            ];
            setSettlementOptions(opts);
          } else {
            setSettlementOptions([{ value: 'LATEST', label: 'Live / Unsettled Trades' }]);
          }
        }
      } catch (err) {
        console.warn('Failed to load settlements:', err);
      }
    }
    loadSettlements();
  }, []);

  useEffect(() => {
    async function loadAccounts() {
      try {
        const res = await apiFetch('/account-masters');
        if (res.ok) {
          const accs = await res.json();
          if (Array.isArray(accs)) {
            const isBrokerGroup = (a: any) => {
              const g = String(a.group?.name || '').toUpperCase();
              return g.includes('BROKER') || g.includes('CREDITOR');
            };
            const list = accs
              .filter((a: any) => (entityType === 'CLIENT' ? !isBrokerGroup(a) : isBrokerGroup(a)))
              .map((a: any) => ({
                value: a.id,
                label: `${a.code} — ${a.name}`,
              }));
            setEntityOptions([
              { value: 'ALL', label: entityType === 'CLIENT' ? 'All Clients' : 'All Brokers' },
              ...list,
            ]);
          }
        }
      } catch (err) {
        console.warn('Failed to load counterparty accounts:', err);
      }
    }
    loadAccounts();
  }, [entityType]);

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

  useEffect(() => {
    fetchInvoiceReport();
  }, [fetchInvoiceReport]);

  const handlePreviewReport = useCallback(() => {
    const params = new URLSearchParams();
    params.set('type', 'invoice');
    params.set('entityType', entityType);
    if (selectedEntityId && selectedEntityId !== 'ALL') params.set('entityId', selectedEntityId);
    if (selectedSettlementId && selectedSettlementId !== 'LATEST') {
      params.set('settlementId', selectedSettlementId);
    }
    window.open(`/report-viewer?${params.toString()}`, '_blank');
  }, [entityType, selectedEntityId, selectedSettlementId]);

  const handleExportPdf = useCallback(() => {
    if (!invoiceData?.invoices || invoiceData.invoices.length === 0) {
      toast.error('No invoice data available to export');
      return;
    }

    const headers = ['Script / Instrument', 'Buy Qty', 'Sell Qty', 'Net Bill Amount'];
    const groups: PdfExportGroup[] = invoiceData.invoices.map((inv) => ({
      groupTitle: `${entityType}: ${inv.entityCode} - ${inv.entityName} | Cycle: ${inv.settlementName || invoiceData.settlementName || 'Latest'}`,
      rows: inv.scripts.map((s) => [
        s.securityName,
        s.totalBuyQty,
        s.totalSellQty,
        s.netAmount.toFixed(2),
      ]),
      subtotalRow: [
        `Total (${inv.entityName})`,
        inv.totalBuyQty,
        inv.totalSellQty,
        inv.netPayableOrReceivable.toFixed(2),
      ],
    }));

    const grandTotalRow = [
      'GRAND TOTAL',
      invoiceData.invoices.reduce((acc, inv) => acc + inv.totalBuyQty, 0),
      invoiceData.invoices.reduce((acc, inv) => acc + inv.totalSellQty, 0),
      invoiceData.invoices.reduce((acc, inv) => acc + inv.netPayableOrReceivable, 0).toFixed(2),
    ];

    const kpis: PdfExportKpi[] = [
      { label: 'Total Entities', value: String(invoiceData.invoices.length) },
      { label: 'Settlement Cycle', value: invoiceData.settlementName || 'Latest' },
      {
        label: 'Total Net Settlement',
        value: invoiceData.invoices
          .reduce((acc, inv) => acc + inv.netPayableOrReceivable, 0)
          .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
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
      columnAlignments: ['left', 'right', 'right', 'right'],
    });
    toast.success('Invoice report downloaded as PDF');
  }, [invoiceData, entityType]);

  const handleExportExcel = useCallback(() => {
    if (!invoiceData?.invoices || invoiceData.invoices.length === 0) {
      toast.error('No invoice data available to export');
      return;
    }

    const headers = ['Script / Instrument', 'Buy Qty', 'Sell Qty', 'Net Bill Amount'];
    const groups: PdfExportGroup[] = invoiceData.invoices.map((inv) => ({
      groupTitle: `${entityType}: ${inv.entityCode} - ${inv.entityName} | Cycle: ${inv.settlementName || invoiceData.settlementName || 'Latest'}`,
      rows: inv.scripts.map((s) => [
        s.securityName,
        s.totalBuyQty,
        s.totalSellQty,
        s.netAmount.toFixed(2),
      ]),
      subtotalRow: [
        `Total (${inv.entityName})`,
        inv.totalBuyQty,
        inv.totalSellQty,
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

  const filteredInvoices = useMemo(() => {
    if (!invoiceData?.invoices) return [];
    if (!searchTerm.trim()) return invoiceData.invoices;

    const q = searchTerm.toLowerCase().trim();
    return invoiceData.invoices
      .map((inv) => {
        const matchesEntity =
          inv.entityCode.toLowerCase().includes(q) || inv.entityName.toLowerCase().includes(q);
        const matchingScripts = inv.scripts.filter(
          (s) =>
            s.securityName.toLowerCase().includes(q) ||
            s.exchangeCode.toLowerCase().includes(q) ||
            s.trades.some((t) => t.scripName.toLowerCase().includes(q))
        );
        if (matchesEntity) return inv;
        if (matchingScripts.length > 0) return { ...inv, scripts: matchingScripts };
        return null;
      })
      .filter(Boolean) as InvoiceEntityGroup[];
  }, [invoiceData, searchTerm]);

  return (
    <div className="space-y-4 w-full max-w-[1600px] mx-auto">
      <ReportHeader
        title="Invoice Report"
        subtitle="Bilateral settled trade invoices and futures bills grouped by counterparty and script"
        isLoading={isLoading}
        onRefresh={fetchInvoiceReport}
        onPreviewReport={handlePreviewReport}
        onExportPdf={handleExportPdf}
        onExportCsv={handleExportExcel}
        onPrint={() => window.print()}
      />

      <MarketLotFallbackAlert scripts={invoiceData?.lotFallbackScripts} />

      <FilterBar className="print:hidden">
        <SegmentedControl
          aria-label="Invoice entity type"
          value={entityType}
          onChange={(val) => {
            setEntityType(val);
            setSelectedEntityId('ALL');
          }}
          options={[
            { value: 'CLIENT', label: 'Client', icon: <User className="w-3.5 h-3.5" /> },
            { value: 'BROKER', label: 'Broker', icon: <Briefcase className="w-3.5 h-3.5" /> },
          ]}
        />

        <div className="w-60">
          <UniversalDropdown
            prefix={entityType === 'CLIENT' ? 'Client' : 'Broker'}
            value={selectedEntityId}
            options={entityOptions}
            onChange={(val) => setSelectedEntityId(val)}
            placeholder={entityType === 'CLIENT' ? 'All Clients' : 'All Brokers'}
          />
        </div>

        <div className="w-72">
          <UniversalDropdown
            prefix="Cycle"
            value={selectedSettlementId}
            options={settlementOptions}
            onChange={(val) => setSelectedSettlementId(val)}
            placeholder="Settlement cycle"
          />
        </div>

        <div className="flex-1 min-w-[200px] max-w-xs ml-auto">
          <Input
            data-table-filter-input="true"
            inputSize="md"
            prefix={<Search className="w-3.5 h-3.5 text-[#64748B]" />}
            placeholder="Filter rows…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </FilterBar>

      {isLoading ? (
        <div className="space-y-4">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="bg-white rounded-[12px] border border-[#E2E8F0] p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-3">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-7 w-40" />
              </div>
              <div className="space-y-2">
                {[0, 1, 2, 3].map((r) => (
                  <Skeleton key={r} className="h-8 w-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : filteredInvoices.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No settled trades found"
          description="No closed or settled trades matched the selected filters for this period. Select another settlement cycle above or execute pending settlements."
        />
      ) : (
        <div className="space-y-4">
          {filteredInvoices.map((invoice) => {
            const billBal = formatDrCr(invoice.netPayableOrReceivable, {
              showSymbol: false,
              decimals: 2,
              side: invoice.balanceType === 'Nil' ? null : invoice.balanceType,
            });
            const isNegativeSigned = invoice.totalNetAmount < 0;

            return (
              <div
                key={invoice.entityId}
                className="bg-white rounded-[12px] border border-[#E2E8F0] overflow-hidden"
              >
                {/* Invoice header */}
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <h3 className="text-[14px] font-semibold text-[#0F172A] truncate">
                      {invoice.entityName}
                    </h3>
                    <span className="font-mono text-[12px] text-[#64748B] shrink-0">
                      {invoice.entityCode}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-[12px] text-[#475569] tabular-nums shrink-0">
                    <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                    <span>
                      {formatDisplayDateRange(invoice.settlementFromDate, invoice.settlementToDate)}
                    </span>
                  </div>
                </div>

                {/* Data table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[#475569] font-semibold uppercase text-[11px] tracking-[0.04em] select-none whitespace-nowrap">
                        <th className="py-2.5 px-4 text-left">Exchange</th>
                        <th className="py-2.5 px-3 text-left">Expiry</th>
                        <th className="py-2.5 px-3 text-left">Scrip</th>
                        <th className="py-2.5 px-3 text-center w-14">Flag</th>
                        <th className="py-2.5 px-3 text-left">Date</th>
                        <th className="py-2.5 px-3 text-right text-[#067647]">Buy Qty</th>
                        <th className="py-2.5 px-3 text-right text-[#B42318]">Sell Qty</th>
                        <th className="py-2.5 px-3 text-right">Net Rate</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {invoice.scripts.map((scriptGroup) => (
                        <React.Fragment key={scriptGroup.securityName}>
                          {scriptGroup.trades.map((trade, idx) => (
                            <tr key={trade.id || idx} className="hover:bg-[#F1F5F9]/60 transition-colors">
                              <td className="py-2 px-4 font-mono text-[12px] text-[#475569]">
                                {trade.exchangeCode}
                              </td>
                              <td className="py-2 px-3 tabular-nums text-[#475569] whitespace-nowrap">
                                {formatDisplayDate(trade.expiryFormatted)}
                              </td>
                              <td className="py-2 px-3 font-medium text-[#0F172A]">
                                {trade.scripName}
                              </td>
                              <td className="py-2 px-3 text-center">
                                {trade.tradeTypeFlag === 'B' ? (
                                  <Badge variant="flag">BF</Badge>
                                ) : trade.tradeTypeFlag === 'C' ? (
                                  <Badge variant="flag">CF</Badge>
                                ) : (
                                  <span className="text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</span>
                                )}
                              </td>
                              <td className="py-2 px-3 tabular-nums text-[#475569] whitespace-nowrap">
                                {formatDisplayDate(trade.tradeDateFormatted)}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-medium text-[#067647]">
                                {trade.buyQty !== null ? formatQty(trade.buyQty) : EMPTY_PLACEHOLDER}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-medium text-[#B42318]">
                                {trade.sellQty !== null ? formatQty(trade.sellQty) : EMPTY_PLACEHOLDER}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-[#0F172A]">
                                {formatRate(trade.netRate, { minDecimals: 2, maxDecimals: 4, showSymbol: false })}
                              </td>
                              <td
                                className={cn(
                                  'py-2 px-4 text-right tabular-nums font-medium',
                                  trade.amount < 0 ? 'text-[#B42318]' : 'text-[#0F172A]'
                                )}
                              >
                                {formatMoney(trade.amount, null, { showSymbol: false, decimals: 2 })}
                              </td>
                            </tr>
                          ))}

                          {/* Script subtotal row — full-width border, NO single-cell colored underline */}
                          <tr className="bg-[#F8FAFC] border-t border-b border-[#CBD5E1] font-semibold text-[#0F172A]">
                            <td className="py-2 px-4 font-mono text-[12px] text-[#475569]">
                              {scriptGroup.exchangeCode}
                            </td>
                            <td className="py-2 px-3" colSpan={2}>
                              {/* Fix B13: guard Net = zero badge strictly on isNetZero */}
                              {scriptGroup.isNetZero ? (
                                <Badge variant="success">
                                  <CheckCircle2 className="w-3 h-3 mr-1" />
                                  Net = 0
                                </Badge>
                              ) : (
                                <Badge variant="neutral">
                                  Net {formatQty(scriptGroup.totalBuyQty - scriptGroup.totalSellQty, { showPlus: true })}
                                </Badge>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center text-[#94A3B8] text-[11px]">
                              Subtotal
                            </td>
                            <td className="py-2 px-3" />
                            <td className="py-2 px-3 text-right tabular-nums text-[#067647]">
                              {formatQty(scriptGroup.totalBuyQty)}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums text-[#B42318]">
                              {formatQty(scriptGroup.totalSellQty)}
                            </td>
                            <td className="py-2 px-3" />
                            <td
                              className={cn(
                                'py-2 px-4 text-right tabular-nums font-semibold',
                                scriptGroup.netAmount < 0 ? 'text-[#B42318]' : 'text-[#0F172A]'
                              )}
                            >
                              {formatMoney(scriptGroup.netAmount, null, {
                                showSymbol: false,
                                decimals: 2,
                              })}
                            </td>
                          </tr>
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Flat summary footer with neutral Dr/Cr suffix */}
                <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-[12px] text-[#64748B]">
                    <span className="tabular-nums font-medium text-[#0F172A]">
                      {invoice.scripts.length}
                    </span>{' '}
                    script{invoice.scripts.length === 1 ? '' : 's'} in bill
                  </div>

                  <div className="flex items-center gap-6 tabular-nums">
                    <div className="text-right">
                      <div className="text-[11px] font-medium text-[#64748B] uppercase tracking-[0.04em]">
                        Total Qty
                      </div>
                      <div className="text-[13px] font-medium text-[#0F172A]">
                        <span className="text-[#067647]">Buy {formatQty(invoice.totalBuyQty)}</span>
                        <span className="text-[#CBD5E1] mx-1.5">·</span>
                        <span className="text-[#B42318]">Sell {formatQty(invoice.totalSellQty)}</span>
                      </div>
                    </div>

                    <div className="text-right pl-6 border-l border-[#E2E8F0]">
                      <div className="text-[11px] font-medium text-[#64748B] uppercase tracking-[0.04em]">
                        {invoice.balanceType === 'Dr'
                          ? 'Net Receivable'
                          : invoice.balanceType === 'Cr'
                          ? 'Net Payable'
                          : 'Net Balance'}
                      </div>
                      <div className="text-[15px] font-semibold mt-0.5 inline-flex items-baseline gap-1.5">
                        <span className={cn(isNegativeSigned ? 'text-[#B42318]' : 'text-[#0F172A]')}>
                          {billBal.amount}
                        </span>
                        {billBal.side && (
                          <span className="text-[12px] font-medium text-[#64748B]">
                            {billBal.side}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
