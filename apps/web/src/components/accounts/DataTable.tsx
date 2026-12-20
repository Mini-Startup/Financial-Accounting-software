'use client';

import { useState, useMemo, useEffect } from 'react';
import { FindReplaceMatchState } from '../ui/FindAndReplace';
import { useRouter } from 'next/navigation';
import { FormModal } from './FormModal';
import { TableToolbar } from '../ui/TableToolbar';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { Edit2, Trash2, ChevronUp, ChevronDown, ChevronsUpDown, Users } from 'lucide-react';
import { notify } from '@/utils/toastNotify';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ActionMenu } from '../ui/ActionMenu';
import { EmptyState } from '../ui/EmptyState';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import { formatDrCr } from '@/utils/formatters';
import {
  sortRecords,
  filterRecordsWithAdvanced,
  type SortDirection,
  type AdvancedCondition,
} from '@/utils/tableFilter';
import { cn } from '@/utils/cn';
import { apiFetch } from '../../utils/apiClient';

const TABLE_COLUMNS = [
  { key: 'code', label: 'Code / ID', required: true },
  { key: 'name', label: 'Account Name', required: true },
  { key: 'openingBalance', label: 'Opening Balance' },
  { key: 'mobileNumber', label: 'Contact' },
  { key: 'email', label: 'Email Address', isDefault: false },
  { key: 'bankName', label: 'Bank Name', isDefault: false },
  { key: 'ifscCode', label: 'IFSC Code', isDefault: false },
];

