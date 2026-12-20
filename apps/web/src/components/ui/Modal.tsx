'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useScrollLock } from '@/hooks/useScrollLock';
import { Button } from './button';

export type ModalSize = 'sm' | 'md' | 'lg';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  /** 400px (sm), 560px (md), 760px (lg) */
  size?: ModalSize;
  /** When true, attempting to close (X, Esc, backdrop) asks to discard unsaved changes */
  isDirty?: boolean;
  /** Blocks close during an in-flight submit */
  preventClose?: boolean;
  /** Triggered by Ctrl+Enter / Cmd+Enter */
  onSubmit?: () => void;
  /** Triggered by Ctrl+Shift+Enter / Cmd+Shift+Enter */
  onSubmitAndNew?: () => void;
  /** Optional footer slot (rendered sticky at bottom) */
  footer?: React.ReactNode;
  /** Hide default close button in header */
  hideCloseButton?: boolean;
  /** Click backdrop to close (default: true) */
  closeOnBackdropClick?: boolean;
  className?: string;
  bodyClassName?: string;
  headerClassName?: string;
  footerClassName?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

const SIZE_MAP: Record<ModalSize, string> = {
  sm: 'max-w-[400px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[760px]',
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function hasOpenNestedPortal(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      '[data-portal="dropdown"], [data-portal="custom-select"], [data-portal="datepicker"], [data-portal="custom-datepicker"], [data-portal="searchable-select"], [data-portal="action-menu"]'
    )
  );
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  icon,
  size = 'md',
  isDirty = false,
  preventClose = false,
  onSubmit,
  onSubmitAndNew,
  footer,
  hideCloseButton = false,
  closeOnBackdropClick = true,
  className,
  bodyClassName,
  headerClassName,
  footerClassName,
  initialFocusRef,
  children,
}: ModalProps) {
  const titleId = React.useId();
  const descriptionId = React.useId();
  const panelRef = React.useRef<HTMLDivElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = React.useState(false);

  useScrollLock(isOpen);

  // Reset discard prompt whenever modal closes or dirtiness clears
  React.useEffect(() => {
    if (!isOpen || !isDirty) {
      setShowDiscardConfirm(false);
    }
  }, [isOpen, isDirty]);

  const requestClose = React.useCallback(() => {
    if (preventClose) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  }, [preventClose, isDirty, onClose]);

  // Manage focus entry & restore
  React.useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const raf = requestAnimationFrame(() => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
      } else if (panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          panelRef.current.focus();
        }
      }
    });

    return () => {
      cancelAnimationFrame(raf);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, initialFocusRef]);

  // Keyboard shortcuts: Esc, Tab trap, Ctrl/Cmd+Enter, Ctrl/Cmd+Shift+Enter
  React.useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inThisModal =
        panelRef.current && (panelRef.current.contains(target) || target === document.body);

      if (e.key === 'Escape') {
        if (hasOpenNestedPortal()) return;
        e.stopPropagation();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
          return;
        }
        requestClose();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && inThisModal) {
        if (e.shiftKey && onSubmitAndNew) {
          e.preventDefault();
          e.stopPropagation();
          onSubmitAndNew();
          return;
        }
        if (!e.shiftKey && onSubmit) {
          e.preventDefault();
          e.stopPropagation();
          onSubmit();
          return;
        }
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !panelRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, requestClose, showDiscardConfirm, onSubmit, onSubmitAndNew]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-[2px] animate-in fade-in duration-150"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && closeOnBackdropClick) {
          requestClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        className={cn(
          'relative flex flex-col w-full max-h-[calc(100vh-2rem)] bg-white rounded-[12px] border border-[#E2E8F0] shadow-[0_20px_50px_rgba(15,23,42,0.18)] outline-none overflow-hidden animate-in zoom-in-95 duration-150',
          SIZE_MAP[size],
          className
        )}
      >
        {/* Sticky Header */}
        {(title || !hideCloseButton) && (
          <div
            className={cn(
              'shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0] bg-white',
              headerClassName
            )}
          >
            <div className="flex items-start gap-3 min-w-0">
              {icon && <div className="shrink-0 mt-0.5">{icon}</div>}
              <div className="min-w-0">
                {title && (
                  <h2
                    id={titleId}
                    className="text-[15px] font-semibold text-[#0F172A] leading-snug"
                  >
                    {title}
                  </h2>
                )}
                {description && (
                  <p
                    id={descriptionId}
                    className="text-[12px] text-[#64748B] mt-0.5 leading-relaxed"
                  >
                    {description}
                  </p>
                )}
              </div>
            </div>
            {!hideCloseButton && (
              <button
                type="button"
                onClick={requestClose}
                disabled={preventClose}
                aria-label="Close dialog"
                className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-[6px] text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Inline Unsaved Changes Discard Guard */}
        {showDiscardConfirm && (
          <div
            role="alert"
            className="shrink-0 flex items-center justify-between gap-3 px-5 py-2.5 bg-[#FEF3E2] border-b border-[#F8DFB8] text-[#93370D] text-[12px]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="font-medium truncate">
                Discard unsaved changes?
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowDiscardConfirm(false)}
              >
                Keep editing
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  setShowDiscardConfirm(false);
                  onClose();
                }}
              >
                Discard
              </Button>
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className={cn('flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>
          {children}
        </div>

        {/* Sticky Footer */}
        {footer && (
          <div
            className={cn(
              'shrink-0 flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC]',
              footerClassName
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
