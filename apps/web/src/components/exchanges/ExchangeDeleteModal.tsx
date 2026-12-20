'use client';

import { useState, useEffect } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { Alert } from '@/components/ui/Alert';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';

interface ExchangeDeleteModalProps {
  isOpen: boolean;
  exchange: {
    id: string;
    code: string;
    name?: string | null;
  } | null;
  onClose: () => void;
  onDeleted: (id: string) => void;
}

interface ImpactData {
  exchange: { id: string; code: string; name: string | null };
  activeScriptsCount: number;
  totalTradesCount: number;
  openTradesCount: number;
  canHardDelete: boolean;
  warning?: string;
}

export function ExchangeDeleteModal({
  isOpen,
  exchange,
  onClose,
  onDeleted,
}: ExchangeDeleteModalProps) {
  const [impact, setImpact] = useState<ImpactData | null>(null);
  const [isLoadingImpact, setIsLoadingImpact] = useState(false);
  const [confirmCodeInput, setConfirmCodeInput] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (isOpen && exchange?.id) {
      setConfirmCodeInput('');
      setIsLoadingImpact(true);
      apiFetch(`/exchanges/${exchange.id}/impact`)
        .then((res) => {
          if (!res.ok) throw new Error('Could not load impact analysis');
          return res.json();
        })
        .then((data: ImpactData) => setImpact(data))
        .catch(() => notify.error('Could not load deletion impact analysis.'))
        .finally(() => setIsLoadingImpact(false));
    } else {
      setImpact(null);
      setConfirmCodeInput('');
    }
  }, [isOpen, exchange]);

  if (!isOpen || !exchange) return null;

  const expectedCode = exchange.code.trim().toUpperCase();
  const isCodeConfirmed = confirmCodeInput.trim().toUpperCase() === expectedCode;

  const handleDelete = async () => {
    if (!isCodeConfirmed || isDeleting) return;
    setIsDeleting(true);

    try {
      const res = await apiFetch(`/exchanges/${exchange.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Failed to delete exchange');
      }

      notify.success(`Exchange "${exchange.code}" deleted`);
      onDeleted(exchange.id);
      onClose();
    } catch (err: any) {
      notify.error(err.message || 'Error deleting exchange');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      preventClose={isDeleting}
      onSubmit={isCodeConfirmed && !isLoadingImpact ? handleDelete : undefined}
      title="Delete exchange"
      description={
        <span>
          Review dependencies for <span className="code-mono text-[#0F172A]">{exchange.code}</span>
          {exchange.name ? ` (${exchange.name})` : ''} before soft-deleting.
        </span>
      }
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleDelete}
            loading={isDeleting}
            loadingText="Deleting…"
            disabled={!isCodeConfirmed || isLoadingImpact}
            disabledReason={!isCodeConfirmed ? `Type ${expectedCode} to confirm` : undefined}
          >
            <Trash2 className="w-4 h-4" />
            Delete exchange
          </Button>
        </div>
      }
    >
      {isLoadingImpact ? (
        <div className="py-8 flex flex-col items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 text-[#2358D5] animate-spin" />
          <p className="text-xs text-[#64748B]">Analyzing linked scripts and trades…</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 text-center">
            <div>
              <div className="text-base font-semibold text-[#0F172A] tabular-nums">
                {impact?.activeScriptsCount ?? 0}
              </div>
              <div className="text-[11px] text-[#64748B]">Active scripts</div>
            </div>
            <div>
              <div className="text-base font-semibold text-[#0F172A] tabular-nums">
                {impact?.totalTradesCount ?? 0}
              </div>
              <div className="text-[11px] text-[#64748B]">Total trades</div>
            </div>
            <div>
              <div className="text-base font-semibold text-[#0F172A] tabular-nums">
                {impact?.openTradesCount ?? 0}
              </div>
              <div className="text-[11px] text-[#64748B]">Open trades</div>
            </div>
          </div>

          <Alert variant="danger" title="Future imports will fail">
            Historical records stay intact, but future trade files containing exchange code{' '}
            <strong className="code-mono">{exchange.code}</strong> will be flagged as invalid.
          </Alert>

          <FormField
            label={
              <span>
                Type <span className="code-mono font-semibold text-[#B42318]">{exchange.code}</span> to confirm
              </span>
            }
            htmlFor="ex-delete-confirm"
          >
            <Input
              id="ex-delete-confirm"
              mono
              value={confirmCodeInput}
              onChange={(e) => setConfirmCodeInput(e.target.value.toUpperCase())}
              placeholder={exchange.code}
            />
          </FormField>
        </div>
      )}
    </Modal>
  );
}
