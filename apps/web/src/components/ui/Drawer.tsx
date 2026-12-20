'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronUp, ChevronDown, AlertTriangle } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from './button';

export type DrawerSize = 'sm' | 'lg';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  /** 480px (sm) or 640px (lg) */
  size?: DrawerSize;
  /** Non-dimming by default so underlying table remains readable */
  dimBackdrop?: boolean;
  /** Optional J/K record traversal */
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  positionLabel?: string;
  /** Dirty guard on close */
  isDirty?: boolean;
  preventClose?: boolean;
  /** Ctrl+Enter / Cmd+Enter submit */
  onSubmit?: () => void;
  /** Ctrl+Shift+Enter / Cmd+Shift+Enter submit & add new */
  onSubmitAndNew?: () => void;
  footer?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

const DRAWER_WIDTH: Record<DrawerSize, string> = {
  sm: 'max-w-[480px]',
  lg: 'max-w-[640px]',
};

function hasOpenNestedPortal(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      '[data-portal="dropdown"], [data-portal="custom-select"], [data-portal="datepicker"], [data-portal="custom-datepicker"], [data-portal="searchable-select"], [data-portal="action-menu"]'
    )
  );
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable
  );
}

export function Drawer({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  size = 'sm',
  dimBackdrop = false,
  onPrev,
  onNext,
  hasPrev = true,
  hasNext = true,
  positionLabel,
  isDirty = false,
  preventClose = false,
  onSubmit,
  onSubmitAndNew,
  footer,
  className,
  bodyClassName,
  children,
}: DrawerProps) {
  const titleId = React.useId();
  const panelRef = React.useRef<HTMLDivElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = React.useState(false);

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

  React.useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => panelRef.current?.focus());
    return () => {
      cancelAnimationFrame(raf);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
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

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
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

      if (!e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target)) {
        if ((e.key === 'j' || e.key === 'J') && onNext && hasNext) {
          e.preventDefault();
          onNext();
        } else if ((e.key === 'k' || e.key === 'K') && onPrev && hasPrev) {
          e.preventDefault();
          onPrev();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, requestClose, showDiscardConfirm, onSubmit, onSubmitAndNew, onPrev, onNext, hasPrev, hasNext]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[50] flex justify-end',
        dimBackdrop ? 'bg-[#0F172A]/35 backdrop-blur-[1px]' : 'bg-transparent pointer-events-none'
      )}
      onMouseDown={(e) => {
        if (dimBackdrop && e.target === e.currentTarget) {
          requestClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={dimBackdrop || undefined}
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cn(
          'pointer-events-auto relative flex flex-col w-full h-full bg-white border-l border-[#E2E8F0] shadow-[-8px_0_32px_rgba(15,23,42,0.10)] outline-none animate-in slide-in-from-right duration-200',
          DRAWER_WIDTH[size],
          className
        )}
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E2E8F0] bg-white">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              {title && (
                <h2
                  id={titleId}
                  className="text-[15px] font-semibold text-[#0F172A] truncate leading-snug"
                >
                  {title}
                </h2>
              )}
              {badge}
            </div>
            {subtitle && (
              <p className="text-[12px] text-[#64748B] truncate mt-0.5">{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(onPrev || onNext) && (
              <div className="flex items-center gap-1 mr-1 pr-2 border-r border-[#E2E8F0]">
                {positionLabel && (
                  <span className="text-[12px] text-[#64748B] tabular-nums mr-1">
                    {positionLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onPrev}
                  disabled={!onPrev || !hasPrev}
                  title="Previous (K)"
                  aria-label="Previous record"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-[6px] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  disabled={!onNext || !hasNext}
                  title="Next (J)"
                  aria-label="Next record"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-[6px] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={requestClose}
              disabled={preventClose}
              aria-label="Close drawer"
              className="inline-flex items-center justify-center w-7 h-7 rounded-[6px] text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dirty Guard Banner */}
        {showDiscardConfirm && (
          <div
            role="alert"
            className="shrink-0 flex items-center justify-between gap-3 px-5 py-2.5 bg-[#FEF3E2] border-b border-[#F8DFB8] text-[#93370D] text-[12px]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="font-medium truncate">Discard unsaved changes?</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button size="sm" variant="ghost" onClick={() => setShowDiscardConfirm(false)}>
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

        {/* Body */}
        <div className={cn('flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>
          {children}
        </div>

        {/* Sticky Footer */}
        {footer && (
          <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
