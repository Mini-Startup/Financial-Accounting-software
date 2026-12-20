'use client';

import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface ErrorSummaryItem {
  field: string;
  label?: string;
  message: string;
}

export interface ErrorSummaryProps {
  errors: ErrorSummaryItem[];
  onJumpToField?: (field: string) => void;
  title?: string;
  className?: string;
}

export function ErrorSummary({
  errors,
  onJumpToField,
  title,
  className,
}: ErrorSummaryProps) {
  if (!errors || errors.length === 0) return null;

  const heading =
    title ||
    `${errors.length} ${errors.length === 1 ? 'field needs' : 'fields need'} attention before saving`;

  const handleJump = (field: string) => {
    if (onJumpToField) {
      onJumpToField(field);
      return;
    }
    const el = document.getElementById(field) || document.querySelector<HTMLElement>(`[name="${field}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  };

  return (
    <div
      role="alert"
      className={cn(
        'rounded-[8px] border border-[#F5C2BE] bg-[#FDECEA] px-3.5 py-2.5 text-[#B42318]',
        className
      )}
    >
      <div className="flex items-center gap-2 text-[12.5px] font-semibold">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{heading}</span>
      </div>
      <ul className="mt-1.5 ml-6 space-y-0.5 text-[12px] list-disc">
        {errors.map((err) => (
          <li key={`${err.field}-${err.message}`}>
            <button
              type="button"
              onClick={() => handleJump(err.field)}
              className="text-left hover:underline underline-offset-2 cursor-pointer"
            >
              {err.label && <span className="font-semibold">{err.label}: </span>}
              <span>{err.message}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