export function DataTable({
  accounts: initialAccounts,
  groupName,
  entityLabel,
  canEdit = true,
  canDelete = true,
}: {
  accounts: any[];
  groupName: string;
  entityLabel: string;
  canEdit?: boolean;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const {
    items: accountsList,
    setItems: setAccountsList,
    addEntity,
    updateEntity,
    removeEntity,
    syncWithServer,
  } = useOptimisticEntityList<any>(initialAccounts);

  const [editingAccount, setEditingAccount] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(['ALL']);
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isDeleting, setIsDeleting] = useState(false);
  const [findReplaceMatch, setFindReplaceMatch] = useState<FindReplaceMatchState | null>(null);
  const [sortKey, setSortKey] = useState<string | null>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    'code',
    'name',
    'openingBalance',
    'mobileNumber',
  ]);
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
    syncWithServer(initialAccounts);
  }, [initialAccounts, syncWithServer]);

  const showCol = (key: string) => visibleColumns.includes(key);
  const renderedColCount =
    2 + TABLE_COLUMNS.filter((c) => showCol(c.key)).length;

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : sortDir === 'desc' ? null : 'asc');
      if (sortDir === 'desc') setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  // Filter accounts with column targeting + advanced conditions
  const filteredAccounts = useMemo(() => {
    return filterRecordsWithAdvanced(accountsList, searchQuery, searchColumn, advancedConditions, selectedColumns);
  }, [accountsList, searchQuery, searchColumn, advancedConditions, selectedColumns]);

  // Sorted and Paginated accounts
  const sortedAccounts = useMemo(() => {
    return sortRecords(filteredAccounts, sortKey, sortDir);
  }, [filteredAccounts, sortKey, sortDir]);

  const totalItems = sortedAccounts.length;
  const paginatedAccounts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedAccounts.slice(start, start + pageSize);
  }, [sortedAccounts, currentPage, pageSize]);

  // Total calculated on filtered records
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

  const handleDeleteSingle = (id: string) => {
    if (!canDelete) {
      notify.error('Permission Denied', {
        description: 'You do not have permission to delete records.',
      });
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: `Delete ${entityLabel}`,
      message: 'Are you sure you want to delete this specific record?',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const res = await apiFetch(`/account-masters/${id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            removeEntity(id);
            notify.success(`${entityLabel} deleted successfully`);
          } else {
            const err = await res.json().catch(() => ({}));
            notify.error(err.message || `Failed to delete ${entityLabel.toLowerCase()}`);
          }
        } catch (e: any) {
          notify.error(e.message || `Failed to delete ${entityLabel.toLowerCase()}`);
        }
      },
    });
  };

  const handleBulkDelete = () => {
    if (!canDelete) {
      notify.error('Permission Denied', {
        description: 'You do not have permission to delete records.',
      });
      return;
    }
    const count = selectedIds.size;
    if (count === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: `Delete Selected ${entityLabel}s`,
      message: `Are you sure you want to delete all ${count} selected records?`,
      confirmLabel: `Delete ${count} Records`,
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
              removeEntity(id);
              successCount++;
            } else {
              failedCount++;
              const err = await res.json().catch(() => ({}));
              if (err.message) lastErrorMessage = err.message;
            }
          }
          if (successCount > 0) {
            notify.success(`${successCount} ${entityLabel.toLowerCase()}(s) deleted successfully`);
          }
          if (failedCount > 0) {
            notify.error(
              lastErrorMessage || `Could not delete ${failedCount} record(s) because active trades or dependencies are linked.`
            );
          }
          setSelectedIds(new Set());
        } catch (e: any) {
          notify.error(e.message || 'Failed to delete some records');
        } finally {
          setIsDeleting(false);
        }
      },
    });
  };

  const renderWithDiff = (colKey: string, currentVal: any, isActiveMatch: boolean) => {
    const rawText = String(currentVal ?? '');
    if (!isActiveMatch || findReplaceMatch?.targetColumn !== colKey || !findReplaceMatch?.findText.trim()) {
      return currentVal;
    }
    const isReplaceActive = Boolean(findReplaceMatch.replaceText && findReplaceMatch.replaceText.trim().length > 0);
    if (!isReplaceActive) {
      return (
        <span className="bg-amber-200 text-amber-950 font-bold px-1.5 py-0.5 rounded shadow-2xs">
          {rawText || '—'}
        </span>
      );
    }
    let preview = rawText;
    try {
      const regex = new RegExp(findReplaceMatch.findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      preview = rawText.replace(regex, findReplaceMatch.replaceText);
    } catch {
      preview = findReplaceMatch.replaceText;
    }
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs">
        <span className="line-through text-red-600 bg-red-50 px-1 py-0.5 rounded opacity-75">{rawText || '—'}</span>
        <span className="text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded font-bold shadow-2xs">→ {preview}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-hidden relative">
        <TableToolbar
          tableName={entityLabel === 'Broker' ? 'Brokers' : 'Clients'}
          records={accountsList}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setCurrentPage(1);
          }}
          searchPlaceholder="Filter rows…"
          columns={TABLE_COLUMNS}
          searchColumn={searchColumn}
          onSearchColumnChange={(col) => {
            setSearchColumn(col);
            setCurrentPage(1);
          }}
          selectedColumns={selectedColumns}
          onSelectedColumnsChange={(cols) => {
            setSelectedColumns(cols);
            setCurrentPage(1);
          }}
          advancedConditions={advancedConditions}
          onAdvancedConditionsChange={(conds) => {
            setAdvancedConditions(conds);
            setCurrentPage(1);
          }}
          selectedCount={selectedIds.size}
          onBulkDelete={canDelete ? handleBulkDelete : undefined}
          onClearSelection={() => setSelectedIds(new Set())}
          isDeleting={isDeleting}
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          columnSettings={{
            columns: TABLE_COLUMNS,
            visibleColumns,
            onChange: setVisibleColumns,
            storageKey: `fintrack_cols_accounts_${groupName}`,
          }}
          className="border-0 rounded-t-[12px] border-b border-[#E2E8F0]"
        />

        <div className="overflow-x-auto max-h-[calc(100vh-230px)]">
          <table className="data-table w-full text-[13px]">
            <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1]">
              <tr>
                <th style={{ width: '40px' }} className="text-center">
                  <CustomCheckbox
                    aria-label="Select all visible rows"
                    checked={isAllVisibleSelected}
                    onChange={handleToggleSelectAll}
                  />
                </th>
                {showCol('code') && (
                  <th
                    style={{ width: '130px' }}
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
                )}
                {showCol('name') && (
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
                )}
                {showCol('openingBalance') && (
                  <th
                    style={{ width: '170px' }}
                    className="group text-right cursor-pointer hover:bg-slate-100 select-none text-[11px] uppercase tracking-wider text-[#475569]"
                    onClick={() => handleSort('openingBalance')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Opening balance</span>
                      {sortKey === 'openingBalance' ? (
                        sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-[#2358D5]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#2358D5]" />
                      ) : (
                        <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>
                )}
                {showCol('mobileNumber') && (
                  <th className="text-[11px] uppercase tracking-wider text-[#475569]">Contact</th>
                )}
                {showCol('email') && (
                  <th className="text-[11px] uppercase tracking-wider text-[#475569]">Email</th>
                )}
                {showCol('bankName') && (
                  <th className="text-[11px] uppercase tracking-wider text-[#475569]">Bank</th>
                )}
                {showCol('ifscCode') && (
                  <th className="text-[11px] uppercase tracking-wider text-[#475569]">IFSC</th>
                )}
                <th style={{ width: '64px' }} className="text-right text-[11px] uppercase tracking-wider text-[#475569]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAccounts.length === 0 ? (
                <tr>
                  <td colSpan={renderedColCount} className="p-0">
                    <EmptyState
                      compact
                      icon={<Users className="w-5 h-5" />}
                      title={`No ${entityLabel.toLowerCase()}s found`}
                      description={
                        searchQuery
                          ? 'Try adjusting your filter query or clearing filters.'
                          : `Add your first ${entityLabel.toLowerCase()} to start recording trades.`
                      }
                    />
                  </td>
                </tr>
              ) : (
                paginatedAccounts.map((acc) => {
                  const isSelected = selectedIds.has(acc.id);
                  const bal = formatDrCr(Number(acc.openingBalance) || 0, { currencyCode: 'INR' });
                  const menuItems = [
                    ...(canEdit
                      ? [{ id: 'edit', label: 'Edit', icon: <Edit2 className="w-4 h-4" />, onSelect: () => setEditingAccount(acc) }]
                      : []),
                    ...(canDelete
                      ? [{ id: 'delete', label: 'Delete', icon: <Trash2 className="w-4 h-4" />, variant: 'danger' as const, dividerBefore: canEdit, onSelect: () => handleDeleteSingle(acc.id) }]
                      : []),
                  ];

                  return (
                    <tr
                      key={acc.id}
                      onClick={() => canEdit && setEditingAccount(acc)}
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
                      {showCol('code') && (
                        <td className="code-mono text-[#475569]">
                          {acc.code || acc.id.substring(0, 8)}
                        </td>
                      )}
                      {showCol('name') && (
                        <td className="font-medium text-[#0F172A]">{acc.name}</td>
                      )}
                      {showCol('openingBalance') && (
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
                      )}
                      {showCol('mobileNumber') && (
                        <td className="text-[#475569] tabular-nums">
                          {acc.mobileNumber || acc.whatsappNumber || acc.email || '—'}
                        </td>
                      )}
                      {showCol('email') && (
                        <td className="text-[#475569]">{acc.email || '—'}</td>
                      )}
                      {showCol('bankName') && (
                        <td className="text-[#475569]">{acc.bankName || '—'}</td>
                      )}
                      {showCol('ifscCode') && (
                        <td className="code-mono text-[#475569]">{acc.ifscCode || '—'}</td>
                      )}
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        {menuItems.length > 0 && <ActionMenu items={menuItems} />}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot className="sticky bottom-0 bg-[#F8FAFC] border-t border-[#CBD5E1] text-[12px] text-[#475569]">
              <tr>
                <td className="py-2.5 px-4 font-medium" colSpan={Math.max(1, renderedColCount - 2)}>
                  Total {entityLabel.toLowerCase()}s: <span className="font-semibold text-[#0F172A] tabular-nums">{totalItems}</span>
                  <span className="text-[#64748B] ml-2">
                    (Page {currentPage} of {Math.max(1, Math.ceil(totalItems / pageSize))})
                  </span>
                </td>
                <td className="py-2.5 px-4 text-right tabular-nums whitespace-nowrap" colSpan={2}>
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
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Floating Find & Replace Overlay Widget - disabled outside import flows
      {isFindReplaceOpen && (
        <FindAndReplace
          data={paginatedAccounts}
          columns={TABLE_COLUMNS}
          onReplaceOne={handleReplaceOne}
          onReplaceAll={handleReplaceAll}
          onClose={() => {
            setIsFindReplaceOpen(false);
            setFindReplaceMatch(null);
          }}
          onMatchChange={setFindReplaceMatch}
        />
      )} */}

      {editingAccount && (
        <FormModal
          initialData={editingAccount}
          entityLabel={entityLabel}
          groupName={groupName}
          accounts={accountsList}
          onClose={() => setEditingAccount(null)}
          onSuccess={(saved) => {
            if (saved) {
              updateEntity(saved);
            }
            setEditingAccount(null);
          }}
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
