'use client';

import { Calculator, Zap, Trash2, Layers } from 'lucide-react';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDisplayDate, formatDisplayDateRange } from '@/utils/formatters';
import type { SettlementRecord } from './types';

interface SettlementActionBarProps {
  selectedSettlementId: string;
  reportDate: string;
  setReportDate: (d: string) => void;
  closingRateDates: string[];
  onGenerate: (e?: React.FormEvent) => void;
  onOpenPreview: () => void;
  loading: boolean;
  hasGenerated: boolean;
  isExecutingSettlement: boolean;
  settlementsList: SettlementRecord[];
  isNewestSettlement: (id: string) => boolean;
  onDeleteSettlement: (s: SettlementRecord) => void;
  activeTab: 'SUMMARY' | 'TRADES';
  setActiveTab: (tab: 'SUMMARY' | 'TRADES') => void;
  settledTradesCount: number;
  canExecuteSettlement?: boolean;
  canDeleteSettlement?: boolean;
}

export function SettlementActionBar({
  selectedSettlementId,
  reportDate,
  setReportDate,
  closingRateDates,
  onGenerate,
  onOpenPreview,
  loading,
  hasGenerated,
  isExecutingSettlement,
  settlementsList,
  isNewestSettlement,
  onDeleteSettlement,
  activeTab,
  setActiveTab,
  settledTradesCount,
  canExecuteSettlement = true,
  canDeleteSettlement = true,
}: SettlementActionBarProps) {
  const currentSettlement = settlementsList.find((s) => s.id === selectedSettlementId);

  const closingRateDateOptions = closingRateDates.map((d, idx) => ({
    value: d,
    label: formatDisplayDate(d),
    sublabel: idx === 0 ? 'Latest available' : undefined,
  }));

  return (
    <div className="space-y-3">
      {selectedSettlementId === 'LIVE' ? (
        <div className="bg-white px-4 py-3.5 rounded-[12px] border border-[#E2E8F0]">
          <form
            onSubmit={onGenerate}
            className="flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
              <div className="w-full sm:w-72">
                <UniversalDropdown
                  prefix="Cutoff"
                  value={reportDate}
                  options={closingRateDateOptions}
                  onChange={(d) => setReportDate(d)}
                  placeholder={
                    closingRateDates.length === 0 ? 'No closing rate dates' : 'Select date'
                  }
                  disabled={closingRateDates.length === 0}
                />
              </div>
              <span className="text-[12px] text-[#64748B]">
                Settles expired contracts (ST) and evaluates MTM rates.
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                type="submit"
                variant="secondary"
                size="md"
                disabled={loading}
                isLoading={loading}
                loadingText="Calculating…"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Generate Summary</span>
              </Button>

              {canExecuteSettlement && (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={onOpenPreview}
                  disabled={isExecutingSettlement || !hasGenerated}
                  isLoading={isExecutingSettlement}
                  loadingText="Preparing…"
                  disabledReason={!hasGenerated ? 'Generate summary first' : undefined}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Generate CF / BF / Settlement</span>
                </Button>
              )}
            </div>
          </form>
        </div>
      ) : (
        <div className="px-4 py-3 bg-[#E8F6EE] border border-[#067647]/20 rounded-[12px] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Badge variant="success">Finalized</Badge>
            <div className="min-w-0">
              <h3 className="text-[13px] font-semibold text-[#0F172A] truncate">
                {currentSettlement?.name || 'Historical Settlement'}
              </h3>
              <p className="text-[12px] text-[#067647] tabular-nums">
                {formatDisplayDateRange(currentSettlement?.fromDate, currentSettlement?.toDate)} ·{' '}
                {settledTradesCount} settled trade{settledTradesCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isNewestSettlement(selectedSettlementId) && currentSettlement && canDeleteSettlement && (
              <Button
                type="button"
                variant="subtle-danger"
                size="md"
                onClick={() => onDeleteSettlement(currentSettlement)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Settlement</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {selectedSettlementId !== 'LIVE' && (
        <SegmentedControl
          aria-label="Settlement view"
          value={activeTab}
          onChange={(tab) => setActiveTab(tab)}
          options={[
            { value: 'SUMMARY', label: 'Position Summary', icon: <Calculator className="w-3.5 h-3.5" /> },
            {
              value: 'TRADES',
              label: 'Settled Trades',
              count: settledTradesCount,
              icon: <Layers className="w-3.5 h-3.5" />,
            },
          ]}
        />
      )}
    </div>
  );
}
