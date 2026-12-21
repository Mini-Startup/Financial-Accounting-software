'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/utils/apiClient';
import { formatDateToDDMMYY } from '@/utils/dateUtils';
import { ReportHeader } from '@/components/reports/ReportHeader';
import { MarketLotFallbackAlert } from '@/components/reports/MarketLotFallbackAlert';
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
          apiFetch('/account-masters'),
          apiFetch('/scripts'),
        ]);

        if (accRes.ok) {
          const accs = await accRes.json();
          if (Array.isArray(accs)) {
            const clients = accs
              .filter((a: any) => a.group?.name?.toUpperCase()?.includes('CLIENT') || true)
              .map((a: any) => ({
                value: a.id,
                label: `${a.code} - ${a.name}`,
              }));
            setClientOptions(clients);

            const brokers = accs
              .filter((a: any) => a.group?.name?.toUpperCase()?.includes('BROKER'))
              .map((a: any) => ({
                value: a.id,
                label: `${a.code} - ${a.name}`,
              }));
            setBrokerOptions(brokers.length > 0 ? brokers : clients);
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
    <div className="space-y-6 max-w-[1600px] mx-auto">
      {/* Universal Drag & Drop File Listener on Open Position page */}
      <UniversalPageDropzone
        onFileDrop={handlePageFileDrop}
        title="Drop File to Import"
        subtitle="Drop trade file or open position CSV anywhere to start import & validation"
      />

      {/* ─── HEADER ────────────────────────────────────────────────────────── */}
      <ReportHeader
        title="Open Position Report (Net Position)"
        subtitle="Live open positions, contract exposures, and mark-to-market valuations"
        periodLabel="As of Date"
        asOfDate={reportData?.asOfDate || asOfDate}
        isLoading={isLoading}
        onRefresh={fetchReport}
        onPreviewReport={handlePreviewReport}
        onExportPdf={handleExportPdf}
        onExportCsv={handleExportCsv}
        csvLabel="Export as Excel (.xlsx)"
      />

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
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-[#2652C8] border border-blue-200 text-xs font-semibold animate-pulse">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Updating Open Position Report…</span>
          </div>
        )}
      </div>

      {/* ─── KPI METRIC CARDS ──────────────────────────────────────────────── */}
      {isLoading || !reportData ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="h-3 w-24 bg-slate-200 rounded" />
              <div className="h-6 w-32 bg-slate-200 rounded" />
              <div className="h-2.5 w-20 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <NetPositionCards summary={reportData.summary} />
      )}

      {/* ─── POSITION TREE TABLE ───────────────────────────────────────────── */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-10 bg-white border border-slate-200/90 rounded-xl px-4 flex items-center justify-between">
            <div className="h-3.5 w-36 bg-slate-200 rounded" />
            <div className="h-3.5 w-28 bg-slate-200 rounded" />
          </div>
          {[0, 1].map((cardIdx) => (
            <div key={cardIdx} className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="h-4 w-56 bg-slate-200 rounded" />
                <div className="h-4 w-32 bg-slate-200 rounded" />
              </div>
              <div className="p-4 space-y-2.5">
                {[0, 1, 2, 3].map((rowIdx) => (
                  <div key={rowIdx} className="grid grid-cols-6 gap-4">
                    <div className="h-4 bg-slate-100 rounded col-span-2" />
                    <div className="h-4 bg-slate-100 rounded" />
                    <div className="h-4 bg-slate-100 rounded" />
                    <div className="h-4 bg-slate-100 rounded" />
                    <div className="h-4 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-between">
                <div className="h-3.5 w-64 bg-slate-200 rounded" />
                <div className="h-3.5 w-48 bg-slate-200 rounded" />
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
