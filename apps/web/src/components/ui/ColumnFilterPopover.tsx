'use client';

import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Filter, Search, X } from 'lucide-react';
import { CustomCheckbox } from './CustomCheckbox';
import { cn } from '@/utils/cn';

export interface ColumnFilterOption {
  value: string;
  label: string;
  sublabel?: string;
}

export interface ColumnFilterPopoverProps {
  /** Column title shown inside the popover header */
  label: string;
  /** Available distinct values for checkbox multi-select */
  options: ColumnFilterOption[];
  /** Currently selected values (empty array = no filter / all) */
  selected: string[];
  /** Callback invoked with updated selected values */
  onChange: (next: string[]) => void;
  /** Render as a compact icon beside a column header sort arrow (default) or a labeled pill button */
  variant?: 'icon' | 'button';
  /** Optional placeholder shown on variant='button' when nothing is selected */
  placeholder?: string;
  /** Optional width class for variant='button' */
  className?: string;
}

/**
 * Multi-select checkbox filter used both:
 *  - inline in table column headers (beside sort arrows), and
 *  - as top filter bar dropdowns (so users can select 1 or many values everywhere).
 */
export function ColumnFilterPopover({
  label,
  options,
  selected,
  onChange,
  variant = 'icon',
  placeholder,
  className,
}: ColumnFilterPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const hasFilter = selected.length > 0;

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [options, search]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const panelWidth = 248;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = 320;
    const top =
      spaceBelow < estimatedHeight && rect.top > estimatedHeight
        ? Math.max(8, rect.top - estimatedHeight - 4)
        : rect.bottom + 4;
    setCoords({ top, left });
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        panelRef.current &&
        !panelRef.current.contains(target)
      ) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setSearch('');
      }
    };
    const onScrollOrResize = (e: Event) => {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [isOpen]);

  const toggleValue = (val: string) => {
    const next = new Set(selectedSet);
    if (next.has(val)) next.delete(val);
    else next.add(val);
    onChange(Array.from(next));
  };

  const handleSelectAllFiltered = () => {
    const next = new Set(selectedSet);
    filteredOptions.forEach((o) => next.add(o.value));
    onChange(Array.from(next));
  };

  const handleClear = () => {
    onChange([]);
  };

  const buttonText = useMemo(() => {
    if (selected.length === 0) return placeholder || `All ${label}`;
    if (selected.length === 1) {
      return options.find((o) => o.value === selected[0])?.label || selected[0];
    }
    return `${selected.length} ${label}`;
  }, [selected, options, label, placeholder]);

  return (
    <>
      {variant === 'icon' ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isOpen) {
              updatePosition();
            }
            setIsOpen((prev) => !prev);
          }}
          title={hasFilter ? `Filter ${label} (${selected.length} selected)` : `Filter ${label}`}
          aria-label={`Filter ${label}`}
          aria-expanded={isOpen}
          className={cn(
            'relative inline-flex items-center justify-center w-5 h-5 rounded-md transition-all cursor-pointer shrink-0',
            hasFilter || isOpen
              ? 'bg-blue-100 text-[#2652C8] opacity-100'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
            className
          )}
        >
          <Filter className={cn('w-3 h-3', hasFilter && 'fill-[#2652C8]/20')} />
          {hasFilter && (
            <span className="absolute -top-1 -right-1 min-w-[13px] h-[13px] px-0.5 rounded-full bg-[#2652C8] text-white text-[8px] font-bold leading-none flex items-center justify-center">
              {selected.length}
            </span>
          )}
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isOpen) {
              updatePosition();
            }
            setIsOpen((prev) => !prev);
          }}
          aria-expanded={isOpen}
          className={cn(
            'h-8 px-2.5 inline-flex items-center justify-between gap-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 shrink-0',
            hasFilter || isOpen
              ? 'bg-blue-50/70 border-[#2652C8]/50 text-[#2652C8]'
              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50',
            className
          )}
        >
          <span className="truncate">{buttonText}</span>
          <span className="flex items-center gap-1 shrink-0">
            {hasFilter ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClear();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    handleClear();
                  }
                }}
                className="p-0.5 rounded hover:bg-blue-200/60 text-[#2652C8]"
                title={`Clear ${label} filter`}
              >
                <X className="w-3 h-3" />
              </span>
            ) : (
              <Filter className="w-3 h-3 text-slate-400" />
            )}
          </span>
        </button>
      )}

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            data-portal="column-filter"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 248,
              zIndex: 999999,
            }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl shadow-[0_14px_34px_rgba(15,23,42,0.16)] overflow-hidden flex flex-col max-h-[320px] select-none"
          >
            {/* Header */}
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide truncate">
                Filter: {label}
              </span>
              {hasFilter && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-[10.5px] font-semibold text-[#2652C8] hover:underline cursor-pointer shrink-0"
                >
                  Clear ({selected.length})
                </button>
              )}
            </div>

            {/* Search */}
            {options.length > 5 && (
              <div className="p-2 border-b border-slate-100">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search ${label.toLowerCase()}...`}
                    className="w-full h-7 pl-7 pr-6 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#2652C8]"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Checkbox Options */}
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {filteredOptions.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">No matches</div>
              ) : (
                filteredOptions.map((opt) => {
                  const checked = selectedSet.has(opt.value);
                  return (
                    <div
                      key={opt.value}
                      onClick={() => toggleValue(opt.value)}
                      className={cn(
                        'flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors',
                        checked
                          ? 'bg-blue-50 text-[#2652C8] font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      )}
                    >
                      <CustomCheckbox
                        checked={checked}
                        onChange={() => toggleValue(opt.value)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{opt.label}</div>
                        {opt.sublabel && (
                          <div className="text-[10px] text-slate-400 truncate font-mono">
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-2.5 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="text-slate-600 hover:text-[#2652C8] font-medium cursor-pointer"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setSearch('');
                }}
                className="px-2.5 py-0.5 rounded-md bg-[#2652C8] text-white font-semibold hover:bg-[#1D4ED8] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
