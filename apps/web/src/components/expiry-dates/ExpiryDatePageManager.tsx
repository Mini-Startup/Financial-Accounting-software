'use client';

import { useState, useMemo, useEffect } from 'react';
import { Plus, Calendar, Trash2 } from 'lucide-react';
import { notify } from '@/utils/toastNotify';
import { parseDateDetailed } from '@/utils/dateUtils';
import { formatDisplayDate } from '@/utils/formatters';
import { useOptimisticEntityList } from '@/hooks/useOptimisticEntityList';
import { apiFetch } from '@/utils/apiClient';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/FormField';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { UniversalDatePicker } from '@/components/ui/UniversalDatePicker';
import { useTopBar } from '@/context/TopBarContext';
import { TableToolbar } from '@/components/ui/TableToolbar';
import type { AdvancedCondition } from '@/utils/tableFilter';

export interface ExpiryDateRecord {
  id: string;
  date: string;
  normalizedDate: string;
  isActive: boolean;
  isDeleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

const EXPIRY_COLUMNS = [
  { key: 'date', label: 'Expiry Date' },
  { key: 'dayOfWeek', label: 'Day of Week' },
  { key: 'contractMonth', label: 'Contract Month' },
  { key: 'timeline', label: 'Timeline' },
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getExpiryCalendarDetails(dateStr: string) {
  const parsed = parseDateDetailed(dateStr);
  if (!parsed.isValid || !parsed.year || !parsed.month || !parsed.day) {
    return {
      formattedDate: dateStr,
      dayOfWeek: '—',
      contractMonth: '—',
      timeline: '—',
      timelineType: 'neutral' as const,
    };
  }

  const expDate = new Date(parsed.year, parsed.month - 1, parsed.day);
  const formattedDate = formatDisplayDate(dateStr);
  const dayOfWeek = WEEKDAYS[expDate.getDay()] || '—';
  const contractMonth = `${MONTH_FULL[parsed.month - 1]} ${parsed.year}`;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDay = new Date(parsed.year, parsed.month - 1, parsed.day, 0, 0, 0, 0);
  const diffDays = Math.round((targetDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { formattedDate, dayOfWeek, contractMonth, timeline: 'Matured', timelineType: 'matured' as const };
  }
  if (diffDays === 0) {
    return { formattedDate, dayOfWeek, contractMonth, timeline: 'Expires today', timelineType: 'today' as const };
  }
  if (diffDays === 1) {
    return { formattedDate, dayOfWeek, contractMonth, timeline: 'Expires tomorrow', timelineType: 'upcoming' as const };
  }
  return { formattedDate, dayOfWeek, contractMonth, timeline: `In ${diffDays} days`, timelineType: 'upcoming' as const };
}

export function ExpiryDatePageManager({
  initialExpiries = [],
}: {
  initialExpiries: ExpiryDateRecord[];
}) {
  const { items: expiries, addEntity, removeEntity } =
    useOptimisticEntityList<ExpiryDateRecord>(initialExpiries);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState('ALL');
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isAdding, setIsAdding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ExpiryDateRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const { setTopBar, resetTopBar } = useTopBar();

  useEffect(() => {
    setTopBar({
      title: 'Expiry Dates',
      description: 'Manage derivatives contract expiry dates used in trades and filters.',
      actions: (
        <Button variant="primary" onClick={() => { setNewDate(''); setDateError(null); setIsAdding(true); }}>
          <Plus className="w-4 h-4" />
          <span>Add expiry date</span>
        </Button>
      ),
    });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  const filteredExpiries = useMemo(() => {
    let list = [...expiries];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((e) => {
        const d = getExpiryCalendarDetails(e.normalizedDate || e.date);
        const formatted = d.formattedDate.toLowerCase();
        const day = d.dayOfWeek.toLowerCase();
        const month = d.contractMonth.toLowerCase();
        const time = d.timeline.toLowerCase();
        if (searchColumn === 'date') return formatted.includes(q);
        if (searchColumn === 'dayOfWeek') return day.includes(q);
        if (searchColumn === 'contractMonth') return month.includes(q);
        if (searchColumn === 'timeline') return time.includes(q);
        return formatted.includes(q) || day.includes(q) || month.includes(q) || time.includes(q);
      });
    }
    return list.sort(
      (a, b) =>
        (new Date(a.normalizedDate || a.date).getTime() || 0) -
        (new Date(b.normalizedDate || b.date).getTime() || 0)
    );
  }, [expiries, searchQuery, searchColumn]);

  const paginatedExpiries = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredExpiries.slice(start, start + pageSize);
  }, [filteredExpiries, currentPage, pageSize]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await apiFetch(`/expiry-dates/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Cannot delete expiry date');
      }
      removeEntity(deleteTarget.id);
      notify.success('Expiry date deleted');
      setDeleteTarget(null);
    } catch (err: any) {
      notify.error(err.message || 'Failed to delete expiry date');
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreateExpiry = async () => {
    if (!newDate) {
      setDateError('Select an expiry date.');
      return;
    }
    const formattedNew = formatDisplayDate(newDate);
    const existing = expiries.find(
      (exp) => formatDisplayDate(exp.normalizedDate || exp.date) === formattedNew
    );
    if (existing) {
      setDateError(`Expiry date ${formattedNew} already exists.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch('/expiry-dates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: newDate,
          normalizedDate: new Date(`${newDate}T00:00:00Z`).toISOString(),
          isActive: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to create expiry date');
      }
      const created = await res.json();
      addEntity(created);
      notify.success(`Expiry date ${formattedNew} added`);
      setIsAdding(false);
      setNewDate('');
      setDateError(null);
    } catch (err: any) {
      notify.error(err.message || 'Failed to add expiry date');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-hidden">
      <TableToolbar
        tableName="Expiry Dates"
        records={expiries}
        searchQuery={searchQuery}
        onSearchChange={(q) => { setSearchQuery(q); setCurrentPage(1); }}
        searchPlaceholder="Filter rows…"
        columns={EXPIRY_COLUMNS}
        searchColumn={searchColumn}
        onSearchColumnChange={(col) => { setSearchColumn(col); setCurrentPage(1); }}
        advancedConditions={advancedConditions}
        onAdvancedConditionsChange={(conds) => { setAdvancedConditions(conds); setCurrentPage(1); }}
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={filteredExpiries.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[25, 50, 100, 200, { value: 999999, label: 'All' }]}
      />

      <div className="overflow-x-auto max-h-[calc(100vh-220px)]">
        <table className="data-table w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#CBD5E1] select-none">
            <tr className="whitespace-nowrap">
              <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569]">Expiry date</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569]">Day</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569]">Contract month</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569]">Status</th>
              <th className="text-right px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569] w-16">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] bg-white">
            {paginatedExpiries.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-0">
                  <EmptyState
                    compact
                    icon={<Calendar className="w-5 h-5" />}
                    title="No expiry dates found"
                    description={searchQuery ? 'Try adjusting your filter query.' : 'Add a contract expiry date to populate trade dropdowns.'}
                    action={
                      !searchQuery ? (
                        <Button size="sm" variant="primary" onClick={() => setIsAdding(true)}>
                          <Plus className="w-3.5 h-3.5" /> Add expiry date
                        </Button>
                      ) : undefined
                    }
                  />
                </td>
              </tr>
            ) : (
              paginatedExpiries.map((exp) => {
                const details = getExpiryCalendarDetails(exp.normalizedDate || exp.date);
                return (
                  <tr key={exp.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-4 py-2.5 font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                      {details.formattedDate}
                    </td>
                    <td className="px-4 py-2.5 text-[#475569] whitespace-nowrap">{details.dayOfWeek}</td>
                    <td className="px-4 py-2.5 text-[#475569] whitespace-nowrap">{details.contractMonth}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {details.timelineType === 'matured' ? (
                        <Badge variant="neutral">{details.timeline}</Badge>
                      ) : details.timelineType === 'today' ? (
                        <Badge variant="warning">{details.timeline}</Badge>
                      ) : (
                        <Badge variant="info">{details.timeline}</Badge>
                      )}
                    </td>
                    <td className="text-right px-4 py-2.5 whitespace-nowrap">
                      <ActionMenu
                        items={[
                          {
                            id: 'delete',
                            label: 'Delete',
                            icon: <Trash2 className="w-4 h-4" />,
                            variant: 'danger',
                            onSelect: () => setDeleteTarget(exp),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot className="sticky bottom-0 bg-[#F8FAFC] border-t border-[#E2E8F0]">
            <tr>
              <td colSpan={5} className="px-4 py-2 text-[12px] text-[#475569] tabular-nums">
                Showing {paginatedExpiries.length} of {filteredExpiries.length} expiry date{filteredExpiries.length === 1 ? '' : 's'}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <Modal
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        size="sm"
        isDirty={Boolean(newDate)}
        preventClose={isSubmitting}
        onSubmit={handleCreateExpiry}
        title="Add expiry date"
        description="Contract expiration date for derivatives trading"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setIsAdding(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="button" variant="primary" onClick={handleCreateExpiry} loading={isSubmitting} loadingText="Adding…">
              Add expiry
            </Button>
          </div>
        }
      >
        <FormField
          label="Expiry date"
          required
          helperText="Displayed as DD MMM YYYY (e.g. 24 Nov 2026)"
          error={dateError}
        >
          <UniversalDatePicker
            value={newDate}
            onChange={(d) => { setNewDate(d); setDateError(null); }}
            placeholder="DD-MM-YYYY"
          />
        </FormField>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete expiry date"
        message={
          <span>
            Delete expiry date{' '}
            <strong className="tabular-nums">
              {deleteTarget ? formatDisplayDate(deleteTarget.normalizedDate || deleteTarget.date) : ''}
            </strong>
            ? It will be removed from trade dropdowns; existing trades are unaffected.
          </span>
        }
        confirmLabel={isDeleting ? 'Deleting…' : 'Delete'}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
