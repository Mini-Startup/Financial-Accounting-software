'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { Drawer } from '@/components/ui/Drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { BalanceInput, type BalanceSide } from '@/components/ui/BalanceInput';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { Alert } from '@/components/ui/Alert';
import { CustomCheckbox } from '@/components/ui/CustomCheckbox';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import {
  validateAccountForm,
  maskCode,
  maskPhone,
  maskIFSC,
  maskBankAccount,
} from '@/utils/validators';

interface AccountMasterFormState {
  code: string;
  name: string;
  groupId: number | string;
  address: string;
  mobileNumber: string;
  officeNumber: string;
  whatsappNumber: string;
  isWhatsappSameAsMobile: boolean;
  email: string;
  contactPersonName: string;
  contactPersonMobile: string;
  contactPersonEmail: string;
  bankName: string;
  bankBranch: string;
  ifscCode: string;
  bankAccountNumber: string;
  openingBalanceAmount: string;
  openingBalanceSide: BalanceSide;
}

const FIELD_LABELS: Record<string, string> = {
  code: 'Account code',
  groupId: 'Account group',
  name: 'Account name',
  mobileNumber: 'Mobile number',
  whatsappNumber: 'WhatsApp number',
  officeNumber: 'Office landline',
  email: 'Email address',
  contactPersonMobile: 'Direct mobile',
  contactPersonEmail: 'Contact person email',
  bankName: 'Bank name',
  bankAccountNumber: 'Account number',
  ifscCode: 'IFSC code',
};

function buildInitialState(initialData: any, allowedGroups: any[]): AccountMasterFormState {
  const rawBal = Number(initialData?.openingBalance) || 0;
  const mobile = initialData?.mobileNumber || '';
  const whatsapp = initialData?.whatsappNumber || '';
  const isSame = Boolean(mobile && whatsapp && mobile === whatsapp);

  return {
    code: initialData?.code || '',
    name: initialData?.name || '',
    groupId: initialData?.groupId || allowedGroups[0]?.id || '',
    address: initialData?.address || '',
    mobileNumber: mobile,
    officeNumber: initialData?.officeNumber || '',
    whatsappNumber: whatsapp,
    isWhatsappSameAsMobile: isSame,
    email: initialData?.email || '',
    contactPersonName: initialData?.contactPersonName || '',
    contactPersonMobile: initialData?.contactPersonMobile || '',
    contactPersonEmail: initialData?.contactPersonEmail || '',
    bankName: initialData?.bankName || '',
    bankBranch: initialData?.bankBranch || '',
    ifscCode: initialData?.ifscCode || '',
    bankAccountNumber: initialData?.bankAccountNumber || '',
    openingBalanceAmount: rawBal === 0 ? '' : String(Math.abs(rawBal)),
    openingBalanceSide: rawBal < 0 ? 'DR' : 'CR',
  };
}

