'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  onSelect: () => void;
  variant?: 'default' | 'danger';
  disabled?: boolean;
  disabledReason?: string;
  dividerBefore?: boolean;
}

export interface ActionMenuProps {
  items: ActionMenuItem[];
  trigger?: React.ReactNode;
  align?: 'left' | 'right';
  label?: string;
  className?: string;
  menuWidth?: number;
}

export function ActionMenu({
  items,
  trigger,
  align = 'right',
  label = 'More actions',
  className,
  menuWidth = 196,
}: ActionMenuProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [coords, setCoords] = React.useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const visibleItems = items;

  const computeCoords = React.useCallback(() => {
    if (!triggerRef.current) return null;
    const rect = triggerRef.current.getBoundingClientRect();
    const estHeight = visibleItems.length * 34 + 12;
    const openUpward = window.innerHeight - rect.bottom < estHeight && rect.top > estHeight;
    let left = align === 'right' ? rect.right - menuWidth : rect.left;
    if (left + menuWidth > window.innerWidth - 8) left = window.innerWidth - menuWidth - 8;
    if (left < 8) left = 8;
    return openUpward
      ? { bottom: window.innerHeight - rect.top + 4, left }
      : { top: rect.bottom + 4, left };
  }, [align, menuWidth, visibleItems.length]);

  const openMenu = () => {
    setCoords(computeCoords());
    setIsOpen(true);
    setActiveIndex(visibleItems.findIndex((i) => !i.disabled));
  };

  const closeMenu = () => {
    setIsOpen(false);
    setActiveIndex(-1);
  };

  React.useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        closeMenu();
      }
    };
    const onScrollResize = () => setCoords(computeCoords());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => {
          for (let step = 1; step <= visibleItems.length; step++) {
            const idx = (prev + step) % visibleItems.length;
            if (!visibleItems[idx].disabled) return idx;
          }
          return prev;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => {
          for (let step = 1; step <= visibleItems.length; step++) {
            const idx = (prev - step + visibleItems.length) % visibleItems.length;
            if (!visibleItems[idx].disabled) return idx;
          }
          return prev;
        });
      } else if (e.key === 'Enter' && activeIndex >= 0 && !visibleItems[activeIndex]?.disabled) {
        e.preventDefault();
        const item = visibleItems[activeIndex];
        closeMenu();
        item.onSelect();
      }
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('scroll', onScrollResize, true);
    window.addEventListener('resize', onScrollResize);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('scroll', onScrollResize, true);
      window.removeEventListener('resize', onScrollResize);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen, activeIndex, visibleItems, computeCoords]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          isOpen ? closeMenu() : openMenu();
        }}
        className={cn(
          'inline-flex items-center justify-center rounded-[6px] text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30',
          !trigger && 'w-7 h-7',
          className
        )}
      >
        {trigger || <MoreHorizontal className="w-4 h-4" />}
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            data-portal="action-menu"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              ...(coords.bottom !== undefined ? { bottom: coords.bottom } : { top: coords.top }),
              left: coords.left,
              width: menuWidth,
              zIndex: 99999,
            }}
            className="bg-white border border-[#E2E8F0] rounded-[8px] shadow-[0_10px_28px_rgba(15,23,42,0.14)] py-1 animate-in fade-in zoom-in-95 duration-100"
          >
            {visibleItems.map((item, idx) => (
              <React.Fragment key={item.id}>
                {item.dividerBefore && <div className="my-1 border-t border-[#E2E8F0]" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.disabled ? item.disabledReason : undefined}
                  onMouseEnter={() => !item.disabled && setActiveIndex(idx)}
                  onClick={() => {
                    if (item.disabled) return;
                    closeMenu();
                    item.onSelect();
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-3 py-1.5 text-[13px] text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                    item.variant === 'danger'
                      ? activeIndex === idx
                        ? 'bg-[#FDECEA] text-[#B42318]'
                        : 'text-[#B42318] hover:bg-[#FDECEA]'
                      : activeIndex === idx
                      ? 'bg-[#F1F5F9] text-[#0F172A]'
                      : 'text-[#334155] hover:bg-[#F8FAFC]'
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    {item.icon && <span className="shrink-0 w-3.5 h-3.5 inline-flex items-center justify-center">{item.icon}</span>}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <kbd className="shrink-0 text-[10px] font-mono text-[#64748B] bg-[#F1F5F9] border border-[#E2E8F0] rounded-[4px] px-1 py-0.5 leading-none">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              </React.Fragment>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
