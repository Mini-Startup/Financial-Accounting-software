'use client';
import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { notify as toast } from '@/utils/toastNotify';
import { ExchangeFormModal } from './ExchangeFormModal';
import { ExchangeDeleteModal } from './ExchangeDeleteModal';
import { TableToolbar } from '@/components/ui/TableToolbar';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { ChevronUp, ChevronDown, ChevronsUpDown, Pencil, Trash2, Building2 } from 'lucide-react';

const EXCHANGE_COLUMNS = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Name' },
];

export function ExchangeDataTable({ exchanges: initialExchanges }: { exchanges: any[] }) {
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

  useEffect(() => {
    syncWithServer(initialExchanges);
  }, [initialExchanges, syncWithServer]);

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

  const handleReplaceOne = () => {};
  const handleReplaceAll = () => {};

  return (
    <>
    <div className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-hidden relative">
      <TableToolbar
        tableName="Exchanges"
        records={exchangesList}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Filter rows…"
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
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={sortedExchanges.length}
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
                  <span>Exchange code</span>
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
                  <span>Exchange name</span>
                  {sortKey === 'name' ? (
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
            {paginatedExchanges.length === 0 ? (
              <tr>
                <td colSpan={3} className="p-0">
                  <EmptyState
                    compact
                    icon={<Building2 className="w-5 h-5" />}
                    title="No exchanges found"
                    description={searchQuery ? 'Try adjusting your filter query.' : 'Add an exchange code to map scripts and trade imports.'}
                  />
                </td>
              </tr>
            ) : null}
            {paginatedExchanges.map((exc) => (
              <tr
                key={exc.id}
                onClick={() => setEditingExchange(exc)}
                className="hover:bg-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <td className="py-2.5 px-4">
                  <Badge variant="category" uppercase>{exc.code}</Badge>
                </td>
                <td className="py-2.5 px-4 text-[#0F172A] font-medium">
                  {exc.name || '—'}
                </td>
                <td className="text-right py-2.5 px-4" onClick={(e) => e.stopPropagation()}>
                  <ActionMenu
                    items={[
                      { id: 'edit', label: 'Edit', icon: <Pencil className="w-4 h-4" />, onSelect: () => setEditingExchange(exc) },
                      { id: 'delete', label: 'Delete', icon: <Trash2 className="w-4 h-4" />, variant: 'danger', dividerBefore: true, onSelect: () => setDeleteTargetExchange(exc) },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="sticky bottom-0 border-t border-[#CBD5E1] bg-[#F8FAFC] text-[12px] text-[#475569]">
            <tr>
              <td className="py-2 px-4 font-medium" colSpan={2}>
                Total exchanges: <span className="font-semibold text-[#0F172A] tabular-nums">{sortedExchanges.length}</span>
              </td>
              <td className="py-2 px-4 text-right text-[#64748B] tabular-nums">
                Page {currentPage} of {Math.max(1, Math.ceil(sortedExchanges.length / pageSize))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>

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
