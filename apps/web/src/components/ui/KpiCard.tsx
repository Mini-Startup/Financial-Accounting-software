import * as React from 'react';
import { cn } from '@/utils/cn';

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  delta?: React.ReactNode;
  icon?: React.ReactNode;
  iconClassName?: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}

export function KpiCard({
  label,
  value,
  subtext,
  delta,
  icon,
  iconClassName,
  active = false,
  onClick,
  className,
}: KpiCardProps) {
  const interactive = Boolean(onClick);
  const Comp = interactive ? 'button' : 'div';

  return (
    <Comp
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={interactive ? active : undefined}
      className={cn(
        'w-full text-left bg-white rounded-[12px] border p-4 transition-colors duration-150 shadow-none',
        active
          ? 'border-[#2358D5] bg-[#EAF0FD]/40'
          : 'border-[#E2E8F0]',
        interactive &&
          !active &&
          'cursor-pointer hover:border-[#CBD5E1] hover:bg-[#F8FAFC]',
        interactive && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[12px] font-medium text-[#64748B] leading-snug">
          {label}
        </span>
        {icon && (
          <span
            className={cn(
              'w-8 h-8 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] flex items-center justify-center shrink-0',
              iconClassName
            )}
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-1.5 flex items-baseline gap-2 min-w-0">
        <span className="text-[20px] font-semibold text-[#0F172A] tabular-nums leading-tight truncate">
          {value}
        </span>
        {delta && <span className="text-[12px] font-medium tabular-nums shrink-0">{delta}</span>}
      </div>

      {subtext && (
        <div className="mt-1 text-[12px] text-[#64748B] leading-snug truncate">
          {subtext}
        </div>
      )}
    </Comp>
  );
}
