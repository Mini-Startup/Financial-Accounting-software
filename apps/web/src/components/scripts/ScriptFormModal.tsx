'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { Alert } from '@/components/ui/Alert';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { ExchangeFormModal } from '@/components/exchanges/ExchangeFormModal';
import { CurrencyFormModal } from '@/components/currencies/CurrencyFormModal';
import { notify } from '@/utils/toastNotify';
import { formatCurrencySymbol } from '@/utils/currency';
import { validateScriptForm, maskCode } from '@/utils/validators';
import { apiFetch } from '@/utils/apiClient';

const FIELD_LABELS: Record<string, string> = {
  shortName: 'Short code',
  fullName: 'Full name',
  lotSize: 'Market lot size',
  exchangeId: 'Primary exchange',
  currencyId: 'Settlement currency',
};

export function ScriptFormModal({
  initialData,
  exchanges: initialExchanges = [],
  currencies: initialCurrencies = [],
  scripts: initialScripts = [],
  onClose,
  onSuccess,
}: {
  initialData?: any;
  exchanges: any[];
  currencies?: any[];
  scripts?: any[];
  onClose: () => void;
  onSuccess?: (createdScript?: any) => void;
}) {
  const router = useRouter();
  const shortNameInputRef = useRef<HTMLInputElement>(null);

  const [exchanges, setExchanges] = useState<any[]>(initialExchanges);
  const [currencies, setCurrencies] = useState<any[]>(initialCurrencies);
  const [scriptList, setScriptList] = useState<any[]>(initialScripts);

  const [showExchangeModal, setShowExchangeModal] = useState(false);
  const [exchangeModalInitialData, setExchangeModalInitialData] = useState<any>(null);
  const [showCurrencyModal, setShowCurrencyModal] = useState(false);
  const [currencyModalInitialData, setCurrencyModalInitialData] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const targetExchangeCode = (
    initialData?.targetExchangeCode ||
    (typeof initialData?.exchange === 'string' ? initialData.exchange : initialData?.exchange?.code) ||
    ''
  ).trim();

  const targetCurrencyCode = (
    initialData?.targetCurrencyCode ||
    (typeof initialData?.currency === 'string' ? initialData.currency : initialData?.currency?.code) ||
    'USD'
  ).trim();

  const resolveInitialExchangeId = (exList: any[], initData?: any, targetCode?: string) => {
    if (initData?.exchangeId) return initData.exchangeId;
    if (initData?.exchange?.id) return initData.exchange.id;
    if (targetCode) {
      const match = exList.find((e) => e.code.toUpperCase() === targetCode.toUpperCase());
      if (match) return match.id;
      return '';
    }
    return exList[0]?.id || '';
  };

  const resolveInitialCurrencyId = (curList: any[], initData?: any, targetCode?: string) => {
    if (initData?.currencyId) return initData.currencyId;
    if (initData?.currency?.id) return initData.currency.id;
    if (targetCode) {
      const match = curList.find((c) => c.code.toUpperCase() === targetCode.toUpperCase());
      if (match) return match.id;
    }
    const usd = curList.find((c) => c.code.toUpperCase() === 'USD');
    return usd ? usd.id : curList[0]?.id || '';
  };

  const makeInitial = () => ({
    shortName: initialData?.shortName || '',
    fullName: initialData?.fullName || '',
    isin: initialData?.isin || '',
    lotSize: String(
      initialData?.lotSize !== undefined && initialData?.lotSize !== null
        ? initialData.lotSize
        : '1'
    ),
    exchangeId: resolveInitialExchangeId(initialExchanges, initialData, targetExchangeCode),
    currencyId: resolveInitialCurrencyId(initialCurrencies, initialData, targetCurrencyCode),
  });

  const [baseline, setBaseline] = useState(makeInitial);
  const [formData, setFormData] = useState(makeInitial);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const isDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(baseline),
    [formData, baseline]
  );

  const errors = useMemo(() => {
    const base = validateScriptForm(formData);
    if (!formData.currencyId) base.currencyId = 'Please select a settlement currency.';
    return base;
  }, [formData]);

  const summaryErrors = useMemo(() => {
    if (!hasSubmitted) return [];
    return Object.entries(errors).map(([field, message]) => ({
      field,
      label: FIELD_LABELS[field] || field,
      message,
    }));
  }, [hasSubmitted, errors]);

  const getFieldError = (field: string) =>
    hasSubmitted || touched[field] ? errors[field] || null : null;

  const lastInitialIdRef = useRef(initialData?.id);
  useEffect(() => {
    if (initialData && initialData.id !== lastInitialIdRef.current) {
      lastInitialIdRef.current = initialData.id;
      const next = {
        shortName: initialData.shortName || '',
        fullName: initialData.fullName || '',
        isin: initialData.isin || '',
        lotSize: String(
          initialData.lotSize !== undefined && initialData.lotSize !== null
            ? initialData.lotSize
            : '1'
        ),
        exchangeId: resolveInitialExchangeId(exchanges, initialData, targetExchangeCode),
        currencyId: resolveInitialCurrencyId(currencies, initialData, targetCurrencyCode),
      };
      setFormData(next);
      setBaseline(next);
    }
  }, [initialData, exchanges, currencies, targetExchangeCode, targetCurrencyCode]);

  const fetchScripts = async () => {
    try {
      const res = await apiFetch('/scripts');
      const data = await res.json();
      if (Array.isArray(data)) {
        setScriptList(data);
        return data;
      }
    } catch {
      /* silent */
    }
    return [];
  };

  const fetchExchanges = async () => {
    try {
      const res = await apiFetch('/exchanges');
      const data = await res.json();
      if (Array.isArray(data)) {
        setExchanges(data);
        return data;
      }
    } catch {
      /* silent */
    }
    return [];
  };

  const fetchCurrencies = async () => {
    try {
      const res = await apiFetch('/currencies');
      const data = await res.json();
      if (Array.isArray(data)) {
        setCurrencies(data);
        return data;
      }
    } catch {
      /* silent */
    }
    return [];
  };

  useEffect(() => {
    if (!initialScripts || initialScripts.length === 0) fetchScripts();
    if (!initialCurrencies || initialCurrencies.length === 0) {
      fetchCurrencies().then((data) => {
        if (data.length > 0) {
          const curId = resolveInitialCurrencyId(data, initialData, targetCurrencyCode);
          setFormData((prev) => (!prev.currencyId ? { ...prev, currencyId: curId } : prev));
          setBaseline((prev) => (!prev.currencyId ? { ...prev, currencyId: curId } : prev));
        }
      });
    }
    if (!initialExchanges || initialExchanges.length === 0) {
      fetchExchanges().then((data) => {
        if (data.length > 0) {
          const exId = resolveInitialExchangeId(data, initialData, targetExchangeCode);
          setFormData((prev) => (!prev.exchangeId ? { ...prev, exchangeId: exId } : prev));
          setBaseline((prev) => (!prev.exchangeId ? { ...prev, exchangeId: exId } : prev));
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const duplicateScript = useMemo(() => {
    const sName = formData.shortName.trim().toUpperCase();
    const fName = formData.fullName.trim().toUpperCase();
    const exId = formData.exchangeId;
    if (!sName || !exId) return null;

    return (
      scriptList.find((s) => {
        if (initialData?.id && s.id === initialData.id) return false;
        const sExId = s.exchangeId || s.exchange?.id;
        if (sExId !== exId) return false;
        const matchShort = (s.shortName || '').trim().toUpperCase() === sName;
        const matchFull = fName && (s.fullName || '').trim().toUpperCase() === fName;
        return matchShort || matchFull;
      }) || null
    );
  }, [formData.shortName, formData.fullName, formData.exchangeId, scriptList, initialData?.id]);

  const isDuplicate = Boolean(duplicateScript);

  const isTargetExchangeMissing =
    Boolean(targetExchangeCode) &&
    !exchanges.some((e) => e.code.toUpperCase() === targetExchangeCode.toUpperCase());

  const isTargetCurrencyMissing =
    Boolean(targetCurrencyCode) &&
    currencies.length > 0 &&
    !currencies.some((c) => c.code.toUpperCase() === targetCurrencyCode.toUpperCase());

  const handleOpenAddExchange = () => {
    setExchangeModalInitialData({
      code: targetExchangeCode ? targetExchangeCode.toUpperCase() : '',
      name: targetExchangeCode || '',
    });
    setShowExchangeModal(true);
  };

  const handleOpenAddCurrency = () => {
    const code = targetCurrencyCode ? targetCurrencyCode.toUpperCase() : 'USD';
    setCurrencyModalInitialData({
      code,
      name: targetCurrencyCode || (code === 'INR' ? 'Indian Rupee' : 'US Dollar'),
      symbol: formatCurrencySymbol(null, code),
    });
    setShowCurrencyModal(true);
  };

  const handleSubmit = async (saveAndAddMore = false) => {
    if (isSubmitting) return;
    setHasSubmitted(true);

    const validationErrors = validateScriptForm(formData);
    if (!formData.currencyId) validationErrors.currencyId = 'Please select a settlement currency.';
    if (Object.keys(validationErrors).length > 0) return;
    if (isDuplicate) {
      notify.error(`Symbol "${formData.shortName.trim()}" already exists on this exchange.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const url = initialData?.id ? `/scripts/${initialData.id}` : '/scripts';
      const payload = {
        ...formData,
        lotSize: Number(formData.lotSize) || 1,
      };

      const res = await apiFetch(url, {
        method: initialData?.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const savedData = await res.json().catch(() => null);
        if (onSuccess) onSuccess(savedData);
        router.refresh();

        if (initialData?.id || !saveAndAddMore) {
          notify.success(
            initialData?.id
              ? 'Script updated'
              : `Script '${formData.shortName}' created`
          );
          onClose();
        } else {
          notify.success(`Script '${formData.shortName}' created — ready for next entry`);
          if (savedData) setScriptList((prev) => [...prev, savedData]);
          const next = {
            ...formData,
            shortName: '',
            fullName: '',
            isin: '',
          };
          setFormData(next);
          setBaseline(next);
          setTouched({});
          setHasSubmitted(false);
          setTimeout(() => shortNameInputRef.current?.focus(), 40);
        }
      } else {
        const err = await res.json().catch(() => ({}));
        notify.error(err.message || 'Failed to save script');
      }
    } catch {
      notify.error('Save failed due to network error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const exchangeOptions = exchanges.map((ex) => ({
    value: ex.id,
    label: `${ex.code} ${ex.name ? `(${ex.name})` : ''}`,
  }));

  const currencyOptions = currencies.map((c) => ({
    value: c.id,
    label: `${c.code} ${c.symbol ? `(${c.symbol})` : ''} - ${c.name || ''}`,
  }));

  const isEditing = Boolean(initialData?.id);

  return (
    <>
      <Modal
        isOpen
        onClose={onClose}
        size="md"
        isDirty={isDirty}
        preventClose={isSubmitting || showExchangeModal || showCurrencyModal}
        onSubmit={() => handleSubmit(false)}
        onSubmitAndNew={!isEditing ? () => handleSubmit(true) : undefined}
        initialFocusRef={shortNameInputRef}
        title={isEditing ? 'Edit script' : 'New script'}
        description="Security symbol, lot size, exchange, and settlement currency"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            {!isEditing && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleSubmit(true)}
                loading={isSubmitting}
                disabled={isDuplicate}
                disabledReason={isDuplicate ? 'Script already exists on this exchange' : undefined}
              >
                Save &amp; Add Another
              </Button>
            )}
            <Button
              type="submit"
              form="scriptModalForm"
              variant="primary"
              loading={isSubmitting}
              loadingText="Saving…"
              disabled={isDuplicate}
              disabledReason={isDuplicate ? 'Script already exists on this exchange' : undefined}
            >
              {isEditing ? 'Update script' : 'Save script'}
            </Button>
          </div>
        }
      >
        <form
          id="scriptModalForm"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(false);
          }}
          className="space-y-4"
        >
          {isTargetExchangeMissing && (
            <Alert
              variant="danger"
              title={`Exchange '${targetExchangeCode}' not found`}
              action={
                <Button size="sm" variant="danger" onClick={handleOpenAddExchange}>
                  <Plus className="w-3.5 h-3.5" />
                  Add exchange
                </Button>
              }
            >
              Add this exchange before saving the script.
            </Alert>
          )}

          {isTargetCurrencyMissing && (
            <Alert
              variant="warning"
              title={`Currency '${targetCurrencyCode}' not found`}
              action={
                <Button size="sm" variant="secondary" onClick={handleOpenAddCurrency}>
                  <Plus className="w-3.5 h-3.5" />
                  Add currency
                </Button>
              }
            >
              Add this currency for accurate trade valuation.
            </Alert>
          )}

          {isDuplicate && (
            <Alert variant="warning" title="Script already exists">
              Symbol &quot;{formData.shortName.trim()}&quot; is already registered on this exchange.
            </Alert>
          )}

          <ErrorSummary errors={summaryErrors} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Short code"
              htmlFor="sc-shortName"
              required
              error={getFieldError('shortName')}
            >
              <Input
                ref={shortNameInputRef}
                id="sc-shortName"
                name="shortName"
                mono
                value={formData.shortName}
                error={Boolean(getFieldError('shortName'))}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    shortName: maskCode(e.target.value, 15),
                  }))
                }
                onBlur={() => setTouched((prev) => ({ ...prev, shortName: true }))}
                placeholder="GIN, GOLD"
              />
            </FormField>

            <FormField
              label="Market lot size"
              htmlFor="sc-lotSize"
              required
              error={getFieldError('lotSize')}
            >
              <Input
                id="sc-lotSize"
                name="lotSize"
                type="text"
                inputMode="numeric"
                tabular
                value={formData.lotSize}
                error={Boolean(getFieldError('lotSize'))}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setFormData((prev) => ({ ...prev, lotSize: val }));
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, lotSize: true }))}
                placeholder="1"
              />
            </FormField>

            <FormField
              label="Full name"
              htmlFor="sc-fullName"
              required
              error={getFieldError('fullName')}
              className="sm:col-span-2"
            >
              <Input
                id="sc-fullName"
                name="fullName"
                value={formData.fullName}
                error={Boolean(getFieldError('fullName'))}
                onChange={(e) => setFormData((prev) => ({ ...prev, fullName: e.target.value }))}
                onBlur={() => setTouched((prev) => ({ ...prev, fullName: true }))}
                placeholder="GIFT Nifty 50 Index"
              />
            </FormField>

            <FormField
              label="Primary exchange"
              htmlFor="sc-exchangeId"
              required
              error={getFieldError('exchangeId')}
            >
              <UniversalDropdown
                value={formData.exchangeId}
                options={exchangeOptions}
                onChange={(val) => {
                  setFormData((prev) => ({ ...prev, exchangeId: val }));
                  setTouched((prev) => ({ ...prev, exchangeId: true }));
                }}
                placeholder="Select exchange"
                onAddClick={handleOpenAddExchange}
                addLabel={targetExchangeCode ? `Add '${targetExchangeCode}'` : 'Add exchange'}
              />
            </FormField>

            <FormField
              label="Settlement currency"
              htmlFor="sc-currencyId"
              required
              error={getFieldError('currencyId')}
            >
              <UniversalDropdown
                value={formData.currencyId}
                options={currencyOptions}
                onChange={(val) => {
                  setFormData((prev) => ({ ...prev, currencyId: val }));
                  setTouched((prev) => ({ ...prev, currencyId: true }));
                }}
                placeholder="Select currency"
                onAddClick={handleOpenAddCurrency}
                addLabel={targetCurrencyCode ? `Add '${targetCurrencyCode}'` : 'Add currency'}
              />
            </FormField>

            <FormField
              label="ISIN code"
              htmlFor="sc-isin"
              helperText="Optional 12-character international identifier"
              className="sm:col-span-2"
            >
              <Input
                id="sc-isin"
                name="isin"
                mono
                value={formData.isin}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, isin: e.target.value.toUpperCase() }))
                }
                placeholder="INE123A01012"
              />
            </FormField>
          </div>
        </form>
      </Modal>

      {showExchangeModal &&
        createPortal(
          <ExchangeFormModal
            initialData={exchangeModalInitialData}
            onClose={() => setShowExchangeModal(false)}
            onSuccess={async (created?: any) => {
              setShowExchangeModal(false);
              const fresh = await fetchExchanges();
              if (created?.id) {
                setFormData((prev) => ({ ...prev, exchangeId: created.id }));
                notify.success(`Exchange '${created.code}' linked`);
              } else if (targetExchangeCode) {
                const match = fresh.find(
                  (ex: any) => ex.code.toUpperCase() === targetExchangeCode.toUpperCase()
                );
                if (match) {
                  setFormData((prev) => ({ ...prev, exchangeId: match.id }));
                  notify.success(`Exchange '${match.code}' linked`);
                }
              }
            }}
          />,
          document.body
        )}

      {showCurrencyModal &&
        createPortal(
          <CurrencyFormModal
            initialData={currencyModalInitialData}
            onClose={() => setShowCurrencyModal(false)}
            onSuccess={async (created?: any) => {
              setShowCurrencyModal(false);
              const fresh = await fetchCurrencies();
              if (created?.id) {
                setFormData((prev) => ({ ...prev, currencyId: created.id }));
                notify.success(`Currency '${created.code}' linked`);
              } else if (targetCurrencyCode) {
                const match = fresh.find(
                  (c: any) => c.code.toUpperCase() === targetCurrencyCode.toUpperCase()
                );
                if (match) {
                  setFormData((prev) => ({ ...prev, currencyId: match.id }));
                  notify.success(`Currency '${match.code}' linked`);
                }
              }
            }}
          />,
          document.body
        )}
    </>
  );
}
