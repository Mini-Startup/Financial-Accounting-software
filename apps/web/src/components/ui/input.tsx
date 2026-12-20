import * as React from 'react';
import { cn } from '@/utils/cn';

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'prefix' | 'size'> {
  error?: boolean;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  inputSize?: 'sm' | 'md' | 'lg';
  mono?: boolean;
  tabular?: boolean;
  wrapperClassName?: string;
}

const sizeClasses: Record<NonNullable<InputProps['inputSize']>, string> = {
  sm: 'h-[28px] text-[12px]',
  md: 'h-[36px] text-[13px]',
  lg: 'h-[40px] text-[14px]',
};

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      wrapperClassName,
      type,
      error,
      prefix,
      suffix,
      inputSize = 'md',
      mono = false,
      tabular = false,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseClasses = cn(
      'w-full rounded-[8px] border bg-white text-[#0F172A] placeholder:text-[#64748B]',
      'transition-colors duration-150 outline-none caret-[#2358D5]',
      sizeClasses[inputSize],
      error
        ? 'border-[#B42318] bg-[#FDECEA]/30 focus:border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20'
        : 'border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#2358D5] focus:ring-2 focus:ring-[#2358D5]/25',
      disabled && 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] cursor-not-allowed opacity-70',
      mono && 'font-mono',
      tabular && 'tabular-nums'
    );

    if (prefix !== undefined || suffix !== undefined) {
      return (
        <div
          className={cn(
            'relative flex items-center w-full rounded-[8px] border bg-white transition-colors duration-150',
            error
              ? 'border-[#B42318] bg-[#FDECEA]/30 focus-within:border-[#B42318] focus-within:ring-2 focus-within:ring-[#B42318]/20'
              : 'border-[#CBD5E1] hover:border-[#94A3B8] focus-within:border-[#2358D5] focus-within:ring-2 focus-within:ring-[#2358D5]/25',
            disabled && 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] cursor-not-allowed opacity-70',
            sizeClasses[inputSize],
            wrapperClassName
          )}
        >
          {prefix !== undefined && (
            <span className="pl-2.5 pr-1.5 text-[#64748B] shrink-0 inline-flex items-center text-[12px] select-none">
              {prefix}
            </span>
          )}
          <input
            type={type}
            disabled={disabled}
            aria-invalid={error || undefined}
            className={cn(
              'w-full h-full bg-transparent outline-none text-[#0F172A] placeholder:text-[#64748B] caret-[#2358D5] disabled:cursor-not-allowed',
              prefix === undefined ? 'pl-3' : 'pl-0',
              suffix === undefined ? 'pr-3' : 'pr-0',
              mono && 'font-mono',
              tabular && 'tabular-nums',
              className
            )}
            ref={ref}
            {...props}
          />
          {suffix !== undefined && (
            <span className="pr-2.5 pl-1.5 text-[#64748B] shrink-0 inline-flex items-center text-[12px]">
              {suffix}
            </span>
          )}
        </div>
      );
    }

    return (
      <input
        type={type}
        disabled={disabled}
        aria-invalid={error || undefined}
        className={cn(baseClasses, 'px-3', className)}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
