'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AccountMasterFormModal } from './AccountMasterFormModal';
import { TableToolbar } from '../ui/TableToolbar';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { Edit2, Trash2, ChevronUp, ChevronDown, ChevronsUpDown, Plus, Building2 } from 'lucide-react';
import { notify as toast } from '@/utils/toastNotify';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ActionMenu } from '../ui/ActionMenu';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { EmptyState } from '../ui/EmptyState';
import { useTopBar } from '@/context/TopBarContext';
import { apiFetch } from '@/utils/apiClient';
import { formatDrCr } from '@/utils/formatters';
import { cn } from '@/utils/cn';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';

const ACCOUNT_COLUMNS = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Account Name' },
  { key: 'group.name', label: 'Group' },
  { key: 'openingBalance', label: 'Opening Balance' },
  { key: 'mobileNumber', label: 'Mobile' },
  { key: 'email', label: 'Email' },
  { key: 'bankName', label: 'Bank Name' },
];

export function AccountMasterPageManager({
  initialAccounts,
  groups,
}: {
  initialAccounts: any[];
  groups: any[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isAddParam = searchParams?.get('action') === 'add';
  const [accounts, setAccounts] = useState<any[]>(initialAccounts);
  const [isAdding, setIsAdding] = useState(isAddParam);
  const [editingAccount, setEditingAccount] = useState<any | null>(null);

  const handleCloseAdd = () => {
    setIsAdding(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('action')) {
        url.searchParams.delete('action');
        const cleanUrl = url.pathname + (url.search ? url.search : '');
        window.history.pushState({}, '', cleanUrl);
      }
    }
  };

  useEffect(() => {
    if (isAddParam) {
      setIsAdding(true);
    }
  }, [isAddParam]);

  // Search & Pagination & Selection
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortKey, setSortKey] = useState<string | null>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const { setTopBar, resetTopBar } = useTopBar();

  useEffect(() => {
    setTopBar({
      title: 'Account Master',
      description: 'Manage general ledger accounts, groups, opening balances, and bank details.',
      actions: (
        <Button type="button" variant="primary" onClick={() => setIsAdding(true)}>
          <Plus className="w-4 h-4" />
          <span>Add Account</span>
        </Button>
      ),
    });

    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);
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

  // Sync state when initialAccounts updates
  useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc');
      if (sortDir === 'desc') setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  // Search filter with column targeting + advanced conditions
  const filteredAccounts = useMemo(() => {
    return filterRecordsWithAdvanced(accounts, searchQuery, searchColumn, advancedConditions);
  }, [accounts, searchQuery, searchColumn, advancedConditions]);

  // Sorted and Paginated items
  const sortedAccounts = useMemo(() => {
    return sortRecords(filteredAccounts, sortKey, sortDir);
  }, [filteredAccounts, sortKey, sortDir]);

  const totalItems = sortedAccounts.length;
  const paginatedAccounts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedAccounts.slice(start, start + pageSize);
  }, [sortedAccounts, currentPage, pageSize]);

  const totalOpeningBalance = useMemo(() => {
    return sortedAccounts.reduce((sum, a) => sum + (Number(a.openingBalance) || 0), 0);
  }, [sortedAccounts]);

  // Selection handlers
  const isAllVisibleSelected =
    paginatedAccounts.length > 0 &&
    paginatedAccounts.every((a) => selectedIds.has(a.id));

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        paginatedAccounts.forEach((a) => next.delete(a.id));
      } else {
        paginatedAccounts.forEach((a) => next.add(a.id));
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

  const handleDelete = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Account Master',
      message: 'Are you sure you want to delete this account master?',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const res = await apiFetch(`/account-masters/${id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            setAccounts((prev) => prev.filter((acc) => acc.id !== id));
            toast.success('Account master deleted successfully');
          } else {
            const err = await res.json().catch(() => ({}));
            toast.error(err.message || 'Failed to delete account master');
          }
        } catch (e: any) {
          toast.error(e.message || 'Failed to delete account master');
        }
      },
    });
  };

  const handleBulkDelete = () => {
    const count = selectedIds.size;
    if (count === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Selected Account Masters',
      message: `Are you sure you want to delete all ${count} selected account masters?`,
      confirmLabel: `Delete ${count} Accounts`,
      onConfirm: async () => {
        setIsDeleting(true);
        try {
          const ids = Array.from(selectedIds);
          let successCount = 0;
          let failedCount = 0;
          let lastErrorMessage = '';
          for (const id of ids) {
            const res = await apiFetch(`/account-masters/${id}`, {
              method: 'DELETE',
            });
            if (res.ok) {
              setAccounts((prev) => prev.filter((acc) => acc.id !== id));
              successCount++;
            } else {
              failedCount++;
              const err = await res.json().catch(() => ({}));
              if (err.message) lastErrorMessage = err.message;
            }
          }
          if (successCount > 0) {
            toast.success(`${successCount} account master(s) deleted successfully`);
          }
          if (failedCount > 0) {
            toast.error(lastErrorMessage || `Could not delete ${failedCount} account(s) due to active trades or dependencies.`);
          }
          setSelectedIds(new Set());
        } catch (e: any) {
          toast.error(e.message || 'Failed to delete some accounts');
        } finally {
          setIsDeleting(false);
        }
      },
    });
  };

  const handleSave = () => {
    router.refresh();
  };

  return (
    <div className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-hidden relative">
      <TableToolbar
        tableName="Account Master"
        records={accounts}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        searchPlaceholder="Filter rows…"
        columns={ACCOUNT_COLUMNS}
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
        isDeleting={isDeleting}
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        className="border-0 rounded-t-[12px] border-b border-[#E2E8F0]"
      />

      <div className="overflow-x-auto max-h-[calc(100vh-230px)]">
        <table className="data-table w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1]">
            <tr>
              <th style={{ width: '40px' }} className="text-center">
                <CustomCheckbox
                  aria-label="Select all visible accounts"
                  checked={isAllVisibleSelected}
                  onChange={handleToggleSelectAll}
                />
              </th>
              <th
                style={{ width: '120px' }}
                onClick={() => handleSort('code')}
                className="group cursor-pointer hover:bg-slate-100 select-none text-[11px] uppercase tracking-wider text-[#475569]"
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
                className="group cursor-pointer hover:bg-slate-100 select-none text-[11px] uppercase tracking-wider text-[#475569]"
              >
                <div className="flex items-center gap-1">
                  <span>Name</span>
                  {sortKey === 'name' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                style={{ width: '140px' }}
                onClick={() => handleSort('group.name')}
                className="group cursor-pointer hover:bg-slate-100 select-none text-[11px] uppercase tracking-wider text-[#475569]"
              >
                <div className="flex items-center gap-1">
                  <span>Group</span>
                  {sortKey === 'group.name' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th
                style={{ width: '160px' }}
                className="group text-right cursor-pointer hover:bg-slate-100 select-none text-[11px] uppercase tracking-wider text-[#475569]"
                onClick={() => handleSort('openingBalance')}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Opening bal</span>
                  {sortKey === 'openingBalance' ? (
                    sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </th>
              <th className="text-[11px] uppercase tracking-wider text-[#475569]">Contact</th>
              <th className="text-[11px] uppercase tracking-wider text-[#475569]">Bank info</th>
              <th style={{ width: '64px' }} className="text-right text-[11px] uppercase tracking-wider text-[#475569]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedAccounts.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-0">
                  <EmptyState
                    compact
                    icon={<Building2 className="w-5 h-5" />}
                    title="No account master entries found"
                    description={searchQuery ? 'Try adjusting your filter query.' : 'Add a general ledger or bank account to get started.'}
                  />
                </td>
              </tr>
            ) : null}
            {paginatedAccounts.map((acc) => {
              const isSelected = selectedIds.has(acc.id);
              const bal = formatDrCr(Number(acc.openingBalance) || 0, { currencyCode: 'INR' });
              return (
                <tr
                  key={acc.id}
                  onClick={() => setEditingAccount(acc)}
                  className={cn(
                    'cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-[#EAF0FD]/70 shadow-[inset_2px_0_0_#2358D5] hover:bg-[#EAF0FD]'
                      : 'hover:bg-[#F8FAFC]'
                  )}
                >
                  <td className="text-center" onClick={(e) => e.stopPropagation()}>
                    <CustomCheckbox
                      aria-label={`Select ${acc.name}`}
                      checked={isSelected}
                      onChange={() => handleToggleRow(acc.id)}
                    />
                  </td>
                  <td className="code-mono text-[#475569]">{acc.code}</td>
                  <td className="font-medium text-[#0F172A]">{acc.name}</td>
                  <td>
                    <Badge variant="category">{acc.group?.name || 'N/A'}</Badge>
                  </td>
                  <td className="text-right tabular-nums whitespace-nowrap">
                    {bal.isZero ? (
                      <span className="text-[#64748B]">₹0.00</span>
                    ) : (
                      <span className="inline-flex items-baseline gap-1">
                        <span className={cn('font-medium', bal.side === 'Dr' ? 'text-[#B42318]' : 'text-[#0F172A]')}>
                          {bal.amount}
                        </span>
                        <span className="text-[11px] font-medium text-[#64748B]">{bal.side}</span>
                      </span>
                    )}
                  </td>
                  <td className="text-[#475569] text-[12px] tabular-nums">
                    {acc.mobileNumber && <div>{acc.mobileNumber}</div>}
                    {acc.email && <div className="truncate max-w-37.5 text-[#64748B]">{acc.email}</div>}
                    {!acc.mobileNumber && !acc.email && '—'}
                  </td>
                  <td className="text-[#475569] text-[12px]">
                    {acc.group?.name === 'Bank Accounts' ? (
                      <div>
                        {acc.bankName && (
                          <div className="font-medium text-[#0F172A]">
                            {acc.bankName}{acc.bankAccountNumber ? ` · ${acc.bankAccountNumber}` : ''}
                          </div>
                        )}
                        {acc.upiId && <div className="text-[#64748B]">{acc.upiId}</div>}
                      </div>
                    ) : (
                      <span className="text-[#94A3B8]">—</span>
                    )}
                  </td>
                  <td className="text-right" onClick={(e) => e.stopPropagation()}>
                    <ActionMenu
                      items={[
                        { id: 'edit', label: 'Edit', icon: <Edit2 className="w-4 h-4" />, onSelect: () => setEditingAccount(acc) },
                        { id: 'delete', label: 'Delete', icon: <Trash2 className="w-4 h-4" />, variant: 'danger', dividerBefore: true, onSelect: () => handleDelete(acc.id) },
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 bg-[#F8FAFC] border-t border-[#CBD5E1] text-[12px] text-[#475569]">
            <tr>
              <td className="py-2.5 px-4 font-medium" colSpan={4}>
                Total accounts: <span className="font-semibold text-[#0F172A] tabular-nums">{totalItems}</span>
                <span className="text-[#64748B] ml-2">
                  (Page {currentPage} of {Math.max(1, Math.ceil(totalItems / pageSize))})
                </span>
              </td>
              <td className="py-2.5 px-4 text-right tabular-nums whitespace-nowrap">
                {(() => {
                  const tot = formatDrCr(totalOpeningBalance, { currencyCode: 'INR' });
                  if (tot.isZero) return <span className="text-[#64748B]">₹0.00</span>;
                  return (
                    <span className="inline-flex items-baseline gap-1 font-semibold">
                      <span className={tot.side === 'Dr' ? 'text-[#B42318]' : 'text-[#0F172A]'}>
                        {tot.amount}
                      </span>
                      <span className="text-[11px] font-medium text-[#64748B]">{tot.side}</span>
                    </span>
                  );
                })()}
              </td>
              <td className="py-2.5 px-4" colSpan={3}></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {isAdding && (
        <AccountMasterFormModal
          groups={groups}
          accounts={accounts}
          onClose={handleCloseAdd}
          onSave={() => {
            handleSave();
            handleCloseAdd();
          }}
        />
      )}

      {editingAccount && (
        <AccountMasterFormModal
          initialData={editingAccount}
          groups={groups}
          accounts={accounts}
          onClose={() => setEditingAccount(null)}
          onSave={handleSave}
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
