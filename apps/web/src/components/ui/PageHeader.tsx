import * as React from 'react';
import { cn } from '@/utils/cn';

export interface PageHeaderProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  badge,
  meta,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3',
        className
      )}
    >
      <div className="min-w-0">
        {(title || badge) && (
          <div className="flex items-center gap-2 min-w-0">
            {title && (
              <h1 className="text-[18px] font-semibold text-[#0F172A] tracking-tight truncate">
                {title}
              </h1>
            )}
            {badge}
          </div>
        )}
        {description && (
          <p className="text-[13px] text-[#64748B] mt-0.5 leading-snug">{description}</p>
        )}
        {meta && (
          <div className="flex flex-wrap items-center gap-3 mt-1 text-[12px] text-[#64748B]">
            {meta}
          </div>
        )}
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>
      )}
    </div>
  );
}
