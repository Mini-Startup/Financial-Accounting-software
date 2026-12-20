'use client';

import { RefreshCw } from 'lucide-react';
import type { SettlementRecord } from './types';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { Button } from '@/components/ui/button';
import { formatDisplayDateRange } from '@/utils/formatters';

interface SettlementCycleSelectorProps {
  selectedSettlementId: string;
  settlementsList: SettlementRecord[];
  onSelectCycle: (id: string) => void;
  onRefresh: () => void;
  isLoading: boolean;
}

export function SettlementCycleSelector({
  selectedSettlementId,
  settlementsList,
  onSelectCycle,
  onRefresh,
  isLoading,
}: SettlementCycleSelectorProps) {
  const cycleOptions = [
    { value: 'LIVE', label: 'Live / Open Positions (Unsettled)' },
    ...settlementsList.map((s) => ({
      value: s.id,
      label: `${s.name} (${formatDisplayDateRange(s.fromDate, s.toDate)})`,
      sublabel: `${s._count?.trades || 0} trades`,
    })),
  ];

  return (
    <div className="bg-white px-4 py-3 rounded-[12px] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="w-full sm:w-96">
        <UniversalDropdown
          prefix="Cycle"
          value={selectedSettlementId}
          options={cycleOptions}
          onChange={(val) => onSelectCycle(val)}
          placeholder="Select settlement cycle"
        />
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="text-[12px] text-[#64748B] hidden md:inline">
          Switch between live unsettled positions and finalized cycles.
        </span>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onRefresh}
          disabled={isLoading}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>
    </div>
  );
}
