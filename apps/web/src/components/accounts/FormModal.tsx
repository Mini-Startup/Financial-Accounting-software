'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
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
  maskMICR,
  maskBankAccount,
  maskUPI,
} from '@/utils/validators';

interface AccountFormState {
  code: string;
  name: string;
  address: string;
  mobileNumber: string;
  officeNumber: string;
  whatsappNumber: string;
  isWhatsappSameAsMobile: boolean;
  email: string;
  contactPersonName: string;
  contactPersonMobile: string;
  bankName: string;
  bankBranch: string;
  ifscCode: string;
  micrCode: string;
  bankAccountNumber: string;
  upiId: string;
  referenceName: string;
  referenceMobile: string;
  isDirectClient: boolean;
  dealerCode: string;
  openingBalanceAmount: string;
  openingBalanceSide: BalanceSide;
}

const FIELD_LABELS: Record<string, string> = {
  code: 'Account code',
  name: 'Account name',
  mobileNumber: 'Mobile number',
  officeNumber: 'Office landline',
  whatsappNumber: 'WhatsApp number',
  email: 'Email address',
  bankAccountNumber: 'Account number',
  ifscCode: 'IFSC code',
  micrCode: 'MICR code',
  upiId: 'UPI ID',
  contactPersonMobile: 'Contact person mobile',
  referenceMobile: 'Referral phone',
};

function buildInitialState(initialData?: any): AccountFormState {
  const rawBal = Number(initialData?.openingBalance) || 0;
  const mobile = initialData?.mobileNumber || initialData?.fldMobile || '';
  const whatsapp = initialData?.whatsappNumber || '';
  const isSame = Boolean(mobile && whatsapp && mobile === whatsapp);

  return {
    code: initialData?.code || initialData?.fldClient || '',
    name: initialData?.name || initialData?.fldName || '',
    address: initialData?.address || initialData?.fldAddress || '',
    mobileNumber: mobile,
    officeNumber: initialData?.officeNumber || initialData?.fldPhoneO1 || '',
    whatsappNumber: whatsapp,
    isWhatsappSameAsMobile: isSame,
    email: initialData?.email || initialData?.fldEmail || '',
    contactPersonName: initialData?.contactPersonName || '',
    contactPersonMobile: initialData?.contactPersonMobile || '',
    bankName: initialData?.bankName || '',
    bankBranch: initialData?.bankBranch || '',
    ifscCode: initialData?.ifscCode || '',
    micrCode: initialData?.micrCode || '',
    bankAccountNumber: initialData?.bankAccountNumber || '',
    upiId: initialData?.upiId || '',
    referenceName: initialData?.referenceName || '',
    referenceMobile: initialData?.referenceMobile || '',
    isDirectClient: initialData?.isDirectClient ?? true,
    dealerCode: initialData?.dealerCode || '',
    openingBalanceAmount: rawBal === 0 ? '' : String(Math.abs(rawBal)),
    openingBalanceSide: rawBal < 0 ? 'DR' : 'CR',
  };
}

