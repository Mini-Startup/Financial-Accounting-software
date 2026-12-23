'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { notify as toast } from '@/utils/toastNotify';
import { CurrencyFormModal } from './CurrencyFormModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TableToolbar } from '@/components/ui/TableToolbar';
import { RowContextMenu, type RowContextMenuState } from '@/components/ui/RowContextMenu';
import { FindAndReplace } from '@/components/ui/FindAndReplace';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  replaceValueInRecords,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { ChevronUp, ChevronDown, ChevronsUpDown, Pencil, Trash2 } from 'lucide-react';

const CURRENCY_COLUMNS = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Name' },
  { key: 'symbol', label: 'Symbol' },
];

export function CurrencyDataTable({ currencies: initialCurrencies, actionSlot }: { currencies: any[]; actionSlot?: React.ReactNode }) {
  const router = useRouter();
  const [currenciesList, setCurrenciesList] = useState<any[]>(initialCurrencies);
  const [editingCurrency, setEditingCurrency] = useState<any | null>(null);
  const [contextMenu, setContextMenu] = useState<RowContextMenuState<any> | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Search, Sort, Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useMemo(() => {
    setCurrenciesList(initialCurrencies);
  }, [initialCurrencies]);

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

  const filteredCurrencies = useMemo(() => {
    return filterRecordsWithAdvanced(currenciesList, searchQuery, searchColumn, advancedConditions);
  }, [currenciesList, searchQuery, searchColumn, advancedConditions]);

  const sortedCurrencies = useMemo(() => {
    return sortRecords(filteredCurrencies, sortKey, sortDir);
  }, [filteredCurrencies, sortKey, sortDir]);

  const paginatedCurrencies = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedCurrencies.slice(start, start + pageSize);
  }, [sortedCurrencies, currentPage, pageSize]);

  const handleReplaceOne = (rowIndex: number, columnKey: string, newValue: string) => {
    const target = paginatedCurrencies[rowIndex];
    if (!target) return;
    setCurrenciesList((prev) =>
      prev.map((c) => (c.id === target.id ? { ...c, [columnKey]: newValue } : c))
    );
    toast.success(`Updated ${columnKey}`);
  };

  const handleReplaceAll = (columnKey: string, findVal: string, replaceVal: string) => {
    const { updatedRecords, count } = replaceValueInRecords(currenciesList, columnKey, findVal, replaceVal, true);
    setCurrenciesList(updatedRecords);
    toast.success(`Replaced ${count} occurrences in ${columnKey}`);
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/currencies/${deleteTargetId}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success('Currency deleted successfully');
        setCurrenciesList((prev) => prev.filter((c) => c.id !== deleteTargetId));
        setDeleteTargetId(null);
        router.refresh();
      } else {
        throw new Error('Failed to delete currency');
      }
    } catch(e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to delete right now.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
    <div className="border border-slate-200/90 rounded-2xl shadow-xs bg-white overflow-hidden relative">
      <TableToolbar
        actionSlot={actionSlot}
        className="border-0 rounded-none border-b border-slate-200/80 px-4 py-2 shrink-0"
        tableName="Currencies"
        records={currenciesList}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search currency code, name, or symbol..."
        columns={CURRENCY_COLUMNS}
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
        totalItems={sortedCurrencies.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[25, 50, 100, 200, { value: 999999, label: 'All' }]}
      />

      {/* Find & Replace disabled outside import flows
      {isFindReplaceOpen && (
        <FindAndReplace
          data={paginatedCurrencies}
          columns={CURRENCY_COLUMNS}
          onReplaceOne={handleReplaceOne}
          onReplaceAll={handleReplaceAll}
          onClose={() => setIsFindReplaceOpen(false)}
        />
      )} */}

      <div className="flex-1 min-h-0 max-h-[calc(100vh-11rem)] overflow-y-auto overflow-x-hidden rounded-b-xl">
        <table className="data-table data-table-dense w-full text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 shadow-2xs select-none">
            <tr className="whitespace-nowrap">
              <th
                onClick={() => handleSort('code')}
                className="cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4 font-bold uppercase tracking-wider text-slate-600 text-[11px]"
              >
                <div className="flex items-center gap-1.5">
                  <span>Currency Code</span>
                  {sortKey === 'code' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2652C8]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2652C8]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                onClick={() => handleSort('name')}
                className="cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4 font-bold uppercase tracking-wider text-slate-600 text-[11px]"
              >
                <div className="flex items-center gap-1.5">
                  <span>Currency Name</span>
                  {sortKey === 'name' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2652C8]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2652C8]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                onClick={() => handleSort('symbol')}
                className="cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4 font-bold uppercase tracking-wider text-slate-600 text-[11px]"
              >
                <div className="flex items-center gap-1.5">
                  <span>Symbol</span>
                  {sortKey === 'symbol' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2652C8]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2652C8]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white font-sans">
            {paginatedCurrencies.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-12 text-center text-slate-400 font-medium">
                  No currencies match search criteria.
                </td>
              </tr>
            ) : null}
            {paginatedCurrencies.map((cur) => (
              <tr
                key={cur.id}
                onClick={() => setEditingCurrency(cur)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ row: cur, x: e.clientX, y: e.clientY });
                }}
                className="hover:bg-slate-50 transition-colors cursor-pointer select-none whitespace-nowrap group"
              >
                <td className="py-2.5 px-4">
                  <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200/80 shadow-2xs inline-block">
                    {cur.code}
                  </span>
                </td>
                <td className="py-2.5 px-4">
                  <span className="text-slate-800 font-medium text-xs">
                    {cur.name || '—'}
                  </span>
                </td>
                <td className="py-2.5 px-4">
                  <span className="font-semibold text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200/60 font-mono text-xs">
                    {cur.symbol || '—'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          {/* Summary / Total Footer */}
          <tfoot className="sticky bottom-0 z-10 border-t border-slate-200 bg-slate-50/95 font-medium text-xs text-slate-600">
            <tr>
              <td className="py-2.5 px-4 font-bold text-slate-700" colSpan={2}>
                Total Currencies: <span className="font-mono font-bold text-slate-900">{sortedCurrencies.length}</span>
              </td>
              <td className="py-2.5 px-4 text-right text-slate-500 font-normal">
                Page {currentPage} of {Math.max(1, Math.ceil(sortedCurrencies.length / pageSize))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <RowContextMenu
        state={contextMenu}
        onClose={() => setContextMenu(null)}
        onEdit={(row) => setEditingCurrency(row)}
        onDelete={(row) => setDeleteTargetId(row.id)}
      />
    </div>

    {editingCurrency && (
      <CurrencyFormModal 
        initialData={editingCurrency} 
        onClose={() => setEditingCurrency(null)} 
      />
    )}

    <ConfirmDialog
      isOpen={!!deleteTargetId}
      title="Delete Currency"
      message="Are you sure you want to delete this currency? It will be soft-deleted."
      variant="danger"
      confirmLabel="Delete Currency"
      isLoading={isDeleting}
      onConfirm={confirmDelete}
      onCancel={() => setDeleteTargetId(null)}
    />
    </>
  );
}
