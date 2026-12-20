'use client';

import React from 'react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, UploadCloud, X } from 'lucide-react';

export type AlertStatus = 'success' | 'danger' | 'warning' | 'accent' | 'default';

export interface ToastOptions {
  /** Optional stable ID so sequential updates (e.g. parse -> validate) replace the same toast. */
  id?: string | number;
  description?: string;
  /** Multiple error points formatted as clean bullets. */
  errors?: string[];
  /** Custom duration in ms. Defaults: 4000ms for success/info, sticky (Infinity) for error/warning. */
  duration?: number;
  status?: AlertStatus;
  /** Optional progress 0..100. */
  progress?: number;
  actionLabel?: string;
  onAction?: () => void;
  cancelLabel?: string;
  onCancel?: () => void;
  className?: string;
}

const DEDUPE_WINDOW_MS = 1200;
const recentToasts = new Map<string, number>();
const activeToastStack: Array<string | number> = [];
let escListenerAttached = false;

function trackToastId(id: string | number) {
  const existingIdx = activeToastStack.indexOf(id);
  if (existingIdx !== -1) activeToastStack.splice(existingIdx, 1);
  activeToastStack.push(id);
}

function untrackToastId(id: string | number) {
  const existingIdx = activeToastStack.indexOf(id);
  if (existingIdx !== -1) activeToastStack.splice(existingIdx, 1);
}

function ensureEscListener() {
  if (escListenerAttached || typeof window === 'undefined') return;
  escListenerAttached = true;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Do not hijack Esc when a modal/dialog is actively handling it
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    const newest = activeToastStack.pop();
    if (newest !== undefined) {
      toast.dismiss(newest);
    }
  });
}

function isDuplicateToast(key: string): boolean {
  const now = Date.now();
  // Prune stale entries
  for (const [k, ts] of recentToasts.entries()) {
    if (now - ts > DEDUPE_WINDOW_MS) recentToasts.delete(k);
  }
  const prev = recentToasts.get(key);
  if (prev && now - prev < DEDUPE_WINDOW_MS) {
    return true;
  }
  recentToasts.set(key, now);
  return false;
}

/**
 * Unified Flat Executive Toast Notification
 * Flat white card, 1px #E2E8F0 border, 12px radius, medium shadow, 360px wide, bottom-right.
 * Max 3 visible (configured on <Toaster visibleToasts={3} />).
 * Success/Info auto-dismiss in 4s (pauses on hover); Error/Warning stay sticky until dismissed.
 */
