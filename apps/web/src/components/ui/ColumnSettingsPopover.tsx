'use client';

import { useState, useEffect } from 'react';
import { SlidersHorizontal, RotateCcw, X, Lock, Columns3, ArrowUp, ArrowDown } from 'lucide-react';
import { useOutsideClickClose } from '../../hooks/useOutsideClickClose';
import { CustomCheckbox } from './CustomCheckbox';
import { cn } from '@/utils/cn';

export interface ColumnDefinition {
  key: string;
  label: string;
  isDefault?: boolean;
  required?: boolean;
  preset?: 'compact' | 'default' | 'all';
}

export interface ColumnPreset {
  id: string;
  label: string;
  columns: string[];
}

interface ColumnSettingsPopoverProps {
  columns: ColumnDefinition[];
  visibleColumns: string[];
  onChange: (visibleKeys: string[]) => void;
  storageKey?: string;
  presets?: ColumnPreset[];
  allowReorder?: boolean;
  className?: string;
}

export function ColumnSettingsPopover({
  columns,
  visibleColumns,
  onChange,
  storageKey,
  presets,
  allowReorder = false,
  className = '',
}: ColumnSettingsPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useOutsideClickClose<HTMLDivElement>(() => setIsOpen(false));

  // Persist visibleColumns to localStorage when storageKey is set
  useEffect(() => {
    if (storageKey && visibleColumns.length > 0 && typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(visibleColumns));
      } catch (e) {
        console.warn('Could not save column preferences to localStorage:', e);
      }
    }
  }, [visibleColumns, storageKey]);

  const toggleColumn = (colKey: string) => {
    const col = columns.find((c) => c.key === colKey);
    if (col?.required) return;

    if (visibleColumns.includes(colKey)) {
      if (visibleColumns.length <= 1) return;
      onChange(visibleColumns.filter((k) => k !== colKey));
    } else {
      onChange([...visibleColumns, colKey]);
    }
  };

  const moveColumn = (colKey: string, dir: -1 | 1) => {
    const idx = visibleColumns.indexOf(colKey);
    if (idx === -1) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= visibleColumns.length) return;
    const next = [...visibleColumns];
    const [moved] = next.splice(idx, 1);
    next.splice(nextIdx, 0, moved);
    onChange(next);
  };

  const handleReset = () => {
    const defaultKeys = columns
      .filter((c) => c.isDefault !== false || c.required)
      .map((c) => c.key);
    onChange(defaultKeys.length > 0 ? defaultKeys : columns.map((c) => c.key));
  };

  const handleCompact = () => {
    const required = columns.filter((c) => c.required).map((c) => c.key);
    const compact = columns.filter((c) => c.preset === 'compact').map((c) => c.key);
    // Show compact preset columns first, then required, then default to all columns (not just first 5)
    if (compact.length > 0) {
      onChange(Array.from(new Set([...required, ...compact])));
    } else if (required.length > 0) {
      onChange(required);
    } else {
      // Fixed: Show ALL columns instead of just first 5, preventing surprise column removal
      onChange(columns.map((c) => c.key));
    }
  };

  const orderedColumns = allowReorder
    ? [
        ...visibleColumns
          .map((k) => columns.find((c) => c.key === k))
          .filter((c): c is ColumnDefinition => Boolean(c)),
        ...columns.filter((c) => !visibleColumns.includes(c.key)),
      ]
    : columns;

  const builtInPresets: ColumnPreset[] = presets || [
    {
      id: 'compact',
      label: 'Compact',
      columns: columns
        .filter((c) => c.required || c.preset === 'compact')
        .map((c) => c.key),
    },
    {
      id: 'default',
      label: 'Default',
      columns: columns
        .filter((c) => c.isDefault !== false || c.required)
        .map((c) => c.key),
    },
    {
      id: 'all',
      label: 'All',
      columns: columns.map((c) => c.key),
    },
  ];

  const isPresetActive = (presetCols: string[]) => {
    const target = presetCols.length > 0 ? presetCols : columns.slice(0, 5).map((c) => c.key);
    if (target.length !== visibleColumns.length) return false;
    const set = new Set(visibleColumns);
    return target.every((k) => set.has(k));
  };

  return (
    <div className={cn('relative inline-block', className)} ref={popoverRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className={cn(
          'h-[36px] inline-flex items-center gap-1.5 px-3 text-[12px] font-medium rounded-[8px] border transition-colors cursor-pointer select-none',
          isOpen
            ? 'bg-[#EAF0FD] border-[#2358D5] text-[#2358D5]'
            : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]'
        )}
        title="Customize visible columns"
      >
        <SlidersHorizontal className={cn('w-3.5 h-3.5', isOpen ? 'text-[#2358D5]' : 'text-[#64748B]')} />
        <span>Columns</span>
        <span
          className={cn(
            'ml-0.5 px-1.5 py-0.5 rounded-[4px] text-[11px] font-medium tabular-nums',
            isOpen ? 'bg-[#D4E3FC] text-[#1849A9]' : 'bg-[#F1F5F9] text-[#475569]'
          )}
        >
          {visibleColumns.length}/{columns.length}
        </span>
      </button>

      {isOpen && (
        <div
          data-portal="column-settings"
          className="absolute right-0 top-full mt-1.5 z-50 w-72 max-h-[420px] flex flex-col bg-white rounded-[12px] border border-[#E2E8F0] shadow-[0_12px_32px_rgba(15,23,42,0.12)] overflow-clip select-none"
        >
          {/* Header */}
          <div className="shrink-0 flex items-center justify-between px-3.5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Columns3 className="w-4 h-4 text-[#2358D5]" />
              <div>
                <h3 className="text-[12.5px] font-semibold text-[#0F172A] leading-tight">
                  Columns
                </h3>
                <p className="text-[11px] text-[#64748B] leading-tight mt-0.5">
                  Show, hide{allowReorder ? ', or reorder' : ''} fields
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Reset to default columns"
                className="p-1.5 text-[#64748B] hover:text-[#2358D5] rounded-[6px] hover:bg-[#EAF0FD] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close"
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-[6px] hover:bg-[#E2E8F0]/60 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Presets */}
          {builtInPresets.length > 0 && (
            <div className="shrink-0 flex items-center gap-1 px-3 py-2 border-b border-[#E2E8F0] bg-white">
              {builtInPresets.map((preset) => {
                const active = isPresetActive(preset.columns);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (preset.id === 'compact' && preset.columns.length === 0) {
                        handleCompact();
                      } else if (preset.columns.length > 0) {
                        onChange(preset.columns);
                      } else {
                        handleReset();
                      }
                    }}
                    className={cn(
                      'flex-1 h-[26px] px-2 rounded-[6px] text-[11px] font-medium border transition-colors cursor-pointer',
                      active
                        ? 'bg-[#EAF0FD] border-[#C8DCFC] text-[#2358D5]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Column rows */}
          <div className="flex-1 min-h-0 p-1.5 overflow-y-auto space-y-0.5 bg-white">
            {orderedColumns.map((col) => {
              const isChecked = visibleColumns.includes(col.key);
              const visIdx = visibleColumns.indexOf(col.key);
              return (
                <div
                  key={col.key}
                  onClick={() => toggleColumn(col.key)}
                  className={cn(
                    'flex items-center justify-between px-2.5 py-1.5 rounded-[8px] text-[12.5px] transition-colors border',
                    col.required
                      ? 'bg-[#F8FAFC] border-transparent cursor-default'
                      : isChecked
                        ? 'bg-[#EAF0FD]/40 border-[#C8DCFC]/60 hover:bg-[#EAF0FD]/70 cursor-pointer'
                        : 'bg-white border-transparent hover:bg-[#F8FAFC] cursor-pointer'
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CustomCheckbox
                      checked={isChecked}
                      disabled={col.required}
                      onChange={() => toggleColumn(col.key)}
                    />
                    <span
                      className={cn(
                        'font-medium truncate',
                        isChecked ? 'text-[#0F172A]' : 'text-[#64748B]'
                      )}
                    >
                      {col.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {allowReorder && isChecked && (
                      <>
                        <button
                          type="button"
                          disabled={visIdx <= 0}
                          onClick={() => moveColumn(col.key, -1)}
                          aria-label={`Move ${col.label} up`}
                          className="p-0.5 rounded-[4px] text-[#64748B] hover:text-[#2358D5] hover:bg-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={visIdx >= visibleColumns.length - 1}
                          onClick={() => moveColumn(col.key, 1)}
                          aria-label={`Move ${col.label} down`}
                          className="p-0.5 rounded-[4px] text-[#64748B] hover:text-[#2358D5] hover:bg-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    {col.required && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0] text-[10px] font-medium">
                        <Lock className="w-2.5 h-2.5" />
                        <span>Fixed</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="shrink-0 px-3.5 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between text-[11.5px]">
            <span className="text-[#64748B] tabular-nums">
              <strong className="text-[#0F172A] font-semibold">{visibleColumns.length}</strong> of {columns.length} visible
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="text-[#475569] hover:text-[#0F172A] font-medium cursor-pointer transition-colors"
              >
                Default
              </button>
              <button
                type="button"
                onClick={() => onChange(columns.map((c) => c.key))}
                className="text-[#2358D5] hover:text-[#1B46B0] font-semibold cursor-pointer transition-colors"
              >
                Show all
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
