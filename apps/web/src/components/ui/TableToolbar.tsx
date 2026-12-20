'use client';

import { useState, useId, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  X,
  SlidersHorizontal,
  Replace,
  Plus,
  RotateCcw,
  Download,
  AlignJustify,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type { AdvancedCondition } from '@/utils/tableFilter';
import { CustomSelect } from '@/components/ui/CustomSelect';
import { ColumnSettingsPopover, type ColumnDefinition, type ColumnPreset } from '@/components/ui/ColumnSettingsPopover';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { useTableSearch } from '@/context/TableSearchContext';

export type TableDensity = 'compact' | 'default' | 'comfortable';

export const DENSITY_ROW_HEIGHT: Record<TableDensity, string> = {
  compact: 'h-[32px] py-1',
  default: 'h-[40px] py-2',
  comfortable: 'h-[48px] py-3',
};

export interface ColumnOption {
  key: string;
  label: string;
}

export interface TableToolbarProps {
  tableName?: string;
  records?: any[];
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;

  // Column targeting for search
  columns?: ColumnOption[];
  searchColumn?: string;
  onSearchColumnChange?: (col: string) => void;
  selectedColumns?: string[];
  onSelectedColumnsChange?: (cols: string[]) => void;
  onSelectRow?: (row: any) => void;

  // Advanced search conditions
  advancedConditions?: AdvancedCondition[];
  onAdvancedConditionsChange?: (conditions: AdvancedCondition[]) => void;

  // Find & Replace trigger
  showFindReplaceButton?: boolean;
  isFindReplaceOpen?: boolean;
  onToggleFindReplace?: () => void;

  // Density toggle (32 / 40 / 48)
  density?: TableDensity;
  onDensityChange?: (density: TableDensity) => void;
  densityStorageKey?: string;

  // Export
  onExportCsv?: () => void;
  onExportExcel?: () => void;

  // Selection / Bulk action bar
  selectedCount?: number;
  onBulkDelete?: () => void;
  onBulkExport?: () => void;
  bulkActionsSlot?: React.ReactNode;
  onClearSelection?: () => void;
  isDeleting?: boolean;

  // Pagination
  currentPage: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  pageSizeOptions?: Array<number | { value: number; label: string }>;
  compactSearch?: boolean;

  // Custom slots
  filterSlot?: React.ReactNode;
  actionSlot?: React.ReactNode;
  columnSettings?: {
    columns?: ColumnDefinition[];
    visibleColumns: string[];
    onChange: (visibleKeys: string[]) => void;
    storageKey?: string;
    presets?: ColumnPreset[];
    allowReorder?: boolean;
  };
  className?: string;
}

const DENSITY_OPTIONS: Array<{ value: TableDensity; label: string; px: string }> = [
  { value: 'compact', label: 'Compact', px: '32px' },
  { value: 'default', label: 'Default', px: '40px' },
  { value: 'comfortable', label: 'Comfortable', px: '48px' },
];

function downloadRecordsCsv(tableName: string, columns: ColumnOption[], records: any[]) {
  if (!records || records.length === 0) return;
  const cols = columns.length > 0 ? columns : Object.keys(records[0]).map((k) => ({ key: k, label: k }));
  const getVal = (obj: any, path: string) =>
    path.split('.').reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
  const escape = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = cols.map((c) => escape(c.label)).join(',');
  const rows = records.map((r) => cols.map((c) => escape(getVal(r, c.key))).join(','));
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(tableName || 'export').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function TableToolbar({
  tableName,
  records,
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Filter rows…',
  columns,
  searchColumn = 'ALL',
  onSearchColumnChange,
  selectedColumns,
  onSelectedColumnsChange,
  onSelectRow,
  advancedConditions,
  onAdvancedConditionsChange,
  showFindReplaceButton = false,
  isFindReplaceOpen = false,
  onToggleFindReplace,
  density,
  onDensityChange,
  densityStorageKey,
  onExportCsv,
  onExportExcel,
  selectedCount = 0,
  onBulkDelete,
  onBulkExport,
  bulkActionsSlot,
  onClearSelection,
  isDeleting = false,
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [25, 50, 100, 200, { value: 999999, label: 'All' }],
  filterSlot,
  actionSlot,
  columnSettings,
  className,
}: TableToolbarProps) {
  const { registerTable, openModal } = useTableSearch();
  const toolbarId = useId();
  const filterInputRef = useRef<HTMLInputElement>(null);

  // Register active table with universal search palette (keeps our Ctrl+F)
  useEffect(() => {
    if (!onSearchChange) return;

    return registerTable({
      id: toolbarId,
      tableName: tableName || 'Table',
      columns: columns || [],
      records,
      searchQuery: searchQuery || '',
      onSearchChange,
      searchColumn,
      onSearchColumnChange,
      selectedColumns,
      onSelectedColumnsChange,
      advancedConditions,
      onAdvancedConditionsChange,
      onSelectRow,
      totalItems,
      filteredItems: totalItems,
    });
  }, [
    registerTable,
    toolbarId,
    tableName,
    columns,
    records,
    searchQuery,
    onSearchChange,
    searchColumn,
    onSearchColumnChange,
    selectedColumns,
    onSelectedColumnsChange,
    advancedConditions,
    onAdvancedConditionsChange,
    onSelectRow,
    totalItems,
  ]);

  // Listen for `/` focus event dispatched by TableSearchContext
  useEffect(() => {
    const onFocusFilter = () => {
      filterInputRef.current?.focus();
    };
    window.addEventListener('fintrack-focus-table-filter', onFocusFilter);
    return () => window.removeEventListener('fintrack-focus-table-filter', onFocusFilter);
  }, []);

  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [conditions, setConditions] = useState<AdvancedCondition[]>(advancedConditions || []);
  const [isDensityMenuOpen, setIsDensityMenuOpen] = useState(false);
  const densityMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDensityMenuOpen) return;
    const close = (e: MouseEvent) => {
      if (densityMenuRef.current && !densityMenuRef.current.contains(e.target as Node)) {
        setIsDensityMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [isDensityMenuOpen]);

  useEffect(() => {
    if (densityStorageKey && onDensityChange && typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem(densityStorageKey);
        if (stored === 'compact' || stored === 'default' || stored === 'comfortable') {
          onDensityChange(stored);
        }
      } catch {
        // ignore storage errors
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [densityStorageKey]);

  const handleSelectDensity = (next: TableDensity) => {
    onDensityChange?.(next);
    if (densityStorageKey && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(densityStorageKey, next);
      } catch {
        // ignore
      }
    }
    setIsDensityMenuOpen(false);
  };

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const activeAdvCount = advancedConditions?.filter((c) => c.value?.trim()).length ?? 0;

  const handleExport = () => {
    if (onExportExcel) {
      onExportExcel();
    } else if (onExportCsv) {
      onExportCsv();
    } else if (records && records.length > 0 && columns) {
      downloadRecordsCsv(tableName || 'table', columns, records);
    }
  };

  const canExport = Boolean(onExportCsv || onExportExcel || (records && records.length > 0 && columns && columns.length > 0));

  const handleAddCondition = () => {
    const defaultCol = columns && columns.length > 0 ? columns[0].key : '';
    setConditions((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substring(2, 9),
        column: defaultCol,
        operator: 'contains',
        value: '',
        conjunction: 'AND',
      },
    ]);
  };

  const handleRemoveCondition = (id: string) => {
    const updated = conditions.filter((c) => c.id !== id);
    setConditions(updated);
    onAdvancedConditionsChange?.(updated);
  };

  const handleUpdateCondition = (id: string, updates: Partial<AdvancedCondition>) => {
    setConditions((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
  };

  const handleApplyAdvanced = () => {
    onAdvancedConditionsChange?.(conditions);
    setIsAdvancedOpen(false);
  };

  const handleClearAdvanced = () => {
    setConditions([]);
    onAdvancedConditionsChange?.([]);
    setIsAdvancedOpen(false);
  };

  return (
    <>
      <div
        className={cn(
          'flex flex-col bg-white border-b border-[#E2E8F0] rounded-t-[12px]',
          className
        )}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 px-4 py-2.5">
          {/* Left: Inline filter input + Ctrl+F trigger + custom filters */}
          <div className="flex items-center gap-2 flex-1 flex-wrap min-w-0">
            {onSearchChange && (
              <div className="relative flex items-center h-[36px] w-full sm:w-64 bg-white border border-[#E2E8F0] rounded-[8px] focus-within:border-[#2358D5] focus-within:ring-2 focus-within:ring-[#2358D5]/20 transition-colors">
                <Search className="w-3.5 h-3.5 text-[#64748B] ml-2.5 shrink-0 pointer-events-none" />
                <input
                  ref={filterInputRef}
                  type="text"
                  data-table-filter-input="true"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={`Filter rows in ${tableName || 'table'}`}
                  className="flex-1 min-w-0 h-full px-2 text-[13px] bg-transparent text-[#0F172A] placeholder:text-[#64748B] outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange('');
                      filterInputRef.current?.focus();
                    }}
                    aria-label="Clear filter"
                    className="p-1 mr-1 text-[#64748B] hover:text-[#0F172A] rounded-[4px] hover:bg-[#F1F5F9] cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <UniversalTooltip content="Focus row filter" shortcut="/">
                    <button
                      type="button"
                      onClick={() => openModal('table')}
                      className="mr-1.5 px-1.5 py-0.5 rounded-[4px] bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-medium text-[#64748B] hover:text-[#2358D5] hover:border-[#C8DCFC] cursor-pointer shrink-0 transition-colors"
                      aria-label="Open table search dialog"
                    >
                      Ctrl+F
                    </button>
                  </UniversalTooltip>
                )}
              </div>
            )}

            {activeAdvCount > 0 && (
              <button
                type="button"
                onClick={() => openModal('table')}
                className="inline-flex items-center gap-1.5 h-[28px] px-2.5 rounded-[6px] bg-[#EAF0FD] border border-[#C8DCFC] text-[12px] font-medium text-[#1849A9] cursor-pointer hover:bg-[#D4E3FC] transition-colors"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{activeAdvCount} advanced rule{activeAdvCount === 1 ? '' : 's'}</span>
                <X
                  className="w-3 h-3 ml-0.5 hover:text-[#B42318]"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAdvancedConditionsChange?.([]);
                  }}
                />
              </button>
            )}

            {showFindReplaceButton && onToggleFindReplace && (
              <UniversalTooltip content="Find & Replace in table" shortcut="Ctrl+H">
                <button
                  type="button"
                  onClick={onToggleFindReplace}
                  className={cn(
                    'h-[36px] px-3 text-[12px] font-medium rounded-[8px] border transition-colors flex items-center gap-1.5 cursor-pointer',
                    isFindReplaceOpen
                      ? 'bg-[#EAF0FD] text-[#2358D5] border-[#C8DCFC]'
                      : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  )}
                >
                  <Replace className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Find &amp; Replace</span>
                </button>
              </UniversalTooltip>
            )}

            {filterSlot}
          </div>

          {/* Right: actions, export, density, columns, pagination */}
          <div className="flex items-center gap-2 self-end lg:self-auto flex-wrap shrink-0">
            {actionSlot}

            {canExport && (
              <UniversalTooltip content="Export visible data as CSV">
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={!records?.length && !onExportCsv && !onExportExcel}
                  className="h-[36px] px-2.5 inline-flex items-center gap-1.5 text-[12px] font-medium rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              </UniversalTooltip>
            )}

            {onDensityChange && (
              <div className="relative" ref={densityMenuRef}>
                <UniversalTooltip content="Row density">
                  <button
                    type="button"
                    onClick={() => setIsDensityMenuOpen((v) => !v)}
                    aria-label="Row density"
                    aria-expanded={isDensityMenuOpen}
                    className={cn(
                      'h-[36px] w-[36px] inline-flex items-center justify-center rounded-[8px] border transition-colors cursor-pointer',
                      isDensityMenuOpen
                        ? 'bg-[#EAF0FD] border-[#2358D5] text-[#2358D5]'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    )}
                  >
                    <AlignJustify className="w-3.5 h-3.5" />
                  </button>
                </UniversalTooltip>
                {isDensityMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 z-50 w-40 bg-white border border-[#E2E8F0] rounded-[12px] shadow-[0_12px_28px_rgba(15,23,42,0.12)] p-1">
                    {DENSITY_OPTIONS.map((opt) => {
                      const active = (density || 'default') === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleSelectDensity(opt.value)}
                          className={cn(
                            'w-full flex items-center justify-between px-2.5 py-1.5 rounded-[8px] text-[12px] cursor-pointer transition-colors',
                            active
                              ? 'bg-[#EAF0FD] text-[#2358D5] font-semibold'
                              : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                          )}
                        >
                          <span>{opt.label}</span>
                          <span className="text-[11px] text-[#64748B] tabular-nums">{opt.px}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {columnSettings && (
              <ColumnSettingsPopover
                columns={(columnSettings.columns || columns || []).map((c) => ({
                  key: c.key,
                  label: c.label,
                  isDefault: (c as any).isDefault ?? true,
                  required: (c as any).required ?? false,
                  preset: (c as any).preset,
                }))}
                visibleColumns={columnSettings.visibleColumns}
                onChange={columnSettings.onChange}
                storageKey={columnSettings.storageKey}
                presets={columnSettings.presets}
                allowReorder={columnSettings.allowReorder}
              />
            )}

            {/* Pagination */}
            <div className="flex items-center gap-2 text-[12px] text-[#475569] tabular-nums select-none pl-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#64748B]">Rows:</span>
                <CustomSelect<number>
                  value={pageSize}
                  options={pageSizeOptions}
                  onChange={(val) => {
                    onPageSizeChange(Number(val));
                    onPageChange(1);
                  }}
                  size="xs"
                  menuWidth={76}
                  align="right"
                />
              </div>

              <span className="text-[#E2E8F0]">|</span>

              <span className="font-medium text-[#0F172A] whitespace-nowrap">
                {startItem}–{endItem} of {totalItems}
              </span>

              <div className="flex items-center gap-0.5">
                <UniversalTooltip content="Previous page">
                  <button
                    type="button"
                    onClick={() => currentPage > 1 && onPageChange(currentPage - 1)}
                    disabled={currentPage <= 1}
                    aria-label="Previous page"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-[6px] hover:bg-[#F8FAFC] disabled:opacity-35 text-[#475569] cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </UniversalTooltip>
                <UniversalTooltip content="Next page">
                  <button
                    type="button"
                    onClick={() => currentPage < totalPages && onPageChange(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    aria-label="Next page"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-[6px] hover:bg-[#F8FAFC] disabled:opacity-35 text-[#475569] cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </UniversalTooltip>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width contextual Bulk-Action Bar */}
        {selectedCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#EAF0FD] border-t border-[#C8DCFC] text-[12.5px]">
            <div className="flex items-center gap-2 text-[#1849A9] font-medium tabular-nums">
              <span className="font-semibold">{selectedCount} selected</span>
              {bulkActionsSlot}
            </div>
            <div className="flex items-center gap-2">
              {onBulkExport && (
                <button
                  type="button"
                  onClick={onBulkExport}
                  className="h-[28px] px-2.5 inline-flex items-center gap-1.5 rounded-[6px] bg-white border border-[#C8DCFC] text-[#1849A9] hover:bg-[#F8FAFC] text-[12px] font-medium cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>
              )}
              {onBulkDelete && (
                <button
                  type="button"
                  onClick={onBulkDelete}
                  disabled={isDeleting}
                  className="h-[28px] px-2.5 inline-flex items-center gap-1.5 rounded-[6px] bg-[#FDECEA] border border-[#F5C2BE] text-[#B42318] hover:bg-[#FADBD8] text-[12px] font-medium cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isDeleting ? 'Deleting…' : 'Delete'}</span>
                </button>
              )}
              {onClearSelection && (
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="h-[28px] px-2.5 inline-flex items-center rounded-[6px] text-[#475569] hover:text-[#0F172A] hover:bg-white/70 text-[12px] font-medium cursor-pointer transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Advanced Filter Modal */}
      {isAdvancedOpen &&
        columns &&
        columns.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-[0_16px_40px_rgba(15,23,42,0.16)] max-w-[560px] w-full flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#2358D5]" />
                  <div>
                    <h3 className="text-[14px] font-semibold text-[#0F172A] leading-tight">
                      Advanced filter rules
                    </h3>
                    <p className="text-[12px] text-[#64748B] mt-0.5">
                      Combine AND / OR conditions across columns
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdvancedOpen(false)}
                  className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 rounded-[6px] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 flex flex-col gap-2 max-h-72 overflow-y-auto">
                {conditions.length === 0 ? (
                  <div className="py-8 text-center text-[12.5px] text-[#64748B] bg-[#F8FAFC] rounded-[8px] border border-dashed border-[#CBD5E1]">
                    No conditions configured. Add a rule to filter records.
                  </div>
                ) : (
                  conditions.map((cond, idx) => (
                    <div
                      key={cond.id}
                      className="flex flex-wrap items-center gap-2 p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] text-[12px]"
                    >
                      {idx > 0 && (
                        <CustomSelect<'AND' | 'OR'>
                          value={cond.conjunction || 'AND'}
                          options={['AND', 'OR']}
                          onChange={(val) => handleUpdateCondition(cond.id, { conjunction: val })}
                          size="xs"
                          menuWidth={75}
                        />
                      )}
                      <CustomSelect<string>
                        value={cond.column}
                        options={columns.map((c) => ({ value: c.key, label: c.label }))}
                        onChange={(val) => handleUpdateCondition(cond.id, { column: val })}
                        size="xs"
                        menuWidth={140}
                      />
                      <CustomSelect<string>
                        value={cond.operator}
                        options={[
                          { value: 'contains', label: 'contains' },
                          { value: 'equals', label: 'equals' },
                          { value: 'starts_with', label: 'starts with' },
                          { value: 'ends_with', label: 'ends with' },
                          { value: 'gt', label: '> greater than' },
                          { value: 'lt', label: '< less than' },
                        ]}
                        onChange={(val) => handleUpdateCondition(cond.id, { operator: val as any })}
                        size="xs"
                        menuWidth={130}
                      />
                      <input
                        type="text"
                        value={cond.value}
                        onChange={(e) => handleUpdateCondition(cond.id, { value: e.target.value })}
                        placeholder="Value…"
                        className="h-[28px] flex-1 min-w-28 px-2.5 bg-white border border-[#E2E8F0] rounded-[6px] text-[#0F172A] text-[12px] outline-none focus:border-[#2358D5] focus:ring-2 focus:ring-[#2358D5]/20"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveCondition(cond.id)}
                        className="p-1 text-[#64748B] hover:text-[#B42318] hover:bg-[#FDECEA] rounded-[6px] cursor-pointer"
                        aria-label="Remove condition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={handleAddCondition}
                  className="inline-flex items-center gap-1.5 h-[32px] px-3 text-[12px] font-medium text-[#2358D5] bg-[#EAF0FD] hover:bg-[#D4E3FC] border border-[#C8DCFC] rounded-[8px] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add condition</span>
                </button>
                <div className="flex items-center gap-2">
                  {conditions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAdvanced}
                      className="inline-flex items-center gap-1 h-[32px] px-3 text-[12px] font-medium text-[#475569] hover:text-[#B42318] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Clear all</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleApplyAdvanced}
                    className="h-[32px] px-4 text-[12px] font-semibold bg-[#2358D5] hover:bg-[#1B46B0] text-white rounded-[8px] cursor-pointer"
                  >
                    Apply rules
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
