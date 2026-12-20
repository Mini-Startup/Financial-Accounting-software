'use client';

import * as React from 'react';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface CustomCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
}

export function CustomCheckbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  disabled = false,
  className,
  id,
  'aria-label': ariaLabel,
}: CustomCheckboxProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  const isFilled = checked || indeterminate;

  return (
    <label
      htmlFor={id}
      className={cn(
        'relative inline-flex items-center gap-2 select-none cursor-pointer text-[13px] font-medium text-[#0F172A]',
        disabled && 'opacity-50 cursor-not-allowed pointer-events-none',
        className
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="checkbox"
        id={id}
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => {
          if (!disabled) {
            onChange(e.target.checked);
          }
        }}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={cn(
          'w-4 h-4 rounded-[4px] border inline-flex items-center justify-center transition-colors duration-150 shrink-0 leading-none',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-[#2358D5]/30 peer-focus-visible:ring-offset-1',
          isFilled
            ? 'bg-[#2358D5] border-[#2358D5] text-white'
            : 'bg-white border-[#CBD5E1] hover:border-[#2358D5]'
        )}
      >
        {indeterminate ? (
          <Minus className="w-2.5 h-2.5 text-white stroke-[3] shrink-0" />
        ) : checked ? (
          <Check className="w-2.5 h-2.5 text-white stroke-[3] shrink-0" />
        ) : null}
      </span>
      {label && <span className="text-[#0F172A]">{label}</span>}
    </label>
  );
}
