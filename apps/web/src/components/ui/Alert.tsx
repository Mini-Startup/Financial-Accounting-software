'use client';

import * as React from 'react';
import { Info, CheckCircle2, AlertTriangle, AlertCircle, X } from 'lucide-react';
import { cn } from '@/utils/cn';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps {
  variant?: AlertVariant;
  title?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  dismissible?: boolean;
  /** When set, persists dismissal in localStorage and offers "Don't show again" */
  dismissKey?: string;
  onDismiss?: () => void;
  className?: string;
}

const ALERT_STYLES: Record<
  AlertVariant,
  { wrap: string; icon: React.ComponentType<{ className?: string }>; iconColor: string }
> = {
  info: {
    wrap: 'bg-[#EAF1FE] border-[#C8DCFC] text-[#1849A9]',
    icon: Info,
    iconColor: 'text-[#1849A9]',
  },
  success: {
    wrap: 'bg-[#E8F6EE] border-[#C5E8D5] text-[#067647]',
    icon: CheckCircle2,
    iconColor: 'text-[#067647]',
  },
  warning: {
    wrap: 'bg-[#FEF3E2] border-[#F8DFB8] text-[#93370D]',
    icon: AlertTriangle,
    iconColor: 'text-[#93370D]',
  },
  danger: {
    wrap: 'bg-[#FDECEA] border-[#F5C2BE] text-[#B42318]',
    icon: AlertCircle,
    iconColor: 'text-[#B42318]',
  },
};

export function Alert({
  variant = 'info',
  title,
  children,
  action,
  dismissible = false,
  dismissKey,
  onDismiss,
  className,
}: AlertProps) {
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    if (!dismissKey || typeof window === 'undefined') return;
    try {
      if (window.localStorage.getItem(`ft-alert-dismissed:${dismissKey}`) === '1') {
        setHidden(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [dismissKey]);

  if (hidden) return null;

  const style = ALERT_STYLES[variant];
  const Icon = style.icon;

  const handleDismiss = (persist = false) => {
    if (persist && dismissKey && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`ft-alert-dismissed:${dismissKey}`, '1');
      } catch {
        // ignore
      }
    }
    setHidden(true);
    onDismiss?.();
  };

  return (
    <div
      role={variant === 'danger' || variant === 'warning' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 px-3.5 py-2.5 rounded-[8px] border text-[13px] leading-relaxed',
        style.wrap,
        className
      )}
    >
      <Icon className={cn('w-4 h-4 shrink-0 mt-0.5', style.iconColor)} />
      <div className="flex-1 min-w-0">
        {title && <div className="font-semibold leading-snug mb-0.5">{title}</div>}
        <div className="text-[12.5px] opacity-95">{children}</div>
        {dismissKey && (
          <button
            type="button"
            onClick={() => handleDismiss(true)}
            className="mt-1 text-[11px] font-medium underline underline-offset-2 opacity-80 hover:opacity-100 cursor-pointer"
          >
            Don&apos;t show again
          </button>
        )}
      </div>
      {(action || dismissible) && (
        <div className="flex items-center gap-2 shrink-0 ml-1">
          {action}
          {dismissible && (
            <button
              type="button"
              onClick={() => handleDismiss(false)}
              aria-label="Dismiss alert"
              className="p-0.5 rounded-[4px] opacity-70 hover:opacity-100 hover:bg-black/5 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
