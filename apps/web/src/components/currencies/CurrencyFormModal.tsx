'use client';

import { useState, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { CustomCheckbox } from '@/components/ui/CustomCheckbox';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { formatCurrencySymbol } from '@/utils/currency';
import { maskCode, validateCode } from '@/utils/validators';

export function CurrencyFormModal({
  initialData,
  onClose,
  onSuccess,
}: {
  initialData?: any;
  onClose: () => void;
  onSuccess?: (created?: any) => void;
}) {
  const router = useRouter();
  const codeInputRef = useRef<HTMLInputElement>(null);

  const makeInitial = () => ({
    code: initialData?.code || '',
    name: initialData?.name || '',
    symbol: initialData?.symbol || '',
    isActive: initialData?.isActive ?? true,
  });

  const [baseline, setBaseline] = useState(makeInitial);
  const [formData, setFormData] = useState(makeInitial);
  const [touched, setTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(baseline),
    [formData, baseline]
  );

  const codeCheck = useMemo(() => validateCode(formData.code), [formData.code]);
  const codeError = touched && !codeCheck.isValid ? codeCheck.error || null : null;

  const isEditing = Boolean(initialData?.id);

  const handleSubmit = async (saveAndAddMore = false) => {
    if (isSubmitting) return;
    setTouched(true);
    if (!codeCheck.isValid) {
      codeInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const url = initialData?.id ? `/currencies/${initialData.id}` : '/currencies';
      const codeUpper = formData.code.trim().toUpperCase();
      let cleanSymbol = formData.symbol.trim();
      if (!cleanSymbol || cleanSymbol === codeUpper || cleanSymbol === 'USD' || cleanSymbol === 'INR') {
        cleanSymbol = formatCurrencySymbol(null, codeUpper);
      }

      const payload = {
        code: codeUpper,
        name:
          formData.name.trim() ||
          (codeUpper === 'INR' ? 'Indian Rupee' : codeUpper === 'USD' ? 'US Dollar' : codeUpper),
        symbol: cleanSymbol,
        isActive: formData.isActive,
      };

      const res = await apiFetch(url, {
        method: initialData?.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Save failed');
      }

      const savedData = await res.json();
      notify.success(
        initialData?.id
          ? 'Currency updated'
          : `Currency '${payload.code}' created`
      );

      if (onSuccess) {
        onSuccess(savedData);
      } else {
        router.refresh();
      }

      if (isEditing || !saveAndAddMore) {
        onClose();
      } else {
        const empty = { code: '', name: '', symbol: '', isActive: true };
        setFormData(empty);
        setBaseline(empty);
        setTouched(false);
        setTimeout(() => codeInputRef.current?.focus(), 40);
      }
    } catch (err: any) {
      notify.error(err.message || 'Failed to save currency');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="sm"
      isDirty={isDirty}
      preventClose={isSubmitting}
      onSubmit={() => handleSubmit(false)}
      onSubmitAndNew={!isEditing ? () => handleSubmit(true) : undefined}
      initialFocusRef={codeInputRef}
      title={isEditing ? 'Edit currency' : 'New currency'}
      description="ISO currency code and display symbol for trade valuation"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          {!isEditing && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleSubmit(true)}
              loading={isSubmitting}
            >
              Save &amp; Add Another
            </Button>
          )}
          <Button
            type="submit"
            form="currencyModalForm"
            variant="primary"
            loading={isSubmitting}
            loadingText="Saving…"
          >
            {isEditing ? 'Update currency' : 'Save currency'}
          </Button>
        </div>
      }
    >
      <form
        id="currencyModalForm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(false);
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Currency code" htmlFor="cur-code" required error={codeError}>
            <Input
              ref={codeInputRef}
              id="cur-code"
              name="code"
              mono
              value={formData.code}
              error={Boolean(codeError)}
              onChange={(e) => {
                const masked = maskCode(e.target.value, 10);
                setFormData((prev) => {
                  const autoSym = formatCurrencySymbol(null, masked);
                  const shouldUpdateSym =
                    !prev.symbol ||
                    prev.symbol === 'USD' ||
                    prev.symbol === 'INR' ||
                    prev.symbol === '$' ||
                    prev.symbol === '₹';
                  return {
                    ...prev,
                    code: masked,
                    symbol: shouldUpdateSym ? autoSym : prev.symbol,
                  };
                });
              }}
              onBlur={() => setTouched(true)}
              placeholder="USD"
            />
          </FormField>

          <FormField label="Symbol" htmlFor="cur-symbol">
            <Input
              id="cur-symbol"
              name="symbol"
              value={formData.symbol}
              onChange={(e) => setFormData((prev) => ({ ...prev, symbol: e.target.value }))}
              placeholder="$, ₹, RM"
            />
          </FormField>
        </div>

        <FormField label="Full name" htmlFor="cur-name">
          <Input
            id="cur-name"
            name="name"
            value={formData.name}
            onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="United States Dollar"
          />
        </FormField>

        <CustomCheckbox
          id="cur-isActive"
          label="Active for trade conversions and settlement ledgers"
          checked={Boolean(formData.isActive)}
          onChange={(checked) => setFormData((prev) => ({ ...prev, isActive: checked }))}
        />
      </form>
    </Modal>
  );
}
