'use client';

import React from 'react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { Check, AlertCircle, AlertTriangle, Info, UploadCloud, X } from 'lucide-react';

export type AlertStatus = 'success' | 'danger' | 'warning' | 'accent' | 'default';

export interface ToastOptions {
  description?: string;
  errors?: string[]; // Multiple error points formatted as clean bullets
  duration?: number;
  status?: AlertStatus;
  progress?: number; // 0 to 100
  actionLabel?: string;
  onAction?: () => void;
  cancelLabel?: string;
  onCancel?: () => void;
  className?: string;
}

/**
 * Executive Alert Notification Toaster
 * Double-framed card aesthetic: crisp white outer shell with concentric inner tinted surface,
 * soft semantic border, floating white circular icon badge, and pill-shaped actions.
 */
export function showExecutiveToast(
  type: 'success' | 'error' | 'warning' | 'info' | 'upload',
  title: string,
  options?: ToastOptions
) {
  const {
    description,
    errors,
    duration = errors && errors.length > 0 ? 7000 : 4000,
    status: explicitStatus,
    progress,
    actionLabel,
    onAction,
    cancelLabel,
    onCancel,
    className: customClassName,
  } = options || {};

  const alertStatus: AlertStatus =
    explicitStatus ||
    (type === 'success'
      ? 'success'
      : type === 'error'
      ? 'danger'
      : type === 'warning'
      ? 'warning'
      : 'accent');

  const statusConfig = {
    success: {
      innerCardClass: 'border-emerald-200/75 bg-gradient-to-br from-emerald-50/80 via-emerald-50/35 to-white',
      iconWrapClass: 'bg-white text-emerald-600 border border-emerald-100 shadow-2xs',
      btnClass: 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white',
      progressBarClass: 'bg-emerald-500',
      icon: <Check className="w-4 h-4 stroke-[2.5]" />,
    },
    danger: {
      innerCardClass: 'border-rose-200/75 bg-gradient-to-br from-rose-50/80 via-rose-50/35 to-white',
      iconWrapClass: 'bg-white text-rose-500 border border-rose-100 shadow-2xs',
      btnClass: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white',
      progressBarClass: 'bg-rose-500',
      icon: <AlertCircle className="w-4 h-4 stroke-[2.2]" />,
    },
    warning: {
      innerCardClass: 'border-amber-200/75 bg-gradient-to-br from-amber-50/80 via-amber-50/35 to-white',
      iconWrapClass: 'bg-white text-amber-500 border border-amber-100 shadow-2xs',
      btnClass: 'bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white',
      progressBarClass: 'bg-amber-500',
      icon: <AlertTriangle className="w-4 h-4 stroke-[2.2]" />,
    },
    accent: {
      innerCardClass: 'border-blue-200/75 bg-gradient-to-br from-blue-50/80 via-blue-50/35 to-white',
      iconWrapClass: 'bg-white text-[#2652C8] border border-blue-100 shadow-2xs',
      btnClass: 'bg-[#2652C8] hover:bg-[#1E42A8] active:bg-[#183688] text-white',
      progressBarClass: 'bg-[#2652C8]',
      icon:
        type === 'upload' ? (
          <UploadCloud className="w-4 h-4 stroke-[2.2]" />
        ) : (
          <Info className="w-4 h-4 stroke-[2.2]" />
        ),
    },
    default: {
      innerCardClass: 'border-slate-200/80 bg-gradient-to-br from-slate-50/80 via-slate-50/35 to-white',
      iconWrapClass: 'bg-white text-slate-700 border border-slate-200/80 shadow-2xs',
      btnClass: 'bg-slate-800 hover:bg-slate-900 active:bg-slate-950 text-white',
      progressBarClass: 'bg-slate-700',
      icon: <Info className="w-4 h-4 stroke-[2.2]" />,
    },
  }[alertStatus];

  const rawColonIdx = !description && title.length > 45 ? title.indexOf(': ') : -1;
  const displayTitle = rawColonIdx > 0 ? title.slice(0, rawColonIdx) : title;
  const displayDescription =
    description ?? (rawColonIdx > 0 ? title.slice(rawColonIdx + 2) : undefined);

  const hasBody = Boolean(displayDescription || (errors && errors.length > 0));
  const hasProgress = typeof progress === 'number';
  const hasActions = Boolean(actionLabel || cancelLabel);

  return toast.custom(
    (t) => (
      <div
        data-executive-toast="true"
        className="w-[380px] max-w-[calc(100vw-2rem)] select-none pointer-events-auto"
      >
        {/* Outer White Shell */}
        <div
          className={cn(
            'rounded-[22px] bg-white p-1.5 border border-slate-200/80 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12),0_4px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-200 animate-in fade-in slide-in-from-top-2',
            customClassName
          )}
        >
          {/* Inner Tinted Card */}
          <div
            className={cn(
              'rounded-[16px] border px-3.5 py-3',
              statusConfig.innerCardClass
            )}
          >
            {/* Main Row */}
            <div className={cn('flex gap-3', hasBody ? 'items-start' : 'items-center')}>
              <div
                className={cn(
                  'size-9 rounded-full flex items-center justify-center shrink-0',
                  hasBody && 'mt-0.5',
                  statusConfig.iconWrapClass
                )}
              >
                {statusConfig.icon}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-slate-900 tracking-tight leading-snug break-words">
                  {displayTitle}
                </p>

                {displayDescription && (
                  <p className="mt-0.5 text-[12px] text-slate-500 font-normal leading-relaxed break-words">
                    {displayDescription}
                  </p>
                )}

                {errors && errors.length > 0 && (
                  <ul className="mt-2 pt-2 border-t border-slate-200/60 max-h-[120px] overflow-y-auto pr-1 space-y-1.5">
                    {errors.map((err, idx) => {
                      const colonIndex = err.indexOf(':');
                      const hasPrefix = colonIndex > 0 && colonIndex < 35;
                      const prefix = hasPrefix ? err.slice(0, colonIndex) : null;
                      const rest = hasPrefix ? err.slice(colonIndex + 1).trim() : err;

                      return (
                        <li key={idx} className="flex items-start gap-2 text-xs leading-snug">
                          <span className="size-1.5 rounded-full bg-rose-500 shrink-0 mt-1.5" />
                          <span className="break-words flex-1">
                            {prefix ? (
                              <>
                                <span className="font-medium text-slate-800">{prefix}:</span>{' '}
                                <span className="text-slate-500">{rest}</span>
                              </>
                            ) : (
                              <span className="text-slate-600">{err}</span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <button
                type="button"
                onClick={() => toast.dismiss(t)}
                className="p-1 -mr-1 -mt-0.5 text-slate-400 hover:text-slate-700 hover:bg-white/80 rounded-full transition-colors cursor-pointer shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Progress Bar (if active) */}
            {hasProgress && (
              <div className="mt-3 pl-12 space-y-1">
                <div className="w-full h-1.5 bg-white/80 border border-slate-200/60 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all duration-300 rounded-full',
                      statusConfig.progressBarClass
                    )}
                    style={{ width: `${Math.min(100, Math.max(0, progress!))}%` }}
                  />
                </div>
                <div className="flex justify-between items-center text-[11px] text-slate-400 font-medium tabular-nums">
                  <span>Processing...</span>
                  <span>{progress}%</span>
                </div>
              </div>
            )}

            {/* Action Buttons (only rendered when provided) */}
            {!hasProgress && hasActions && (
              <div className="mt-3 pl-12 flex items-center justify-end gap-2">
                {cancelLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onCancel) onCancel();
                      toast.dismiss(t);
                    }}
                    className="h-7 px-3.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white/80 hover:bg-white border border-slate-200/80 rounded-full transition-colors cursor-pointer"
                  >
                    {cancelLabel}
                  </button>
                )}
                {actionLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onAction) onAction();
                      toast.dismiss(t);
                    }}
                    className={cn(
                      'h-7 px-4 text-xs font-semibold rounded-full shadow-xs transition-all cursor-pointer active:scale-95',
                      statusConfig.btnClass
                    )}
                  >
                    {actionLabel}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    { duration }
  );
}

export const notify = {
  success: (title: string, options?: string | ToastOptions) => {
    if (typeof options === 'string') {
      return showExecutiveToast('success', title, { description: options });
    }
    return showExecutiveToast('success', title, options);
  },
  error: (title: string, options?: string | ToastOptions) => {
    if (typeof options === 'string') {
      return showExecutiveToast('error', title, { description: options });
    }
    return showExecutiveToast('error', title, options);
  },
  info: (title: string, options?: string | ToastOptions) => {
    if (typeof options === 'string') {
      return showExecutiveToast('info', title, { description: options });
    }
    return showExecutiveToast('info', title, options);
  },
  warning: (title: string, options?: string | ToastOptions) => {
    if (typeof options === 'string') {
      return showExecutiveToast('warning', title, { description: options });
    }
    return showExecutiveToast('warning', title, options);
  },
  upload: (title: string, options?: ToastOptions) =>
    showExecutiveToast('upload', title, options),
  custom: (status: AlertStatus, title: string, options?: ToastOptions) =>
    showExecutiveToast('info', title, { ...options, status }),
};
