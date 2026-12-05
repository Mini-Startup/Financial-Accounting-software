'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { apiFetch } from '@/utils/apiClient';
import { formatDateToDDMMYY } from '@/utils/dateUtils';
import { ReportHeader } from '@/components/reports/ReportHeader';
import { MarketLotFallbackAlert } from '@/components/reports/MarketLotFallbackAlert';
import { ReportControlsBar } from '@/components/reports/ReportControlsBar';
import { SettlementBalanceSheetTable } from '@/components/reports/SettlementBalanceSheetTable';
import {
  generateCsvString,
  downloadCsvFile,
  formatExportFilename,
  triggerPrint,
} from '@/components/reports/ReportExportUtils';
import { downloadReportPdf, type PdfExportGroup, type PdfExportKpi } from '@/lib/pdf/reportPdfGenerator';
import { SettlementSummaryReportResponse } from '@/components/reports/types';
import { DropdownOption } from '@/components/ui/UniversalDropdown';

export default function SettlementSummaryPage() {
  const [settlementId, setSettlementId] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const [summaryData, setSummaryData] = useState<SettlementSummaryReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [settlementOptions, setSettlementOptions] = useState<DropdownOption[]>([]);

  // Load settlements list
  useEffect(() => {
    async function loadSettlements() {
      try {
        const res = await apiFetch('/settlement/settlements');
        if (res.ok) {
          const settlements = await res.json();
          if (Array.isArray(settlements)) {
            const opts: DropdownOption[] = [
              { value: 'LIVE', label: 'Live Unsettled Trades' },
              ...settlements.map((s: any) => ({
                value: s.id,
                label: `${s.name} (${formatDateToDDMMYY(s.fromDate)} to ${formatDateToDDMMYY(s.toDate)})`,
              })),
            ];
            setSettlementOptions(opts);
            if (settlements.length > 0 && !settlementId) {
              setSettlementId(settlements[0].id);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to load settlements:', err);
      }
    }
    loadSettlements();
  }, [settlementId]);

  // Fetch report data
  const fetchSummaryReport = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (settlementId) params.set('settlementId', settlementId);
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);

      const res = await apiFetch(`/reports/settlement-summary?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      const data: SettlementSummaryReportResponse = await res.json();
      setSummaryData(data);
    } catch (err) {
      toast.error('Failed to load Financial Settlement Sheet', {
        description: (err as Error).message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [settlementId, fromDate, toDate]);

  useEffect(() => {
    fetchSummaryReport();
  }, [fetchSummaryReport]);

  // CSV Export (Unified Clients + Brokers + Brokerage ZZZZ)
  const handleExportCsv = () => {
    if (!summaryData) {
      toast.error('No settlement summary data to export');
      return;
    }

    const headers = ['Type', 'Account Code', 'Account Name', 'Debit', 'Credit'];
    const combined = [
      ...summaryData.clientSummary.rows.map((r) => ({
        role: 'CLIENT',
        code: r.accountCode,
        name: r.accountName,
        debit: r.type === 'Dr' ? Math.abs(r.netAmount) : 0,
        credit: r.type === 'Cr' ? Math.abs(r.netAmount) : 0,
      })),
      ...summaryData.brokerSummary.rows.map((r) => ({
        role: 'BROKER',
        code: r.brokerCode,
        name: r.brokerName,
        debit: r.type === 'Dr' ? Math.abs(r.netAmount) : 0,
        credit: r.type === 'Cr' ? Math.abs(r.netAmount) : 0,
      })),
    ].sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) ||
        a.code.localeCompare(b.code, undefined, { sensitivity: 'base', numeric: true })
    );

    let sumDebit = 0;
    let sumCredit = 0;
    const rows: (string | number)[][] = combined.map((r) => {
      sumDebit += r.debit;
      sumCredit += r.credit;
      return [
        r.role,
        r.code,
        r.name,
        r.debit > 0 ? r.debit.toFixed(2) : '',
        r.credit > 0 ? r.credit.toFixed(2) : '',
      ];
    });

    const variance = Math.round((sumDebit - sumCredit) * 100) / 100;
    const brokDebit = variance < 0 ? Math.abs(variance) : 0;
    const brokCredit = variance > 0 ? variance : 0;
    sumDebit += brokDebit;
    sumCredit += brokCredit;

    rows.push([
      'BROKERAGE',
      'ZZZZ',
      'Brokerage Account',
      brokDebit > 0 ? brokDebit.toFixed(2) : '',
      brokCredit > 0 ? brokCredit.toFixed(2) : '',
    ]);
    rows.push(['TOTAL', '', 'Total...', sumDebit.toFixed(2), sumCredit.toFixed(2)]);

    const csv = generateCsvString(headers, rows);
    const cycleName = summaryData.settlement.name || 'Cycle';
    const filename = formatExportFilename('Settlement_Summary', cycleName);
    downloadCsvFile(filename, csv);
    toast.success('Settlement Summary exported to CSV');
  };

  const handlePreviewReport = () => {
    const params = new URLSearchParams();
    params.set('type', 'settlement-summary');
    if (settlementId) params.set('settlementId', settlementId);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    window.open(`/report-viewer?${params.toString()}`, '_blank');
  };

  const handleExportPdf = () => {
    if (!summaryData) {
      toast.error('No settlement summary data to export');
      return;
    }

    const headers = ['Account Name', 'Type', 'Code', 'Debit', 'Credit'];
    const combined = [
      ...(summaryData.clientSummary?.rows || []).map((r) => ({
        name: r.accountName,
        role: 'Client',
        code: r.accountCode,
        debit: r.type === 'Dr' ? Math.abs(r.netAmount) : 0,
        credit: r.type === 'Cr' ? Math.abs(r.netAmount) : 0,
      })),
      ...(summaryData.brokerSummary?.rows || []).map((r) => ({
        name: r.brokerName,
        role: 'Broker',
        code: r.brokerCode,
        debit: r.type === 'Dr' ? Math.abs(r.netAmount) : 0,
        credit: r.type === 'Cr' ? Math.abs(r.netAmount) : 0,
      })),
    ].sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) ||
        a.code.localeCompare(b.code, undefined, { sensitivity: 'base', numeric: true })
    );

    let sumDebit = 0;
    let sumCredit = 0;
    const pdfRows = combined.map((r) => {
      sumDebit += r.debit;
      sumCredit += r.credit;
      return [
        r.name,
        r.role,
        r.code,
        r.debit > 0 ? r.debit.toFixed(2) : '—',
        r.credit > 0 ? r.credit.toFixed(2) : '—',
      ];
    });

    const variance = Math.round((sumDebit - sumCredit) * 100) / 100;
    const brokDebit = variance < 0 ? Math.abs(variance) : 0;
    const brokCredit = variance > 0 ? variance : 0;
    sumDebit += brokDebit;
    sumCredit += brokCredit;

    pdfRows.push([
      'Brokerage Account',
      'Firm',
      'ZZZZ',
      brokDebit > 0 ? brokDebit.toFixed(2) : '—',
      brokCredit > 0 ? brokCredit.toFixed(2) : '—',
    ]);

    const groups: PdfExportGroup[] = [
      {
        groupTitle: `Combined Client & Broker Settlement Summary (${combined.length} Accounts)`,
        rows: pdfRows,
        subtotalRow: ['Total...', '', '', sumDebit.toFixed(2), sumCredit.toFixed(2)],
      },
    ];

    const kpis: PdfExportKpi[] = [
      { label: 'Total Accounts', value: String(combined.length) },
      {
        label: 'Brokerage (ZZZZ)',
        value: Math.abs(variance).toLocaleString('en-US', { minimumFractionDigits: 2 }),
        color: 'green',
      },
      { label: 'Equilibrium', value: 'BALANCED', color: 'green' },
    ];

    downloadReportPdf({
      reportTitle: 'Settlement Summary',
      reportSubtitle: `Combined Client & Broker Settlement Sheet for ${summaryData.settlement?.name || 'Cycle'}`,
      periodLabel: 'Settlement Period',
      asOfDate: summaryData.settlement ? `${formatDateToDDMMYY(summaryData.settlement.fromDate)} - ${formatDateToDDMMYY(summaryData.settlement.toDate)}` : undefined,
      headers,
      groups,
      kpis,
      columnAlignments: ['left', 'center', 'left', 'right', 'right'],
    });
    toast.success('Settlement Summary downloaded as PDF');
  };

  const handleResetFilters = () => {
    setFromDate('');
    setToDate('');
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto">
      {/* ─── HEADER ────────────────────────────────────────────────────────── */}
      <ReportHeader
        title="Settlement Summary (Reconciliation)"
        subtitle="Executive double-entry clearing statement with client net, broker net, and equilibrium verification"
        periodLabel="Cycle Period"
        asOfDate={
          summaryData?.settlement
            ? `${summaryData.settlement.fromDate} to ${summaryData.settlement.toDate}`
            : undefined
        }
        isLoading={isLoading}
        onRefresh={fetchSummaryReport}
        onPreviewReport={handlePreviewReport}
        onExportPdf={handleExportPdf}
        onExportCsv={handleExportCsv}
        onPrint={triggerPrint}
      />

      <MarketLotFallbackAlert scripts={summaryData?.lotFallbackScripts} />

      {/* ─── CONTROLS BAR ──────────────────────────────────────────────────── */}
      <ReportControlsBar
        settlementId={settlementId}
        onSettlementChange={setSettlementId}
        settlementOptions={settlementOptions}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        onResetFilters={handleResetFilters}
      />

      {/* ─── COMBINED CLIENT & BROKER SETTLEMENT SUMMARY ───────────────────── */}
      {summaryData && (
        <SettlementBalanceSheetTable
          settlementName={summaryData.settlement.name}
          fromDate={summaryData.settlement.fromDate}
          toDate={summaryData.settlement.toDate}
          clientRows={summaryData.clientSummary.rows}
          brokerRows={summaryData.brokerSummary.rows}
        />
      )}
    </div>
  );
}
