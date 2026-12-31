'use client';
import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { notify as toast } from '@/utils/toastNotify';
import { ExchangeFormModal } from './ExchangeFormModal';
import { ExchangeDeleteModal } from './ExchangeDeleteModal';
import { TableToolbar } from '@/components/ui/TableToolbar';
import { TableFilterOverlay, useFilterFeedback } from '@/components/ui/TableFilterOverlay';
import { TableColumnHeader } from '@/components/ui/TableColumnHeader';
import { TableFooterBar } from '@/components/ui/TableFooterBar';
import { RowContextMenu, type RowContextMenuState } from '@/components/ui/RowContextMenu';
import { FindAndReplace } from '@/components/ui/FindAndReplace';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  replaceValueInRecords,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { ChevronUp, ChevronDown, ChevronsUpDown, Pencil, Trash2 } from 'lucide-react';

const EXCHANGE_COLUMNS = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Name' },
];

export function ExchangeDataTable({ exchanges: initialExchanges, actionSlot }: { exchanges: any[]; actionSlot?: React.ReactNode }) {
  const router = useRouter();
  const {
    items: exchangesList,
    setItems: setExchangesList,
    addEntity,
    updateEntity,
    removeEntity,
    syncWithServer,
  } = useOptimisticEntityList<any>(initialExchanges);

  const [editingExchange, setEditingExchange] = useState<any | null>(null);
  const [contextMenu, setContextMenu] = useState<RowContextMenuState<any> | null>(null);
  const [deleteTargetExchange, setDeleteTargetExchange] = useState<any | null>(null);

  // Search, Sort, Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const isFiltering = useFilterFeedback([searchQuery, searchColumn, advancedConditions]);

  useEffect(() => {
    syncWithServer(initialExchanges);
  }, [initialExchanges, syncWithServer]);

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

  const filteredExchanges = useMemo(() => {
    return filterRecordsWithAdvanced(exchangesList, searchQuery, searchColumn, advancedConditions);
  }, [exchangesList, searchQuery, searchColumn, advancedConditions]);

  const sortedExchanges = useMemo(() => {
    return sortRecords(filteredExchanges, sortKey, sortDir);
  }, [filteredExchanges, sortKey, sortDir]);

  const paginatedExchanges = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedExchanges.slice(start, start + pageSize);
  }, [sortedExchanges, currentPage, pageSize]);

  const handleReplaceOne = (rowIndex: number, columnKey: string, newValue: string) => {
    const target = paginatedExchanges[rowIndex];
    if (!target) return;
    setExchangesList((prev) =>
      prev.map((e) => (e.id === target.id ? { ...e, [columnKey]: newValue } : e))
    );
    toast.success(`Updated ${columnKey}`);
  };

  const handleReplaceAll = (columnKey: string, findVal: string, replaceVal: string) => {
    const { updatedRecords, count } = replaceValueInRecords(exchangesList, columnKey, findVal, replaceVal, true);
    setExchangesList(updatedRecords);
    toast.success(`Replaced ${count} occurrences in ${columnKey}`);
  };

  return (
    <>
    <div className="border border-slate-200/90 rounded-2xl shadow-xs bg-white overflow-hidden relative flex flex-col flex-1 min-h-0">
      <TableToolbar
        actionSlot={actionSlot}
        className="border-0 rounded-none border-b border-slate-200/80 px-4 py-2 shrink-0"
        tableName="Exchanges"
        records={exchangesList}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search exchange code or name..."
        columns={EXCHANGE_COLUMNS}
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
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={sortedExchanges.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[25, 50, 100, 200, { value: 999999, label: 'All' }]}
      />

      {/* Find & Replace disabled outside import flows
      {isFindReplaceOpen && (
        <FindAndReplace
          data={paginatedExchanges}
          columns={EXCHANGE_COLUMNS}
          onReplaceOne={handleReplaceOne}
          onReplaceAll={handleReplaceAll}
          onClose={() => setIsFindReplaceOpen(false)}
        />
      )} */}

      <div className="fin-table-scroll relative">
        <TableFilterOverlay visible={isFiltering} label="Filtering exchanges…" />
        <table className="data-table data-table-dense w-full text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 shadow-2xs select-none">
            <tr className="whitespace-nowrap">
              <th
                onClick={() => handleSort('code')}
                className="group cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4"
              >
                <TableColumnHeader
                  label="Exchange Code"
                  sortKey="code"
                  activeSortKey={sortKey}
                  sortDir={sortDir === 'desc' ? 'desc' : 'asc'}
                  onSort={handleSort}
                />
              </th>
              <th
                onClick={() => handleSort('name')}
                className="group cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4"
              >
                <TableColumnHeader
                  label="Exchange Full Name"
                  sortKey="name"
                  activeSortKey={sortKey}
                  sortDir={sortDir === 'desc' ? 'desc' : 'asc'}
                  onSort={handleSort}
                />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white font-sans">
            {paginatedExchanges.length === 0 ? (
              <tr>
                <td colSpan={2} className="py-12 text-center text-slate-400 font-medium">
                  No exchanges match search criteria.
                </td>
              </tr>
            ) : null}
            {paginatedExchanges.map((exc) => (
              <tr
                key={exc.id}
                onClick={() => setEditingExchange(exc)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ row: exc, x: e.clientX, y: e.clientY });
                }}
                className="hover:bg-slate-50 transition-colors cursor-pointer select-none whitespace-nowrap group"
              >
                <td className="py-2.5 px-4">
                  <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200/80 shadow-2xs inline-block">
                    {exc.code}
                  </span>
                </td>
                <td className="py-2.5 px-4">
                  <span className="text-slate-800 font-medium text-xs">
                    {exc.name || '—'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Unified Bottom-Pinned Footer */}
      <TableFooterBar
        left={
          <span>
            <span className="font-semibold text-slate-700">Total Records: {sortedExchanges.length}</span>{' '}
            <span className="font-normal text-slate-500">
              (Page {currentPage} of {Math.max(1, Math.ceil(sortedExchanges.length / pageSize))})
            </span>
          </span>
        }
      />
    </div>

    <RowContextMenu
      state={contextMenu}
      onClose={() => setContextMenu(null)}
      onEdit={(row) => setEditingExchange(row)}
      onDelete={(row) => setDeleteTargetExchange(row)}
    />

    {editingExchange && (
      <ExchangeFormModal 
        initialData={editingExchange} 
        onClose={() => setEditingExchange(null)} 
        onSuccess={(updated) => {
          if (updated) updateEntity(updated);
          setEditingExchange(null);
        }}
      />
    )}

    <ExchangeDeleteModal
      isOpen={!!deleteTargetExchange}
      exchange={deleteTargetExchange}
      onClose={() => setDeleteTargetExchange(null)}
      onDeleted={(deletedId) => {
        removeEntity(deletedId);
        setDeleteTargetExchange(null);
      }}
    />
    </>
  );
}
