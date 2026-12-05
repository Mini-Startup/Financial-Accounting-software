'use client';

import React from 'react';
import { UniversalDatePicker } from './UniversalDatePicker';

export interface DateRange {
  startDate: string; // ISO format 'YYYY-MM-DD' or ''
  endDate: string;   // ISO format 'YYYY-MM-DD' or ''
}

export interface UniversalDateRangePickerProps {
  startDate?: string;
  endDate?: string;
  value?: DateRange;
  onChange: (range: DateRange) => void;
  placeholder?: string;
  className?: string;
  compact?: boolean;
}

export function UniversalDateRangePicker({
  startDate = '',
  endDate = '',
  value,
  onChange,
  placeholder = 'DD-MM-YY',
  className,
  compact = false,
}: UniversalDateRangePickerProps) {
  const currentStart = value ? value.startDate : startDate;
  const currentEnd = value ? value.endDate : endDate;

  return (
    <UniversalDatePicker
      allowRange={true}
      value={currentStart}
      endDate={currentEnd}
      onChange={() => {}}
      onRangeChange={onChange}
      placeholder={placeholder}
      className={className}
      compact={compact}
    />
  );
}
