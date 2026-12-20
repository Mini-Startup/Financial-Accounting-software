'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { RefreshCw, ArrowRight } from 'lucide-react';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { formatDisplayDate, getLocalISODate } from '@/utils/formatters';
import { ReportHeader } from '@/components/reports/ReportHeader';
import { MarketLotFallbackAlert } from '@/components/reports/MarketLotFallbackAlert';
import { Alert } from '@/components/ui/Alert';
import { Skeleton } from '@/components/ui/Skeleton';
import { ReportControlsBar } from '@/components/reports/ReportControlsBar';
import { NetPositionCards } from '@/components/reports/NetPositionCards';
import { NetPositionTable } from '@/components/reports/NetPositionTable';
import {
  downloadOpenPositionPdf,
  downloadOpenPositionCsv,
} from '@/lib/reports/openPositionExport';
import { NetPositionReportResponse, GroupByDimension } from '@/components/reports/types';
import { DropdownOption } from '@/components/ui/UniversalDropdown';
import { UniversalPageDropzone } from '@/components/ui/UniversalPageDropzone';
import { TradeImportModal } from '@/components/trades/TradeImportModal';
import { useRouter } from 'next/navigation';

export default function NetPositionReportPage() {
  const router = useRouter();
  const [isTradeImportOpen, setIsTradeImportOpen] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [groupBy, setGroupBy] = useState<GroupByDimension>('CLIENT');
  const [asOfDate, setAsOfDate] = useState<string>(() => getLocalISODate());
  const [accountId, setAccountId] = useState<string>('');
  const [brokerId, setBrokerId] = useState<string>('');
  const [scriptId, setScriptId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [reportData, setReportData] = useState<NetPositionReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [clientOptions, setClientOptions] = useState<DropdownOption[]>([]);
  const [brokerOptions, setBrokerOptions] = useState<DropdownOption[]>([]);
  const [scriptOptions, setScriptOptions] = useState<DropdownOption[]>([]);

  useEffect(() => {
    async function loadDropdowns() {
      try {
        const [accRes, scrRes] = await Promise.all([
          apiFetch('/account-masters'),
          apiFetch('/scripts'),
        ]);

        if (accRes.ok) {
          const accs = await accRes.json();
          if (Array.isArray(accs)) {
            const isBrokerGroup = (a: any) => {
              const g = String(a.group?.name || '').toUpperCase();
              return g.includes('BROKER') || g.includes('CREDITOR');
            };
            // Fix B3: properly exclude broker accounts from client dropdown (removed `|| true`)
            const clients = accs
              .filter((a: any) => !isBrokerGroup(a))
              .map((a: any) => ({
                value: a.id,
                label: `${a.code} — ${a.name}`,
              }));
            setClientOptions(clients);

            const brokers = accs
              .filter((a: any) => isBrokerGroup(a))
              .map((a: any) => ({
                value: a.id,
                label: `${a.code} — ${a.name}`,
              }));
            setBrokerOptions(brokers);
          }
        }

        if (scrRes.ok) {
          const scrs = await scrRes.json();
          if (Array.isArray(scrs)) {
            setScriptOptions(
              scrs.map((s: any) => ({
                value: s.id,
                label: s.fullName || s.shortName || s.symbol || s.id,
              }))
            );
          }
        }
      } catch (err) {
        console.warn('Failed to load filter options:', err);
      }
    }
    loadDropdowns();
  }, []);

  const abortRef = useRef<AbortController | null>(null);

  const fetchReport = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('groupBy', groupBy);
      if (asOfDate) params.set('asOfDate', asOfDate);
      if (accountId) params.set('accountId', accountId);
      if (brokerId) params.set('brokerId', brokerId);
      if (scriptId) params.set('scriptId', scriptId);

      const res = await apiFetch(`/reports/net-position?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      const data: NetPositionReportResponse = await res.json();
      if (!controller.signal.aborted) {
        setReportData(data);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      notify.error('Failed to load Open Position Report', {
        description: (err as Error).message,
      });
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [groupBy, asOfDate, accountId, brokerId, scriptId]);

  useEffect(() => {
    fetchReport();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchReport]);

  const filteredGroups = useMemo(() => {
    if (!reportData?.groups) return [];
    if (!searchTerm.trim()) return reportData.groups;

    const term = searchTerm.toLowerCase();
    return reportData.groups
      .map((g) => {
        const matchesGroup =
          g.code.toLowerCase().includes(term) || g.name.toLowerCase().includes(term);

        if (matchesGroup) return g;

        const matchingPositions = g.positions.filter(
          (p) =>
            p.securityName.toLowerCase().includes(term) ||
            p.scriptFullName.toLowerCase().includes(term) ||
            p.scriptShortName.toLowerCase().includes(term)
        );

        if (matchingPositions.length > 0) {
          return { ...g, positions: matchingPositions };
        }
        return null;
      })
      .filter((g): g is typeof reportData.groups[0] => g !== null);
  }, [reportData, searchTerm]);

  const handleExportExcel = async () => {
    if (!reportData || !reportData.groups) {
      notify.error('No data available to export');
      return;
    }

    await downloadOpenPositionCsv({
      groups: reportData.groups,
      groupBy,
      asOfDate,
    });
    notify.success('Open Position Report exported to Excel');
  };

  const handlePreviewReport = () => {
    const params = new URLSearchParams();
    params.set('type', 'net-position');
    params.set('groupBy', groupBy);
    if (asOfDate) params.set('asOfDate', asOfDate);
    if (accountId) params.set('entityId', accountId);
    if (brokerId) params.set('brokerId', brokerId);
    if (scriptId) params.set('scriptId', scriptId);
    window.open(`/report-viewer?${params.toString()}`, '_blank');
  };

  const handleExportPdf = () => {
    if (!reportData?.groups || reportData.groups.length === 0) {
      notify.error('No position data available to export');
      return;
    }
    downloadOpenPositionPdf({
      groups: reportData.groups,
      groupBy,
      asOfDate,
      grandTotals: {
        netQty: reportData.groups.reduce((s, g) => s + (g.totals.netQty || 0), 0),
        totalMarketValue: reportData.summary?.totalNotionalMarketValue ?? null,
        totalUnrealizedPnL: reportData.summary?.totalUnrealizedPnL ?? null,
      },
    });
    notify.success('Open Position Report downloaded as PDF');
  };

  const handleResetFilters = () => {
    setAccountId('');
    setBrokerId('');
    setScriptId('');
    setSearchTerm('');
    setAsOfDate(getLocalISODate());
  };

  const handlePageFileDrop = (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.includes('position') || lower.includes('closing') || lower.includes('open_pos')) {
      notify.info('Redirecting to Closing Rates…', {
        description: `Importing ${file.name} for position reconciliation.`,
      });
      router.push('/closing-rates?import=true');
    } else {
      setDroppedFile(file);
      setIsTradeImportOpen(true);
    }
  };

  const primaryCurrency = reportData?.groups?.[0]?.positions?.[0]?.currencyCode || 'USD';
  const missingRatesCount = reportData?.summary?.missingClosingRatesCount ?? 0;
  const formattedRateDatesUsed = (reportData?.closingRateDatesUsed || [])
    .map((d) => formatDisplayDate(d))
    .filter(Boolean);
  const formattedAvailDates = (reportData?.availableClosingRateDates || [])
    .map((d) => formatDisplayDate(d))
    .filter(Boolean);

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto w-full">
      <UniversalPageDropzone
        onFileDrop={handlePageFileDrop}
        title="Drop file to import"
        subtitle="Drop trade file or closing rates CSV anywhere to start import"
      />

      <ReportHeader
        title="Open Position Report"
        subtitle="Live open positions, exposures, and mark-to-market valuations"
        periodLabel="As of"
        asOfDate={reportData?.asOfDate || asOfDate}
        isLoading={isLoading}
        onRefresh={fetchReport}
        onPreviewReport={handlePreviewReport}
        onExportPdf={handleExportPdf}
        onExportCsv={handleExportExcel}
        csvLabel="Export Excel (.xlsx)"
      />

      <MarketLotFallbackAlert scripts={reportData?.lotFallbackScripts} />

      <ReportControlsBar
        groupBy={groupBy}
        onGroupByChange={(dim) => setGroupBy(dim)}
        asOfDate={asOfDate}
        onAsOfDateChange={setAsOfDate}
        clientId={accountId}
        onClientChange={setAccountId}
        clientOptions={clientOptions}
        brokerId={brokerId}
        onBrokerChange={setBrokerId}
        brokerOptions={brokerOptions}
        scriptId={scriptId}
        onScriptChange={setScriptId}
        scriptOptions={scriptOptions}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Filter rows…"
        onResetFilters={handleResetFilters}
      />

      {/* Closing rate status / missing rate warning banner */}
      {reportData && missingRatesCount > 0 ? (
        <Alert
          variant="warning"
          title={`${missingRatesCount} open position${missingRatesCount === 1 ? '' : 's'} missing closing rate${missingRatesCount === 1 ? '' : 's'}`}
          action={
            <Link
              href="/closing-rates"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#93370D] hover:underline whitespace-nowrap"
            >
              <span>Add closing rates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          }
        >
          No closing rate found on or after {formatDisplayDate(reportData.asOfDate)} for{' '}
          <span className="tabular-nums font-medium">{missingRatesCount}</span> open contract
          {missingRatesCount === 1 ? '' : 's'}. Affected exposure and P&amp;L show{' '}
          <span className="font-medium">— Pending</span>.
        </Alert>
      ) : reportData && formattedRateDatesUsed.length > 0 ? (
        <div className="flex items-center justify-between gap-3 text-[12px] text-[#475569] flex-wrap">
          <span>
            Closing rate date used:{' '}
            <strong className="text-[#0F172A] tabular-nums">
              {formattedRateDatesUsed.join(', ')}
            </strong>
          </span>
          {isLoading && (
            <span className="inline-flex items-center gap-1.5 text-[#2358D5] font-medium">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Updating…</span>
            </span>
          )}
        </div>
      ) : reportData && formattedAvailDates.length > 0 ? (
        <div className="text-[12px] text-[#475569]">
          Closing rates available:{' '}
          <strong className="text-[#0F172A] tabular-nums">
            {formattedAvailDates.join(', ')}
          </strong>
        </div>
      ) : null}

      {/* KPI cards */}
      {isLoading && !reportData ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[104px] bg-white border border-[#E2E8F0] rounded-[12px] p-4 space-y-2.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          ))}
        </div>
      ) : reportData ? (
        <NetPositionCards summary={reportData.summary} currencyCode={primaryCurrency} />
      ) : null}

      {/* Table with subtle refetch dimming */}
      <div className={isLoading && reportData ? 'opacity-60 transition-opacity' : undefined}>
        <NetPositionTable
          groups={filteredGroups}
          asOfDate={reportData?.asOfDate}
          openTradesMinDate={reportData?.openTradesMinDate}
          openTradesMaxDate={reportData?.openTradesMaxDate}
          isLoading={isLoading && !reportData}
        />
      </div>

      <TradeImportModal
        isOpen={isTradeImportOpen}
        onClose={() => {
          setIsTradeImportOpen(false);
          setDroppedFile(null);
        }}
        initialFile={droppedFile}
        onComplete={() => {
          setIsTradeImportOpen(false);
          setDroppedFile(null);
          fetchReport();
        }}
      />
    </div>
  );
}
