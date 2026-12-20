'use client';

import React, { useState, useRef, useEffect, useLayoutEffect, useId, useCallback, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/utils/cn';

export interface UniversalTooltipProps {
  content: ReactNode;
  shortcut?: string;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  delayMs?: number;
  closeDelayMs?: number;
  className?: string;
  disabled?: boolean;
}

// Global active tooltip singleton: ensures ONLY ONE tooltip is EVER visible on screen at once
let globalActiveTooltipId: string | null = null;
const activeListeners = new Set<(activeId: string | null) => void>();

function setActiveTooltip(id: string | null) {
  globalActiveTooltipId = id;
  activeListeners.forEach((fn) => fn(id));
}

export function UniversalTooltip({
  content,
  shortcut,
  children,
  side = 'top',
  delayMs = 300,
  closeDelayMs = 0,
  className,
  disabled = false,
}: UniversalTooltipProps) {
  const tooltipId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; arrowOffset: number; ready: boolean } | null>(null);

  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const enterTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const exitTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleActiveChange = (activeId: string | null) => {
      if (activeId !== tooltipId) {
        setIsOpen(false);
        setPos(null);
      } else {
        setIsOpen(true);
      }
    };
    activeListeners.add(handleActiveChange);
    return () => {
      activeListeners.delete(handleActiveChange);
    };
  }, [tooltipId]);

  const computePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const tRect = triggerRef.current.getBoundingClientRect();
    const tipRect = tooltipRef.current?.getBoundingClientRect();
    const tipW = tipRect?.width || 120;
    const tipH = tipRect?.height || 28;
    const pad = 8;
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = 0;
    let left = 0;
    let arrowOffset = 0;

    if (side === 'top') {
      const idealLeft = tRect.left + tRect.width / 2 - tipW / 2;
      left = Math.max(pad, Math.min(vw - tipW - pad, idealLeft));
      arrowOffset = tRect.left + tRect.width / 2 - left;
      top = Math.max(pad, tRect.top - tipH - gap);
    } else if (side === 'bottom') {
      const idealLeft = tRect.left + tRect.width / 2 - tipW / 2;
      left = Math.max(pad, Math.min(vw - tipW - pad, idealLeft));
      arrowOffset = tRect.left + tRect.width / 2 - left;
      top = Math.min(vh - tipH - pad, tRect.bottom + gap);
    } else if (side === 'left') {
      const idealTop = tRect.top + tRect.height / 2 - tipH / 2;
      top = Math.max(pad, Math.min(vh - tipH - pad, idealTop));
      arrowOffset = tRect.top + tRect.height / 2 - top;
      left = Math.max(pad, tRect.left - tipW - gap);
    } else {
      const idealTop = tRect.top + tRect.height / 2 - tipH / 2;
      top = Math.max(pad, Math.min(vh - tipH - pad, idealTop));
      arrowOffset = tRect.top + tRect.height / 2 - top;
      left = Math.min(vw - tipW - pad, tRect.right + gap);
    }

    setPos({ top, left, arrowOffset, ready: Boolean(tipRect) });
  }, [side]);

  useLayoutEffect(() => {
    if (isOpen) {
      computePosition();
    }
  }, [isOpen, content, computePosition]);

  const handleMouseEnter = () => {
    if (disabled || !content) return;
    if (exitTimeoutRef.current) {
      clearTimeout(exitTimeoutRef.current);
      exitTimeoutRef.current = null;
    }
    if (globalActiveTooltipId && globalActiveTooltipId !== tooltipId) {
      setActiveTooltip(null);
    }
    enterTimeoutRef.current = setTimeout(() => {
      setActiveTooltip(tooltipId);
    }, delayMs);
  };

  const handleMouseLeave = () => {
    if (enterTimeoutRef.current) {
      clearTimeout(enterTimeoutRef.current);
      enterTimeoutRef.current = null;
    }
    if (closeDelayMs <= 0) {
      if (globalActiveTooltipId === tooltipId) {
        setActiveTooltip(null);
      }
    } else {
      exitTimeoutRef.current = setTimeout(() => {
        if (globalActiveTooltipId === tooltipId) {
          setActiveTooltip(null);
        }
      }, closeDelayMs);
    }
  };

  useEffect(() => {
    const handleDismiss = () => {
      if (globalActiveTooltipId === tooltipId) {
        setActiveTooltip(null);
      }
    };
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      if (enterTimeoutRef.current) clearTimeout(enterTimeoutRef.current);
      if (exitTimeoutRef.current) clearTimeout(exitTimeoutRef.current);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
      if (globalActiveTooltipId === tooltipId) {
        setActiveTooltip(null);
      }
    };
  }, [tooltipId]);

  if (disabled || !content) {
    return <>{children}</>;
  }

  return (
    <>
      <div
        ref={triggerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleMouseEnter}
        onBlur={handleMouseLeave}
        className="inline-flex items-center justify-center"
      >
        {children}
      </div>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            style={{
              position: 'fixed',
              top: `${pos?.top ?? -9999}px`,
              left: `${pos?.left ?? -9999}px`,
              zIndex: 9999999,
              opacity: pos?.ready ? 1 : 0,
              transition: 'opacity 120ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            role="tooltip"
            className={cn(
              'pointer-events-none select-none bg-white text-[#0F172A] text-[12px] font-medium px-2.5 py-1.5 rounded-[8px] shadow-[0_10px_28px_rgba(15,23,42,0.14)] border border-[#E2E8F0] whitespace-nowrap inline-flex items-center gap-2',
              className
            )}
          >
            {side === 'top' && pos?.ready && (
              <span
                className="absolute -bottom-[5px] w-2 h-2 bg-white border-r border-b border-[#E2E8F0] rotate-45 pointer-events-none"
                style={{ left: `${Math.max(10, Math.min(pos.arrowOffset - 4, 240))}px` }}
              />
            )}
            {side === 'bottom' && pos?.ready && (
              <span
                className="absolute -top-[5px] w-2 h-2 bg-white border-l border-t border-[#E2E8F0] rotate-45 pointer-events-none"
                style={{ left: `${Math.max(10, Math.min(pos.arrowOffset - 4, 240))}px` }}
              />
            )}
            {side === 'left' && pos?.ready && (
              <span
                className="absolute -right-[5px] w-2 h-2 bg-white border-r border-t border-[#E2E8F0] rotate-45 pointer-events-none"
                style={{ top: `${Math.max(8, pos.arrowOffset - 4)}px` }}
              />
            )}
            {side === 'right' && pos?.ready && (
              <span
                className="absolute -left-[5px] w-2 h-2 bg-white border-l border-b border-[#E2E8F0] rotate-45 pointer-events-none"
                style={{ top: `${Math.max(8, pos.arrowOffset - 4)}px` }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{content}</span>
              {shortcut && (
                <kbd className="text-[11px] leading-none font-mono font-medium px-1.5 py-0.5 rounded-[4px] bg-[#F3F5F9] border border-[#E2E8F0] text-[#475569]">
                  {shortcut}
                </kbd>
              )}
            </span>
          </div>,
          document.body
        )}
    </>
  );
}
