'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Zap,
  Check,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  formatDisplayDate,
  formatDisplayDateRange,
  formatMoney,
  formatRate,
  formatQty,
} from '@/utils/formatters';
import type { SettlementPreviewData } from './types';
import { cn } from '@/utils/cn';

interface SettlementPreviewModalProps {
  data: SettlementPreviewData;
  onClose: () => void;
  onConfirmExecute: () => void;
  isExecuting: boolean;
  manualExpiryRates: Record<string, number>;
  onManualExpiryRateChange: (key: string, value: number | null) => void;
  onRecalculatePreview: (rates: Record<string, number>) => void;
  isRecalculating?: boolean;
}

export function SettlementPreviewModal({
  data,
  onClose,
  onConfirmExecute,
  isExecuting,
  manualExpiryRates,
  onManualExpiryRateChange,
  onRecalculatePreview,
  isRecalculating = false,
}: SettlementPreviewModalProps) {
  const [activeTab, setActiveTab] = useState<'SETTLEMENT' | 'CF' | 'BF'>('SETTLEMENT');

  const cfTrades = data.preview.filter((t) => t.tradeType === 'CARRY_FORWARD');
  const bfTrades = data.preview.filter((t) => t.tradeType === 'BACK_FORWARD');
  const settlementTrades = data.preview.filter((t) => t.tradeType === 'SETTLEMENT');

  const hasBlockingErrors = data.errors && data.errors.length > 0;
  const expiredContracts = data.expiredContracts || [];
  const hasUnpricedExpiredContracts = expiredContracts.some(
    (c) => !c.appliedRate || c.appliedRate <= 0
  );
  const hasPendingRateEdits = expiredContracts.some((c) => {
    const edited = manualExpiryRates[c.key];
    return edited !== undefined && edited > 0 && edited !== c.appliedRate;
  });
  const canExecute =
    !hasBlockingErrors &&
    !hasUnpricedExpiredContracts &&
    !hasPendingRateEdits &&
    !isExecuting &&
    !isRecalculating;

  const activeTrades =
    activeTab === 'SETTLEMENT'
      ? settlementTrades
      : activeTab === 'CF'
      ? cfTrades
      : bfTrades;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      preventClose={isExecuting || isRecalculating}
      icon={<Zap className="w-4 h-4" />}
      title="Settlement Execution Preview"
      description={`${formatDisplayDateRange(data.settlementFromDate, data.settlementToDate)} · ${data.unsettledTradesCount} trades to settle`}
      footer={
        <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[12px] flex items-center gap-1.5">
            {hasBlockingErrors ? (
              <span className="inline-flex items-center gap-1.5 text-[#B42318] font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Blocked by missing closing rates
              </span>
            ) : hasUnpricedExpiredContracts ? (
              <span className="inline-flex items-center gap-1.5 text-[#93370D] font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Enter settlement prices for expired contracts and recalculate
              </span>
            ) : hasPendingRateEdits ? (
              <span className="inline-flex items-center gap-1.5 text-[#93370D] font-medium">
                <RefreshCw className="w-3.5 h-3.5" />
                Apply &amp; recalculate preview to update ST trades
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#067647] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Ready to execute
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={isExecuting || isRecalculating}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={onConfirmExecute}
              disabled={!canExecute}
              isLoading={isExecuting}
              loadingText="Executing…"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Confirm &amp; Execute</span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Blocking errors */}
        {hasBlockingErrors && (
          <Alert
            variant="danger"
            title="Settlement blocked — missing closing rates or master data"
            action={
              <Link
                href="/closing-rates"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#B42318] hover:underline whitespace-nowrap"
              >
                <span>Add closing rates</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            }
          >
            <ul className="mt-1 space-y-1 text-[12px]">
              {data.errors.map((err, idx) => (
                <li key={idx}>
                  <strong className="font-semibold">{err.securityName}:</strong> {err.message}
                </li>
              ))}
            </ul>
          </Alert>
        )}

        {/* Expired contracts settlement pricing */}
        {expiredContracts.length > 0 && (
          <div className="space-y-2.5 border border-[#CBD5E1] rounded-[12px] p-3.5 bg-[#FEF3E2]/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-[13px] font-semibold text-[#93370D]">
                  Expired contracts — settlement price (ST)
                </h4>
                <p className="text-[12px] text-[#93370D]/90">
                  Contracts expired on or before cutoff generate Settlement Trades (ST). Adjust prices and recalculate.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onRecalculatePreview(manualExpiryRates)}
                disabled={isRecalculating || isExecuting}
                isLoading={isRecalculating}
                loadingText="Recalculating…"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Apply &amp; Recalculate</span>
              </Button>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-[8px] overflow-x-auto">
              <table className="w-full text-left text-[12px] border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] font-semibold text-[#475569] uppercase tracking-[0.04em]">
                    <th className="py-2 px-3">Contract</th>
                    <th className="py-2 px-3">Expiry</th>
                    <th className="py-2 px-3">Open</th>
                    <th className="py-2 px-3 text-right">Closing Rate</th>
                    <th className="py-2 px-3 text-right w-40">Settlement Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {expiredContracts.map((item) => {
                    const inputVal =
                      manualExpiryRates[item.key] !== undefined
                        ? String(manualExpiryRates[item.key])
                        : item.appliedRate !== null && item.appliedRate !== undefined
                        ? String(item.appliedRate)
                        : '';
                    const isMissing = !item.appliedRate || item.appliedRate <= 0;
                    return (
                      <tr key={item.key}>
                        <td className="py-2 px-3">
                          <span className="font-medium text-[#0F172A]">
                            {item.scriptShortName}
                          </span>
                          <span className="ml-1.5 font-mono text-[11px] text-[#64748B]">
                            {item.exchangeCode}
                          </span>
                        </td>
                        <td className="py-2 px-3 tabular-nums text-[#475569]">
                          {formatDisplayDate(item.expiry)}
                        </td>
                        <td className="py-2 px-3 text-[#475569] tabular-nums">
                          {item.affectedAccountsCount} acct · {item.netQtySummary}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                          {item.defaultClosingRate !== null
                            ? formatRate(item.defaultClosingRate, { showSymbol: false })
                            : 'Pending'}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="Enter rate"
                            value={inputVal}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') onManualExpiryRateChange(item.key, null);
                              else {
                                const num = Number(raw);
                                onManualExpiryRateChange(item.key, Number.isFinite(num) ? num : null);
                              }
                            }}
                            className={cn(
                              'w-32 h-[30px] px-2.5 text-right tabular-nums text-[12px] rounded-[6px] border outline-none focus:ring-2',
                              isMissing && !manualExpiryRates[item.key]
                                ? 'border-[#B42318] bg-[#FDECEA]/50 focus:ring-[#B42318]/20'
                                : 'border-[#CBD5E1] bg-white focus:border-[#2358D5] focus:ring-[#2358D5]/20'
                            )}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Single SegmentedControl (removed duplicate clickable KPI tabs) */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <SegmentedControl
            aria-label="Preview trade leg type"
            value={activeTab}
            onChange={(v) => setActiveTab(v)}
            options={[
              { value: 'SETTLEMENT', label: 'Settlement', count: settlementTrades.length },
              { value: 'CF', label: 'Carry Forward (CF)', count: cfTrades.length },
              { value: 'BF', label: 'Back Forward (BF)', count: bfTrades.length },
            ]}
          />
          <span className="text-[12px] text-[#64748B] tabular-nums">
            Showing <strong className="text-[#0F172A]">{activeTrades.length}</strong> rows
          </span>
        </div>

        {/* Preview table */}
        <div className="border border-[#E2E8F0] rounded-[12px] overflow-hidden">
          <div className="max-h-[340px] overflow-y-auto">
            <table className="w-full text-[13px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#F8FAFC] text-[#475569] text-[11px] font-semibold uppercase tracking-[0.04em] border-b border-[#CBD5E1]">
                  <th className="py-2 px-3.5">Party</th>
                  <th className="py-2 px-3">Script</th>
                  <th className="py-2 px-3 text-center">Side</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Rate</th>
                  <th className="py-2 px-3.5 text-right">Est. Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {activeTrades.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#64748B]">
                      No {activeTab === 'SETTLEMENT' ? 'settlement' : activeTab} trades generated for this scope.
                    </td>
                  </tr>
                ) : (
                  activeTrades.map((t, idx) => {
                    const estValue = (t.quantity || 0) * (t.rate || 0);
                    return (
                      <tr key={idx} className="hover:bg-[#F1F5F9]/60">
                        <td className="py-2 px-3.5">
                          <div className="font-medium text-[#0F172A]">{t.accountName}</div>
                          <div className="font-mono text-[11px] text-[#64748B]">{t.accountCode}</div>
                        </td>
                        <td className="py-2 px-3 font-medium text-[#0F172A]">
                          {t.scriptShortName}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <Badge variant={t.transactionType === 'BUY' ? 'buy' : 'sell'}>
                            {t.transactionType}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">
                          {formatQty(t.quantity)}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                          {formatRate(t.rate, { showSymbol: false, maxDecimals: 2 })}
                        </td>
                        <td className="py-2 px-3.5 text-right tabular-nums font-semibold">
                          {formatMoney(estValue, t.currencyCode, { showSymbol: false })}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
