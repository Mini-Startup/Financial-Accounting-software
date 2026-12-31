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

export interface ColumnFilterSection {
  id: string;
  label: string;
  options: ColumnFilterOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}

export interface ColumnFilterPopoverProps {
  /** Column title shown inside the popover header */
  label: string;
  /** Available distinct values for single-list checkbox multi-select */
  options?: ColumnFilterOption[];
  /** Currently selected values for single-list mode (empty array = no filter / all) */
  selected?: string[];
  /** Callback invoked with updated selected values for single-list mode */
  onChange?: (next: string[]) => void;
  /** Compound multi-section mode (e.g. Script + Exchange, or Side + Type + Source) */
  sections?: ColumnFilterSection[];
  /** Render as a compact icon beside a column header sort arrow (default) or a labeled pill button */
  variant?: 'icon' | 'button';
  /** Optional placeholder shown on variant='button' when nothing is selected */
  placeholder?: string;
  /** Optional width class for variant='button' */
  className?: string;
}

/**
 * Multi-select checkbox filter used both:
 *  - inline in table column headers (Filter 1st, Sort 2nd), and
 *  - as top filter bar dropdowns (so users can select 1 or many values everywhere).
 * Supports single-list mode (`options`/`selected`/`onChange`) and compound
 * multi-section tab mode (`sections`) for combined columns.
 */
export function ColumnFilterPopover({
  label,
  options = [],
  selected = [],
  onChange,
  sections,
  variant = 'icon',
  placeholder,
  className,
}: ColumnFilterPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string>(sections?.[0]?.id || '');
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isCompound = Boolean(sections && sections.length > 0);
  const activeSection = useMemo(() => {
    if (!isCompound || !sections) return null;
    return sections.find((s) => s.id === activeSectionId) || sections[0];
  }, [isCompound, sections, activeSectionId]);

  const currentOptions = activeSection ? activeSection.options : options;
  const currentSelected = activeSection ? activeSection.selected : selected;
  const currentOnChange = activeSection ? activeSection.onChange : onChange;
  const currentLabel = activeSection ? activeSection.label : label;

  const totalSelectedCount = useMemo(() => {
    if (isCompound && sections) {
      return sections.reduce((sum, s) => sum + s.selected.length, 0);
    }
    return selected.length;
  }, [isCompound, sections, selected]);

  const selectedSet = useMemo(() => new Set(currentSelected), [currentSelected]);
  const hasFilter = totalSelectedCount > 0;

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return currentOptions;
    return currentOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [currentOptions, search]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const panelWidth = isCompound ? 276 : 248;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = isCompound ? 356 : 320;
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
    if (!currentOnChange) return;
    const next = new Set(selectedSet);
    if (next.has(val)) next.delete(val);
    else next.add(val);
    currentOnChange(Array.from(next));
  };

  const handleSelectAllFiltered = () => {
    if (!currentOnChange) return;
    const next = new Set(selectedSet);
    filteredOptions.forEach((o) => next.add(o.value));
    currentOnChange(Array.from(next));
  };

  const handleClear = () => {
    if (isCompound && sections && activeSection) {
      activeSection.onChange([]);
    } else if (onChange) {
      onChange([]);
    }
  };

  const handleClearAllSections = () => {
    if (isCompound && sections) {
      sections.forEach((s) => s.onChange([]));
    } else if (onChange) {
      onChange([]);
    }
  };

  const buttonText = useMemo(() => {
    if (totalSelectedCount === 0) return placeholder || `All ${label}`;
    if (!isCompound && selected.length === 1) {
      return options.find((o) => o.value === selected[0])?.label || selected[0];
    }
    return `${totalSelectedCount} ${label}`;
  }, [totalSelectedCount, isCompound, selected, options, label, placeholder]);

  return (
    <>
      {variant === 'icon' ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isOpen) {
              if (isCompound && sections && !sections.some((s) => s.id === activeSectionId)) {
                setActiveSectionId(sections[0].id);
              }
              updatePosition();
            }
            setIsOpen((prev) => !prev);
          }}
          title={hasFilter ? `Filter ${label} (${totalSelectedCount} selected)` : `Filter ${label}`}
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
              {totalSelectedCount}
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
              if (isCompound && sections && !sections.some((s) => s.id === activeSectionId)) {
                setActiveSectionId(sections[0].id);
              }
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
                  handleClearAllSections();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    handleClearAllSections();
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
              width: isCompound ? 276 : 248,
              zIndex: 999999,
            }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl shadow-[0_14px_34px_rgba(15,23,42,0.16)] overflow-hidden flex flex-col max-h-[356px] select-none"
          >
            {/* Header */}
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide truncate">
                Filter: {label}
              </span>
              {hasFilter && (
                <button
                  type="button"
                  onClick={handleClearAllSections}
                  className="text-[10.5px] font-semibold text-[#2652C8] hover:underline cursor-pointer shrink-0"
                >
                  Clear{totalSelectedCount > 0 ? ` (${totalSelectedCount})` : ''}
                </button>
              )}
            </div>

            {/* Compound Section Tabs */}
            {isCompound && sections && (
              <div className="shrink-0 px-2 pt-2 pb-1.5 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center gap-1 overflow-hidden">
                {sections.map((sec) => {
                  const isActive = activeSection?.id === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        setActiveSectionId(sec.id);
                        setSearch('');
                      }}
                      className={cn(
                        'px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 shrink-0',
                        isActive
                          ? 'bg-white text-[#2652C8] border border-slate-200 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 border border-transparent'
                      )}
                    >
                      <span>{sec.label}</span>
                      {sec.selected.length > 0 && (
                        <span className="min-w-[14px] h-[14px] px-1 rounded-full bg-[#2652C8] text-white text-[9px] font-bold leading-none inline-flex items-center justify-center">
                          {sec.selected.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search */}
            {currentOptions.length > 5 && (
              <div className="p-2 border-b border-slate-100">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search ${currentLabel.toLowerCase()}...`}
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
