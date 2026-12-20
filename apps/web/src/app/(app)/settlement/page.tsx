'use client';

import { useState, useEffect, useMemo } from 'react';
import { notify as toast } from '@/utils/toastNotify';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SettlementCycleSelector } from '@/components/settlement/SettlementCycleSelector';
import { PositionSummaryCards } from '@/components/settlement/PositionSummaryCards';
import { SettlementActionBar } from '@/components/settlement/SettlementActionBar';
import { PositionSummaryTable } from '@/components/settlement/PositionSummaryTable';
import { SettledTradesTable } from '@/components/settlement/SettledTradesTable';
import { SettlementPreviewModal } from '@/components/settlement/SettlementPreviewModal';
import { formatMoney, formatDisplayDate, getLocalISODate } from '@/utils/formatters';
import { usePermissions } from '@/context/AuthPermissionsContext';
import { apiFetch } from '@/utils/apiClient';
import type {
  SettlementItem,
  SettlementRecord,
  SettlementDetail,
  SettlementPreviewData,
} from '@/components/settlement/types';

export default function SettlementPage() {
  const { hasPermission } = usePermissions();
  const canDeleteSettlement = hasPermission('SETTLEMENT', 'DELETE');
  const canExecuteSettlement = hasPermission('SETTLEMENT', 'EXECUTE');

  const [reportDate, setReportDate] = useState('');
  const [closingRateDates, setClosingRateDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [summaryData, setSummaryData] = useState<SettlementItem[]>([]);
  const [hasGenerated, setHasGenerated] = useState(false);

  const [settlementsList, setSettlementsList] = useState<SettlementRecord[]>([]);
  const [selectedSettlementId, setSelectedSettlementId] = useState<string>('LIVE');
  const [isLoadingSettlements, setIsLoadingSettlements] = useState(false);

  const [previewModal, setPreviewModal] = useState<SettlementPreviewData | null>(null);
  const [manualExpiryRates, setManualExpiryRates] = useState<Record<string, number>>({});
  const [isRecalculatingPreview, setIsRecalculatingPreview] = useState(false);
  const [isExecutingSettlement, setIsExecutingSettlement] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    settlementId: string;
    settlementName: string;
  } | null>(null);
  const [isDeletingSettlement, setIsDeletingSettlement] = useState(false);

  const [settlementDetail, setSettlementDetail] = useState<SettlementDetail | null>(null);
  const [activeTab, setActiveTab] = useState<'SUMMARY' | 'TRADES'>('SUMMARY');

  const fetchSettlementsList = async () => {
    setIsLoadingSettlements(true);
    try {
      const res = await apiFetch('/settlement/settlements');
      if (res.ok) {
        const data = await res.json();
        setSettlementsList(data);
      }
    } catch (err) {
      console.error('Failed to load settlements list:', err);
    } finally {
      setIsLoadingSettlements(false);
    }
  };

  useEffect(() => {
    const todayStr = getLocalISODate();
    fetchSettlementsList();

    setLoading(true);
    apiFetch('/settlement/closing-rate-dates')
      .then(async (res) => {
        if (!res.ok) return [];
        const dates = await res.json();
        return Array.isArray(dates) ? (dates as string[]) : [];
      })
      .catch(() => [] as string[])
      .then((dates) => {
        setClosingRateDates(dates);
        const initialDate = dates[0] || todayStr;
        setReportDate(initialDate);
        return fetchSettlementSummary(initialDate, 'LIVE');
      })
      .catch((err) => {
        console.error('Failed to auto-load live settlement data:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const fetchSettlementSummary = async (date: string, settlementId: string = 'LIVE') => {
    const url =
      settlementId === 'LIVE'
        ? `/settlement?settlementId=LIVE&date=${date}`
        : `/settlement?settlementId=${settlementId}`;

    const res = await apiFetch(url);
    if (res.ok) {
      const data = await res.json();
      setSummaryData(data);
      setHasGenerated(true);
      return data;
    } else {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || errData.message || 'Failed to generate settlement summary');
    }
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (selectedSettlementId === 'LIVE' && !reportDate) {
      toast.error('Please select a date');
      return;
    }

    setLoading(true);
    try {
      await fetchSettlementSummary(reportDate, selectedSettlementId);
      toast.success(
        selectedSettlementId === 'LIVE'
          ? `Generated live positions summary up to ${formatDisplayDate(reportDate)}`
          : 'Loaded summary for selected settlement'
      );
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to connect to backend server');
    } finally {
      setLoading(false);
    }
  };

  const fetchSettlementDetail = async (settlementId: string) => {
    if (!settlementId || settlementId === 'LIVE') {
      setSettlementDetail(null);
      return null;
    }
    try {
      const res = await apiFetch(`/settlement/settlements/${settlementId}`);
      if (res.ok) {
        const data = await res.json();
        setSettlementDetail(data);
        return data;
      }
    } catch (err) {
      console.error('Failed to load settlement details:', err);
    }
    return null;
  };

  const handleSettlementSelectionChange = async (newSettlementId: string) => {
    setSelectedSettlementId(newSettlementId);
    setSummaryData([]);
    setActiveTab('SUMMARY');
    if (newSettlementId !== 'LIVE') {
      const s = settlementsList.find((item) => item.id === newSettlementId);
      const targetDate = s ? getLocalISODate(new Date(s.toDate)) : reportDate;
      if (s) setReportDate(targetDate);
      setLoading(true);
      try {
        await Promise.all([
          fetchSettlementSummary(targetDate, newSettlementId),
          fetchSettlementDetail(newSettlementId),
        ]);
      } catch (err: any) {
        console.error(err);
        toast.error(err.message || 'Failed to load settlement data');
      } finally {
        setLoading(false);
      }
    } else {
      setSettlementDetail(null);
      setLoading(true);
      try {
        await fetchSettlementSummary(reportDate, 'LIVE');
      } catch (err: any) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
  };

  const requestSettlementPreview = async (
    ratesToSend: Record<string, number>,
    isRecalc: boolean = false
  ) => {
    if (!reportDate) {
      toast.error('Please select a closing rate date for settlement.');
      return;
    }

    if (isRecalc) setIsRecalculatingPreview(true);
    else setIsExecutingSettlement(true);

    try {
      const res = await apiFetch('/settlement/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          closingRateDate: reportDate,
          manualExpiryRates: ratesToSend,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'Failed to compute settlement preview');
      }

      const data = await res.json();
      const nextRates: Record<string, number> = { ...ratesToSend };
      for (const item of data.expiredContracts || []) {
        if (
          nextRates[item.key] === undefined &&
          typeof item.appliedRate === 'number' &&
          item.appliedRate > 0
        ) {
          nextRates[item.key] = item.appliedRate;
        }
      }
      setManualExpiryRates(nextRates);
      setPreviewModal({
        isOpen: true,
        preview: data.preview || [],
        errors: data.errors || [],
        expiredContracts: data.expiredContracts || [],
        settlementFromDate: data.settlementFromDate,
        settlementToDate: data.settlementToDate,
        unsettledTradesCount: data.unsettledTradesCount || 0,
      });
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error computing settlement preview');
    } finally {
      if (isRecalc) setIsRecalculatingPreview(false);
      else setIsExecutingSettlement(false);
    }
  };

  const handleOpenSettlementPreview = async () => {
    setManualExpiryRates({});
    await requestSettlementPreview({}, false);
  };

  const handleRecalculatePreview = async (rates: Record<string, number>) => {
    await requestSettlementPreview(rates, true);
  };

  const handleManualExpiryRateChange = (key: string, value: number | null) => {
    setManualExpiryRates((prev) => {
      const next = { ...prev };
      if (value === null || Number.isNaN(value) || value <= 0) delete next[key];
      else next[key] = value;
      return next;
    });
  };

  const handleConfirmExecuteSettlement = async () => {
    if (!reportDate) return;
    setIsExecutingSettlement(true);
    try {
      const res = await apiFetch('/settlement/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          closingRateDate: reportDate,
          manualExpiryRates,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'Failed to execute settlement');
      }

      const data = await res.json();
      toast.success(
        `Settlement created: ${data.cfCount} CF, ${data.bfCount} BF, ${data.settlementCount} Settlement trades, ${data.ledgerEntriesCount} ledger entries.`
      );
      setPreviewModal(null);
      await fetchSettlementsList();
      if (data.settlement?.id) {
        setSelectedSettlementId(data.settlement.id);
        await Promise.all([
          fetchSettlementSummary(reportDate, data.settlement.id),
          fetchSettlementDetail(data.settlement.id),
        ]);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error executing settlement');
    } finally {
      setIsExecutingSettlement(false);
    }
  };

  const handleDeleteSettlement = async () => {
    if (!deleteConfirm) return;
    setIsDeletingSettlement(true);
    try {
      const res = await apiFetch(
        `/settlement/settlements/${deleteConfirm.settlementId}`,
        { method: 'DELETE' }
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'Failed to delete settlement');
      }

      const data = await res.json();
      toast.success(
        `"${data.settlementName}" deleted. Removed ${data.deletedGeneratedCount} generated trades, reopened ${data.untaggedTradesCount}, cleared ${data.deletedLedgerCount} ledger entries.`
      );
      setDeleteConfirm(null);
      setSelectedSettlementId('LIVE');
      setHasGenerated(false);
      setSummaryData([]);
      await fetchSettlementsList();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error deleting settlement');
    } finally {
      setIsDeletingSettlement(false);
    }
  };

  const isNewestSettlement = (id: string) =>
    settlementsList.length > 0 && settlementsList[0]?.id === id;

  // KPI calculations — Fix B1: multiply unrealized P&L by `lot` (matching PositionSummaryTable!)
  const kpis = useMemo(() => {
    let vol = 0;
    let buyCount = 0;
    let sellCount = 0;
    let openCount = 0;
    let openLots = 0;
    let longCount = 0;
    let shortCount = 0;
    let netPnL = 0;
    let realizedSum = 0;
    let unrealizedSum = 0;
    let profitLegs = 0;
    let lossLegs = 0;
    let availableRates = 0;
    let missingRates = 0;
    let pricedOpenCount = 0;
    const pnlByCurr: Record<string, number> = {};

    for (const item of summaryData) {
      const lot = item.marketLot && Number(item.marketLot) > 0 ? Number(item.marketLot) : 1;
      vol += Math.abs(item.buyQty + item.sellQty);
      if (item.buyQty > 0) buyCount++;
      if (item.sellQty > 0) sellCount++;

      if (item.netQty !== 0) {
        openCount++;
        openLots += Math.abs(item.netQty);
        if (item.netQty > 0) longCount++;
        else shortCount++;
      }

      const hasRate = item.closingRate !== null && item.closingRate !== undefined;
      if (hasRate) {
        availableRates++;
        if (item.netQty !== 0) pricedOpenCount++;
      } else if (item.netQty !== 0) {
        missingRates++;
      }

      const itemRealized = item.netQty === 0 ? item.realizedPnL || 0 : 0;
      const itemUnrealized =
        item.netQty !== 0 && hasRate
          ? item.netQty * (Number(item.closingRate) - item.netAvgRate) * lot
          : 0;

      const finalPnL = item.netQty === 0 ? itemRealized : itemUnrealized;
      if (finalPnL > 0) profitLegs++;
      else if (finalPnL < 0) lossLegs++;

      realizedSum += itemRealized;
      unrealizedSum += itemUnrealized;
      netPnL += finalPnL;

      if (item.netQty === 0 || hasRate) {
        const currCode = item.currencyCode || 'USD';
        pnlByCurr[currCode] = (pnlByCurr[currCode] || 0) + finalPnL;
      }
    }

    const primaryCurr = summaryData[0]?.currencyCode || 'USD';
    const isAllMissingOpen = openCount > 0 && pricedOpenCount === 0 && realizedSum === 0;

    const pnlStr = isAllMissingOpen
      ? '—'
      : Object.keys(pnlByCurr).length === 0
      ? formatMoney(0, primaryCurr)
      : Object.entries(pnlByCurr)
          .map(([code, val]) => formatMoney(val, code, { showPlus: val > 0 }))
          .join(' / ');

    return {
      totalVolume: vol,
      buyOrdersCount: buyCount,
      sellOrdersCount: sellCount,
      openPositionsCount: openCount,
      totalOpenLots: openLots,
      longPositionsCount: longCount,
      shortPositionsCount: shortCount,
      netTotalPnL: netPnL,
      pnlDisplayStr: pnlStr,
      isPnlPending: isAllMissingOpen,
      realizedPnLStr: formatMoney(realizedSum, primaryCurr, { showPlus: realizedSum > 0 }),
      unrealizedPnLStr: isAllMissingOpen
        ? 'Pending'
        : formatMoney(unrealizedSum, primaryCurr, { showPlus: unrealizedSum > 0 }),
      profitableLegsCount: profitLegs,
      lossLegsCount: lossLegs,
      ratesAvailableCount: availableRates,
      missingRatesCount: missingRates,
    };
  }, [summaryData]);

  const settledTradesCount =
    settlementDetail?.trades?.length ??
    settlementsList.find((s) => s.id === selectedSettlementId)?._count?.trades ??
    0;

  return (
    <div className="space-y-4 w-full max-w-[1600px] mx-auto">
      {/* Compact subtitle (no duplicate H1 — AppHeader shows "Settlement Operations") */}
      <div className="pb-2 border-b border-[#E2E8F0]">
        <p className="text-[13px] text-[#64748B]">
          Position netting, mark-to-market valuations, carry-forward / back-forward rollovers, and ledger postings
        </p>
      </div>

      <SettlementCycleSelector
        selectedSettlementId={selectedSettlementId}
        settlementsList={settlementsList}
        onSelectCycle={handleSettlementSelectionChange}
        onRefresh={() =>
          selectedSettlementId === 'LIVE' ? handleGenerate() : fetchSettlementsList()
        }
        isLoading={loading || isLoadingSettlements}
      />

      <PositionSummaryCards
        tradeCount={settledTradesCount > 0 ? settledTradesCount : kpis.buyOrdersCount + kpis.sellOrdersCount}
        totalVolume={kpis.totalVolume}
        buyOrdersCount={kpis.buyOrdersCount}
        sellOrdersCount={kpis.sellOrdersCount}
        pnlDisplayStr={kpis.pnlDisplayStr}
        netTotalPnL={kpis.netTotalPnL}
        isPnlPending={kpis.isPnlPending}
        realizedPnLStr={kpis.realizedPnLStr}
        unrealizedPnLStr={kpis.unrealizedPnLStr}
        profitableLegsCount={kpis.profitableLegsCount}
        lossLegsCount={kpis.lossLegsCount}
        openPositionsCount={kpis.openPositionsCount}
        totalOpenLots={kpis.totalOpenLots}
        longPositionsCount={kpis.longPositionsCount}
        shortPositionsCount={kpis.shortPositionsCount}
        totalLegsCount={summaryData.length}
        ratesAvailableCount={kpis.ratesAvailableCount}
        missingRatesCount={kpis.missingRatesCount}
        cycleStatus={selectedSettlementId === 'LIVE' ? 'Live Session' : 'Finalized'}
      />

      <SettlementActionBar
        selectedSettlementId={selectedSettlementId}
        reportDate={reportDate}
        setReportDate={setReportDate}
        closingRateDates={closingRateDates}
        onGenerate={handleGenerate}
        onOpenPreview={handleOpenSettlementPreview}
        loading={loading}
        hasGenerated={hasGenerated}
        isExecutingSettlement={isExecutingSettlement}
        settlementsList={settlementsList}
        isNewestSettlement={isNewestSettlement}
        onDeleteSettlement={(s) =>
          setDeleteConfirm({
            isOpen: true,
            settlementId: s.id,
            settlementName: s.name,
          })
        }
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        settledTradesCount={settledTradesCount}
        canDeleteSettlement={canDeleteSettlement}
        canExecuteSettlement={canExecuteSettlement}
      />

      {activeTab === 'SUMMARY' ? (
        <PositionSummaryTable
          summaryData={summaryData}
          loading={loading}
          hasGenerated={hasGenerated}
        />
      ) : (
        <SettledTradesTable trades={settlementDetail?.trades || []} />
      )}

      {previewModal?.isOpen && (
        <SettlementPreviewModal
          data={previewModal}
          onClose={() => setPreviewModal(null)}
          onConfirmExecute={handleConfirmExecuteSettlement}
          isExecuting={isExecutingSettlement}
          manualExpiryRates={manualExpiryRates}
          onManualExpiryRateChange={handleManualExpiryRateChange}
          onRecalculatePreview={handleRecalculatePreview}
          isRecalculating={isRecalculatingPreview}
        />
      )}

      {deleteConfirm && (
        <ConfirmDialog
          isOpen={deleteConfirm.isOpen}
          title="Delete Settlement"
          message={`Delete "${deleteConfirm.settlementName}"? This will remove all generated Carry Forward, Back Forward, and Settlement trades, reopen historical trades, and reverse ledger entries.`}
          confirmLabel="Delete Settlement"
          isLoading={isDeletingSettlement}
          variant="danger"
          onConfirm={handleDeleteSettlement}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}
    </div>
  );
}
