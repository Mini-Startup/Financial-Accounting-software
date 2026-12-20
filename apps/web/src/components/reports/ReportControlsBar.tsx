'use client';

import React from 'react';
import { RotateCcw, Search, User, Briefcase, FileCode } from 'lucide-react';
import { UniversalDropdown, DropdownOption } from '@/components/ui/UniversalDropdown';
import { UniversalDatePicker } from '@/components/ui/UniversalDatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { FilterBar, type ActiveFilterChip } from '@/components/ui/FilterBar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export interface ReportControlsBarProps {
  groupBy?: 'CLIENT' | 'BROKER' | 'SCRIPT';
  onGroupByChange?: (dimension: 'CLIENT' | 'BROKER' | 'SCRIPT') => void;

  settlementId?: string;
  onSettlementChange?: (settlementId: string) => void;
  settlementOptions?: DropdownOption[];

  asOfDate?: string;
  onAsOfDateChange?: (date: string) => void;
  fromDate?: string;
  onFromDateChange?: (date: string) => void;
  toDate?: string;
  onToDateChange?: (date: string) => void;

  tradeType?: string;
  onTradeTypeChange?: (tradeType: string) => void;

  clientId?: string;
  onClientChange?: (clientId: string) => void;
  clientOptions?: DropdownOption[];

  brokerId?: string;
  onBrokerChange?: (brokerId: string) => void;
  brokerOptions?: DropdownOption[];

  scriptId?: string;
  onScriptChange?: (scriptId: string) => void;
  scriptOptions?: DropdownOption[];

  searchTerm?: string;
  onSearchChange?: (term: string) => void;
  searchPlaceholder?: string;

  activeFilters?: ActiveFilterChip[];
  onResetFilters?: () => void;
}

export function ReportControlsBar({
  groupBy,
  onGroupByChange,
  settlementId,
  onSettlementChange,
  settlementOptions,
  asOfDate,
  onAsOfDateChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  tradeType,
  onTradeTypeChange,
  clientId,
  onClientChange,
  clientOptions,
  brokerId,
  onBrokerChange,
  brokerOptions,
  scriptId,
  onScriptChange,
  scriptOptions,
  searchTerm,
  onSearchChange,
  searchPlaceholder = 'Filter rows…',
  activeFilters,
  onResetFilters,
}: ReportControlsBarProps) {
  return (
    <FilterBar
      className="print:hidden"
      activeFilters={activeFilters}
      onClearAll={activeFilters && activeFilters.length > 0 ? onResetFilters : undefined}
    >
      {groupBy && onGroupByChange && (
        <SegmentedControl
          aria-label="Group report by"
          value={groupBy}
          onChange={onGroupByChange}
          options={[
            { value: 'CLIENT', label: 'Client', icon: <User className="w-3.5 h-3.5" /> },
            { value: 'BROKER', label: 'Broker', icon: <Briefcase className="w-3.5 h-3.5" /> },
            { value: 'SCRIPT', label: 'Script', icon: <FileCode className="w-3.5 h-3.5" /> },
          ]}
        />
      )}

      {settlementOptions && onSettlementChange && (
        <div className="w-64 min-w-[200px]">
          <UniversalDropdown
            prefix="Settlement"
            value={settlementId || ''}
            options={settlementOptions}
            onChange={onSettlementChange}
            placeholder="Select cycle"
          />
        </div>
      )}

      {asOfDate !== undefined && onAsOfDateChange && (
        <div className="w-[170px]">
          <UniversalDatePicker
            value={asOfDate}
            onChange={onAsOfDateChange}
            placeholder="As of date"
          />
        </div>
      )}

      {fromDate !== undefined && onFromDateChange && (
        <div className="w-[160px]">
          <UniversalDatePicker
            value={fromDate}
            onChange={onFromDateChange}
            placeholder="From date"
          />
        </div>
      )}

      {toDate !== undefined && onToDateChange && (
        <div className="w-[160px]">
          <UniversalDatePicker
            value={toDate}
            onChange={onToDateChange}
            placeholder="To date"
          />
        </div>
      )}

      {tradeType !== undefined && onTradeTypeChange && (
        <div className="w-48">
          <UniversalDropdown
            prefix="Type"
            value={tradeType}
            options={[
              { value: 'ALL', label: 'All Types' },
              { value: 'REGULAR', label: 'Regular' },
              { value: 'CARRY_FORWARD', label: 'Carry Forward' },
              { value: 'BACK_FORWARD', label: 'Back Forward' },
              { value: 'SETTLEMENT', label: 'Settlement' },
            ]}
            onChange={onTradeTypeChange}
            placeholder="All Types"
          />
        </div>
      )}

      {clientOptions && onClientChange && (
        <div className="w-52">
          <UniversalDropdown
            prefix="Client"
            value={clientId || ''}
            options={[{ value: '', label: 'All' }, ...clientOptions]}
            onChange={onClientChange}
            placeholder="All"
          />
        </div>
      )}

      {brokerOptions && onBrokerChange && (
        <div className="w-52">
          <UniversalDropdown
            prefix="Broker"
            value={brokerId || ''}
            options={[{ value: '', label: 'All' }, ...brokerOptions]}
            onChange={onBrokerChange}
            placeholder="All"
          />
        </div>
      )}

      {scriptOptions && onScriptChange && (
        <div className="w-52">
          <UniversalDropdown
            prefix="Script"
            value={scriptId || ''}
            options={[{ value: '', label: 'All' }, ...scriptOptions]}
            onChange={onScriptChange}
            placeholder="All"
          />
        </div>
      )}

      {onSearchChange && (
        <div className="flex-1 min-w-[200px] max-w-xs">
          <Input
            data-table-filter-input="true"
            inputSize="md"
            prefix={<Search className="w-3.5 h-3.5 text-[#64748B]" />}
            value={searchTerm || ''}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
          />
        </div>
      )}

      {onResetFilters && (
        <Button
          type="button"
          variant="ghost"
          size="md"
          onClick={onResetFilters}
          className="ml-auto text-[#475569]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </Button>
      )}
    </FilterBar>
  );
}
