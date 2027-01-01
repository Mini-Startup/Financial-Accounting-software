'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { RefreshCw, ExternalLink, Download, FileText } from 'lucide-react';
import { notify as toast } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { formatDateToDDMMMYYYY } from '@/utils/dateUtils';
import { useTopBar } from '@/context/TopBarContext';
import { MarketLotFallbackAlert } from '@/components/reports/MarketLotFallbackAlert';
import { Skeleton } from '@/components/ui/Skeleton';
import { ReportControlsBar } from '@/components/reports/ReportControlsBar';
import { NetPositionCards } from '@/components/reports/NetPositionCards';
import { NetPositionTable } from '@/components/reports/NetPositionTable';
import {
  downloadOpenPositionPdf,
  downloadOpenPositionCsv,
  sortOpenPositionGroups,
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
  const [asOfDate, setAsOfDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [accountId, setAccountId] = useState<string>('');
  const [brokerId, setBrokerId] = useState<string>('');
  const [scriptId, setScriptId] = useState<string>('');
  const [expiry, setExpiry] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [reportData, setReportData] = useState<NetPositionReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const { setTopBar, resetTopBar } = useTopBar();
  useEffect(() => {
    setTopBar({ title: 'Open Position Report' });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  // Filter options for dropdowns
  const [clientOptions, setClientOptions] = useState<DropdownOption[]>([]);
  const [brokerOptions, setBrokerOptions] = useState<DropdownOption[]>([]);
  const [scriptOptions, setScriptOptions] = useState<DropdownOption[]>([]);
  const [availableExpiries, setAvailableExpiries] = useState<string[]>([]);

  // Fetch reference dropdown data on mount
  useEffect(() => {
    async function loadDropdowns() {
      try {
        const [accRes, scrRes] = await Promise.all([
          apiFetch('/account-masters/options'),
          apiFetch('/scripts/options'),
        ]);

        if (accRes.ok) {
          const accPayload = await accRes.json();
          const accs = Array.isArray(accPayload) ? accPayload : Array.isArray(accPayload?.data) ? accPayload.data : [];
          if (Array.isArray(accs)) {
            const clients = accs
              .filter((a: any) => {
                const g = (a.group?.name || '').toUpperCase();
                return g.includes('DEBTOR') || g.includes('CLIENT');
              })
              .map((a: any) => ({
                value: a.id,
                label: `${a.code} - ${a.name}`,
              }));
            setClientOptions(clients);

            const brokers = accs
              .filter((a: any) => {
                const g = (a.group?.name || '').toUpperCase();
                return g.includes('CREDITOR') || g.includes('BROKER');
              })
              .map((a: any) => ({
                value: a.id,
                label: `${a.code} - ${a.name}`,
              }));
            setBrokerOptions(brokers);
          }
        }

        if (scrRes.ok) {
          const scrPayload = await scrRes.json();
          const scrs = Array.isArray(scrPayload) ? scrPayload : Array.isArray(scrPayload?.data) ? scrPayload.data : [];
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

  // Fetch report data
  const fetchReport = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setReportData(null);
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('groupBy', groupBy);
      if (asOfDate) params.set('asOfDate', asOfDate);
      if (accountId) params.set('accountId', accountId);
      if (brokerId) params.set('brokerId', brokerId);
      if (scriptId) params.set('scriptId', scriptId);
      if (expiry) params.set('expiry', expiry);

      const res = await apiFetch(`/reports/net-position?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      const data: NetPositionReportResponse = await res.json();
      if (!controller.signal.aborted) {
        setReportData(data);
        if (Array.isArray(data.availableExpiryDates)) {
          setAvailableExpiries(data.availableExpiryDates);
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      toast.error('Failed to load Open Position Report', {
        description: (err as Error).message,
      });
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [groupBy, asOfDate, accountId, brokerId, scriptId, expiry]);

  useEffect(() => {
    fetchReport();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchReport]);

  // Client-side search filtering across groups and positions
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
          return {
            ...g,
            positions: matchingPositions,
          };
        }
        return null;
      })
      .filter((g): g is typeof reportData.groups[0] => g !== null);
  }, [reportData, searchTerm]);

  const expiryOptions = useMemo<DropdownOption[]>(
    () => availableExpiries.map((d) => ({ value: d, label: d })),
    [availableExpiries]
  );

  // Excel Export Handler
  const handleExportCsv = async () => {
    if (!reportData || !reportData.groups) {
      toast.error('No data available to export');
      return;
    }

    await downloadOpenPositionCsv({
      groups: reportData.groups,
      groupBy,
      asOfDate,
      expiry: expiry || undefined,
    });
    toast.success('Open Position Report exported to Excel (.xlsx)');
  };

  const handlePreviewReport = () => {
    const params = new URLSearchParams();
    params.set('type', 'net-position');
    params.set('groupBy', groupBy);
    if (asOfDate) params.set('asOfDate', asOfDate);
    if (accountId) params.set('entityId', accountId);
    if (brokerId) params.set('brokerId', brokerId);
    if (scriptId) params.set('scriptId', scriptId);
    if (expiry) params.set('expiry', expiry);
    window.open(`/report-viewer?${params.toString()}`, '_blank');
  };

  const handleExportPdf = () => {
    if (!reportData?.groups || reportData.groups.length === 0) {
      toast.error('No position data available to export');
      return;
    }
    downloadOpenPositionPdf({
      groups: reportData.groups,
      groupBy,
      asOfDate,
      expiry: expiry || undefined,
      grandTotals: {
        netQty: reportData.groups.reduce((s, g) => s + (g.totals.netQty || 0), 0),
        totalMarketValue: reportData.summary?.totalNotionalMarketValue ?? 0,
        totalUnrealizedPnL: reportData.summary?.totalUnrealizedPnL ?? 0,
      },
    });
    toast.success('Open Position Report downloaded as PDF');
  };

  const handleResetFilters = () => {
    setAccountId('');
    setBrokerId('');
    setScriptId('');
    setExpiry('');
    setSearchTerm('');
    setAsOfDate(new Date().toISOString().split('T')[0]);
  };

  const handlePageFileDrop = (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.includes('position') || lower.includes('closing') || lower.includes('open_pos')) {
      toast.info('Redirecting to Closing Rates & Position Verification...', {
        description: `Importing ${file.name} for position reconciliation.`,
      });
      router.push('/closing-rates?import=true');
    } else {
      setDroppedFile(file);
      setIsTradeImportOpen(true);
    }
  };

  return (
    <div className="w-full h-full min-h-0 flex flex-col gap-3 p-3 overflow-hidden">
      {/* Universal Drag & Drop File Listener on Open Position page */}
      <UniversalPageDropzone
        onFileDrop={handlePageFileDrop}
        title="Drop File to Import"
        subtitle="Drop trade file or open position CSV anywhere to start import & validation"
      />

      {/* ─── PINNED HEADER: COMPACT ACTIONS + CONTROLS BAR ─────────────────── */}
      <div className="shrink-0 relative z-30 space-y-3">
      {/* ─── COMPACT ACTION STRIP (Heading lives in TopBar) ───────────────── */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-medium text-slate-700">
            As of <strong className="font-mono text-slate-900">{formatDateToDDMMMYYYY(reportData?.asOfDate || asOfDate)}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={fetchReport}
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
            <span>Excel</span>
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

      <MarketLotFallbackAlert scripts={reportData?.lotFallbackScripts} />

      {/* ─── CONTROLS BAR ──────────────────────────────────────────────────── */}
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
        expiry={expiry}
        onExpiryChange={setExpiry}
        expiryOptions={expiryOptions}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Filter entities or securities..."
        onResetFilters={handleResetFilters}
      />
      </div>

      {/* ─── SCROLLABLE REPORT BODY ────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
      {/* ─── STATUS & CLOSING RATE INDICATOR ───────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {reportData && (
          <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
            {reportData.closingRateDatesUsed && reportData.closingRateDatesUsed.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-[#2652C8] border border-blue-200/80 font-semibold whitespace-nowrap">
                Closing Rate Date Used: {reportData.closingRateDatesUsed.join(', ')}
              </span>
            ) : reportData.availableClosingRateDates && reportData.availableClosingRateDates.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-[#2652C8] border border-blue-200/80 font-semibold whitespace-nowrap">
                Closing Rates Available: {reportData.availableClosingRateDates.join(', ')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 font-semibold whitespace-nowrap">
                Closing Rate Date Used: None (no closing rate on or after {reportData.asOfDate})
              </span>
            )}
          </div>
        )}

        {isLoading && (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-[#2652C8] border border-blue-200 text-xs font-semibold">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Updating Open Position Report…</span>
          </div>
        )}
      </div>

      {/* ─── KPI METRIC CARDS ──────────────────────────────────────────────── */}
      {isLoading || !reportData ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          ))}
        </div>
      ) : (
        <NetPositionCards summary={reportData.summary} />
      )}

      {/* ─── POSITION TREE TABLE ───────────────────────────────────────────── */}
      {isLoading ? (
        <div className="space-y-4">
          <div className="h-10 bg-white border border-slate-200/90 rounded-xl px-4 flex items-center justify-between">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3.5 w-28" />
          </div>
          {[0, 1].map((cardIdx) => (
            <div key={cardIdx} className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-4 w-32" />
              </div>
              <div className="p-4 space-y-2.5">
                {[0, 1, 2, 3].map((rowIdx) => (
                  <div key={rowIdx} className="grid grid-cols-6 gap-4">
                    <Skeleton className="h-4 col-span-2" />
                    <Skeleton className="h-4" />
                    <Skeleton className="h-4" />
                    <Skeleton className="h-4" />
                    <Skeleton className="h-4" />
                  </div>
                ))}
              </div>
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-between">
                <Skeleton className="h-3.5 w-64" />
                <Skeleton className="h-3.5 w-48" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <NetPositionTable
          groups={filteredGroups}
          asOfDate={reportData?.asOfDate}
          openTradesMinDate={reportData?.openTradesMinDate}
          openTradesMaxDate={reportData?.openTradesMaxDate}
          isLoading={false}
        />
      )}
      </div>

      {/* Trade Import Modal (Mounted if trades file dropped on open position report) */}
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
