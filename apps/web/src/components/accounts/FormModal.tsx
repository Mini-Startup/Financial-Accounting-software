'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useOutsideClickClose } from '../../hooks/useOutsideClickClose';
import { X, Building2, Phone, CreditCard, Users2, AlertCircle, Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useScrollLock } from '../../hooks/useScrollLock';
import { notify } from '@/utils/toastNotify';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { apiFetch } from '../../utils/apiClient';
import { validateAccountForm } from '../../utils/validators';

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
  useScrollLock(true);
  const modalRef = useOutsideClickClose<HTMLDivElement>(onClose);

  const [formData, setFormData] = useState({
    code: initialData?.code || initialData?.fldClient || '',
    name: initialData?.name || initialData?.fldName || '',
    address: initialData?.address || initialData?.fldAddress || '',
    mobileNumber: initialData?.mobileNumber || initialData?.fldMobile || '',
    officeNumber: initialData?.officeNumber || initialData?.fldPhoneO1 || '',
    whatsappNumber: initialData?.whatsappNumber || '',
    isWhatsappSameAsMobile: false,
    email: initialData?.email || initialData?.fldEmail || '',

    contactPersonName: initialData?.contactPersonName || '',
    contactPersonMobile: initialData?.contactPersonMobile || '',
    contactPersonEmail: initialData?.contactPersonEmail || '',

    bankName: initialData?.bankName || '',
    bankBranch: initialData?.bankBranch || '',
    ifscCode: initialData?.ifscCode || '',
    micrCode: initialData?.micrCode || '',
    bankAccountNumber: initialData?.bankAccountNumber || '',
    upiId: initialData?.upiId || '',

    referenceName: initialData?.referenceName || '',
    referenceMobile: initialData?.referenceMobile || '',
    referenceEmail: initialData?.referenceEmail || '',
    isDirectClient: initialData?.isDirectClient ?? true,
    dealerCode: initialData?.dealerCode || '',
    openingBalance: initialData?.openingBalance != null ? initialData.openingBalance : 0,
  });

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [directClients, setDirectClients] = useState<any[]>([]);
  const [isLoadingDirectClients, setIsLoadingDirectClients] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [existingAccounts, setExistingAccounts] = useState<any[]>(initialAccounts);

  const fieldLabels: Record<string, string> = {
    code: 'Account Code',
    name: 'Account Name',
    mobileNumber: 'Mobile Number',
    officeNumber: 'Office Phone',
    whatsappNumber: 'WhatsApp Number',
    email: 'Email Address',
    ifscCode: 'IFSC Code',
    contactPersonName: 'Contact Person Name',
    contactPersonMobile: 'Contact Person Mobile',
    contactPersonEmail: 'Contact Person Email',
    referenceName: 'Referred By Name',
    referenceMobile: 'Referral Phone',
  };

  useEffect(() => {
    if (!initialAccounts || initialAccounts.length === 0) {
      const fetchAccounts = async () => {
        try {
          const res = await apiFetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/account-masters`);
          if (res.ok) {
            const data = await res.json();
            setExistingAccounts(data);
          }
        } catch (err) {
          console.error('Failed to fetch accounts:', err);
        }
      };
      fetchAccounts();
    }
  }, [initialAccounts]);

  const duplicateCodeAccount = useMemo(() => {
    const code = (formData.code || '').trim().toUpperCase();
    if (!code) return null;
    return existingAccounts.find((a) => {
      if (initialData?.id && a.id === initialData.id) return false;
      return (a.code || '').trim().toUpperCase() === code;
    }) || null;
  }, [formData.code, existingAccounts, initialData?.id]);

  const duplicateNameAccount = useMemo(() => {
    const name = (formData.name || '').trim().toUpperCase();
    if (!name) return null;
    return existingAccounts.find((a) => {
      if (initialData?.id && a.id === initialData.id) return false;
      const aGroup = a.group?.name || a.groupName || '';
      if (groupName && aGroup && aGroup.toLowerCase() !== groupName.toLowerCase()) return false;
      return (a.name || '').trim().toUpperCase() === name;
    }) || null;
  }, [formData.name, groupName, existingAccounts, initialData?.id]);

  const isDuplicate = Boolean(duplicateCodeAccount || duplicateNameAccount);

  // Real-time validation errors
  const validationErrors = useMemo(() => {
    return validateAccountForm({
      ...formData,
      groupName: groupName || (formData as any).groupName || (initialData as any)?.groupId || 'Sundry Debtors',
    });
  }, [formData, groupName, initialData]);

  // Spontaneous error detection helper
  const getFieldError = (field: string) => {
    const err = validationErrors[field];
    if (!err) return null;
    const val = formData[field as keyof typeof formData];
    const hasValue = typeof val === 'string' ? val.trim().length > 0 : Boolean(val);
    // Show error if user attempted to submit, or blurred, or if the field currently has a non-empty value (spontaneous feedback as user types!)
    if (hasSubmitted || touched[field] || hasValue) {
      return err;
    }
    return null;
  };

  const renderFieldError = (field: string) => {
    const err = getFieldError(field);
    if (!err) return null;
    return (
      <span className="text-xs font-semibold text-rose-600 flex items-center gap-1.5 mt-1">
        <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
        <span>{err}</span>
      </span>
    );
  };

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  useEffect(() => {
    if (groupName === 'Sundry Debtors') {
      const fetchDirectClients = async () => {
        try {
          setIsLoadingDirectClients(true);
          const res = await apiFetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/account-masters?group=Sundry%20Debtors&directOnly=true&limit=500`);
          if (res.ok) {
            const payload = await res.json();
            const list = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
            setDirectClients(list.filter((c: any) => c.id !== initialData?.id));
          }
        } catch (err) {
          console.error('Failed to fetch direct clients:', err);
        } finally {
          setIsLoadingDirectClients(false);
        }
      };
      fetchDirectClients();
    }
  }, [groupName, initialData?.id]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    let finalValue: any = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;

    // For phone inputs, if user enters alphabets or characters, trigger spontaneous validation immediately
    const isPhoneField = ['mobileNumber', 'officeNumber', 'whatsappNumber', 'contactPersonMobile', 'referenceMobile'].includes(name);
    if (isPhoneField) {
      setTouched((prev) => ({ ...prev, [name]: true }));
    }

    setFormData((prev) => {
      const updated = {
        ...prev,
        [name]: finalValue,
      };
      if (name === 'mobileNumber' && prev.isWhatsappSameAsMobile) {
        updated.whatsappNumber = finalValue;
      }
      return updated;
    });
  };

  const handleSubmit = async (e?: React.FormEvent, saveAndAddMore = false) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    setHasSubmitted(true);

    // Mark all fields touched
    setTouched({
      code: true,
      name: true,
      mobileNumber: true,
      officeNumber: true,
      whatsappNumber: true,
      email: true,
      ifscCode: true,
      contactPersonMobile: true,
      contactPersonEmail: true,
      referenceMobile: true,
    });

    const activeErrors = validateAccountForm({
      ...formData,
      groupName: groupName || (formData as any).groupName || (initialData as any)?.groupId || 'Sundry Debtors',
    });
    const errorEntries = Object.entries(activeErrors);

    if (errorEntries.length > 0) {
      const errorList = errorEntries.map(([key, msg]) => {
        const fieldName = fieldLabels[key] || key;
        return `${fieldName}: ${msg}`;
      });

      notify.error('Validation Error', {
        description: errorList.length === 1 ? errorList[0] : undefined,
        errors: errorList.length > 1 ? errorList : undefined,
        duration: 7000,
      });

      // Auto-focus the first invalid field
      const firstKey = errorEntries[0][0];
      setTimeout(() => {
        const el = document.querySelector(`[name="${firstKey}"]`) as HTMLElement;
        if (el) {
          el.focus();
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 50);
      return;
    }

    if (isDuplicate) {
      notify.error('Duplicate Account Record', {
        description: 'Cannot save: an account with this code or name already exists.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const url = initialData?.id 
        ? `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/account-masters/${initialData.id}` 
        : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/account-masters`;
      
      const payload: any = {
        code: formData.code?.trim(),
        name: formData.name?.trim(),
        address: formData.address || null,
        mobileNumber: formData.mobileNumber || null,
        officeNumber: formData.officeNumber || null,
        whatsappNumber: (formData.isWhatsappSameAsMobile ? formData.mobileNumber : formData.whatsappNumber) || null,
        email: formData.email || null,
        contactPersonName: formData.contactPersonName || null,
        contactPersonMobile: formData.contactPersonMobile || null,
        contactPersonEmail: formData.contactPersonEmail || null,
        bankName: formData.bankName || null,
        bankBranch: formData.bankBranch || null,
        ifscCode: formData.ifscCode || null,
        micrCode: formData.micrCode || null,
        bankAccountNumber: formData.bankAccountNumber || null,
        upiId: formData.upiId || null,
        referenceName: formData.referenceName || null,
        referenceMobile: formData.referenceMobile || null,
        referenceEmail: formData.referenceEmail || null,
        isDirectClient: Boolean(formData.isDirectClient),
        dealerCode: formData.isDirectClient ? formData.code?.trim() : (formData.dealerCode?.trim() || null),
        openingBalance: formData.openingBalance !== '' && formData.openingBalance != null && !isNaN(Number(formData.openingBalance))
          ? Number(formData.openingBalance)
          : 0,
        groupName: groupName,
      };

      const res = await apiFetch(url, {
        method: initialData?.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const saved = await res.json();
        if (onSuccess) {
          onSuccess(saved);
        } else {
          router.refresh();
        }

        if (initialData?.id || !saveAndAddMore) {
          notify.success(initialData?.id ? `${entityLabel} updated successfully` : `${entityLabel} created successfully`);
          onClose();
        } else {
          // Rapid entry persistence (Save & Add More): reset identifiers, keep modal open
          notify.success(`${entityLabel} created! Ready for next entry.`);
          setFormData((prev) => ({
            ...prev,
            code: '',
            name: '',
            address: '',
            mobileNumber: '',
            officeNumber: '',
            whatsappNumber: '',
            email: '',
            openingBalance: 0,
            contactPersonName: '',
            contactPersonMobile: '',
            contactPersonEmail: '',
            referenceName: '',
            referenceMobile: '',
            referenceEmail: '',
          }));
          setTouched({});
          if (codeInputRef.current) {
            codeInputRef.current.focus();
          }
        }
      } else {
        const err = await res.json();
        notify.error(err.message || 'Failed to save account');
      }
    } catch (err: any) {
      notify.error(err.message || 'Error occurred while saving account');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        ref={modalRef}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-5xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
      >
        {/* Clean Modal Header — No redundant badges */}
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2652C8] flex items-center justify-center shrink-0 border border-blue-100/60 shadow-2xs">
              <Building2 className="w-4 h-4 stroke-[2]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight leading-tight">
                {initialData ? `Edit ${entityLabel}` : `Create New ${entityLabel}`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage account profile, contact credentials, and banking settlements
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Form — Space-Efficient 2-Column Layout (Zero Scrollbar) */}
        <form id="accountForm" onSubmit={(e) => handleSubmit(e, false)} className="flex-1 flex flex-col">
          <div className="p-5 space-y-3.5 bg-white">
            {/* Duplicate Warning */}
            {isDuplicate && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2 text-xs text-amber-900 animate-in fade-in shrink-0">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-[11px]">
                  <span className="font-bold">Notice: </span>
                  An account with this code or name already exists in the database. Duplicate entries are blocked.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4.5 items-start">
              {/* LEFT COLUMN: Profile & Contact Details */}
              <div className="space-y-3 bg-slate-50/40 p-3.5 rounded-xl border border-slate-200/70">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200/60 pb-1.5 flex items-center justify-between">
                  <span>1. Account Profile & Contact</span>
                </div>

                {/* Code (compact) + Opening Balance */}
                <div className="flex items-center gap-3">
                  <div className="w-36 shrink-0">
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      ref={codeInputRef}
                      name="code"
                      value={formData.code}
                      onChange={handleChange}
                      onBlur={() => handleBlur('code')}
                      className={cn(
                        'w-full h-9 px-3 text-xs font-mono font-bold uppercase rounded-lg border bg-white focus:outline-none transition-all',
                        getFieldError('code')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950 focus:border-rose-500'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="e.g. CL001"
                    />
                  </div>

                  <div className="w-40 shrink-0">
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Opening Balance
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      name="openingBalance"
                      value={formData.openingBalance}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs font-mono font-bold rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all text-left"
                      placeholder="0.00"
                    />
                  </div>

                  <span className="text-xs text-slate-400 pt-5 font-mono">
                    + Cr / - Dr
                  </span>
                </div>
                {renderFieldError('code')}

                {/* Account Name */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                    Account Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    onBlur={() => handleBlur('name')}
                    className={cn(
                      'w-full h-9 px-3 text-xs font-semibold rounded-lg border bg-white focus:outline-none transition-all',
                      getFieldError('name')
                        ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950 focus:border-rose-500'
                        : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                    )}
                    placeholder="e.g. ACME Securities Ltd"
                  />
                  {renderFieldError('name')}
                </div>

                {/* Direct Client Toggle if Sundry Debtors */}
                {groupName === 'Sundry Debtors' && (
                  <div className="flex items-center gap-4 py-1 border-t border-slate-200/60">
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <CustomCheckbox
                        checked={Boolean(formData.isDirectClient)}
                        onChange={(checked) => setFormData((prev) => ({ ...prev, isDirectClient: checked }))}
                      />
                      <span className="font-semibold text-slate-800">Direct Client</span>
                    </label>

                    {!formData.isDirectClient && (
                      <div className="flex-1 min-w-0">
                        <UniversalDropdown
                          value={formData.dealerCode}
                          loading={isLoadingDirectClients}
                          options={directClients.map((c) => ({
                            value: c.code,
                            label: `${c.code} - ${c.name}`,
                          }))}
                          onChange={(val) => setFormData((prev) => ({ ...prev, dealerCode: val }))}
                          placeholder="Assign Dealer / Master Client"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Mobile & WhatsApp Numbers */}
                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200/60">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Mobile Number
                    </label>
                    <input
                      name="mobileNumber"
                      value={formData.mobileNumber}
                      onChange={handleChange}
                      onBlur={() => handleBlur('mobileNumber')}
                      className={cn(
                        'w-full h-9 px-3 text-xs rounded-lg border bg-white focus:outline-none transition-all',
                        getFieldError('mobileNumber')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="+91 98765 43210"
                    />
                    {renderFieldError('mobileNumber')}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                        WhatsApp
                      </label>
                      <label className="flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer select-none">
                        <CustomCheckbox
                          checked={Boolean(formData.isWhatsappSameAsMobile)}
                          onChange={(checked) => setFormData((prev) => ({ ...prev, isWhatsappSameAsMobile: checked }))}
                        />
                        <span>Same</span>
                      </label>
                    </div>
                    <input
                      name="whatsappNumber"
                      value={formData.isWhatsappSameAsMobile ? formData.mobileNumber : formData.whatsappNumber}
                      onChange={handleChange}
                      onBlur={() => handleBlur('whatsappNumber')}
                      disabled={formData.isWhatsappSameAsMobile}
                      className={cn(
                        'w-full h-9 px-3 text-xs rounded-lg border bg-white disabled:opacity-60 disabled:bg-slate-100 transition-all',
                        getFieldError('whatsappNumber')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="+91 98765 43210"
                    />
                    {renderFieldError('whatsappNumber')}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Email Address
                    </label>
                    <input
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleChange}
                      onBlur={() => handleBlur('email')}
                      className={cn(
                        'w-full h-9 px-3 text-xs rounded-lg border bg-white focus:outline-none transition-all',
                        getFieldError('email')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="account@client.com"
                    />
                    {renderFieldError('email')}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Office Landline
                    </label>
                    <input
                      name="officeNumber"
                      value={formData.officeNumber}
                      onChange={handleChange}
                      onBlur={() => handleBlur('officeNumber')}
                      className={cn(
                        'w-full h-9 px-3 text-xs rounded-lg border bg-white transition-all',
                        getFieldError('officeNumber')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="022-12345678"
                    />
                    {renderFieldError('officeNumber')}
                  </div>
                </div>

                {/* Postal Address */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                    Postal Address
                  </label>
                  <textarea
                    name="address"
                    rows={2}
                    value={formData.address}
                    onChange={handleChange}
                    placeholder="Enter full postal address, street, building, city..."
                    className="w-full p-2.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all resize-none"
                  />
                </div>
              </div>

              {/* RIGHT COLUMN: Banking & Representatives */}
              <div className="space-y-3 bg-slate-50/40 p-3.5 rounded-xl border border-slate-200/70">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200/60 pb-1.5">
                  <span>2. Banking Settlements</span>
                </div>

                {/* Bank Name + Account No */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Bank Name
                    </label>
                    <input
                      name="bankName"
                      value={formData.bankName}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all"
                      placeholder="e.g. HDFC Bank"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Account Number
                    </label>
                    <input
                      name="bankAccountNumber"
                      value={formData.bankAccountNumber}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs font-mono rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all"
                      placeholder="50100234567890"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      IFSC Code
                    </label>
                    <input
                      name="ifscCode"
                      value={formData.ifscCode}
                      onChange={handleChange}
                      onBlur={() => handleBlur('ifscCode')}
                      className={cn(
                        'w-full h-9 px-3 text-xs font-mono uppercase rounded-lg border bg-white transition-all',
                        getFieldError('ifscCode')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950 focus:border-rose-500'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="HDFC0001234"
                    />
                    {renderFieldError('ifscCode')}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Branch Name
                    </label>
                    <input
                      name="bankBranch"
                      value={formData.bankBranch}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all"
                      placeholder="e.g. Fort, Mumbai"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      UPI ID / VPA
                    </label>
                    <input
                      name="upiId"
                      value={formData.upiId}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all"
                      placeholder="client@upi"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      MICR Code
                    </label>
                    <input
                      name="micrCode"
                      value={formData.micrCode}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs font-mono rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all"
                      placeholder="400240002"
                    />
                  </div>
                </div>

                {/* Representatives & References */}
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200/60 pb-1.5 pt-2">
                  <span>3. Representative & Referral</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Contact Person
                    </label>
                    <input
                      name="contactPersonName"
                      value={formData.contactPersonName}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all"
                      placeholder="Representative Name"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Person Mobile
                    </label>
                    <input
                      name="contactPersonMobile"
                      value={formData.contactPersonMobile}
                      onChange={handleChange}
                      onBlur={() => handleBlur('contactPersonMobile')}
                      className={cn(
                        'w-full h-9 px-3 text-xs rounded-lg border bg-white transition-all',
                        getFieldError('contactPersonMobile')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="+91 98765 00000"
                    />
                    {renderFieldError('contactPersonMobile')}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Referred By
                    </label>
                    <input
                      name="referenceName"
                      value={formData.referenceName}
                      onChange={handleChange}
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 outline-none transition-all"
                      placeholder="Referral Name"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                      Referral Phone
                    </label>
                    <input
                      name="referenceMobile"
                      value={formData.referenceMobile}
                      onChange={handleChange}
                      onBlur={() => handleBlur('referenceMobile')}
                      className={cn(
                        'w-full h-9 px-3 text-xs rounded-lg border bg-white transition-all',
                        getFieldError('referenceMobile')
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20 text-rose-950'
                          : 'border-slate-200 hover:border-slate-300 focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15'
                      )}
                      placeholder="+91 98765 00000"
                    />
                    {renderFieldError('referenceMobile')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Unified Modal Footer */}
          <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-between shrink-0 rounded-b-2xl">
            <span className="text-xs text-slate-500 hidden sm:inline">
              * Required fields: Code, Name.
            </span>
            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="h-9 px-4 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-all duration-150 shadow-2xs cursor-pointer active:scale-[0.98]"
              >
                Cancel
              </button>
              {!initialData?.id && (
                <button
                  type="button"
                  onClick={() => handleSubmit(undefined, true)}
                  disabled={isSubmitting || isDuplicate}
                  className="h-9 px-4 text-xs font-semibold rounded-lg text-[#2652C8] bg-blue-50 hover:bg-blue-100/80 border border-blue-200 hover:-translate-y-0.5 transition-all duration-150 shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : null}
                  <span>Save &amp; Add More</span>
                </button>
              )}
              <button
                type="submit"
                form="accountForm"
                disabled={isSubmitting || isDuplicate}
                className={cn(
                  'h-9 px-5 text-xs font-semibold rounded-lg text-white shadow-xs transition-all duration-150 flex items-center gap-2 cursor-pointer active:scale-[0.98]',
                  isSubmitting || isDuplicate
                    ? 'bg-slate-400 cursor-not-allowed opacity-60'
                    : 'bg-[#2652C8] hover:bg-[#1E42A8] hover:-translate-y-0.5 hover:shadow-sm'
                )}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Saving...</span>
                  </>
                ) : isDuplicate ? (
                  `${entityLabel} Exists`
                ) : initialData?.id ? (
                  `Update ${entityLabel}`
                ) : (
                  `Save ${entityLabel}`
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
