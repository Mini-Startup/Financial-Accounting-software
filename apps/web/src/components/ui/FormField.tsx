import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface FormFieldProps {
  label?: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  helperText?: React.ReactNode;
  error?: string | null;
  /** Optional right-aligned label action (e.g. "Same as mobile" checkbox) */
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required = false,
  helperText,
  error,
  action,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('flex flex-col gap-1 min-w-0', className)}>
      {(label || action) && (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <label
              htmlFor={htmlFor}
              className="text-[12.5px] font-medium text-[#334155] leading-snug"
            >
              {label}
              {required && (
                <span aria-hidden="true" className="text-[#B42318] ml-0.5">
                  *
                </span>
              )}
            </label>
          ) : (
            <span />
          )}
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}

      {children}

      {error ? (
        <p
          role="alert"
          className="flex items-center gap-1 text-[11.5px] font-medium text-[#B42318] leading-snug"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p className="text-[11.5px] text-[#64748B] leading-snug">{helperText}</p>
      ) : null}
    </div>
  );
}
