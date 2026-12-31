'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { notify as toast } from '@/utils/toastNotify';
import { ExternalLink, Download, FileText, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/utils/apiClient';
import { formatDateToDDMMMYYYY } from '@/utils/dateUtils';
import { useTopBar } from '@/context/TopBarContext';
import { SettlementSummarySkeleton } from '@/components/ui/Skeleton';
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

  const { setTopBar, resetTopBar } = useTopBar();
  useEffect(() => {
    setTopBar({ title: 'Settlement Summary' });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  // Load settlements list ONCE on mount (fixes unnecessary re-fetch loop on settlementId change)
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
                label: `${s.name} (${formatDateToDDMMMYYYY(s.fromDate)} – ${formatDateToDDMMMYYYY(s.toDate)})`,
              })),
            ];
            setSettlementOptions(opts);
            if (settlements.length > 0) {
              setSettlementId((prev) => prev || settlements[0].id);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to load settlements:', err);
      }
    }
    loadSettlements();
  }, []);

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

  // Helper to build the 5-column settlement summary rows matching the UI table
  const buildExportSections = (data: SettlementSummaryReportResponse) => {
    const mapRows = (raw: any[], isBroker: boolean) =>
      raw
        .map((r) => {
          const debit = r.type === 'Dr' ? Math.abs(r.netAmount || 0) : 0;
          const credit = r.type === 'Cr' ? Math.abs(r.netAmount || 0) : 0;
          const ledgerBal = Number(r.ledgerBalance || 0);
          const finalAmt =
            r.finalAmount !== undefined
              ? Number(r.finalAmount)
              : ledgerBal + debit - credit;
          return {
            name: isBroker ? r.brokerName : r.accountName,
            code: isBroker ? r.brokerCode : r.accountCode,
            ledgerBal,
            debit,
            credit,
            finalAmt,
          };
        })
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) ||
            a.code.localeCompare(b.code, undefined, { sensitivity: 'base', numeric: true })
        );

    const clients = mapRows(data.clientSummary?.rows || [], false);
    const brokers = mapRows(data.brokerSummary?.rows || [], true);

    const sum = (list: typeof clients) =>
      list.reduce(
        (acc, r) => ({
          ledgerBal: acc.ledgerBal + r.ledgerBal,
          debit: acc.debit + r.debit,
          credit: acc.credit + r.credit,
          finalAmt: acc.finalAmt + r.finalAmt,
        }),
        { ledgerBal: 0, debit: 0, credit: 0, finalAmt: 0 }
      );

    const clientTotal = sum(clients);
    const brokerTotal = sum(brokers);

    const brokRowRaw = (data as any).brokerageAccountRow;
    const rawVar =
      Math.round((clientTotal.debit + brokerTotal.debit - (clientTotal.credit + brokerTotal.credit)) * 100) / 100;
    const brokRow = brokRowRaw
      ? {
          name: brokRowRaw.name || 'Brokerage Account',
          code: 'ZZZ',
          ledgerBal: Number(brokRowRaw.ledgerBalance || 0),
          debit: Number(brokRowRaw.debit || 0),
          credit: Number(brokRowRaw.credit || 0),
          finalAmt: Number(brokRowRaw.finalAmount || 0),
        }
      : {
          name: 'Brokerage Account',
          code: 'ZZZ',
          ledgerBal: 0,
          debit: rawVar < 0 ? Math.abs(rawVar) : 0,
          credit: rawVar > 0 ? rawVar : 0,
          finalAmt: rawVar < 0 ? Math.abs(rawVar) : -rawVar,
        };

    const grandTotal = {
      ledgerBal: clientTotal.ledgerBal + brokerTotal.ledgerBal + brokRow.ledgerBal,
      debit: clientTotal.debit + brokerTotal.debit + brokRow.debit,
      credit: clientTotal.credit + brokerTotal.credit + brokRow.credit,
      finalAmt: clientTotal.finalAmt + brokerTotal.finalAmt + brokRow.finalAmt,
    };

    return { clients, brokers, clientTotal, brokerTotal, brokRow, grandTotal };
  };

  // CSV Export (5-column layout: Account Name [CODE], Account Balance, Debit, Credit, Final Amount)
  const handleExportCsv = () => {
    if (!summaryData) {
      toast.error('No settlement summary data to export');
      return;
    }

    const { clients, brokers, clientTotal, brokerTotal, brokRow, grandTotal } = buildExportSections(summaryData);
    const headers = ['Account Name', 'Account Balance', 'Debit', 'Credit', 'Final Amount'];
    const rows: (string | number)[][] = [];

    for (const r of clients) {
      rows.push([
        `${r.name} [${r.code}]`,
        r.ledgerBal.toFixed(2),
        r.debit > 0 ? r.debit.toFixed(2) : '',
        r.credit > 0 ? r.credit.toFixed(2) : '',
        r.finalAmt.toFixed(2),
      ]);
    }
    rows.push([
      'Clients Total',
      clientTotal.ledgerBal.toFixed(2),
      clientTotal.debit.toFixed(2),
      clientTotal.credit.toFixed(2),
      clientTotal.finalAmt.toFixed(2),
    ]);

    for (const r of brokers) {
      rows.push([
        `${r.name} [${r.code}]`,
        r.ledgerBal.toFixed(2),
        r.debit > 0 ? r.debit.toFixed(2) : '',
        r.credit > 0 ? r.credit.toFixed(2) : '',
        r.finalAmt.toFixed(2),
      ]);
    }
    rows.push([
      'Brokers Total',
      brokerTotal.ledgerBal.toFixed(2),
      brokerTotal.debit.toFixed(2),
      brokerTotal.credit.toFixed(2),
      brokerTotal.finalAmt.toFixed(2),
    ]);

    rows.push([
      `${brokRow.name} [${brokRow.code}]`,
      brokRow.ledgerBal.toFixed(2),
      brokRow.debit > 0 ? brokRow.debit.toFixed(2) : '',
      brokRow.credit > 0 ? brokRow.credit.toFixed(2) : '',
      brokRow.finalAmt.toFixed(2),
    ]);
    rows.push([
      'Grand Total',
      grandTotal.ledgerBal.toFixed(2),
      grandTotal.debit.toFixed(2),
      grandTotal.credit.toFixed(2),
      grandTotal.finalAmt.toFixed(2),
    ]);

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

    const { clients, brokers, clientTotal, brokerTotal, brokRow, grandTotal } = buildExportSections(summaryData);
    const headers = ['Account Name', 'Account Balance', 'Debit', 'Credit', 'Final Amount'];

    const groups: PdfExportGroup[] = [
      {
        groupTitle: `Clients (${clients.length})`,
        rows: clients.map((r) => [
          `${r.name} [${r.code}]`,
          r.ledgerBal.toFixed(2),
          r.debit > 0 ? r.debit.toFixed(2) : '—',
          r.credit > 0 ? r.credit.toFixed(2) : '—',
          r.finalAmt.toFixed(2),
        ]),
        subtotalRow: [
          'Clients Total',
          clientTotal.ledgerBal.toFixed(2),
          clientTotal.debit.toFixed(2),
          clientTotal.credit.toFixed(2),
          clientTotal.finalAmt.toFixed(2),
        ],
      },
      {
        groupTitle: `Brokers (${brokers.length})`,
        rows: brokers.map((r) => [
          `${r.name} [${r.code}]`,
          r.ledgerBal.toFixed(2),
          r.debit > 0 ? r.debit.toFixed(2) : '—',
          r.credit > 0 ? r.credit.toFixed(2) : '—',
          r.finalAmt.toFixed(2),
        ]),
        subtotalRow: [
          'Brokers Total',
          brokerTotal.ledgerBal.toFixed(2),
          brokerTotal.debit.toFixed(2),
          brokerTotal.credit.toFixed(2),
          brokerTotal.finalAmt.toFixed(2),
        ],
      },
      {
        groupTitle: 'Brokerage Account',
        rows: [
          [
            `${brokRow.name} [${brokRow.code}]`,
            brokRow.ledgerBal.toFixed(2),
            brokRow.debit > 0 ? brokRow.debit.toFixed(2) : '—',
            brokRow.credit > 0 ? brokRow.credit.toFixed(2) : '—',
            brokRow.finalAmt.toFixed(2),
          ],
        ],
      },
    ];

    const isBalanced = Math.abs(grandTotal.debit - grandTotal.credit) < 0.01;
    const kpis: PdfExportKpi[] = [
      { label: 'Total Accounts', value: String(clients.length + brokers.length) },
      {
        label: 'Brokerage (ZZZ)',
        value: Math.abs(brokRow.debit - brokRow.credit).toLocaleString('en-US', { minimumFractionDigits: 2 }),
        color: 'green',
      },
      { label: 'Status', value: isBalanced ? 'BALANCED' : 'UNBALANCED', color: isBalanced ? 'green' : 'red' },
    ];

    downloadReportPdf({
      reportTitle: 'Settlement Summary',
      reportSubtitle: `Client & Broker Settlement Sheet for ${summaryData.settlement?.name || 'Cycle'}`,
      periodLabel: 'Settlement Period',
      asOfDate: summaryData.settlement
        ? `${formatDateToDDMMMYYYY(summaryData.settlement.fromDate)} – ${formatDateToDDMMMYYYY(summaryData.settlement.toDate)}`
        : undefined,
      headers,
      groups,
      grandTotalRow: [
        'Grand Total',
        grandTotal.ledgerBal.toFixed(2),
        grandTotal.debit.toFixed(2),
        grandTotal.credit.toFixed(2),
        grandTotal.finalAmt.toFixed(2),
      ],
      kpis,
      columnAlignments: ['left', 'right', 'right', 'right', 'right'],
    });
    toast.success('Settlement Summary downloaded as PDF');
  };

  const handleResetFilters = () => {
    setFromDate('');
    setToDate('');
  };

  return (
    <div className="w-full h-[calc(100vh-4.25rem)] flex flex-col gap-3 p-3">
      <MarketLotFallbackAlert scripts={summaryData?.lotFallbackScripts} />

      {/* ─── CONTROLS BAR + COMPACT ACTIONS ───────────────────────────────── */}
      <div className="flex flex-col xl:flex-row xl:items-center gap-2 shrink-0">
        <div className="flex-1 min-w-0">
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
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchSummaryReport}
            disabled={isLoading}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePreviewReport}
            className="h-8 px-3 rounded-lg bg-[#2652C8] hover:bg-[#1F42A3] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {/* ─── COMBINED CLIENT & BROKER SETTLEMENT SUMMARY ───────────────────── */}
      {summaryData && !isLoading ? (
        <SettlementBalanceSheetTable
          settlementName={summaryData.settlement.name}
          fromDate={summaryData.settlement.fromDate}
          toDate={summaryData.settlement.toDate}
          clientRows={summaryData.clientSummary.rows}
          brokerRows={summaryData.brokerSummary.rows}
          brokerageAccountRow={(summaryData as any).brokerageAccountRow}
          reconciliation={summaryData.reconciliation}
        />
      ) : (
        <SettlementSummarySkeleton rows={18} />
      )}
    </div>
  );
}
