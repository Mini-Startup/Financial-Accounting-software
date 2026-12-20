import * as React from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'py-8 px-4' : 'py-12 px-6',
        className
      )}
    >
      <div
        className={cn(
          'rounded-[10px] bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B] flex items-center justify-center mb-3',
          compact ? 'w-9 h-9' : 'w-11 h-11'
        )}
      >
        {icon || <Inbox className={compact ? 'w-4 h-4' : 'w-5 h-5'} />}
      </div>
      <h3 className={cn('font-semibold text-[#0F172A]', compact ? 'text-[13px]' : 'text-[14px]')}>
        {title}
      </h3>
      {description && (
        <p className="text-[12.5px] text-[#64748B] mt-1 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {(action || secondaryAction) && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {secondaryAction}
          {action}
        </div>
      )}
    </div>
  );
}