export function showExecutiveToast(
  type: 'success' | 'error' | 'warning' | 'info' | 'upload',
  title: string,
  options?: ToastOptions
) {
  ensureEscListener();

  const {
    id: explicitId,
    description,
    errors,
    duration: explicitDuration,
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

  // Auto-dismiss 4s for success/info/upload; sticky for error/warning unless explicitly overridden
  const isSticky = alertStatus === 'danger' || alertStatus === 'warning';
  const duration =
    explicitDuration !== undefined ? explicitDuration : isSticky ? Infinity : 4000;

  const rawColonIdx = !description && title.length > 52 ? title.indexOf(': ') : -1;
  const displayTitle = rawColonIdx > 0 ? title.slice(0, rawColonIdx) : title;
  const displayDescription =
    description ?? (rawColonIdx > 0 ? title.slice(rawColonIdx + 2) : undefined);

  // Dedupe identical rapid-fire toasts (unless updating an explicit id)
  if (explicitId === undefined) {
    const dedupeKey = `${alertStatus}|${displayTitle}|${displayDescription || ''}`;
    if (isDuplicateToast(dedupeKey)) {
      return undefined;
    }
  }

  const statusConfig = {
    success: {
      iconClass: 'text-[#067647]',
      btnClass: 'bg-[#067647] hover:bg-[#05603A] text-white',
      progressBarClass: 'bg-[#067647]',
      icon: <CheckCircle2 className="w-5 h-5 shrink-0 stroke-[2]" />,
      live: 'polite' as const,
      role: 'status' as const,
    },
    danger: {
      iconClass: 'text-[#B42318]',
      btnClass: 'bg-[#B42318] hover:bg-[#912018] text-white',
      progressBarClass: 'bg-[#B42318]',
      icon: <AlertCircle className="w-5 h-5 shrink-0 stroke-[2]" />,
      live: 'assertive' as const,
      role: 'alert' as const,
    },
    warning: {
      iconClass: 'text-[#93370D]',
      btnClass: 'bg-[#93370D] hover:bg-[#7A2E0E] text-white',
      progressBarClass: 'bg-[#93370D]',
      icon: <AlertTriangle className="w-5 h-5 shrink-0 stroke-[2]" />,
      live: 'assertive' as const,
      role: 'alert' as const,
    },
    accent: {
      iconClass: 'text-[#1849A9]',
      btnClass: 'bg-[#2358D5] hover:bg-[#1B46B0] text-white',
      progressBarClass: 'bg-[#2358D5]',
      icon:
        type === 'upload' ? (
          <UploadCloud className="w-5 h-5 shrink-0 stroke-[2]" />
        ) : (
          <Info className="w-5 h-5 shrink-0 stroke-[2]" />
        ),
      live: 'polite' as const,
      role: 'status' as const,
    },
    default: {
      iconClass: 'text-[#475569]',
      btnClass: 'bg-[#0F172A] hover:bg-[#1E293B] text-white',
      progressBarClass: 'bg-[#475569]',
      icon: <Info className="w-5 h-5 shrink-0 stroke-[2]" />,
      live: 'polite' as const,
      role: 'status' as const,
    },
  }[alertStatus];

  const hasBody = Boolean(displayDescription || (errors && errors.length > 0));
  const hasProgress = typeof progress === 'number';
  const hasActions = Boolean(actionLabel || cancelLabel);

  const toastId = toast.custom(
    (t) => (
      <div
        data-executive-toast="true"
        role={statusConfig.role}
        aria-live={statusConfig.live}
        className={cn(
          'w-[360px] max-w-[calc(100vw-2rem)] bg-white border border-[#E2E8F0] rounded-[12px] p-3.5 shadow-[0_8px_24px_rgba(15,23,42,0.10),0_2px_6px_rgba(15,23,42,0.04)] select-none pointer-events-auto',
          customClassName
        )}
      >
        <div className={cn('flex gap-3', hasBody ? 'items-start' : 'items-center')}>
          <div className={cn('w-5 h-5 flex items-center justify-center shrink-0', hasBody && 'mt-0.5', statusConfig.iconClass)}>
            {statusConfig.icon}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[#0F172A] leading-snug break-words">
              {displayTitle}
            </p>

            {displayDescription && (
              <p className="mt-0.5 text-[12px] text-[#475569] font-normal leading-relaxed break-words">
                {displayDescription}
              </p>
            )}

            {errors && errors.length > 0 && (
              <ul className="mt-2 pt-2 border-t border-[#E2E8F0] max-h-[120px] overflow-y-auto pr-1 space-y-1">
                {errors.map((err, idx) => {
                  const colonIndex = err.indexOf(':');
                  const hasPrefix = colonIndex > 0 && colonIndex < 35;
                  const prefix = hasPrefix ? err.slice(0, colonIndex) : null;
                  const rest = hasPrefix ? err.slice(colonIndex + 1).trim() : err;
                  return (
                    <li key={idx} className="flex items-start gap-2 text-[12px] leading-snug">
                      <span className="size-1.5 rounded-full bg-[#B42318] shrink-0 mt-1.5" />
                      <span className="break-words flex-1">
                        {prefix ? (
                          <>
                            <span className="font-medium text-[#0F172A]">{prefix}:</span>{' '}
                            <span className="text-[#475569]">{rest}</span>
                          </>
                        ) : (
                          <span className="text-[#475569]">{err}</span>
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
            onClick={() => {
              untrackToastId(t);
              toast.dismiss(t);
            }}
            className="w-6 h-6 -mr-1 -mt-0.5 flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F3F5F9] rounded-[6px] transition-colors cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {hasProgress && (
          <div className="mt-2.5 pl-8 space-y-1">
            <div className="w-full h-1.5 bg-[#F3F5F9] rounded-full overflow-hidden">
              <div
                className={cn('h-full transition-all duration-300 rounded-full', statusConfig.progressBarClass)}
                style={{ width: `${Math.min(100, Math.max(0, progress!))}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[11px] text-[#64748B] font-medium tabular-nums">
              <span>Processing…</span>
              <span>{progress}%</span>
            </div>
          </div>
        )}

        {!hasProgress && hasActions && (
          <div className="mt-2.5 pl-8 flex items-center justify-end gap-2">
            {cancelLabel && (
              <button
                type="button"
                onClick={() => {
                  if (onCancel) onCancel();
                  untrackToastId(t);
                  toast.dismiss(t);
                }}
                className="h-7 px-3 text-[12px] font-medium text-[#475569] hover:text-[#0F172A] bg-white hover:bg-[#F3F5F9] border border-[#CBD5E1] rounded-[8px] transition-colors cursor-pointer"
              >
                {cancelLabel}
              </button>
            )}
            {actionLabel && (
              <button
                type="button"
                onClick={() => {
                  if (onAction) onAction();
                  untrackToastId(t);
                  toast.dismiss(t);
                }}
                className={cn(
                  'h-7 px-3 text-[12px] font-medium rounded-[8px] transition-colors cursor-pointer',
                  statusConfig.btnClass
                )}
              >
                {actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    ),
    {
      id: explicitId,
      duration,
      onDismiss: (t) => untrackToastId(t.id),
      onAutoClose: (t) => untrackToastId(t.id),
    }
  );

  trackToastId(toastId);
  return toastId;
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
  dismiss: (id?: string | number) => {
    if (id !== undefined) {
      untrackToastId(id);
      toast.dismiss(id);
    } else {
      activeToastStack.length = 0;
      toast.dismiss();
    }
  },
  promise: <T,>(
    promise: Promise<T>,
    messages: {
      loading: string;
      success: string | ((data: T) => string);
      error: string | ((err: unknown) => string);
    },
    id?: string | number
  ): Promise<T> => {
    const toastId =
      showExecutiveToast('info', messages.loading, {
        id,
        duration: Infinity,
      }) ?? id;
    return promise
      .then((data) => {
        const msg = typeof messages.success === 'function' ? messages.success(data) : messages.success;
        showExecutiveToast('success', msg, { id: toastId, duration: 4000 });
        return data;
      })
      .catch((err) => {
        const msg = typeof messages.error === 'function' ? messages.error(err) : messages.error;
        showExecutiveToast('error', msg, { id: toastId, duration: Infinity });
        throw err;
      });
  },
};
