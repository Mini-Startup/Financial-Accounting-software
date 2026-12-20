'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { notify as toast } from '@/utils/toastNotify';
import { CurrencyFormModal } from './CurrencyFormModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TableToolbar } from '@/components/ui/TableToolbar';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import { apiFetch } from '@/utils/apiClient';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { ChevronUp, ChevronDown, ChevronsUpDown, Pencil, Trash2, Coins } from 'lucide-react';

const CURRENCY_COLUMNS = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Name' },
  { key: 'symbol', label: 'Symbol' },
];

export function CurrencyDataTable({ currencies: initialCurrencies }: { currencies: any[] }) {
  const router = useRouter();
  const {
    items: currenciesList,
    removeEntity,
    syncWithServer,
  } = useOptimisticEntityList<any>(initialCurrencies);
  const [editingCurrency, setEditingCurrency] = useState<any | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Search, Sort, Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [sortKey, setSortKey] = useState<string | null>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    syncWithServer(initialCurrencies);
  }, [initialCurrencies, syncWithServer]);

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

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      const res = await apiFetch(`/currencies/${deleteTargetId}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success('Currency deleted');
        removeEntity(deleteTargetId);
        setDeleteTargetId(null);
        router.refresh();
      } else {
        throw new Error('Failed to delete currency');
      }
    } catch (e: any) {
      toast.error(e.message || 'Failed to delete right now.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
    <div className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-hidden relative">
      <TableToolbar
        tableName="Currencies"
        records={currenciesList}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Filter rows…"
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
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={sortedCurrencies.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[25, 50, 100, 200, { value: 999999, label: 'All' }]}
        className="border-0 rounded-t-[12px] border-b border-[#E2E8F0]"
      />

      <div className="overflow-x-auto max-h-[calc(100vh-230px)]">
        <table className="data-table w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1] select-none">
            <tr className="whitespace-nowrap">
              <th
                onClick={() => handleSort('code')}
                className="group cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4 font-semibold uppercase tracking-wider text-[#475569] text-[11px]"
              >
                <div className="flex items-center gap-1">
                  <span>Code</span>
                  {sortKey === 'code' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                onClick={() => handleSort('name')}
                className="group cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4 font-semibold uppercase tracking-wider text-[#475569] text-[11px]"
              >
                <div className="flex items-center gap-1">
                  <span>Currency name</span>
                  {sortKey === 'name' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                onClick={() => handleSort('symbol')}
                className="group cursor-pointer hover:bg-slate-100 select-none py-2.5 px-4 font-semibold uppercase tracking-wider text-[#475569] text-[11px]"
              >
                <div className="flex items-center gap-1">
                  <span>Symbol</span>
                  {sortKey === 'symbol' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th className="text-right py-2.5 px-4 font-semibold uppercase tracking-wider text-[#475569] text-[11px] w-16">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] bg-white">
            {paginatedCurrencies.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-0">
                  <EmptyState
                    compact
                    icon={<Coins className="w-5 h-5" />}
                    title="No currencies found"
                    description={searchQuery ? 'Try adjusting your filter query.' : 'Add a currency to support multi-currency trade valuation.'}
                  />
                </td>
              </tr>
            ) : null}
            {paginatedCurrencies.map((cur) => (
              <tr
                key={cur.id}
                onClick={() => setEditingCurrency(cur)}
                className="hover:bg-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <td className="py-2.5 px-4">
                  <Badge variant="category" uppercase>{cur.code}</Badge>
                </td>
                <td className="py-2.5 px-4 text-[#0F172A] font-medium">
                  {cur.name || '—'}
                </td>
                <td className="py-2.5 px-4 text-[#475569] font-medium">
                  {cur.symbol || '—'}
                </td>
                <td className="text-right py-2.5 px-4" onClick={(e) => e.stopPropagation()}>
                  <ActionMenu
                    items={[
                      { id: 'edit', label: 'Edit', icon: <Pencil className="w-4 h-4" />, onSelect: () => setEditingCurrency(cur) },
                      { id: 'delete', label: 'Delete', icon: <Trash2 className="w-4 h-4" />, variant: 'danger', dividerBefore: true, onSelect: () => setDeleteTargetId(cur.id) },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="sticky bottom-0 border-t border-[#CBD5E1] bg-[#F8FAFC] text-[12px] text-[#475569]">
            <tr>
              <td className="py-2 px-4 font-medium" colSpan={3}>
                Total currencies: <span className="font-semibold text-[#0F172A] tabular-nums">{sortedCurrencies.length}</span>
              </td>
              <td className="py-2 px-4 text-right text-[#64748B] tabular-nums">
                Page {currentPage} of {Math.max(1, Math.ceil(sortedCurrencies.length / pageSize))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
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