export function FormModal({
  initialData,
  entityLabel,
  groupName,
  accounts: initialAccounts = [],
  onClose,
  onSuccess,
}: {
  initialData?: any;
  entityLabel: string;
  groupName: string;
  accounts?: any[];
  onClose: () => void;
  onSuccess?: (saved?: any) => void;
}) {
  const router = useRouter();
  const codeInputRef = useRef<HTMLInputElement>(null);

  const [baseline, setBaseline] = useState<AccountFormState>(() => buildInitialState(initialData));
  const [formData, setFormData] = useState<AccountFormState>(() => buildInitialState(initialData));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [directClients, setDirectClients] = useState<any[]>([]);
  const [isLoadingDirectClients, setIsLoadingDirectClients] = useState(false);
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

  useEffect(() => {
    if (groupName === 'Sundry Debtors') {
      setIsLoadingDirectClients(true);
      apiFetch('/account-masters?groupName=Sundry Debtors&directOnly=true')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data)) {
            setDirectClients(data.filter((c: any) => c.id !== initialData?.id));
          }
        })
        .catch(() => {})
        .finally(() => setIsLoadingDirectClients(false));
    }
  }, [groupName, initialData?.id]);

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
    if (!name) return null;
    return (
      existingAccounts.find((a) => {
        if (initialData?.id && a.id === initialData.id) return false;
        const aGroup = a.group?.name || a.groupName || '';
        if (groupName && aGroup && aGroup.toLowerCase() !== groupName.toLowerCase()) return false;
        return (a.name || '').trim().toUpperCase() === name;
      }) || null
    );
  }, [formData.name, groupName, existingAccounts, initialData?.id]);

  const isDuplicate = Boolean(duplicateCodeAccount || duplicateNameAccount);

  const validationErrors = useMemo(
    () =>
      validateAccountForm({
        ...formData,
        groupName: groupName || 'Sundry Debtors',
      }),
    [formData, groupName]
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

  const updateField = <K extends keyof AccountFormState>(key: K, value: AccountFormState[K]) => {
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
      groupName: groupName || 'Sundry Debtors',
    });
    const errorEntries = Object.entries(activeErrors);

    if (errorEntries.length > 0) {
      const firstKey = errorEntries[0][0];
      setTimeout(() => {
        const el =
          document.getElementById(`acc-${firstKey}`) ||
          document.querySelector<HTMLElement>(`[name="${firstKey}"]`);
        if (el) {
          el.focus();
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 40);
      return;
    }

    if (isDuplicate) {
      notify.error(`An account with this code or name already exists.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const url = initialData?.id
        ? `/account-masters/${initialData.id}`
        : '/account-masters';

      const amt = Math.abs(parseFloat(formData.openingBalanceAmount) || 0);
      const signedOpeningBalance = amt === 0 ? 0 : formData.openingBalanceSide === 'DR' ? -amt : amt;

      const payload = {
        code: formData.code.trim(),
        name: formData.name.trim(),
        address: formData.address.trim() || null,
        mobileNumber: formData.mobileNumber.trim() || null,
        officeNumber: formData.officeNumber.trim() || null,
        whatsappNumber:
          (formData.isWhatsappSameAsMobile ? formData.mobileNumber : formData.whatsappNumber).trim() ||
          null,
        email: formData.email.trim() || null,
        contactPersonName: formData.contactPersonName.trim() || null,
        contactPersonMobile: formData.contactPersonMobile.trim() || null,
        bankName: formData.bankName.trim() || null,
        bankBranch: formData.bankBranch.trim() || null,
        ifscCode: formData.ifscCode.trim() || null,
        micrCode: formData.micrCode.trim() || null,
        bankAccountNumber: formData.bankAccountNumber.trim() || null,
        upiId: formData.upiId.trim() || null,
        referenceName: formData.referenceName.trim() || null,
        referenceMobile: formData.referenceMobile.trim() || null,
        isDirectClient: Boolean(formData.isDirectClient),
        dealerCode: formData.isDirectClient
          ? formData.code.trim()
          : formData.dealerCode.trim() || null,
        openingBalance: signedOpeningBalance,
        groupName,
      };

      const res = await apiFetch(url, {
        method: initialData?.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const saved = await res.json();
        if (onSuccess) {
          onSuccess(saved);
        } else {
          router.refresh();
        }

        if (initialData?.id || !saveAndAddMore) {
          notify.success(
            initialData?.id
              ? `${entityLabel} updated`
              : `${entityLabel} created`
          );
          onClose();
        } else {
          notify.success(`${entityLabel} created — ready for next entry`);
          const resetState = buildInitialState(undefined);
          setExistingAccounts((prev) => [...prev, saved]);
          setFormData(resetState);
          setBaseline(resetState);
          setTouched({});
          setHasSubmitted(false);
          setTimeout(() => codeInputRef.current?.focus(), 40);
        }
      } else {
        const err = await res.json().catch(() => ({}));
        notify.error(err.message || `Failed to save ${entityLabel.toLowerCase()}`);
      }
    } catch (err: any) {
      notify.error(err.message || 'Error occurred while saving account');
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
      title={initialData ? `Edit ${entityLabel}` : `New ${entityLabel}`}
      subtitle="Profile, contact details, banking information, and references"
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
              form="accountDrawerForm"
              variant="primary"
              loading={isSubmitting}
              loadingText="Saving…"
              disabled={isDuplicate}
              disabledReason={isDuplicate ? 'Duplicate code or name already exists' : undefined}
            >
              {initialData?.id ? `Update ${entityLabel}` : `Save ${entityLabel}`}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="accountDrawerForm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(false);
        }}
        className="space-y-6"
      >
        {isDuplicate && (
          <Alert variant="warning" title="Duplicate account record">
            {duplicateCodeAccount
              ? `Code "${formData.code.trim()}" is already assigned to ${duplicateCodeAccount.name}.`
              : `Name "${formData.name.trim()}" already exists in this group.`}
          </Alert>
        )}

        <ErrorSummary errors={summaryErrors} />

        {/* Section 1: Basic Profile */}
        <section className="space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">Account profile</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Account code" htmlFor="acc-code" required error={getFieldError('code')}>
              <Input
                ref={codeInputRef}
                id="acc-code"
                name="code"
                mono
                value={formData.code}
                error={Boolean(getFieldError('code'))}
                onChange={(e) => updateField('code', maskCode(e.target.value))}
                onBlur={() => handleBlur('code')}
                placeholder="CL001"
              />
            </FormField>

            <FormField
              label="Opening balance"
              htmlFor="acc-openingBalance"
              helperText="Choose Dr (debit) or Cr (credit)"
            >
              <BalanceInput
                id="acc-openingBalance"
                amount={formData.openingBalanceAmount}
                side={formData.openingBalanceSide}
                onAmountChange={(val) => updateField('openingBalanceAmount', val)}
                onSideChange={(side) => updateField('openingBalanceSide', side)}
              />
            </FormField>
          </div>

          <FormField label="Account name" htmlFor="acc-name" required error={getFieldError('name')}>
            <Input
              id="acc-name"
              name="name"
              value={formData.name}
              error={Boolean(getFieldError('name'))}
              onChange={(e) => updateField('name', e.target.value)}
              onBlur={() => handleBlur('name')}
              placeholder="Acme Securities Ltd"
            />
          </FormField>

          {groupName === 'Sundry Debtors' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <CustomCheckbox
                id="acc-isDirectClient"
                label="Direct client"
                checked={formData.isDirectClient}
                onChange={(checked) => updateField('isDirectClient', checked)}
              />
              {!formData.isDirectClient && (
                <div className="flex-1 min-w-0">
                  <UniversalDropdown
                    value={formData.dealerCode}
                    loading={isLoadingDirectClients}
                    options={directClients.map((c) => ({
                      value: c.code,
                      label: `${c.code} - ${c.name}`,
                    }))}
                    onChange={(val) => updateField('dealerCode', val)}
                    placeholder="Select master client / dealer"
                  />
                </div>
              )}
            </div>
          )}
        </section>

        {/* Section 2: Contact Details */}
        <section className="space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">Contact details</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Mobile number"
              htmlFor="acc-mobileNumber"
              error={getFieldError('mobileNumber')}
            >
              <Input
                id="acc-mobileNumber"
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
              htmlFor="acc-whatsappNumber"
              error={getFieldError('whatsappNumber')}
              action={
                <CustomCheckbox
                  id="acc-sameAsMobile"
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
                id="acc-whatsappNumber"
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

            <FormField
              label="Email address"
              htmlFor="acc-email"
              error={getFieldError('email')}
            >
              <Input
                id="acc-email"
                name="email"
                type="email"
                value={formData.email}
                error={Boolean(getFieldError('email'))}
                onChange={(e) => updateField('email', e.target.value)}
                onBlur={() => handleBlur('email')}
                placeholder="accounts@company.com"
              />
            </FormField>

            <FormField
              label="Office landline"
              htmlFor="acc-officeNumber"
              error={getFieldError('officeNumber')}
            >
              <Input
                id="acc-officeNumber"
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
            htmlFor="acc-address"
            helperText="Street, building, city, and postal code"
          >
            <textarea
              id="acc-address"
              name="address"
              rows={2}
              value={formData.address}
              onChange={(e) => updateField('address', e.target.value)}
              className="w-full rounded-[8px] border border-[#CBD5E1] bg-white px-3 py-2 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] hover:border-[#94A3B8] focus:border-[#2358D5] focus:ring-2 focus:ring-[#2358D5]/25 outline-none transition-colors resize-none"
            />
          </FormField>
        </section>

        {/* Section 3: Banking Details */}
        <section className="space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">Banking details</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Bank name" htmlFor="acc-bankName">
              <Input
                id="acc-bankName"
                name="bankName"
                value={formData.bankName}
                onChange={(e) => updateField('bankName', e.target.value)}
                placeholder="HDFC Bank"
              />
            </FormField>

            <FormField
              label="Account number"
              htmlFor="acc-bankAccountNumber"
              error={getFieldError('bankAccountNumber')}
            >
              <Input
                id="acc-bankAccountNumber"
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
              htmlFor="acc-ifscCode"
              helperText="11 characters, 5th character is 0"
              error={getFieldError('ifscCode')}
            >
              <Input
                id="acc-ifscCode"
                name="ifscCode"
                mono
                value={formData.ifscCode}
                error={Boolean(getFieldError('ifscCode'))}
                onChange={(e) => updateField('ifscCode', maskIFSC(e.target.value))}
                onBlur={() => handleBlur('ifscCode')}
                placeholder="HDFC0001234"
              />
            </FormField>

            <FormField label="Branch name" htmlFor="acc-bankBranch">
              <Input
                id="acc-bankBranch"
                name="bankBranch"
                value={formData.bankBranch}
                onChange={(e) => updateField('bankBranch', e.target.value)}
                placeholder="Fort, Mumbai"
              />
            </FormField>

            <FormField
              label="MICR code"
              htmlFor="acc-micrCode"
              helperText="9 digits"
              error={getFieldError('micrCode')}
            >
              <Input
                id="acc-micrCode"
                name="micrCode"
                mono
                inputMode="numeric"
                value={formData.micrCode}
                error={Boolean(getFieldError('micrCode'))}
                onChange={(e) => updateField('micrCode', maskMICR(e.target.value))}
                onBlur={() => handleBlur('micrCode')}
                placeholder="400240002"
              />
            </FormField>

            <FormField
              label="UPI ID"
              htmlFor="acc-upiId"
              error={getFieldError('upiId')}
            >
              <Input
                id="acc-upiId"
                name="upiId"
                value={formData.upiId}
                error={Boolean(getFieldError('upiId'))}
                onChange={(e) => updateField('upiId', maskUPI(e.target.value))}
                onBlur={() => handleBlur('upiId')}
                placeholder="name@bank"
              />
            </FormField>
          </div>
        </section>

        {/* Section 4: Representatives & Referral */}
        <section className="space-y-4">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">Representatives &amp; referral</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Contact person" htmlFor="acc-contactPersonName">
              <Input
                id="acc-contactPersonName"
                name="contactPersonName"
                value={formData.contactPersonName}
                onChange={(e) => updateField('contactPersonName', e.target.value)}
                placeholder="Full name"
              />
            </FormField>

            <FormField
              label="Contact person mobile"
              htmlFor="acc-contactPersonMobile"
              error={getFieldError('contactPersonMobile')}
            >
              <Input
                id="acc-contactPersonMobile"
                name="contactPersonMobile"
                tabular
                value={formData.contactPersonMobile}
                error={Boolean(getFieldError('contactPersonMobile'))}
                onChange={(e) => updateField('contactPersonMobile', maskPhone(e.target.value))}
                onBlur={() => handleBlur('contactPersonMobile')}
                placeholder="+91 98765 00000"
              />
            </FormField>

            <FormField label="Referred by" htmlFor="acc-referenceName">
              <Input
                id="acc-referenceName"
                name="referenceName"
                value={formData.referenceName}
                onChange={(e) => updateField('referenceName', e.target.value)}
                placeholder="Referral name"
              />
            </FormField>

            <FormField
              label="Referral phone"
              htmlFor="acc-referenceMobile"
              error={getFieldError('referenceMobile')}
            >
              <Input
                id="acc-referenceMobile"
                name="referenceMobile"
                tabular
                value={formData.referenceMobile}
                error={Boolean(getFieldError('referenceMobile'))}
                onChange={(e) => updateField('referenceMobile', maskPhone(e.target.value))}
                onBlur={() => handleBlur('referenceMobile')}
                placeholder="+91 98765 00000"
              />
            </FormField>
          </div>
        </section>
      </form>
    </Drawer>
  );
}
