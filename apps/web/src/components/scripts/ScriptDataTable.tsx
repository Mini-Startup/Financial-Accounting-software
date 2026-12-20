'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ScriptFormModal } from './ScriptFormModal';
import { TableToolbar } from '../ui/TableToolbar';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { Edit2, Trash2, ChevronUp, ChevronDown, ChevronsUpDown, FileSpreadsheet } from 'lucide-react';
import { notify as toast } from '@/utils/toastNotify';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ActionMenu } from '../ui/ActionMenu';
import { Badge } from '../ui/badge';
import { EmptyState } from '../ui/EmptyState';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import { apiFetch } from '@/utils/apiClient';
import { cn } from '@/utils/cn';
import {
  sortRecords,
  filterRecordsWithAdvanced,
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
}: {
  scripts: any[];
  exchanges: any[];
}) {
  const router = useRouter();
  const {
    items: scriptsList,
    removeEntity,
    syncWithServer,
  } = useOptimisticEntityList<any>(initialScripts);
  const [editingScript, setEditingScript] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('shortName');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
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
    syncWithServer(initialScripts);
  }, [initialScripts, syncWithServer]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc');
      if (sortDir === 'desc') setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  // Filter scripts with column targeting + advanced conditions
  const filteredScripts = useMemo(() => {
    return filterRecordsWithAdvanced(scriptsList, searchQuery, searchColumn, advancedConditions);
  }, [scriptsList, searchQuery, searchColumn, advancedConditions]);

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
    return sortedScripts.reduce((sum, s) => sum + (Number(s.lotSize) || 0), 0);
  }, [sortedScripts]);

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
            removeEntity(id);
            toast.success('Script deleted');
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
              removeEntity(id);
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
    <div className="border border-slate-200/90 rounded-2xl shadow-xs bg-white overflow-hidden relative">
      {/* Top Controls Toolbar */}
      <TableToolbar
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

      <div className="overflow-x-auto max-h-[calc(100vh-230px)]">
        <table className="data-table w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1] select-none">
            <tr className="whitespace-nowrap">
              <th style={{ width: '40px' }} className="text-center px-4 py-2.5">
                <CustomCheckbox
                  aria-label="Select all visible scripts"
                  checked={isAllVisibleSelected}
                  onChange={handleToggleSelectAll}
                />
              </th>
              <th
                style={{ width: '140px' }}
                onClick={() => handleSort('shortName')}
                className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-2.5"
              >
                <div className="flex items-center gap-1 font-semibold uppercase tracking-wider text-[#475569] text-[11px]">
                  <span>Short code</span>
                  {sortKey === 'shortName' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                onClick={() => handleSort('fullName')}
                className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-2.5"
              >
                <div className="flex items-center gap-1 font-semibold uppercase tracking-wider text-[#475569] text-[11px]">
                  <span>Full name</span>
                  {sortKey === 'fullName' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                style={{ width: '130px' }}
                onClick={() => handleSort('lotSize')}
                className="group text-right cursor-pointer hover:bg-slate-100 select-none px-4 py-2.5"
              >
                <div className="flex items-center justify-end gap-1 font-semibold uppercase tracking-wider text-[#475569] text-[11px]">
                  <span>Market lot</span>
                  {sortKey === 'lotSize' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th style={{ width: '110px' }} className="px-4 py-2.5 font-semibold uppercase tracking-wider text-[#475569] text-[11px]">Exchange</th>
              <th style={{ width: '130px' }} className="px-4 py-2.5 font-semibold uppercase tracking-wider text-[#475569] text-[11px]">Currency</th>
              <th style={{ width: '64px' }} className="text-right px-4 py-2.5 font-semibold uppercase tracking-wider text-[#475569] text-[11px]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] bg-white">
            {paginatedScripts.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-0">
                  <EmptyState
                    compact
                    icon={<FileSpreadsheet className="w-5 h-5" />}
                    title="No scripts found"
                    description={searchQuery ? 'Try adjusting your filter query.' : 'Add a script to map exchanges, currencies, and lot sizes.'}
                  />
                </td>
              </tr>
            ) : null}
            {paginatedScripts.map((script) => {
              const isSelected = selectedIds.has(script.id);
              const exCode = script.exchange?.code || script.scriptExchangeMappings?.[0]?.exchange?.code || '—';
              const currCode = script.currency
                ? `${script.currency.code}${script.currency.symbol ? ` (${script.currency.symbol})` : ''}`
                : 'USD ($)';

              return (
                <tr
                  key={script.id}
                  onClick={() => setEditingScript(script)}
                  className={cn(
                    'cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-[#EAF0FD]/70 shadow-[inset_2px_0_0_#2358D5] hover:bg-[#EAF0FD]'
                      : 'hover:bg-[#F8FAFC]'
                  )}
                >
                  <td className="text-center px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <CustomCheckbox
                      aria-label={`Select ${script.shortName}`}
                      checked={isSelected}
                      onChange={() => handleToggleRow(script.id)}
                    />
                  </td>
                  <td className="code-mono text-[#0F172A] px-4 py-2.5">
                    {script.shortName}
                  </td>
                  <td className="font-medium text-[#0F172A] px-4 py-2.5">
                    {script.fullName}
                  </td>
                  <td className="text-right tabular-nums text-[#0F172A] px-4 py-2.5">
                    {Number(script.lotSize).toLocaleString('en-US')}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge variant="category" uppercase>{exCode}</Badge>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge variant="neutral">{currCode}</Badge>
                  </td>
                  <td className="text-right px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <ActionMenu
                      items={[
                        { id: 'edit', label: 'Edit', icon: <Edit2 className="w-4 h-4" />, onSelect: () => setEditingScript(script) },
                        { id: 'delete', label: 'Delete', icon: <Trash2 className="w-4 h-4" />, variant: 'danger', dividerBefore: true, onSelect: () => handleDeleteSingle(script.id) },
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 border-t border-[#CBD5E1] bg-[#F8FAFC] text-[12px] text-[#475569]">
            <tr>
              <td className="py-2.5 px-4 font-medium" colSpan={3}>
                Total scripts: <span className="font-semibold text-[#0F172A] tabular-nums">{totalItems}</span>
              </td>
              <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-[#0F172A]">
                {totalLotSize.toLocaleString('en-US')}
              </td>
              <td className="py-2.5 px-4 text-[#64748B] text-right tabular-nums" colSpan={3}>
                Page {currentPage} of {Math.max(1, Math.ceil(totalItems / pageSize))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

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
