'use client';

import * as React from 'react';
import { cn } from '@/utils/cn';
import { Input } from './input';

export type BalanceSide = 'DR' | 'CR';

export interface BalanceInputProps {
  id?: string;
  /** Unsigned numeric amount string (e.g. "12500.50") */
  amount: string;
  side: BalanceSide;
  onAmountChange: (amount: string) => void;
  onSideChange: (side: BalanceSide) => void;
  onBlur?: () => void;
  placeholder?: string;
  currencySymbol?: string;
  error?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Explicit opening-balance input: non-negative amount + neutral slate Dr/Cr selector.
 * Replaces ambiguous typed "+ / −" signs.
 */
export function BalanceInput({
  id,
  amount,
  side,
  onAmountChange,
  onSideChange,
  onBlur,
  placeholder = '0.00',
  currencySymbol,
  error = false,
  disabled = false,
  className,
}: BalanceInputProps) {
  return (
    <div className={cn('flex items-stretch gap-1.5 w-full', className)}>
      <div className="flex-1 min-w-0">
        <Input
          id={id}
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={amount}
          error={error}
          disabled={disabled}
          tabular
          prefix={currencySymbol}
          placeholder={placeholder}
          onBlur={onBlur}
          onChange={(e) => {
            const raw = e.target.value;
            // Strip minus/plus signs — direction belongs in the Dr/Cr select
            const cleaned = raw.replace(/[+-]/g, '');
            onAmountChange(cleaned);
          }}
          className="text-right"
        />
      </div>

      <select
        aria-label="Balance side (Debit or Credit)"
        value={side}
        disabled={disabled}
        onChange={(e) => onSideChange(e.target.value as BalanceSide)}
        className={cn(
          'h-[36px] w-[68px] shrink-0 rounded-[8px] border px-2 text-[13px] font-medium text-[#475569] bg-white outline-none transition-colors cursor-pointer',
          error
            ? 'border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20'
            : 'border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#2358D5] focus:ring-2 focus:ring-[#2358D5]/25',
          disabled && 'bg-[#F8FAFC] text-[#64748B] cursor-not-allowed opacity-70'
        )}
      >
        <option value="DR">Dr</option>
        <option value="CR">Cr</option>
      </select>
    </div>
  );
}
