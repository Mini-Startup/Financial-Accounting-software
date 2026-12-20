'use client';
import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { notify as toast } from '@/utils/toastNotify';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TableToolbar } from '@/components/ui/TableToolbar';
import { CustomCheckbox } from '@/components/ui/CustomCheckbox';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import { formatMoney, formatRate } from '@/utils/formatters';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { ChevronUp, ChevronDown, ChevronsUpDown, Trash2, Edit, Percent } from 'lucide-react';
import { apiFetch } from '@/utils/apiClient';
import { cn } from '@/utils/cn';
import { BrokerageFormModal } from './BrokerageFormModal';

const BROKERAGE_COLUMNS = [
  { key: 'account.name', label: 'Account' },
  { key: 'appliesTo', label: 'Applies To' },
  { key: 'script.shortName', label: 'Script' },
  { key: 'direction', label: 'Direction' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'brokerage', label: 'Brokerage' },
];

export function BrokerageDataTable({
  brokerages: initialBrokerages,
  accounts = [],
  scripts = [],
}: {
  brokerages: any[];
  accounts?: any[];
  scripts?: any[];
}) {
  const router = useRouter();
  const {
    items: brokeragesList,
    removeEntity,
    syncWithServer,
  } = useOptimisticEntityList<any>(initialBrokerages);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [editingRule, setEditingRule] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isConfirmBulkOpen, setIsConfirmBulkOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [sortKey, setSortKey] = useState<string | null>('account.name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    syncWithServer(initialBrokerages);
  }, [initialBrokerages, syncWithServer]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc');
      if (sortDir === 'desc') setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const filteredBrokerages = useMemo(() => {
    return filterRecordsWithAdvanced(brokeragesList, searchQuery, searchColumn, advancedConditions);
  }, [brokeragesList, searchQuery, searchColumn, advancedConditions]);

  const sortedBrokerages = useMemo(() => {
    return sortRecords(filteredBrokerages, sortKey, sortDir);
  }, [filteredBrokerages, sortKey, sortDir]);

  const paginatedBrokerages = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedBrokerages.slice(start, start + pageSize);
  }, [sortedBrokerages, currentPage, pageSize]);

  // Checkbox Selection handlers
  const isAllVisibleSelected =
    paginatedBrokerages.length > 0 &&
    paginatedBrokerages.every((b) => selectedIds.has(b.id));

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        paginatedBrokerages.forEach((b) => next.delete(b.id));
      } else {
        paginatedBrokerages.forEach((b) => next.add(b.id));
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

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    setIsConfirmBulkOpen(true);
  };

  const confirmBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const res = await apiFetch('/brokerages/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (res.ok) {
        ids.forEach((id) => removeEntity(id));
        toast.success(`${ids.length} brokerage rules deleted`);
      } else {
        // Fallback to per-id delete
        let successCount = 0;
        let lastErrorMessage = '';
        for (const id of ids) {
          const deleteRes = await apiFetch(`/brokerages/${id}`, { method: 'DELETE' });
          if (deleteRes.ok) {
            removeEntity(id);
            successCount++;
          } else {
            const err = await deleteRes.json().catch(() => ({}));
            if (err.message) lastErrorMessage = err.message;
          }
        }
        if (successCount > 0) {
          toast.success(`${successCount} brokerage rules deleted successfully`);
        }
        if (lastErrorMessage) {
          toast.error(lastErrorMessage);
        }
      }
      setSelectedIds(new Set());
      setIsConfirmBulkOpen(false);
      router.refresh();
    } catch {
      toast.error('Failed to delete selected rules');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      const res = await apiFetch(`/brokerages/${deleteTargetId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        removeEntity(deleteTargetId);
        toast.success('Brokerage rule deleted');
        setDeleteTargetId(null);
        router.refresh();
      } else {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to delete brokerage rule');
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
          tableName="Brokerage"
          records={brokeragesList}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setCurrentPage(1);
          }}
          searchPlaceholder="Filter rows…"
          columns={BROKERAGE_COLUMNS}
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
          selectedCount={selectedIds.size}
          onBulkDelete={handleBulkDelete}
          onClearSelection={() => setSelectedIds(new Set())}
          isDeleting={isBulkDeleting}
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={sortedBrokerages.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[25, 50, 100, 200, { value: 999999, label: 'All' }]}
          className="border-0 rounded-t-[12px] border-b border-[#E2E8F0]"
        />

        <div className="overflow-x-auto max-h-[calc(100vh-260px)]">
          <table className="data-table w-full text-[13px]">
            <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1] select-none">
              <tr>
                <th style={{ width: '40px' }} className="text-center px-4 py-2.5">
                  <CustomCheckbox
                    aria-label="Select all visible rules"
                    checked={isAllVisibleSelected}
                    onChange={handleToggleSelectAll}
                  />
                </th>
                <th
                  onClick={() => handleSort('account.name')}
                  className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[#475569]"
                >
                  <div className="flex items-center gap-1">
                    <span>Account</span>
                    {sortKey === 'account.name' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('appliesTo')}
                  className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[#475569]"
                >
                  <div className="flex items-center gap-1">
                    <span>Applies to</span>
                    {sortKey === 'appliesTo' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('script.shortName')}
                  className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[#475569]"
                >
                  <div className="flex items-center gap-1">
                    <span>Script</span>
                    {sortKey === 'script.shortName' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('direction')}
                  className="group cursor-pointer hover:bg-slate-100 select-none px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[#475569]"
                >
                  <div className="flex items-center gap-1">
                    <span>Direction</span>
                    {sortKey === 'direction' ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-[#475569]">Qty</th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-[#475569]">Brokerage</th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-[#475569]">Per qty rate</th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-[#475569] w-16">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-[#E2E8F0]">
              {paginatedBrokerages.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-0">
                    <EmptyState
                      compact
                      icon={<Percent className="w-5 h-5" />}
                      title="No brokerage rules found"
                      description={searchQuery ? 'Try adjusting your filter query.' : 'Add a client or broker tariff rule to auto-calculate brokerage.'}
                    />
                  </td>
                </tr>
              ) : null}
              {paginatedBrokerages.map((rule) => {
                const isSelected = selectedIds.has(rule.id);
                const accName = rule.account?.name || rule.account?.fldName || 'Unnamed';
                const accCode = rule.account?.code || rule.account?.fldClient || '';
                const isScriptSpecific = rule.scope === 'SCRIPT' && rule.script;
                const scriptObj = rule.script || scripts.find((s) => s.id === rule.scriptId);
                const currCode = scriptObj?.currency?.code || 'USD';
                const perUnit = rule.quantity > 0 ? rule.brokerage / rule.quantity : 0;

                return (
                  <tr
                    key={rule.id}
                    onClick={() => setEditingRule(rule)}
                    className={cn(
                      'cursor-pointer transition-colors',
                      isSelected
                        ? 'bg-[#EAF0FD]/70 shadow-[inset_2px_0_0_#2358D5] hover:bg-[#EAF0FD]'
                        : 'hover:bg-[#F8FAFC]'
                    )}
                  >
                    <td className="px-4 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                      <CustomCheckbox
                        aria-label={`Select rule for ${accName}`}
                        checked={isSelected}
                        onChange={() => handleToggleRow(rule.id)}
                      />
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-medium text-[#0F172A]">{accName}</div>
                      {accCode && <div className="text-[11px] code-mono text-[#64748B]">{accCode}</div>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <Badge variant={rule.appliesTo === 'CLIENT' ? 'info' : 'flag'} uppercase>
                        {rule.appliesTo}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {isScriptSpecific ? (
                        <div className="flex items-center gap-1.5">
                          <span className="code-mono text-[#0F172A]">{rule.script.shortName}</span>
                          <span className="text-[12px] text-[#64748B] truncate max-w-44">{rule.script.fullName}</span>
                          {rule.script.exchange && (
                            <Badge variant="category" uppercase>{rule.script.exchange.code}</Badge>
                          )}
                        </div>
                      ) : (
                        <Badge variant="neutral">All scripts (default)</Badge>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <Badge
                        variant={
                          rule.direction === 'BUY'
                            ? 'buy'
                            : rule.direction === 'SELL'
                            ? 'sell'
                            : 'neutral'
                        }
                        uppercase
                      >
                        {rule.direction}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right tabular-nums text-[#0F172A]">
                      {rule.quantity}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right tabular-nums font-medium text-[#0F172A]">
                      {formatMoney(rule.brokerage, currCode)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right tabular-nums font-medium text-[#2358D5]">
                      {formatRate(perUnit, { currencyCode: currCode, showSymbol: true, minDecimals: 4, maxDecimals: 4 })}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                      <ActionMenu
                        items={[
                          { id: 'edit', label: 'Edit', icon: <Edit className="w-4 h-4" />, onSelect: () => setEditingRule(rule) },
                          { id: 'delete', label: 'Delete', icon: <Trash2 className="w-4 h-4" />, variant: 'danger', dividerBefore: true, onSelect: () => setDeleteTargetId(rule.id) },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Delete Confirmation */}
      <ConfirmDialog
        isOpen={deleteTargetId !== null}
        title="Delete Brokerage Rule"
        message="Are you sure you want to delete this brokerage rule? This action cannot be undone."
        confirmLabel={isDeleting ? 'Deleting...' : 'Delete'}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />

      {/* Bulk Delete Confirmation */}
      <ConfirmDialog
        isOpen={isConfirmBulkOpen}
        title="Delete Selected Brokerage Rules"
        message={`Are you sure you want to delete all ${selectedIds.size} selected brokerage rules? This action cannot be undone.`}
        confirmLabel={isBulkDeleting ? 'Deleting...' : `Delete ${selectedIds.size} Rules`}
        variant="danger"
        isLoading={isBulkDeleting}
        onConfirm={confirmBulkDelete}
        onCancel={() => setIsConfirmBulkOpen(false)}
      />

      {editingRule && (
        <BrokerageFormModal
          accounts={accounts}
          scripts={scripts}
          initialRule={editingRule}
          onClose={() => setEditingRule(null)}
        />
      )}
    </>
  );
}
