'use client';

import * as React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from './button';

export interface ErrorStateProps {
  title?: string;
  message?: React.ReactNode;
  details?: string;
  onRetry?: () => void;
  retryLabel?: string;
  secondaryAction?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  title = 'Unable to load data',
  message = 'Something went wrong while fetching this view. Please try again.',
  details,
  onRetry,
  retryLabel = 'Try again',
  secondaryAction,
  compact = false,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center text-center bg-white border border-[#F5C2BE] rounded-[12px]',
        compact ? 'py-6 px-4' : 'py-10 px-6 max-w-lg mx-auto my-8',
        className
      )}
    >
      <div className="w-10 h-10 rounded-[10px] bg-[#FDECEA] border border-[#F5C2BE] text-[#B42318] flex items-center justify-center mb-3">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h3 className="text-[14px] font-semibold text-[#0F172A]">{title}</h3>
      {message && (
        <p className="text-[12.5px] text-[#475569] mt-1 max-w-sm leading-relaxed">
          {message}
        </p>
      )}
      {details && (
        <div className="mt-3 w-full max-w-md px-3 py-2 rounded-[8px] bg-[#FDECEA]/50 border border-[#F5C2BE] text-[11px] font-mono text-[#B42318] text-left break-words max-h-24 overflow-auto">
          {details}
        </div>
      )}
      {(onRetry || secondaryAction) && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {secondaryAction}
          {onRetry && (
            <Button
              variant="primary"
              size={compact ? 'sm' : 'md'}
              onClick={onRetry}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              {retryLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
