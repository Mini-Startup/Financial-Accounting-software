'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ScriptFormModal } from './ScriptFormModal';
import { TableToolbar } from '../ui/TableToolbar';
import { TableFilterOverlay, useFilterFeedback } from '../ui/TableFilterOverlay';
import { TableColumnHeader } from '../ui/TableColumnHeader';
import { TableFooterBar } from '../ui/TableFooterBar';
import { RowContextMenu, type RowContextMenuState } from '../ui/RowContextMenu';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { Edit2, Trash2, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { notify as toast } from '@/utils/toastNotify';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FindAndReplace } from '../ui/FindAndReplace';
import { apiFetch } from '@/utils/apiClient';
import { cn } from '@/utils/cn';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  replaceValueInRecords,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';


const SCRIPT_COLUMNS = [
  { key: 'shortName', label: 'Short Code' },
  { key: 'fullName', label: 'Full Name' },
  { key: 'lotSize', label: 'Lot Size' },
  { key: 'exchange.code', label: 'Exchange' },
  { key: 'currency.code', label: 'Currency' },
];

export function ScriptDataTable({
  scripts: initialScripts,
  exchanges,
  actionSlot,
}: {
  scripts: any[];
  exchanges: any[];
  actionSlot?: React.ReactNode;
}) {
  const router = useRouter();
  const [scriptsList, setScriptsList] = useState<any[]>(initialScripts);
  const [editingScript, setEditingScript] = useState<any | null>(null);
  const [contextMenu, setContextMenu] = useState<RowContextMenuState<any> | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('shortName');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [selectedExchanges, setSelectedExchanges] = useState<string[]>([]);
  const [selectedCurrencies, setSelectedCurrencies] = useState<string[]>([]);
  const isFiltering = useFilterFeedback([searchQuery, searchColumn, advancedConditions, selectedExchanges, selectedCurrencies]);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  useEffect(() => {
    setScriptsList(initialScripts);
  }, [initialScripts]);

  /* Find & Replace disabled outside import flows
  // Global Ctrl+F / Cmd+F keyboard shortcut to toggle Find & Replace
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        setIsFindReplaceOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  */

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc');
      if (sortDir === 'desc') setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const exchangeFilterOptions = useMemo(() => {
    const codes = new Set<string>();
    scriptsList.forEach((s) => {
      const code = s.exchange?.code || s.scriptExchangeMappings?.[0]?.exchange?.code;
      if (code) codes.add(code);
    });
    return Array.from(codes).sort().map((c) => ({ value: c, label: c }));
  }, [scriptsList]);

  const currencyFilterOptions = useMemo(() => {
    const codes = new Set<string>();
    scriptsList.forEach((s) => {
      const code = s.currency?.code || 'USD';
      if (code) codes.add(code);
    });
    return Array.from(codes).sort().map((c) => ({ value: c, label: c }));
  }, [scriptsList]);

  // Filter scripts with column targeting + advanced conditions + column popovers
  const filteredScripts = useMemo(() => {
    let base = filterRecordsWithAdvanced(scriptsList, searchQuery, searchColumn, advancedConditions);
    if (selectedExchanges.length > 0) {
      base = base.filter((s) => {
        const code = s.exchange?.code || s.scriptExchangeMappings?.[0]?.exchange?.code || '';
        return selectedExchanges.includes(code);
      });
    }
    if (selectedCurrencies.length > 0) {
      base = base.filter((s) => {
        const code = s.currency?.code || 'USD';
        return selectedCurrencies.includes(code);
      });
    }
    return base;
  }, [scriptsList, searchQuery, searchColumn, advancedConditions, selectedExchanges, selectedCurrencies]);

  // Sorted and Paginated scripts
  const sortedScripts = useMemo(() => {
    return sortRecords(filteredScripts, sortKey, sortDir);
  }, [filteredScripts, sortKey, sortDir]);

  const totalItems = sortedScripts.length;
  const paginatedScripts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedScripts.slice(start, start + pageSize);
  }, [sortedScripts, currentPage, pageSize]);

  const totalLotSize = useMemo(() => {
    return paginatedScripts.reduce((sum, s) => sum + (Number(s.lotSize) || 0), 0);
  }, [paginatedScripts]);

  const handleReplaceOne = (rowIndex: number, columnKey: string, newValue: string) => {
    const target = paginatedScripts[rowIndex];
    if (!target) return;
    setScriptsList((prev) =>
      prev.map((s) => (s.id === target.id ? { ...s, [columnKey]: newValue } : s))
    );
    toast.success(`Updated ${columnKey}`);
  };

  const handleReplaceAll = (columnKey: string, findVal: string, replaceVal: string) => {
    const { updatedRecords, count } = replaceValueInRecords(scriptsList, columnKey, findVal, replaceVal, true);
    setScriptsList(updatedRecords);
    toast.success(`Replaced ${count} occurrences in ${columnKey}`);
  };

  // Selection handlers
  const isAllVisibleSelected =
    paginatedScripts.length > 0 &&
    paginatedScripts.every((s) => selectedIds.has(s.id));

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        paginatedScripts.forEach((s) => next.delete(s.id));
      } else {
        paginatedScripts.forEach((s) => next.add(s.id));
      }
      return next;
    });
  };

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDeleteSingle = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Script',
      message: 'Are you sure you want to delete this script?',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const res = await apiFetch(`/scripts/${id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            toast.success('Script deleted successfully');
            router.refresh();
          } else {
            const err = await res.json().catch(() => ({}));
            toast.error(err.message || 'Failed to delete script');
          }
        } catch (e: any) {
          toast.error(e.message || 'Failed to delete script');
        }
      },
    });
  };

  const handleBulkDelete = () => {
    const count = selectedIds.size;
    if (count === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Selected Scripts',
      message: `Are you sure you want to delete all ${count} selected scripts?`,
      confirmLabel: `Delete ${count} Scripts`,
      onConfirm: async () => {
        setIsDeleting(true);
        try {
          const ids = Array.from(selectedIds);
          let successCount = 0;
          let failedCount = 0;
          let lastErrorMessage = '';
          for (const id of ids) {
            const res = await apiFetch(`/scripts/${id}`, {
              method: 'DELETE',
            });
            if (res.ok) {
              successCount++;
            } else {
              failedCount++;
              const err = await res.json().catch(() => ({}));
              if (err.message) lastErrorMessage = err.message;
            }
          }
          if (successCount > 0) {
            toast.success(`${successCount} script(s) deleted successfully`);
          }
          if (failedCount > 0) {
            toast.error(lastErrorMessage || `Could not delete ${failedCount} script(s) because active trades are linked.`);
          }
          setSelectedIds(new Set());
          router.refresh();
        } catch (e: any) {
          toast.error(e.message || 'Failed to delete some scripts');
        } finally {
          setIsDeleting(false);
        }
      },
    });
  };

  return (
    <div className="border border-slate-200/90 rounded-2xl shadow-xs bg-white overflow-hidden relative flex flex-col flex-1 min-h-0">
      {/* Top Controls Toolbar */}
      <TableToolbar
        actionSlot={actionSlot}
        className="border-0 rounded-none border-b border-slate-200/80 px-4 py-2 shrink-0"
        tableName="Scripts"
        records={scriptsList}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search scripts by symbol, name, exchange..."
        columns={SCRIPT_COLUMNS}
        searchColumn={searchColumn}
        onSearchColumnChange={(col) => {
          setSearchColumn(col);
          setCurrentPage(1);
        }}
        advancedConditions={advancedConditions}
        onAdvancedConditionsChange={(conds) => {
          setAdvancedConditions(conds);
          setCurrentPage(1);
        }}
        /* showFindReplaceButton={true}
        isFindReplaceOpen={isFindReplaceOpen}
        onToggleFindReplace={() => setIsFindReplaceOpen(!isFindReplaceOpen)} */
        selectedCount={selectedIds.size}
        onBulkDelete={handleBulkDelete}
        onClearSelection={() => setSelectedIds(new Set())}
        isDeleting={isDeleting}
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />

      {/* Find & Replace Drawer - disabled outside import flows
      {isFindReplaceOpen && (
        <FindAndReplace
          data={paginatedScripts}
          columns={SCRIPT_COLUMNS}
          onReplaceOne={handleReplaceOne}
          onReplaceAll={handleReplaceAll}
          onClose={() => setIsFindReplaceOpen(false)}
        />
      )} */}

      <div className="fin-table-scroll relative">
        <TableFilterOverlay visible={isFiltering} label="Filtering scripts…" />
        <table className="data-table w-full text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 select-none">
            <tr className="whitespace-nowrap">
              <th style={{ width: '40px' }} className="text-center px-4 py-3">
                <CustomCheckbox
                  checked={isAllVisibleSelected}
                  onChange={handleToggleSelectAll}
                />
              </th>
              <th
                style={{ width: '140px' }}
                onClick={() => handleSort('shortName')}
                className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-3"
              >
                <TableColumnHeader
                  label="Short Code"
                  sortKey="shortName"
                  activeSortKey={sortKey}
                  sortDir={sortDir === 'desc' ? 'desc' : 'asc'}
                  onSort={handleSort}
                />
              </th>
              <th
                onClick={() => handleSort('fullName')}
                className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-3"
              >
                <TableColumnHeader
                  label="Full Name"
                  sortKey="fullName"
                  activeSortKey={sortKey}
                  sortDir={sortDir === 'desc' ? 'desc' : 'asc'}
                  onSort={handleSort}
                />
              </th>
              <th
                style={{ width: '130px' }}
                onClick={() => handleSort('lotSize')}
                className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-3"
              >
                <TableColumnHeader
                  label="Market Lot"
                  sortKey="lotSize"
                  activeSortKey={sortKey}
                  sortDir={sortDir === 'desc' ? 'desc' : 'asc'}
                  onSort={handleSort}
                />
              </th>
              <th
                style={{ width: '130px' }}
                onClick={() => handleSort('exchange.code')}
                className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-3"
              >
                <TableColumnHeader
                  label="Exchange"
                  sortKey="exchange.code"
                  activeSortKey={sortKey}
                  sortDir={sortDir === 'desc' ? 'desc' : 'asc'}
                  onSort={handleSort}
                  filter={{
                    label: 'Exchange',
                    options: exchangeFilterOptions,
                    selected: selectedExchanges,
                    onChange: (next) => {
                      setSelectedExchanges(next);
                      setCurrentPage(1);
                    },
                  }}
                />
              </th>
              <th
                style={{ width: '140px' }}
                onClick={() => handleSort('currency.code')}
                className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-3"
              >
                <TableColumnHeader
                  label="Currency"
                  sortKey="currency.code"
                  activeSortKey={sortKey}
                  sortDir={sortDir === 'desc' ? 'desc' : 'asc'}
                  onSort={handleSort}
                  filter={{
                    label: 'Currency',
                    options: currencyFilterOptions,
                    selected: selectedCurrencies,
                    onChange: (next) => {
                      setSelectedCurrencies(next);
                      setCurrentPage(1);
                    },
                  }}
                />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {paginatedScripts.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                  No scripts found matching your search.
                </td>
              </tr>
            ) : null}
            {paginatedScripts.map((script) => {
              const isSelected = selectedIds.has(script.id);
              const exCode = script.exchange?.code || script.scriptExchangeMappings?.[0]?.exchange?.code || '—';
              const currCode = script.currency
                ? `${script.currency.code} ${script.currency.symbol ? `(${script.currency.symbol})` : ''}`
                : 'USD ($)';

              return (
                <tr
                  key={script.id}
                  onClick={() => setEditingScript(script)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ row: script, x: e.clientX, y: e.clientY });
                  }}
                  className={cn(
                    'cursor-pointer transition-colors',
                    isSelected ? 'bg-blue-50/60 hover:bg-blue-50/80' : 'hover:bg-slate-50/70'
                  )}
                >
                  <td className="text-center px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <CustomCheckbox
                      checked={isSelected}
                      onChange={() => handleToggleRow(script.id)}
                    />
                  </td>
                  <td className="font-mono font-bold text-slate-900 px-4 py-3 text-xs">
                    {script.shortName}
                  </td>
                  <td className="font-medium text-slate-800 px-4 py-3 text-xs">
                    {script.fullName}
                  </td>
                  <td className="font-semibold text-slate-700 font-mono px-4 py-3 text-xs">
                    {Number(script.lotSize).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-[#2652C8] border border-blue-200/80">
                      {exCode}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-mono">
                      {currCode}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Unified Bottom-Pinned Footer */}
      <TableFooterBar
        left={
          <span>
            <span className="font-semibold text-slate-700">Total Records: {totalItems}</span>{' '}
            <span className="font-normal text-slate-500">
              (Visible: {paginatedScripts.length} · Page {currentPage} of {Math.max(1, Math.ceil(totalItems / pageSize))})
            </span>
          </span>
        }
        right={
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Lot Total:</span>
            <span className="font-mono font-bold text-slate-900">{totalLotSize.toLocaleString()}</span>
          </div>
        }
      />

      <RowContextMenu
        state={contextMenu}
        onClose={() => setContextMenu(null)}
        onEdit={(row) => setEditingScript(row)}
        onDelete={(row) => handleDeleteSingle(row.id)}
      />

      {editingScript && (
        <ScriptFormModal
          initialData={editingScript}
          exchanges={exchanges}
          scripts={scriptsList}
          onClose={() => setEditingScript(null)}
        />
      )}

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={async () => {
          await confirmDialog.onConfirm();
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
