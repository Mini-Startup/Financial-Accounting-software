'use client';

import { useState } from 'react';
import { Filter, X, RotateCcw, ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatDisplayDate } from '@/utils/formatters';
import { UniversalDatePicker } from './UniversalDatePicker';
import { CustomSelect } from './CustomSelect';

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterConfig {
  key: string;
  label: string;
  type: 'select' | 'date' | 'daterange' | 'boolean';
  options?: FilterOption[];
  placeholder?: string;
}

export interface UniversalFilterPanelProps {
  filters: FilterConfig[];
  values: Record<string, any>;
  onChange: (values: Record<string, any>) => void;
  className?: string;
  defaultExpanded?: boolean;
}

export function UniversalFilterPanel({
  filters,
  values,
  onChange,
  className,
  defaultExpanded = false,
}: UniversalFilterPanelProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const activeEntries = Object.entries(values).filter(([, val]) => {
    if (val === undefined || val === null || val === '' || val === 'ALL') return false;
    if (typeof val === 'object' && !val.from && !val.to) return false;
    return true;
  });

  const activeCount = activeEntries.length;

  const handleUpdate = (key: string, val: any) => {
    const next = { ...values, [key]: val };
    if (val === '' || val === 'ALL' || val === null) {
      delete next[key];
    }
    onChange(next);
  };

  const handleClearAll = () => {
    onChange({});
  };

  const handleRemoveChip = (key: string) => {
    const next = { ...values };
    delete next[key];
    onChange(next);
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {/* Bar Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className={cn(
              'h-[36px] inline-flex items-center gap-1.5 px-3 text-[12.5px] font-medium rounded-[8px] border transition-colors cursor-pointer select-none',
              isExpanded || activeCount > 0
                ? 'bg-[#EAF0FD] text-[#2358D5] border-[#C8DCFC]'
                : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
            )}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeCount > 0 && (
              <span className="px-1.5 py-0.5 bg-[#2358D5] text-white text-[10px] rounded-[4px] tabular-nums">
                {activeCount}
              </span>
            )}
            <ChevronDown
              className={cn(
                'w-3.5 h-3.5 transition-transform duration-150',
                isExpanded && 'rotate-180'
              )}
            />
          </button>

          {/* Active Filter Chips */}
          {activeEntries.map(([key, val]) => {
            const conf = filters.find((f) => f.key === key);
            let displayVal = String(val);
            if (conf?.options) {
              const opt = conf.options.find((o) => o.value === String(val));
              if (opt) displayVal = opt.label;
            } else if (conf?.type === 'date') {
              displayVal = formatDisplayDate(val);
            } else if (typeof val === 'object' && (val.from || val.to)) {
              displayVal = `${val.from ? formatDisplayDate(val.from) : 'Start'} – ${val.to ? formatDisplayDate(val.to) : 'End'}`;
            }

            return (
              <div
                key={key}
                className="inline-flex items-center gap-1 h-[24px] pl-2 pr-1 bg-[#EAF0FD] border border-[#C8DCFC] rounded-[6px] text-[12px] text-[#1849A9]"
              >
                <span className="text-[#475569]">{conf?.label || key}:</span>
                <span className="font-medium">{displayVal}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveChip(key)}
                  aria-label={`Remove ${conf?.label || key} filter`}
                  className="p-0.5 text-[#1849A9] hover:text-[#B42318] transition-colors rounded-[4px] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#475569] hover:text-[#B42318] transition-colors cursor-pointer select-none"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear all</span>
          </button>
        )}
      </div>

      {/* Expanded Filter Drawer */}
      {isExpanded && (
        <div className="p-3.5 bg-white border border-[#E2E8F0] rounded-[12px] grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {filters.map((filter) => {
            const currentVal = values[filter.key];

            if (filter.type === 'select') {
              return (
                <div key={filter.key} className="flex flex-col gap-1 text-xs">
                  <label className="font-semibold text-charcoal text-[11px]">
                    {filter.label}
                  </label>
                  <CustomSelect<string>
                    value={currentVal || 'ALL'}
                    options={[
                      { value: 'ALL', label: `All ${filter.label}` },
                      ...(filter.options || []).map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      })),
                    ]}
                    onChange={(val) => handleUpdate(filter.key, val)}
                    size="sm"
                    triggerClassName="w-full justify-between"
                  />
                </div>
              );
            }

            if (filter.type === 'date') {
              return (
                <div key={filter.key} className="flex flex-col gap-1 text-xs">
                  <label className="font-semibold text-charcoal text-[11px]">
                    {filter.label}
                  </label>
                  <div className="relative flex items-center">
                    <UniversalDatePicker
                      value={currentVal || ''}
                      onChange={(d) => handleUpdate(filter.key, d)}
                      placeholder="DD-MM-YYYY"
                    />
                  </div>
                </div>
              );
            }

            if (filter.type === 'daterange') {
              const rangeVal = currentVal || { from: '', to: '' };
              return (
                <div key={filter.key} className="flex flex-col gap-1 text-xs sm:col-span-2">
                  <label className="font-semibold text-charcoal text-[11px]">
                    {filter.label}
                  </label>
                  <div className="flex items-center gap-2">
                    <UniversalDatePicker
                      value={rangeVal.from || ''}
                      onChange={(d) =>
                        handleUpdate(filter.key, { ...rangeVal, from: d })
                      }
                      placeholder="From Date"
                    />
                    <span className="text-slate text-xs">to</span>
                    <UniversalDatePicker
                      value={rangeVal.to || ''}
                      onChange={(d) =>
                        handleUpdate(filter.key, { ...rangeVal, to: d })
                      }
                      placeholder="To Date"
                    />
                  </div>
                </div>
              );
            }

            return null;
          })}
        </div>
      )}
    </div>
  );
}
