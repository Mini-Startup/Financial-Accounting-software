'use client';

import { Loader2, RefreshCw } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';
import { Button } from './button';

export interface LoadingOverlayProps {
  message?: string;
  description?: string;
  fullScreen?: boolean;
  /** When provided, applies 150ms delay, 300ms min duration, and 10s slow/retry notice */
  isLoading?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function LoadingOverlay({
  message = 'Loading…',
  description,
  fullScreen = false,
  isLoading = true,
  onRetry,
  retryLabel = 'Retry',
  className,
}: LoadingOverlayProps) {
  const { showLoading, isSlow } = useDelayedLoading(isLoading);

  if (!showLoading) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center bg-white/80 backdrop-blur-[2px] z-40 p-6 rounded-[12px] transition-opacity duration-150 animate-in fade-in',
        fullScreen ? 'fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px]' : 'absolute inset-0',
        className
      )}
    >
      <div className="bg-white px-6 py-5 rounded-[12px] shadow-[0_12px_32px_rgba(15,23,42,0.12)] border border-[#E2E8F0] flex flex-col items-center text-center max-w-xs">
        <div className="w-10 h-10 rounded-[10px] bg-[#EAF0FD] border border-[#C8DCFC] flex items-center justify-center mb-3">
          <Loader2 className="w-5 h-5 text-[#2358D5] animate-spin stroke-[2.25]" />
        </div>
        <p className="text-[14px] font-semibold text-[#0F172A]">{message}</p>
        {description && (
          <p className="text-[12px] text-[#64748B] mt-1 leading-relaxed">{description}</p>
        )}
        {isSlow && (
          <div className="mt-3 pt-3 border-t border-[#E2E8F0] w-full space-y-2">
            <p className="text-[12px] text-[#93370D]">
              This is taking longer than expected.
            </p>
            {onRetry && (
              <Button
                size="sm"
                variant="secondary"
                onClick={onRetry}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                {retryLabel}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