export function AccountMasterFormModal({
  initialData,
  groups,
  accounts: initialAccounts = [],
  onClose,
  onSave,
}: {
  initialData?: any;
  groups: any[];
  accounts?: any[];
  onClose: () => void;
  onSave: () => void;
}) {
  const codeInputRef = useRef<HTMLInputElement>(null);

  const allowedGroups = useMemo(
    () => groups.filter((g) => g.name !== 'Sundry Debtors' && g.name !== 'Sundry Creditors'),
    [groups]
  );

  const [baseline, setBaseline] = useState<AccountMasterFormState>(() =>
    buildInitialState(initialData, allowedGroups)
  );
  const [formData, setFormData] = useState<AccountMasterFormState>(() =>
    buildInitialState(initialData, allowedGroups)
  );
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [existingAccounts, setExistingAccounts] = useState<any[]>(initialAccounts);

  const isDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(baseline),
    [formData, baseline]
  );

  useEffect(() => {
    const t = setTimeout(() => codeInputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!initialAccounts || initialAccounts.length === 0) {
      apiFetch('/account-masters')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data)) setExistingAccounts(data);
        })
        .catch(() => {});
    }
  }, [initialAccounts]);

  const selectedGroupName = useMemo(() => {
    const group = groups.find((g) => g.id === Number(formData.groupId));
    return group ? group.name : '';
  }, [formData.groupId, groups]);

  const isBankGroup = selectedGroupName === 'Bank Accounts';

  const duplicateCodeAccount = useMemo(() => {
    const code = formData.code.trim().toUpperCase();
    if (!code) return null;
    return (
      existingAccounts.find((a) => {
        if (initialData?.id && a.id === initialData.id) return false;
        return (a.code || '').trim().toUpperCase() === code;
      }) || null
    );
  }, [formData.code, existingAccounts, initialData?.id]);

  const duplicateNameAccount = useMemo(() => {
    const name = formData.name.trim().toUpperCase();
    const gId = Number(formData.groupId);
    if (!name || !gId) return null;
    return (
      existingAccounts.find((a) => {
        if (initialData?.id && a.id === initialData.id) return false;
        if (a.groupId !== gId) return false;
        return (a.name || '').trim().toUpperCase() === name;
      }) || null
    );
  }, [formData.name, formData.groupId, existingAccounts, initialData?.id]);

  const isDuplicate = Boolean(duplicateCodeAccount || duplicateNameAccount);

  const validationErrors = useMemo(
    () =>
      validateAccountForm({
        ...formData,
        groupName: selectedGroupName,
        requireBankDetails: isBankGroup,
      }),
    [formData, selectedGroupName, isBankGroup]
  );

  const getFieldError = (field: string): string | null => {
    const err = validationErrors[field];
    if (!err) return null;
    if (hasSubmitted || touched[field]) return err;
    return null;
  };

  const summaryErrors = useMemo(() => {
    if (!hasSubmitted) return [];
    return Object.entries(validationErrors).map(([field, message]) => ({
      field,
      label: FIELD_LABELS[field] || field,
      message,
    }));
  }, [hasSubmitted, validationErrors]);

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const updateField = <K extends keyof AccountMasterFormState>(
    key: K,
    value: AccountMasterFormState[K]
  ) => {
    setFormData((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'mobileNumber' && prev.isWhatsappSameAsMobile) {
        next.whatsappNumber = value as string;
      }
      return next;
    });
  };

  const handleSubmit = async (saveAndAddMore = false) => {
    if (isSubmitting) return;
    setHasSubmitted(true);

    const activeErrors = validateAccountForm({
      ...formData,
      groupName: selectedGroupName,
      requireBankDetails: isBankGroup,
    });
    const errorEntries = Object.entries(activeErrors);
    if (errorEntries.length > 0) {
      const firstKey = errorEntries[0][0];
      setTimeout(() => {
        const el =
          document.getElementById(`am-${firstKey}`) ||
          document.querySelector<HTMLElement>(`[name="${firstKey}"]`);
        if (el) {
          el.focus();
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 40);
      return;
    }

    if (isDuplicate) {
      notify.error('An account master with this code or name already exists.');
      return;
    }

    setIsSubmitting(true);
    try {
      const url = initialData?.id
        ? `/account-masters/${initialData.id}`
        : '/account-masters';

      const amt = Math.abs(parseFloat(formData.openingBalanceAmount) || 0);
      const signedOpeningBalance =
        amt === 0 ? 0 : formData.openingBalanceSide === 'DR' ? -amt : amt;

      const payload: Record<string, any> = {
        code: formData.code.trim(),
        name: formData.name.trim(),
        groupId: Number(formData.groupId),
        address: formData.address.trim() || null,
        mobileNumber: formData.mobileNumber.trim() || null,
        officeNumber: formData.officeNumber.trim() || null,
        whatsappNumber:
          (formData.isWhatsappSameAsMobile
            ? formData.mobileNumber
            : formData.whatsappNumber
          ).trim() || null,
        email: formData.email.trim() || null,
        contactPersonName: formData.contactPersonName.trim() || null,
        contactPersonMobile: formData.contactPersonMobile.trim() || null,
        contactPersonEmail: isBankGroup ? null : formData.contactPersonEmail.trim() || null,
        bankName: isBankGroup ? formData.bankName.trim() || null : null,
        bankBranch: isBankGroup ? formData.bankBranch.trim() || null : null,
        ifscCode: isBankGroup ? formData.ifscCode.trim() || null : null,
        bankAccountNumber: isBankGroup ? formData.bankAccountNumber.trim() || null : null,
        openingBalance: signedOpeningBalance,
      };

      const res = await apiFetch(url, {
        method: initialData?.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const saved = await res.json().catch(() => null);
        notify.success(initialData?.id ? 'Account master updated' : 'Account master created');
        onSave();

        if (initialData?.id || !saveAndAddMore) {
          onClose();
        } else {
          if (saved) setExistingAccounts((prev) => [...prev, saved]);
          const reset = buildInitialState(undefined, allowedGroups);
          reset.groupId = formData.groupId;
          setFormData(reset);
          setBaseline(reset);
          setTouched({});
          setHasSubmitted(false);
          setTimeout(() => codeInputRef.current?.focus(), 40);
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        notify.error(errData.message || 'Failed to save account master');
      }
    } catch {
      notify.error('Failed to save account master');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Drawer
      isOpen
      onClose={onClose}
      size="lg"
      dimBackdrop
      isDirty={isDirty}
      preventClose={isSubmitting}
      onSubmit={() => handleSubmit(false)}
      onSubmitAndNew={!initialData?.id ? () => handleSubmit(true) : undefined}
      title={initialData ? 'Edit account master' : 'New account master'}
      subtitle="General ledger account, opening balance, contact details, and bank credentials"
      footer={
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-[11.5px] text-[#64748B] hidden sm:inline">
            Ctrl+Enter to save
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            {!initialData?.id && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleSubmit(true)}
                loading={isSubmitting}
                disabled={isDuplicate}
                disabledReason={isDuplicate ? 'Duplicate code or name already exists' : undefined}
              >
                Save &amp; Add Another
              </Button>
            )}
            <Button
              type="submit"
              form="accountMasterDrawerForm"
              variant="primary"
              loading={isSubmitting}
              loadingText="Saving…"
              disabled={isDuplicate}
              disabledReason={isDuplicate ? 'Duplicate code or name already exists' : undefined}
            >
              {initialData?.id ? 'Update account' : 'Save account'}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="accountMasterDrawerForm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(false);
        }}
        className="space-y-6"
      >
        {isDuplicate && (
          <Alert variant="warning" title="Account master already exists">
            {duplicateCodeAccount
              ? `Code "${formData.code.trim()}" is already assigned to ${duplicateCodeAccount.name}.`
              : `Name "${formData.name.trim()}" already exists in this group.`}
          </Alert>
        )}

        <ErrorSummary errors={summaryErrors} />

        {/* Section 1: General Ledger Profile */}
        <section className="space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">General ledger profile</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Account code" htmlFor="am-code" required error={getFieldError('code')}>
              <Input
                ref={codeInputRef}
                id="am-code"
                name="code"
                mono
                value={formData.code}
                error={Boolean(getFieldError('code'))}
                onChange={(e) => updateField('code', maskCode(e.target.value))}
                onBlur={() => handleBlur('code')}
                placeholder="ACC-001"
              />
            </FormField>

            <FormField
              label="Account group"
              htmlFor="am-groupId"
              required
              error={getFieldError('groupId')}
            >
              <UniversalDropdown
                value={String(formData.groupId)}
                options={allowedGroups.map((g) => ({
                  value: String(g.id),
                  label: g.name,
                }))}
                onChange={(val) => {
                  updateField('groupId', Number(val));
                  handleBlur('groupId');
                }}
                placeholder="Select group"
              />
            </FormField>
          </div>

          <FormField label="Account name" htmlFor="am-name" required error={getFieldError('name')}>
            <Input
              id="am-name"
              name="name"
              value={formData.name}
              error={Boolean(getFieldError('name'))}
              onChange={(e) => updateField('name', e.target.value)}
              onBlur={() => handleBlur('name')}
              placeholder="HDFC Bank Ltd or Office Expenses"
            />
          </FormField>

          <div className="max-w-xs">
            <FormField
              label="Opening balance"
              htmlFor="am-openingBalance"
              helperText="Choose Dr (debit) or Cr (credit)"
            >
              <BalanceInput
                id="am-openingBalance"
                amount={formData.openingBalanceAmount}
                side={formData.openingBalanceSide}
                onAmountChange={(val) => updateField('openingBalanceAmount', val)}
                onSideChange={(side) => updateField('openingBalanceSide', side)}
              />
            </FormField>
          </div>
        </section>

        {/* Section 2: Contact Details */}
        <section className="space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">Contact details</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Mobile number"
              htmlFor="am-mobileNumber"
              error={getFieldError('mobileNumber')}
            >
              <Input
                id="am-mobileNumber"
                name="mobileNumber"
                tabular
                value={formData.mobileNumber}
                error={Boolean(getFieldError('mobileNumber'))}
                onChange={(e) => updateField('mobileNumber', maskPhone(e.target.value))}
                onBlur={() => handleBlur('mobileNumber')}
                placeholder="+91 98765 43210"
              />
            </FormField>

            <FormField
              label="WhatsApp number"
              htmlFor="am-whatsappNumber"
              error={getFieldError('whatsappNumber')}
              action={
                <CustomCheckbox
                  id="am-sameAsMobile"
                  label="Same as mobile"
                  checked={formData.isWhatsappSameAsMobile}
                  onChange={(checked) =>
                    setFormData((prev) => ({
                      ...prev,
                      isWhatsappSameAsMobile: checked,
                      whatsappNumber: checked ? prev.mobileNumber : prev.whatsappNumber,
                    }))
                  }
                />
              }
            >
              <Input
                id="am-whatsappNumber"
                name="whatsappNumber"
                tabular
                disabled={formData.isWhatsappSameAsMobile}
                value={
                  formData.isWhatsappSameAsMobile
                    ? formData.mobileNumber
                    : formData.whatsappNumber
                }
                error={Boolean(getFieldError('whatsappNumber'))}
                onChange={(e) => updateField('whatsappNumber', maskPhone(e.target.value))}
                onBlur={() => handleBlur('whatsappNumber')}
                placeholder="+91 98765 43210"
              />
            </FormField>

            <FormField label="Email address" htmlFor="am-email" error={getFieldError('email')}>
              <Input
                id="am-email"
                name="email"
                type="email"
                value={formData.email}
                error={Boolean(getFieldError('email'))}
                onChange={(e) => updateField('email', e.target.value)}
                onBlur={() => handleBlur('email')}
                placeholder="account@company.com"
              />
            </FormField>

            <FormField
              label="Office landline"
              htmlFor="am-officeNumber"
              error={getFieldError('officeNumber')}
            >
              <Input
                id="am-officeNumber"
                name="officeNumber"
                tabular
                value={formData.officeNumber}
                error={Boolean(getFieldError('officeNumber'))}
                onChange={(e) => updateField('officeNumber', maskPhone(e.target.value))}
                onBlur={() => handleBlur('officeNumber')}
                placeholder="022-12345678"
              />
            </FormField>
          </div>

          <FormField
            label="Postal address"
            htmlFor="am-address"
            helperText="Street, building, floor, or landmark"
          >
            <textarea
              id="am-address"
              name="address"
              rows={2}
              value={formData.address}
              onChange={(e) => updateField('address', e.target.value)}
              className="w-full rounded-[8px] border border-[#CBD5E1] bg-white px-3 py-2 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] hover:border-[#94A3B8] focus:border-[#2358D5] focus:ring-2 focus:ring-[#2358D5]/25 outline-none transition-colors resize-none"
            />
          </FormField>
        </section>

        {/* Section 3: Contact Person / Bank Credentials */}
        <section className="space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">
              {isBankGroup ? 'Representative & bank details' : 'Contact person'}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Contact person" htmlFor="am-contactPersonName">
              <Input
                id="am-contactPersonName"
                name="contactPersonName"
                value={formData.contactPersonName}
                onChange={(e) => updateField('contactPersonName', e.target.value)}
                placeholder="Representative name"
              />
            </FormField>

            <FormField
              label="Direct mobile"
              htmlFor="am-contactPersonMobile"
              error={getFieldError('contactPersonMobile')}
            >
              <Input
                id="am-contactPersonMobile"
                name="contactPersonMobile"
                tabular
                value={formData.contactPersonMobile}
                error={Boolean(getFieldError('contactPersonMobile'))}
                onChange={(e) => updateField('contactPersonMobile', maskPhone(e.target.value))}
                onBlur={() => handleBlur('contactPersonMobile')}
                placeholder="+91 98765 00000"
              />
            </FormField>

            {!isBankGroup && (
              <FormField
                label="Contact person email"
                htmlFor="am-contactPersonEmail"
                error={getFieldError('contactPersonEmail')}
                className="sm:col-span-2"
              >
                <Input
                  id="am-contactPersonEmail"
                  name="contactPersonEmail"
                  type="email"
                  value={formData.contactPersonEmail}
                  error={Boolean(getFieldError('contactPersonEmail'))}
                  onChange={(e) => updateField('contactPersonEmail', e.target.value)}
                  onBlur={() => handleBlur('contactPersonEmail')}
                  placeholder="person@example.com"
                />
              </FormField>
            )}
          </div>

          {isBankGroup && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <FormField
                label="Bank name"
                htmlFor="am-bankName"
                required
                error={getFieldError('bankName')}
              >
                <Input
                  id="am-bankName"
                  name="bankName"
                  value={formData.bankName}
                  error={Boolean(getFieldError('bankName'))}
                  onChange={(e) => updateField('bankName', e.target.value)}
                  onBlur={() => handleBlur('bankName')}
                  placeholder="State Bank of India"
                />
              </FormField>

              <FormField label="Branch name" htmlFor="am-bankBranch">
                <Input
                  id="am-bankBranch"
                  name="bankBranch"
                  value={formData.bankBranch}
                  onChange={(e) => updateField('bankBranch', e.target.value)}
                  placeholder="Fort, Mumbai"
                />
              </FormField>

              <FormField
                label="Account number"
                htmlFor="am-bankAccountNumber"
                required
                error={getFieldError('bankAccountNumber')}
              >
                <Input
                  id="am-bankAccountNumber"
                  name="bankAccountNumber"
                  mono
                  value={formData.bankAccountNumber}
                  error={Boolean(getFieldError('bankAccountNumber'))}
                  onChange={(e) => updateField('bankAccountNumber', maskBankAccount(e.target.value))}
                  onBlur={() => handleBlur('bankAccountNumber')}
                  placeholder="50100234567890"
                />
              </FormField>

              <FormField
                label="IFSC code"
                htmlFor="am-ifscCode"
                required
                helperText="11 characters, 5th character is 0"
                error={getFieldError('ifscCode')}
              >
                <Input
                  id="am-ifscCode"
                  name="ifscCode"
                  mono
                  value={formData.ifscCode}
                  error={Boolean(getFieldError('ifscCode'))}
                  onChange={(e) => updateField('ifscCode', maskIFSC(e.target.value))}
                  onBlur={() => handleBlur('ifscCode')}
                  placeholder="SBIN0001234"
                />
              </FormField>
            </div>
          )}
        </section>
      </form>
    </Drawer>
  );
}
