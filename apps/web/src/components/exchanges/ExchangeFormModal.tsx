'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { maskCode, validateCode } from '@/utils/validators';

export function ExchangeFormModal({
  initialData,
  onClose,
  onSuccess,
}: {
  initialData?: any;
  onClose: () => void;
  onSuccess?: (saved?: any) => void;
}) {
  const router = useRouter();
  const codeInputRef = useRef<HTMLInputElement>(null);

  const [baseline, setBaseline] = useState({
    code: initialData?.code || '',
    name: initialData?.name || initialData?.code || '',
  });
  const [formData, setFormData] = useState(baseline);
  const [touched, setTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialData) {
      const next = {
        code: initialData.code || '',
        name: initialData.name || initialData.code || '',
      };
      setFormData(next);
      setBaseline(next);
    }
  }, [initialData]);

  const isDirty = useMemo(
    () => formData.code !== baseline.code || formData.name !== baseline.name,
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
      const url = initialData?.id ? `/exchanges/${initialData.id}` : '/exchanges';
      const payload = {
        code: formData.code.trim().toUpperCase(),
        name: formData.name.trim() || formData.code.trim().toUpperCase(),
        isActive: true,
      };

      const res = await apiFetch(url, {
        method: initialData?.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const saved = await res.json();
        notify.success(
          initialData?.id
            ? 'Exchange updated'
            : `Exchange '${payload.code}' created`
        );
        if (onSuccess) {
          onSuccess(saved);
        } else {
          router.refresh();
        }

        if (isEditing || !saveAndAddMore) {
          onClose();
        } else {
          const empty = { code: '', name: '' };
          setFormData(empty);
          setBaseline(empty);
          setTouched(false);
          setTimeout(() => codeInputRef.current?.focus(), 40);
        }
      } else {
        const err = await res.json().catch(() => ({}));
        notify.error(err.message || 'Failed to save exchange');
      }
    } catch (err: any) {
      notify.error(err.message || 'Network error while saving exchange');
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
      title={isEditing ? 'Edit exchange' : 'New exchange'}
      description="Market exchange code and display name (e.g. SGX, NSE, DGCX)"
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
            form="exchangeModalForm"
            variant="primary"
            loading={isSubmitting}
            loadingText="Saving…"
          >
            {isEditing ? 'Update exchange' : 'Save exchange'}
          </Button>
        </div>
      }
    >
      <form
        id="exchangeModalForm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(false);
        }}
        className="space-y-4"
      >
        <FormField label="Exchange code" htmlFor="ex-code" required error={codeError}>
          <Input
            ref={codeInputRef}
            id="ex-code"
            name="code"
            mono
            value={formData.code}
            error={Boolean(codeError)}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, code: maskCode(e.target.value) }))
            }
            onBlur={() => setTouched(true)}
            placeholder="SGX"
          />
        </FormField>

        <FormField label="Full name" htmlFor="ex-name">
          <Input
            id="ex-name"
            name="name"
            value={formData.name}
            onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Singapore Exchange"
          />
        </FormField>
      </form>
    </Modal>
  );
}
