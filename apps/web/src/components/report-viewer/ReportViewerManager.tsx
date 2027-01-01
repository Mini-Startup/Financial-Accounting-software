'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { notify as toast } from '@/utils/toastNotify';
import {
  ArrowLeft,
  Printer,
  Download,
  RefreshCw,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  FileText,
  PanelLeftClose,
  PanelLeft,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '@/utils/apiClient';
import { formatDateToDDMMYY, formatDateToDDMMMYYYY } from '@/utils/dateUtils';
import { cn } from '@/utils/cn';
import { Skeleton } from '@/components/ui/Skeleton';
import { ExportModal, type ExportConfig } from './ExportModal';
import { downloadReportPdf, type PdfExportOptions, type PdfExportGroup } from '@/lib/pdf/reportPdfGenerator';
import {
  downloadOpenPositionPdf,
  downloadOpenPositionCsv,
  sortOpenPositionGroups,
  groupPositionsByExpiry,
  getOpenPositionHeaders,
  formatQtyWithUnits,
} from '@/lib/reports/openPositionExport';
import { downloadReportExcel } from '@/lib/excel/reportExcelGenerator';
import type {
  NetPositionReportResponse,
  InvoiceReportResponse,
  SettlementSummaryReportResponse,
  GroupByDimension,
} from '@/components/reports/types';

interface GroupFinancialSummary {
  grossExposure: number;
  positiveExposure: number;
  negativeExposure: number;
  netQty: number;
  positiveQty: number;
  negativeQty: number;
  totalMtm: number;
  accountBalance: number;
  outstanding: number;
}

interface ViewerGroup {
  groupTitle?: string;
  rows: (string | number)[][];
  subtotalRowIndices?: number[];
  subtotalRow?: (string | number)[];
  summaryBox?: GroupFinancialSummary;
  summaryBoxLines?: string[];
}

interface DocumentPageChunk {
  pageNumber: number;
  title: string;
  groups: ViewerGroup[];
  isFirstPage: boolean;
  isLastPage: boolean;
  rowCount: number;
}

const ROWS_PER_PAGE = 18; // Portrait A4 natural ledger capacity per sheet

export function ReportViewerManager() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // URL Parameters
  const initialType = searchParams.get('type') || 'net-position';
  const initialGroupBy = (searchParams.get('groupBy')?.toUpperCase() as GroupByDimension) || 'CLIENT';
  const initialAsOfDate = searchParams.get('asOfDate') || new Date().toISOString().split('T')[0];
  const initialEntityId = searchParams.get('entityId') || searchParams.get('accountId') || '';
  const initialEntityType = (searchParams.get('entityType')?.toUpperCase() as 'CLIENT' | 'BROKER') || 'CLIENT';
  const initialSettlementId = searchParams.get('settlementId') || '';
  const initialScriptId = searchParams.get('scriptId') || '';
  const initialExpiry = searchParams.get('expiry') || '';

  // Active state
  const [reportType] = useState<string>(initialType);
  const [groupBy, setGroupBy] = useState<GroupByDimension>(initialGroupBy);
  const [asOfDate] = useState<string>(initialAsOfDate);
  const [entityId] = useState<string>(initialEntityId);
  const [entityType] = useState<'CLIENT' | 'BROKER'>(initialEntityType);
  const [settlementId] = useState<string>(initialSettlementId);
  const [scriptId] = useState<string>(initialScriptId);
  const [expiry] = useState<string>(initialExpiry);

  // Viewer controls: Sidebar, Zoom, Active Page
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [activePage, setActivePage] = useState<number>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(100);

  // Loading & Data states
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [netPositionData, setNetPositionData] = useState<NetPositionReportResponse | null>(null);
  const [invoiceData, setInvoiceData] = useState<InvoiceReportResponse | null>(null);
  const [settlementSummaryData, setSettlementSummaryData] = useState<SettlementSummaryReportResponse | null>(null);

  // Export Modal state
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Ref to container for scroll observation
  const viewerContainerRef = useRef<HTMLDivElement>(null);

  const viewerAbortRef = useRef<AbortController | null>(null);

  // Fetch report data
  const fetchReport = useCallback(async () => {
    if (viewerAbortRef.current) {
      viewerAbortRef.current.abort();
    }
    const controller = new AbortController();
    viewerAbortRef.current = controller;

    setNetPositionData(null);
    setInvoiceData(null);
    setSettlementSummaryData(null);
    setIsLoading(true);
    try {
      if (reportType === 'net-position') {
        const params = new URLSearchParams();
        if (asOfDate) params.set('asOfDate', asOfDate);
        if (groupBy) params.set('groupBy', groupBy);
        if (entityId) {
          if (entityType === 'BROKER') params.set('brokerId', entityId);
          else params.set('accountId', entityId);
        }
        if (scriptId) params.set('scriptId', scriptId);
        if (expiry) params.set('expiry', expiry);

        const res = await apiFetch(`/reports/net-position?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!controller.signal.aborted) setNetPositionData(data);
      } else if (reportType === 'invoice') {
        const params = new URLSearchParams();
        if (entityType) params.set('entityType', entityType);
        if (entityId) params.set('entityId', entityId);
        if (settlementId) params.set('settlementId', settlementId);

        const res = await apiFetch(`/reports/invoice?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!controller.signal.aborted) setInvoiceData(data);
      } else if (reportType === 'settlement-summary') {
        const params = new URLSearchParams();
        if (settlementId) params.set('settlementId', settlementId);

        const res = await apiFetch(`/reports/settlement-summary?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!controller.signal.aborted) setSettlementSummaryData(data);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error('Failed to load report data:', err);
      toast.error('Failed to load report data', {
        description: err.message || 'Please check your connection and try again.',
      });
    } finally {
      if (viewerAbortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [reportType, asOfDate, groupBy, entityId, entityType, settlementId, scriptId, expiry]);

  useEffect(() => {
    fetchReport();
    return () => {
      viewerAbortRef.current?.abort();
    };
  }, [fetchReport]);

  // Unified Report Configuration Model (Portrait Curated)
  const reportConfig = useMemo(() => {
    if (reportType === 'net-position') {
      const title = 'Net Position Report (Open Positions)';
      const subtitle = `Contract exposures and valuations aggregated by ${groupBy.toLowerCase()}`;

      const sortedGroups = sortOpenPositionGroups(netPositionData?.groups || [], groupBy);
      const headers = getOpenPositionHeaders(groupBy);
      const alignments: ('left' | 'center' | 'right')[] = [
        'left',
        'center',
        'right',
        'right',
        'right',
        'right',
        'right',
        'right',
        'right',
        'right',
      ];

      const groups: ViewerGroup[] = [];
      let totalRows = 0;

      sortedGroups.forEach((g) => {
        const fs = g.financialSummary;
        const posExpo = fs?.positiveExposure ?? g.positions.filter((p) => p.netQty > 0).reduce((s, p) => s + p.marketValue, 0);
        const negExpo = fs?.negativeExposure ?? g.positions.filter((p) => p.netQty < 0).reduce((s, p) => s + p.marketValue, 0);
        const grossExpo = fs?.exposure ?? (posExpo + negExpo);
        const groupTotal = fs?.totalMtm ?? g.totals.unrealizedPnL ?? 0;
        const accBalance = fs?.accountBalance ?? 0;
        const outstanding = fs?.outstanding ?? (groupBy === 'SCRIPT' ? groupTotal : accBalance + groupTotal);

        const rows: (string | number)[][] = [];
        const subtotalRowIndices: number[] = [];

        const pushPosRow = (p: (typeof g.positions)[number]) => {
          const lot = p.marketLot && p.marketLot > 0 ? p.marketLot : 1;
          const firstCell =
            groupBy === 'SCRIPT'
              ? p.clientName || p.clientCode || '-'
              : p.scriptFullName || p.scriptShortName || p.securityName || '-';

          rows.push([
            firstCell,
            p.expiryFormatted || '-',
            formatQtyWithUnits(p.buyQty, lot),
            p.buyAvgRate > 0 ? p.buyAvgRate.toFixed(2) : '-',
            formatQtyWithUnits(p.sellQty, lot),
            p.sellAvgRate > 0 ? p.sellAvgRate.toFixed(2) : '-',
            formatQtyWithUnits(p.netQty, lot),
            p.netAvgRate > 0 ? p.netAvgRate.toFixed(2) : '-',
            p.closingRate !== null ? p.closingRate.toFixed(2) : 'Pending',
            p.unrealizedPnL.toFixed(2),
          ]);
        };

        if (groupBy === 'SCRIPT') {
          const expiryGroups = groupPositionsByExpiry(g.positions);
          for (const eg of expiryGroups) {
            eg.positions.forEach(pushPosRow);
            const t = eg.totals;
            subtotalRowIndices.push(rows.length);
            rows.push([
              `Total (${eg.expiryLabel})`,
              eg.expiryLabel,
              `${t.buyQty.toLocaleString('en-IN')} (${t.buyUnits.toLocaleString('en-IN')})`,
              t.buyAvgRate > 0 ? t.buyAvgRate.toFixed(2) : '-',
              `${t.sellQty.toLocaleString('en-IN')} (${t.sellUnits.toLocaleString('en-IN')})`,
              t.sellAvgRate > 0 ? t.sellAvgRate.toFixed(2) : '-',
              `${t.netQty.toLocaleString('en-IN')} (${t.netUnits.toLocaleString('en-IN')})`,
              t.netAvgRate > 0 ? t.netAvgRate.toFixed(2) : '-',
              t.closingRate !== null ? t.closingRate.toFixed(2) : '-',
              t.unrealizedPnL.toFixed(2),
            ]);
          }
        } else {
          g.positions.forEach(pushPosRow);
        }
        totalRows += rows.length;

        const posQ = g.positions.filter((p) => p.netQty > 0).reduce((s, p) => s + p.netQty, 0);
        const negQ = g.positions.filter((p) => p.netQty < 0).reduce((s, p) => s + p.netQty, 0);

        const summaryBox: GroupFinancialSummary = {
          grossExposure: grossExpo,
          positiveExposure: posExpo,
          negativeExposure: negExpo,
          netQty: g.totals.netQty,
          positiveQty: posQ,
          negativeQty: negQ,
          totalMtm: groupTotal,
          accountBalance: accBalance,
          outstanding,
        };

        const summaryBoxLines =
          groupBy === 'SCRIPT'
            ? [
                `Exposure: ${grossExpo.toFixed(2)}    + Expo: ${posExpo.toFixed(2)}    - Expo: ${negExpo.toFixed(2)}`,
                `NetQ: ${g.totals.netQty}    Total: ${groupTotal.toFixed(2)}`,
              ]
            : [
                `Exposure: ${grossExpo.toFixed(2)}    + Expo: ${posExpo.toFixed(2)}    - Expo: ${negExpo.toFixed(2)}`,
                `NetQ: ${g.totals.netQty}    Total: ${groupTotal.toFixed(2)}    A/c Balance: ${accBalance.toFixed(2)}    Outstanding: ${outstanding.toFixed(2)}`,
              ];

        const subtotalRow: (string | number)[] = [
          `Total (${g.name || g.code})`,
          '-',
          g.totals.buyQty,
          '-',
          g.totals.sellQty,
          '-',
          g.totals.netQty,
          '-',
          '-',
          groupTotal.toFixed(2),
        ];

        groups.push({
          groupTitle: groupBy === 'SCRIPT'
            ? `Name : ${g.name}    LotSize: ${g.lotSize || 1}    Code : ${g.code}`
            : `Name : ${g.name}    Code : ${g.code}`,
          rows,
          subtotalRowIndices,
          subtotalRow,
          summaryBox,
          summaryBoxLines,
        });
      });

      const grandTotalRow: (string | number)[] = [
        'GRAND TOTAL',
        '-',
        sortedGroups.reduce((acc, g) => acc + (g.totals.buyQty || 0), 0),
        '-',
        sortedGroups.reduce((acc, g) => acc + (g.totals.sellQty || 0), 0),
        '-',
        sortedGroups.reduce((acc, g) => acc + (g.totals.netQty || 0), 0),
        '-',
        '-',
        sortedGroups.reduce((acc, g) => acc + (g.totals.unrealizedPnL || 0), 0).toFixed(2),
      ];

      return {
        title,
        subtitle,
        periodLabel: 'As of Date',
        asOfDate,
        headers,
        alignments,
        groups,
        grandTotalRow,
        totalRows,
      };
    } else if (reportType === 'invoice') {
      const title = 'Client & Broker Invoice Statement';
      const subtitle = `Settlement contract billing statement for ${entityType.toLowerCase()}s`;
      const headers = ['Security / Script', 'Buy Qty', 'Sell Qty', 'Net Bill Amount'];
      const alignments: ('left' | 'right' | 'right' | 'right')[] = ['left', 'right', 'right', 'right'];

      const groups: ViewerGroup[] = [];
      let totalRows = 0;

      invoiceData?.invoices?.forEach((inv) => {
        const rows: (string | number)[][] = inv.scripts.map((s) => [
          s.securityName,
          s.totalBuyQty,
          s.totalSellQty,
          s.netAmount.toFixed(2),
        ]);
        rows.push([
          '+ Brokerage Included',
          '',
          '',
          (inv.totalBrokerage ?? 0).toFixed(2),
        ]);
        totalRows += rows.length;

        const subtotalRow: (string | number)[] = [
          `Total (${inv.entityName})`,
          inv.totalBuyQty,
          inv.totalSellQty,
          inv.netPayableOrReceivable.toFixed(2),
        ];

        groups.push({
          groupTitle: `${entityType}: ${inv.entityCode} - ${inv.entityName} | Cycle: ${inv.settlementName || invoiceData.settlementName || 'Latest'}`,
          rows,
          subtotalRow,
        });
      });

      const grandTotalRow: (string | number)[] = [
        'GRAND TOTAL',
        invoiceData?.invoices?.reduce((acc, inv) => acc + inv.totalBuyQty, 0) || 0,
        invoiceData?.invoices?.reduce((acc, inv) => acc + inv.totalSellQty, 0) || 0,
        (invoiceData?.invoices?.reduce((acc, inv) => acc + inv.netPayableOrReceivable, 0) || 0).toFixed(2),
      ];

      return {
        title,
        subtitle,
        periodLabel: 'Invoice Date',
        asOfDate,
        headers,
        alignments,
        groups,
        grandTotalRow,
        totalRows,
      };
    } else {
      // Settlement Summary (5-column layout: Account Name [CODE], Account Balance, Debit, Credit, Final Amount)
      const title = 'Financial Settlement Summary Sheet';
      const subtitle = `Consolidated counterparty settlement clearing for ${settlementSummaryData?.settlement?.name || 'Cycle'}`;
      const headers = ['Account Name', 'Account Balance', 'Debit', 'Credit', 'Final Amount'];
      const alignments: ('left' | 'right')[] = ['left', 'right', 'right', 'right', 'right'];

      const sumTotals = (rows: { ledgerBal: number; debit: number; credit: number; finalAmt: number }[]) =>
        rows.reduce(
          (acc, r) => ({
            ledgerBal: acc.ledgerBal + r.ledgerBal,
            debit: acc.debit + r.debit,
            credit: acc.credit + r.credit,
            finalAmt: acc.finalAmt + r.finalAmt,
          }),
          { ledgerBal: 0, debit: 0, credit: 0, finalAmt: 0 }
        );

      const clientMapped = (settlementSummaryData?.clientSummary?.rows || []).map((r: any) => {
        const debit = r.type === 'Dr' ? Math.abs(r.netAmount || 0) : 0;
        const credit = r.type === 'Cr' ? Math.abs(r.netAmount || 0) : 0;
        const ledgerBal = Number(r.ledgerBalance || 0);
        const finalAmt =
          r.finalAmount !== undefined ? Number(r.finalAmount) : ledgerBal + debit - credit;
        return {
          name: r.accountName,
          code: r.accountCode,
          ledgerBal,
          debit,
          credit,
          finalAmt,
        };
      });

      const brokerMapped = (settlementSummaryData?.brokerSummary?.rows || []).map((r: any) => {
        const debit = r.type === 'Dr' ? Math.abs(r.netAmount || 0) : 0;
        const credit = r.type === 'Cr' ? Math.abs(r.netAmount || 0) : 0;
        const ledgerBal = Number(r.ledgerBalance || 0);
        const finalAmt =
          r.finalAmount !== undefined ? Number(r.finalAmount) : ledgerBal + debit - credit;
        return {
          name: r.brokerName,
          code: r.brokerCode,
          ledgerBal,
          debit,
          credit,
          finalAmt,
        };
      });

      const clientTotals = sumTotals(clientMapped);
      const brokerTotals = sumTotals(brokerMapped);

      const rawVar =
        Math.round((clientTotals.debit + brokerTotals.debit - (clientTotals.credit + brokerTotals.credit)) * 100) /
        100;
      const brokRaw = (settlementSummaryData as any)?.brokerageAccountRow;
      const brokRow = brokRaw
        ? {
            name: brokRaw.name || 'Brokerage Account',
            code: 'ZZZ',
            ledgerBal: Number(brokRaw.ledgerBalance || 0),
            debit: Number(brokRaw.debit || 0),
            credit: Number(brokRaw.credit || 0),
            finalAmt: Number(brokRaw.finalAmount || 0),
          }
        : {
            name: 'Brokerage Account',
            code: 'ZZZ',
            ledgerBal: 0,
            debit: rawVar < 0 ? Math.abs(rawVar) : 0,
            credit: rawVar > 0 ? rawVar : 0,
            finalAmt: rawVar < 0 ? Math.abs(rawVar) : -rawVar,
          };

      const grandLedgerBal = clientTotals.ledgerBal + brokerTotals.ledgerBal + brokRow.ledgerBal;
      const grandDebit = clientTotals.debit + brokerTotals.debit + brokRow.debit;
      const grandCredit = clientTotals.credit + brokerTotals.credit + brokRow.credit;
      const grandFinalAmt = clientTotals.finalAmt + brokerTotals.finalAmt + brokRow.finalAmt;

      const toRow = (r: { name: string; code: string; ledgerBal: number; debit: number; credit: number; finalAmt: number }): (string | number)[] => [
        `${r.name} [${r.code}]`,
        r.ledgerBal.toFixed(2),
        r.debit > 0 ? r.debit.toFixed(2) : '-',
        r.credit > 0 ? r.credit.toFixed(2) : '-',
        r.finalAmt.toFixed(2),
      ];

      const groups: ViewerGroup[] = [
        {
          groupTitle: `Clients (${clientMapped.length})`,
          rows: clientMapped.map(toRow),
          subtotalRow: [
            'Clients Total',
            clientTotals.ledgerBal.toFixed(2),
            clientTotals.debit.toFixed(2),
            clientTotals.credit.toFixed(2),
            clientTotals.finalAmt.toFixed(2),
          ],
        },
        {
          groupTitle: `Brokers (${brokerMapped.length})`,
          rows: brokerMapped.map(toRow),
          subtotalRow: [
            'Brokers Total',
            brokerTotals.ledgerBal.toFixed(2),
            brokerTotals.debit.toFixed(2),
            brokerTotals.credit.toFixed(2),
            brokerTotals.finalAmt.toFixed(2),
          ],
        },
        {
          groupTitle: 'Brokerage Account',
          rows: [toRow(brokRow)],
        },
      ];

      const grandTotalRow: (string | number)[] = [
        'GRAND TOTAL',
        grandLedgerBal.toFixed(2),
        grandDebit.toFixed(2),
        grandCredit.toFixed(2),
        grandFinalAmt.toFixed(2),
      ];

      return {
        title,
        subtitle,
        periodLabel: 'Settlement Period',
        asOfDate: settlementSummaryData?.settlement
          ? `${formatDateToDDMMMYYYY(settlementSummaryData.settlement.fromDate)} – ${formatDateToDDMMMYYYY(settlementSummaryData.settlement.toDate)}`
          : asOfDate,
        headers,
        alignments,
        groups,
        grandTotalRow,
        totalRows: clientMapped.length + brokerMapped.length + 1,
      };
    }
  }, [reportType, groupBy, asOfDate, entityType, netPositionData, invoiceData, settlementSummaryData]);

  // Document Pages Partitioning (Portrait Sheets)
  const documentPages = useMemo((): DocumentPageChunk[] => {
    const allGroups = reportConfig.groups;
    if (allGroups.length === 0) {
      return [
        {
          pageNumber: 1,
          title: reportConfig.title,
          groups: [],
          isFirstPage: true,
          isLastPage: true,
          rowCount: 0,
        },
      ];
    }

    const pages: DocumentPageChunk[] = [];
    let currentPageNumber = 1;
    let currentGroupsForPage: ViewerGroup[] = [];
    let currentRowsOnPage = 0;

    for (let gIndex = 0; gIndex < allGroups.length; gIndex++) {
      const group = allGroups[gIndex];
      const rows = group.rows;

      if (rows.length === 0) {
        currentGroupsForPage.push(group);
        continue;
      }

      let rowIndex = 0;
      while (rowIndex < rows.length) {
        const remainingSpace = ROWS_PER_PAGE - currentRowsOnPage;
        const sliceEnd = rowIndex + remainingSpace;
        const rowSlice = rows.slice(rowIndex, sliceEnd);
        const isLastSliceOfGroup = sliceEnd >= rows.length;

        currentGroupsForPage.push({
          groupTitle: rowIndex === 0 ? group.groupTitle : `${group.groupTitle} (Cont.)`,
          rows: rowSlice,
          subtotalRow: isLastSliceOfGroup ? group.subtotalRow : undefined,
          summaryBox: isLastSliceOfGroup ? group.summaryBox : undefined,
          summaryBoxLines: isLastSliceOfGroup ? group.summaryBoxLines : undefined,
        });

        currentRowsOnPage += rowSlice.length;
        rowIndex = sliceEnd;

        // If page is full or last group finished
        if (currentRowsOnPage >= ROWS_PER_PAGE || (gIndex === allGroups.length - 1 && isLastSliceOfGroup)) {
          pages.push({
            pageNumber: currentPageNumber,
            title: currentGroupsForPage[0]?.groupTitle || `Page ${currentPageNumber}`,
            groups: currentGroupsForPage,
            isFirstPage: currentPageNumber === 1,
            isLastPage: false,
            rowCount: currentRowsOnPage,
          });

          currentPageNumber++;
          currentGroupsForPage = [];
          currentRowsOnPage = 0;
        }
      }
    }

    // Flush any leftover rows
    if (currentGroupsForPage.length > 0) {
      pages.push({
        pageNumber: currentPageNumber,
        title: currentGroupsForPage[0]?.groupTitle || `Page ${currentPageNumber}`,
        groups: currentGroupsForPage,
        isFirstPage: currentPageNumber === 1,
        isLastPage: false,
        rowCount: currentRowsOnPage,
      });
    }

    if (pages.length > 0) {
      pages[pages.length - 1].isLastPage = true;
    }

    return pages;
  }, [reportConfig]);

  const totalDocumentPages = documentPages.length;

  // Handle jump to page
  const scrollToPage = (pageNum: number) => {
    setActivePage(pageNum);
    const element = document.getElementById(`doc-sheet-page-${pageNum}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Observe active page during vertical scroll
  useEffect(() => {
    const container = viewerContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const sheets = documentPages.map((p) => ({
        pageNum: p.pageNumber,
        el: document.getElementById(`doc-sheet-page-${p.pageNumber}`),
      }));

      const scrollPos = container.scrollTop + 140;

      for (let i = sheets.length - 1; i >= 0; i--) {
        const item = sheets[i];
        if (item.el && item.el.offsetTop <= scrollPos) {
          setActivePage(item.pageNum);
          break;
        }
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [documentPages]);

  // Execute export with Portrait default
  const handleExportExecute = (config: ExportConfig) => {
    setIsExporting(true);
    try {
      const exportOptions: PdfExportOptions = {
        orientation: config.orientation || 'portrait',
        includeKpis: false,
        includeSubtotals: config.includeSubtotals,
        includeTotals: config.includeTotals,
        reportTitle: reportConfig.title,
        reportSubtitle: reportConfig.subtitle,
        periodLabel: reportConfig.periodLabel,
        asOfDate: reportConfig.asOfDate,
        filterSummary: [
          `Format: ${config.format.toUpperCase()}`,
          `Generated: ${formatDateToDDMMYY(new Date())}`,
        ],
        headers: reportConfig.headers,
        columnAlignments: reportConfig.alignments,
        groups: reportConfig.groups as PdfExportGroup[],
        grandTotalRow: reportConfig.grandTotalRow,
      };

      if (reportType === 'net-position' && netPositionData?.groups) {
        if (config.format === 'pdf') {
          downloadOpenPositionPdf({
            groups: netPositionData.groups,
            groupBy,
            asOfDate,
            expiry: expiry || undefined,
            grandTotals: {
              netQty: netPositionData.groups.reduce((s, g) => s + (g.totals?.netQty || 0), 0),
              totalMarketValue: netPositionData.summary?.totalNotionalMarketValue ?? 0,
              totalUnrealizedPnL: netPositionData.summary?.totalUnrealizedPnL ?? 0,
            },
          });
          toast.success('Open Position PDF downloaded!');
        } else {
          downloadOpenPositionCsv({
            groups: netPositionData.groups,
            groupBy,
            asOfDate,
            expiry: expiry || undefined,
          });
          toast.success('Open Position CSV exported!');
        }
        return;
      }

      if (config.format === 'pdf') {
        downloadReportPdf(exportOptions);
        toast.success('Portrait PDF Document generated and downloaded successfully!');
      } else {
        downloadReportExcel(exportOptions);
        toast.success('Excel Spreadsheet exported successfully!');
      }
      setIsExportModalOpen(false);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to export document', {
        description: err.message || 'Error occurred while creating export file.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const isLandscape = reportConfig.headers.length >= 7;

  // Close tab or back
  const handleBack = () => {
    if (typeof window !== 'undefined' && window.opener) {
      window.close();
    } else {
      router.back();
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 text-slate-800 font-body overflow-hidden antialiased select-none">
      {/* ─── 1. TOP DOCUMENT TOOLBAR (LIGHT / WHITE MODE CHROME) ─────────────── */}
      <header className="h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between shrink-0 z-30 shadow-xs">
        {/* Left: Back & Document Metadata */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition-colors cursor-pointer shrink-0"
            title="Return to application"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className={cn(
              'p-1.5 rounded-lg text-xs border transition-colors cursor-pointer shrink-0',
              isSidebarOpen
                ? 'bg-blue-50 text-[#1D4ED8] border-blue-200'
                : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200 hover:bg-slate-50'
            )}
            title={isSidebarOpen ? 'Hide Page Thumbnails' : 'Show Page Thumbnails'}
          >
            {isSidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
          </button>

          <div className="h-4 w-px bg-slate-200 shrink-0" />

          <div className="min-w-0">
            <h1 className="text-xs font-bold text-slate-900 truncate flex items-center gap-2">
              <span>{reportConfig.title}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-50 text-[#1D4ED8] border border-blue-200/80">
                {isLandscape ? 'LANDSCAPE' : 'PORTRAIT'}
              </span>
            </h1>
            <p className="text-[10px] text-slate-500 truncate hidden md:block">
              {reportConfig.periodLabel}: {reportConfig.asOfDate && (reportConfig.asOfDate.includes('–') || reportConfig.asOfDate.includes(' - ')) ? reportConfig.asOfDate : formatDateToDDMMMYYYY(reportConfig.asOfDate)} · {reportConfig.totalRows} Records
            </p>
          </div>
        </div>

        {/* Center: Page Counter & Zoom Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Page Step Navigator */}
          <div className="flex items-center bg-white rounded-lg p-0.5 border border-slate-200 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => scrollToPage(Math.max(1, activePage - 1))}
              disabled={activePage <= 1}
              className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <span className="px-2 text-[11px] font-mono text-slate-600">
              Page <strong className="text-slate-900 font-bold">{activePage}</strong> / {totalDocumentPages}
            </span>

            <button
              type="button"
              onClick={() => scrollToPage(Math.min(totalDocumentPages, activePage + 1))}
              disabled={activePage >= totalDocumentPages}
              className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />

          {/* Zoom Level */}
          <div className="hidden sm:flex items-center bg-white rounded-lg p-0.5 border border-slate-200 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(75, z - 10))}
              disabled={zoomLevel <= 75}
              className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <span className="px-1.5 text-[11px] font-mono text-slate-700 min-w-[42px] text-center font-semibold">
              {zoomLevel}%
            </span>

            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(130, z + 10))}
              disabled={zoomLevel >= 130}
              className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setZoomLevel(100)}
              className="px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 cursor-pointer border-l border-slate-200"
              title="Reset Zoom"
            >
              Fit
            </button>
          </div>
        </div>

        {/* Right: Controls & Export Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Group By selector for Net Position */}
          {reportType === 'net-position' && (
            <div className="hidden lg:flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200 text-xs shadow-2xs">
              <span className="text-slate-500 text-[11px] font-medium">Group:</span>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as GroupByDimension)}
                className="bg-transparent text-slate-800 font-semibold outline-hidden cursor-pointer text-xs"
              >
                <option value="CLIENT">Client</option>
                <option value="BROKER">Broker</option>
                <option value="SCRIPT">Script</option>
              </select>
            </div>
          )}

          {/* Refresh */}
          <button
            type="button"
            onClick={fetchReport}
            disabled={isLoading}
            className="p-1.5 rounded-lg text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 shadow-2xs transition-colors cursor-pointer"
            title="Reload report data"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin text-[#1D4ED8]')} />
          </button>

          {/* Print */}
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition-colors cursor-pointer"
            title="Print Document"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            <span>Print</span>
          </button>

          {/* Direct Excel */}
          <button
            type="button"
            onClick={() => {
              downloadReportExcel({
                reportTitle: reportConfig.title,
                reportSubtitle: reportConfig.subtitle,
                periodLabel: reportConfig.periodLabel,
                asOfDate: reportConfig.asOfDate,
                headers: reportConfig.headers,
                columnAlignments: reportConfig.alignments,
                groups: reportConfig.groups as PdfExportGroup[],
                grandTotalRow: reportConfig.grandTotalRow,
              });
              toast.success('Excel spreadsheet downloaded!');
            }}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs transition-colors cursor-pointer"
            title="Download Excel Sheet"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel</span>
          </button>

          {/* Primary Download / Export Modal */}
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0A1A4A] hover:bg-[#102E7A] text-white shadow-sm transition-all cursor-pointer"
            title="Open Download / Export Options"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </header>

      {/* ─── 2. MAIN VIEWER WORKSPACE: SIDEBAR + PAPER CANVAS ───────────────────── */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left: Collapsible Page Thumbnails Sidebar (Light Mode) */}
        {isSidebarOpen && (
          <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 z-20 print:hidden select-none transition-all duration-200 shadow-2xs">
            {/* Sidebar Header */}
            <div className="p-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Page Thumbnails</span>
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-600">
                {totalDocumentPages} pages
              </span>
            </div>

            {/* Thumbnail Cards Scroll Area */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {documentPages.map((page) => {
                const isSelected = activePage === page.pageNumber;

                return (
                  <div
                    key={page.pageNumber}
                    onClick={() => scrollToPage(page.pageNumber)}
                    className="group cursor-pointer flex flex-col items-center"
                  >
                    {/* Miniature Portrait Paper Sheet Preview */}
                    <div
                      className={cn(
                        'w-36 aspect-[1/1.414] bg-white rounded-md transition-all duration-150 p-2 relative overflow-hidden flex flex-col justify-between shadow-xs border',
                        isSelected
                          ? 'ring-2 ring-[#2652C8] border-blue-600 bg-blue-50/20 shadow-md scale-[1.02]'
                          : 'border-slate-200 opacity-80 group-hover:opacity-100 group-hover:border-slate-300 group-hover:scale-[1.01]'
                      )}
                    >
                      {/* Top Header Mockup */}
                      <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                        <div className="h-1.5 w-12 bg-slate-800 rounded-2xs" />
                        <div className="h-1 w-6 bg-blue-600 rounded-2xs" />
                      </div>

                      {/* Mockup Table Rows */}
                      <div className="space-y-1 my-1">
                        <div className="h-1.5 w-full bg-[#0A1A4A] rounded-2xs opacity-80" />
                        <div className="h-1 w-full bg-slate-200 rounded-2xs" />
                        <div className="h-1 w-5/6 bg-slate-100 rounded-2xs" />
                        <div className="h-1 w-full bg-slate-100 rounded-2xs" />
                        <div className="h-1 w-4/5 bg-slate-100 rounded-2xs" />
                        <div className="h-1 w-full bg-slate-100 rounded-2xs" />
                        <div className="h-1.5 w-full bg-blue-100 rounded-2xs" />
                      </div>

                      {/* Bottom Footer Mockup */}
                      <div className="flex items-center justify-between border-t border-slate-100 pt-1">
                        <div className="h-1 w-8 bg-slate-300 rounded-2xs" />
                        <span className="text-[8px] font-mono font-bold text-slate-500">
                          {page.pageNumber}
                        </span>
                      </div>

                      {/* Active Page Badge Overlay */}
                      {isSelected && (
                        <div className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#2652C8] ring-2 ring-white" />
                      )}
                    </div>

                    {/* Page Label & Title */}
                    <div className="mt-1.5 flex items-center justify-between w-full px-2 text-[11px]">
                      <span className={cn('font-mono font-bold', isSelected ? 'text-[#1D4ED8]' : 'text-slate-600')}>
                        Page {page.pageNumber}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate max-w-[120px]" title={page.title}>
                        {page.title.replace(/^.*:\s*/, '')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Right: Document Reading Canvas with Stacked Portrait Paper Sheets */}
        <main
          ref={viewerContainerRef}
          className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-100/90 flex flex-col items-center print:bg-white print:p-0 print:overflow-visible"
        >
          {/* Zoom Wrapper */}
          <div
            style={{
              transform: `scale(${zoomLevel / 100})`,
              transformOrigin: 'top center',
              transition: 'transform 0.15s ease-out',
            }}
            className={cn(
              'flex flex-col items-center space-y-8 print:space-y-0 print:transform-none w-full',
              isLandscape ? 'max-w-[1123px]' : 'max-w-[794px]'
            )}
          >
            {isLoading ? (
              <div className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-md p-10 space-y-6 min-h-[720px]">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-5 w-64" />
                  </div>
                  <Skeleton className="h-12 w-36 rounded-xl" />
                </div>
                <div className="space-y-3">
                  <Skeleton className="h-8 w-full rounded-lg" />
                  {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                    <Skeleton key={i} className="h-9 w-full rounded-lg" />
                  ))}
                </div>
              </div>
            ) : (
              documentPages.map((page) => (
              <article
                key={page.pageNumber}
                id={`doc-sheet-page-${page.pageNumber}`}
                className={cn(
                  'w-full bg-white text-slate-900 shadow-md rounded-2xl border border-slate-200/90 flex flex-col justify-between print:shadow-none print:border-none print:rounded-none print:w-full print:h-screen print:page-break-after-always',
                  isLandscape ? 'min-h-[794px] p-6 sm:p-8' : 'min-h-[1123px] p-8 sm:p-10'
                )}
              >
                <div>
                  {/* ── Document Page Header ── */}
                  <header className="border-b border-slate-200 pb-4 mb-5">
                    <div className="flex items-start justify-between gap-4">
                      {/* Left: Brand & Title */}
                      <div>
                        <div className="flex items-center gap-2">
                          <img
                            src="/brand/fintrack-logo-mark.png"
                            alt="FinTrack"
                            className="size-6 rounded-md object-cover shadow-2xs shrink-0"
                          />
                          <div>
                            <div className="text-xs font-black tracking-wider text-[#0A1A4A] uppercase">
                              FINTRACK FINANCIAL SYSTEMS
                            </div>
                            <div className="text-[9px] text-slate-400 font-semibold tracking-wider uppercase">
                              Institutional Accounting & Settlement Engine
                            </div>
                          </div>
                        </div>

                        <h2 className="text-base font-bold text-slate-900 mt-2 tracking-tight">
                          {reportConfig.title}
                        </h2>
                        <p className="text-[11px] text-slate-500 font-medium">
                          {reportConfig.subtitle}
                        </p>
                      </div>

                      {/* Right: Date & Verification Stamp */}
                      <div className="text-right text-[11px] space-y-0.5 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 shrink-0 font-sans shadow-2xs">
                        <div>
                          <span className="text-slate-500">{reportConfig.periodLabel}:</span>{' '}
                          <strong className="text-slate-900 font-mono font-bold whitespace-nowrap">
                            {reportConfig.asOfDate && (reportConfig.asOfDate.includes('–') || reportConfig.asOfDate.includes(' - ')) ? reportConfig.asOfDate : formatDateToDDMMMYYYY(reportConfig.asOfDate)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Generated:</span>{' '}
                          <span className="text-slate-700 font-mono whitespace-nowrap">{formatDateToDDMMYY(new Date())}</span>
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-700 flex items-center justify-end gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Audited Ledger</span>
                        </div>
                      </div>
                    </div>
                  </header>

                  {/* ── Document Page Data Table (Never horizontally scrolls on PDF sheet!) ── */}
                  <div className="overflow-hidden rounded-lg border border-slate-200 mb-4">
                    <table className="w-full text-[10px] border-collapse">
                      <thead>
                        <tr className="bg-[#0A1A4A] text-white">
                          {reportConfig.headers.map((h, hIdx) => {
                            const align = reportConfig.alignments[hIdx] || 'left';
                            return (
                              <th
                                key={hIdx}
                                className={cn(
                                  'py-1.5 px-2 font-bold tracking-wide uppercase text-[9.5px] leading-tight',
                                  align === 'right' && 'text-right',
                                  align === 'center' && 'text-center',
                                  align === 'left' && 'text-left'
                                )}
                              >
                                {h}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {page.groups.map((group, grpIdx) => (
                          <React.Fragment key={grpIdx}>
                            {/* Section Group Header */}
                            {group.groupTitle && (
                              <tr className="bg-slate-50/90 font-bold border-y border-slate-200">
                                <td
                                  colSpan={reportConfig.headers.length}
                                  className="py-1.5 px-2 text-[10px] font-bold text-slate-800 uppercase tracking-wide"
                                >
                                  {group.groupTitle}
                                </td>
                              </tr>
                            )}

                            {/* Data Rows */}
                            {group.rows.map((row, rIdx) => {
                              const isInlineSubtotal = Boolean(group.subtotalRowIndices?.includes(rIdx));
                              return (
                                <tr
                                  key={rIdx}
                                  className={cn(
                                    'transition-colors border-b',
                                    isInlineSubtotal
                                      ? 'bg-blue-50/70 font-bold border-t border-b border-blue-200/90 text-slate-900'
                                      : 'hover:bg-blue-50/40 border-slate-100'
                                  )}
                                >
                                  {row.map((cell, cIdx) => {
                                    const align = reportConfig.alignments[cIdx] || 'left';
                                    const isNumeric = typeof cell === 'number' || (!isNaN(Number(cell)) && cell !== '-' && cell !== '');
                                    const numVal = isNumeric ? Number(cell) : null;

                                    return (
                                      <td
                                        key={cIdx}
                                        className={cn(
                                          'py-1.5 px-2 leading-tight',
                                          align === 'right' && 'text-right font-mono tabular-nums whitespace-nowrap',
                                          align === 'center' && 'text-center font-mono whitespace-nowrap',
                                          align === 'left' && 'text-left break-words',
                                          isInlineSubtotal && cIdx === 0 && 'text-blue-900 font-bold',
                                          numVal !== null && numVal < 0 && 'text-rose-600 font-semibold',
                                          numVal !== null && numVal > 0 && cIdx === row.length - 1 && 'text-emerald-600 font-semibold',
                                          cell === '-' && 'text-slate-300 text-center'
                                        )}
                                      >
                                        {cell}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}

                            {/* Subtotal Row */}
                            {group.subtotalRow && (
                              <tr className="bg-slate-100/80 font-bold border-t border-b border-slate-200">
                                {group.subtotalRow.map((cell, sIdx) => {
                                  const align = reportConfig.alignments[sIdx] || 'left';
                                  return (
                                    <td
                                      key={sIdx}
                                      className={cn(
                                        'py-1.5 px-2 text-slate-900 font-bold',
                                        align === 'right' && 'text-right font-mono tabular-nums whitespace-nowrap',
                                        align === 'center' && 'text-center font-mono whitespace-nowrap',
                                        align === 'left' && 'text-left font-semibold text-slate-800 break-words'
                                      )}
                                    >
                                      {cell}
                                    </td>
                                  );
                                })}
                              </tr>
                            )}
                          </React.Fragment>
                        ))}

                        {/* Grand Total on Last Page */}
                        {page.isLastPage && reportConfig.grandTotalRow && (
                          <tr className="border-t-2 border-slate-900 bg-[#0A1A4A] text-white font-black">
                            {reportConfig.grandTotalRow.map((cell, gIdx) => {
                              const align = reportConfig.alignments[gIdx] || 'left';
                              return (
                                <td
                                  key={gIdx}
                                  className={cn(
                                    'py-2 px-2 font-black text-[10px]',
                                    align === 'right' && 'text-right font-mono tabular-nums whitespace-nowrap',
                                    align === 'center' && 'text-center font-mono whitespace-nowrap',
                                    align === 'left' && 'text-left font-black tracking-wide uppercase break-words'
                                  )}
                                >
                                  {cell}
                                </td>
                              );
                            })}
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* ── Financial Exposure Summary Cards (Matching Image 3 & 4) ── */}
                  {page.groups.some((g) => g.summaryBox) && (
                    <div className="space-y-3 mb-4">
                      {page.groups.map(
                        (g, gIdx) =>
                          g.summaryBox && (
                            <div
                              key={gIdx}
                              className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1.5 shadow-2xs font-mono"
                            >
                              <div className="flex items-center justify-between text-slate-700 font-semibold border-b border-slate-200/80 pb-1">
                                <span>
                                  Exposure: <strong className="text-slate-900">{g.summaryBox.grossExposure.toFixed(2)}</strong>
                                </span>
                                <span>
                                  + Expo: <strong className="text-emerald-700">{g.summaryBox.positiveExposure.toFixed(2)}</strong>
                                </span>
                                <span>
                                  - Expo: <strong className="text-rose-700">{g.summaryBox.negativeExposure.toFixed(2)}</strong>
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-slate-600">
                                <span>
                                  NetQ: <strong className="text-slate-900">{g.summaryBox.netQty}</strong>
                                </span>
                                <span>
                                  + Q: <strong className="text-emerald-700">{g.summaryBox.positiveQty}</strong>
                                </span>
                                <span>
                                  - Q: <strong className="text-rose-700">{g.summaryBox.negativeQty}</strong>
                                </span>
                              </div>
                              <div className="flex items-center justify-between pt-1 border-t border-slate-200/80 font-bold">
                                <span>
                                  Total:{' '}
                                  <span className={cn(g.summaryBox.totalMtm >= 0 ? 'text-emerald-700' : 'text-rose-700')}>
                                    {g.summaryBox.totalMtm >= 0 ? 'Cr.' : 'Dr.'} {Math.abs(g.summaryBox.totalMtm).toFixed(2)}
                                  </span>
                                </span>
                                {groupBy !== 'SCRIPT' && (
                                  <>
                                    <span>
                                      A/c Balance:{' '}
                                      <span className={cn(g.summaryBox.accountBalance >= 0 ? 'text-emerald-700' : 'text-rose-700')}>
                                        {g.summaryBox.accountBalance >= 0 ? 'Cr.' : 'Dr.'} {Math.abs(g.summaryBox.accountBalance).toFixed(2)}
                                      </span>
                                    </span>
                                    <span className={cn(g.summaryBox.outstanding >= 0 ? 'text-emerald-700' : 'text-rose-700')}>
                                      Outstanding: {g.summaryBox.outstanding >= 0 ? 'Cr.' : 'Dr.'} {Math.abs(g.summaryBox.outstanding).toFixed(2)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          )
                      )}
                    </div>
                  )}
                </div>

                {/* ── Document Page Footer ── */}
                <footer className="border-t border-slate-200 pt-3 mt-4 text-[10px] text-slate-500 flex items-center justify-between font-mono">
                  <div>
                    Generated by <strong className="text-slate-700">FinTrack Accounting Systems</strong> · Audited Document
                  </div>
                  <div className="font-sans font-semibold text-slate-400 uppercase tracking-widest text-[9px]">
                    Strictly Confidential
                  </div>
                  <div className="font-bold text-slate-800">
                    Page {page.pageNumber} of {totalDocumentPages}
                  </div>
                </footer>
              </article>
              ))
            )}
          </div>
        </main>
      </div>

      {/* ─── 3. PRE-DOWNLOAD EXPORT MODAL ────────────────────────────────────── */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        reportTitle={reportConfig.title}
        totalRowsCount={reportConfig.totalRows}
        currentPageRowsCount={reportConfig.totalRows}
        onConfirmExport={handleExportExecute}
        isExporting={isExporting}
      />
    </div>
  );
}
