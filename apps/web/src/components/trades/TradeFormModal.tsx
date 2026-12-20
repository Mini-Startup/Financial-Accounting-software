'use client';

import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { calculateTradeRates, type TradeRateResult } from '@/utils/brokerage';
import { validateExpiryAgainstTradeDate } from '@/utils/dateUtils';
import {
  formatDisplayDate,
  formatDateForInput,
  formatMoney,
  formatQty,
  formatRate,
  getLocalISODate,
} from '@/utils/formatters';
import { generateSecurityName, formatExpiryToDDMMMYY } from '@/utils/securityName';
import { validateTradeForm } from '@/utils/validators';
import { Lock, Trash2, RotateCcw, ArrowUpDown, Plus } from 'lucide-react';
import { cn } from '@/utils/cn';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { UniversalDatePicker } from '../ui/UniversalDatePicker';
import { ExpiryDropdown } from '../ui/ExpiryDropdown';
import { formatCurrencySymbol } from '@/utils/currency';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { FormField } from '../ui/FormField';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ErrorSummary, type ErrorSummaryItem } from '../ui/ErrorSummary';
import { Alert } from '../ui/Alert';
import { Badge } from '../ui/badge';
import { FormModal as AccountFormModal } from '../accounts/FormModal';

export interface TradeFormModalProps {
  exchanges?: any[];
  scripts?: any[];
  clients?: any[];
  brokers?: any[];
  initialTrade?: any;
  initialMode?: 'view' | 'edit';
  onClose: () => void;
  onSave: (row: any, keepOpen?: boolean) => void;
  onDelete?: (id: string) => Promise<void>;
}

const TRADE_FIELD_LABELS: Record<string, string> = {
  scriptId: 'Script',
  tradeDate: 'Trade date',
  accountId: 'Client account',
  clientId: 'Client account',
  brokerId: 'Broker account',
  quantity: 'Quantity',
  rate: 'Market rate',
  marketRate: 'Market rate',
  expiryDate: 'Expiry date',
};

export function TradeFormModal({
  exchanges: _exchanges = [],
  scripts = [],
  clients = [],
  brokers = [],
  initialTrade,
  initialMode: _initialMode = 'view',
  onClose,
  onSave,
  onDelete,
}: TradeFormModalProps) {
  const [quickAccountType, setQuickAccountType] = useState<'CLIENT' | 'BROKER' | null>(null);
  const quantityInputRef = useRef<HTMLInputElement>(null);

  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  const isLocked = Boolean(
    initialTrade?.settlementId != null ||
      (initialTrade?.source === 'SYSTEM' &&
        (initialTrade?.tradeType === 'CARRY_FORWARD' ||
          initialTrade?.tradeType === 'BACK_FORWARD' ||
          initialTrade?.tradeType === 'SETTLEMENT'))
  );

  // Original snapshot for dirty tracking & discard
  const originalValues = useMemo(() => {
    const rawSide =
      initialTrade?.transactionType === 'SELL' ||
      (initialTrade?.quantity != null && Number(initialTrade.quantity) < 0)
        ? 'SELL'
        : 'BUY';
    return {
      scriptId: initialTrade?.scriptId || initialTrade?.script?.id || '',
      tradeType: initialTrade?.tradeType || 'INTERNAL',
      date: initialTrade?.tradeDate
        ? formatDateForInput(initialTrade.tradeDate) || getLocalISODate()
        : getLocalISODate(),
      expiryDate: initialTrade?.expiry ? formatDateForInput(initialTrade.expiry) || initialTrade.expiry : '',
      side: rawSide as 'BUY' | 'SELL',
      quantity:
        initialTrade?.quantity != null ? String(Math.abs(Number(initialTrade.quantity))) : '',
      clientId: initialTrade?.accountId || initialTrade?.account?.id || '',
      brokerId: initialTrade?.brokerId || initialTrade?.broker?.id || '',
      marketRate: initialTrade?.rate != null ? String(initialTrade.rate) : '',
    };
  }, [initialTrade]);

  const [scriptId, setScriptId] = useState(originalValues.scriptId);
  const [tradeType, setTradeType] = useState(originalValues.tradeType);
  const [date, setDate] = useState(originalValues.date);
  const [expiryDate, setExpiryDate] = useState(originalValues.expiryDate);
  const [side, setSide] = useState<'BUY' | 'SELL'>(originalValues.side);
  const [quantity, setQuantity] = useState(originalValues.quantity);
  const [clientId, setClientId] = useState(originalValues.clientId);
  const [brokerId, setBrokerId] = useState(originalValues.brokerId);
  const [marketRate, setMarketRate] = useState(originalValues.marketRate);

  const [expiryList, setExpiryList] = useState<any[]>([]);
  const [localClients, setLocalClients] = useState<any[]>(clients);
  const [localBrokers, setLocalBrokers] = useState<any[]>(brokers);
  const hasAutoSelectedExpiryRef = useRef<boolean>(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setLocalClients(clients);
  }, [clients]);

  useEffect(() => {
    setLocalBrokers(brokers);
  }, [brokers]);

  useEffect(() => {
    setScriptId(originalValues.scriptId);
    setTradeType(originalValues.tradeType);
    setDate(originalValues.date);
    setExpiryDate(originalValues.expiryDate);
    setSide(originalValues.side);
    setQuantity(originalValues.quantity);
    setClientId(originalValues.clientId);
    setBrokerId(originalValues.brokerId);
    setMarketRate(originalValues.marketRate);
    setTouched({});
    setHasAttemptedSubmit(false);
  }, [originalValues]);

  const fetchExpiries = useCallback(async () => {
    try {
      const res = await apiFetch('/expiry-dates?activeOnly=true');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setExpiryList(data);
      }
    } catch (err) {
      console.error('Failed to load active expiry dates:', err);
    }
  }, []);

  useEffect(() => {
    fetchExpiries();
    const handleExpiriesUpdated = () => fetchExpiries();
    window.addEventListener('expiry-dates-updated', handleExpiriesUpdated);
    return () => window.removeEventListener('expiry-dates-updated', handleExpiriesUpdated);
  }, [fetchExpiries]);

  const [clientRule, setClientRule] = useState<any | null>(null);
  const [calc, setCalc] = useState<TradeRateResult | null>(null);

  const script = useMemo(
    () => (scripts || []).find((s) => s.id === scriptId),
    [scripts, scriptId]
  );
  const exchangeId = useMemo(
    () =>
      script?.exchangeId ||
      script?.exchange?.id ||
      initialTrade?.exchangeId ||
      initialTrade?.exchange?.id ||
      '',
    [script, initialTrade]
  );
  const currencyCode = script?.currency?.code || initialTrade?.script?.currency?.code || 'USD';
  const currSym = formatCurrencySymbol(script?.currency?.symbol, currencyCode);

  const expiryOptions = useMemo(() => {
    const tradeDateNorm = formatDateForInput(date);
    const seen = new Set<string>();
    return (expiryList || [])
      .map((exp: any) => formatDateForInput(exp.normalizedDate || exp.date || exp.expiryDate))
      .filter((expNorm: string) => {
        if (!expNorm || seen.has(expNorm)) return false;
        if (tradeDateNorm && expNorm < tradeDateNorm) return false;
        seen.add(expNorm);
        return true;
      })
      .sort((a: string, b: string) => b.localeCompare(a))
      .map((expNorm: string) => ({
        value: expNorm,
        label: formatDisplayDate(expNorm),
        sublabel: formatExpiryToDDMMMYY(expNorm) || undefined,
      }));
  }, [expiryList, date]);

  useEffect(() => {
    if (
      !initialTrade &&
      !hasAutoSelectedExpiryRef.current &&
      !expiryDate &&
      expiryOptions.length > 0
    ) {
      hasAutoSelectedExpiryRef.current = true;
      setExpiryDate(expiryOptions[0].value);
    }
  }, [initialTrade, expiryDate, expiryOptions]);

  const liveSecurityName = useMemo(() => {
    if (!script) return initialTrade?.securityName || '';
    return generateSecurityName({
      scriptFullName: script.fullName || script.shortName,
      scriptShortName: script.shortName,
      expiry: expiryDate,
      callPut: initialTrade?.callPut,
      strikePrice: initialTrade?.strikePrice,
    });
  }, [script, expiryDate, initialTrade]);

  const isDirty = useMemo(() => {
    return (
      scriptId !== originalValues.scriptId ||
      tradeType !== originalValues.tradeType ||
      date !== originalValues.date ||
      expiryDate !== originalValues.expiryDate ||
      side !== originalValues.side ||
      quantity !== originalValues.quantity ||
      clientId !== originalValues.clientId ||
      brokerId !== originalValues.brokerId ||
      marketRate !== originalValues.marketRate
    );
  }, [
    originalValues,
    scriptId,
    tradeType,
    date,
    expiryDate,
    side,
    quantity,
    clientId,
    brokerId,
    marketRate,
  ]);

  const handleDiscardChanges = () => {
    setScriptId(originalValues.scriptId);
    setTradeType(originalValues.tradeType);
    setDate(originalValues.date);
    setExpiryDate(originalValues.expiryDate);
    setSide(originalValues.side);
    setQuantity(originalValues.quantity);
    setClientId(originalValues.clientId);
    setBrokerId(originalValues.brokerId);
    setMarketRate(originalValues.marketRate);
    setTouched({});
    setHasAttemptedSubmit(false);
  };

  useEffect(() => {
    if (!clientId) {
      setClientRule(null);
      return;
    }
    let active = true;
    const scriptQuery = scriptId ? `&scriptId=${encodeURIComponent(scriptId)}` : '';
    apiFetch(
      `/brokerages/resolve?accountId=${encodeURIComponent(clientId)}&appliesTo=CLIENT${scriptQuery}`
    )
      .then(async (res) => {
        if (!active) return;
        setClientRule(res.ok ? await res.json() : null);
      })
      .catch(() => {
        if (active) setClientRule(null);
      });
    return () => {
      active = false;
    };
  }, [clientId, scriptId]);

  useEffect(() => {
    const qtyNum = Math.abs(parseFloat(quantity));
    const rateNum = parseFloat(marketRate);
    if (isNaN(qtyNum) || qtyNum <= 0 || isNaN(rateNum) || rateNum <= 0) {
      setCalc(null);
      return;
    }
    const lot = script?.lotSize || initialTrade?.marketLot || 1;
    setCalc(
      calculateTradeRates({
        rate: rateNum,
        quantity: qtyNum,
        marketLot: lot,
        side,
        tradeType,
        clientRule,
        brokerBrokerage: initialTrade?.brokerBrokerage ?? 0,
      })
    );
  }, [quantity, marketRate, script, side, tradeType, clientRule, initialTrade]);

  const displayMetrics = useMemo(() => {
    if (calc) return calc;
    if (!initialTrade) return null;
    const lot = script?.lotSize || initialTrade?.marketLot || 1;
    const parsedQty = Math.abs(parseFloat(quantity));
    const qty = !isNaN(parsedQty) ? parsedQty : Math.abs(Number(initialTrade?.quantity) || 0);
    const totalUnits = qty * lot;
    const cRate =
      initialTrade?.clientRate != null
        ? Number(initialTrade.clientRate)
        : Number(initialTrade?.rate || 0) + Number(initialTrade?.clientBrokerage || 0);
    const bRate =
      initialTrade?.brokerRate != null
        ? Number(initialTrade.brokerRate)
        : Number(initialTrade?.rate || 0) + Number(initialTrade?.brokerBrokerage || 0);
    return {
      clientRate: cRate,
      clientBrokerage: Number(initialTrade?.clientBrokerage || 0),
      brokerRate: bRate,
      brokerBrokerage: Number(initialTrade?.brokerBrokerage || 0),
      side,
      marketLot: lot,
      totalUnits,
    };
  }, [calc, initialTrade, script, quantity, side]);

  const netTradeValue = displayMetrics
    ? displayMetrics.totalUnits * displayMetrics.clientRate
    : null;

  // Validation
  const errors = useMemo(() => {
    const absQty = parseFloat(quantity);
    const signedQty = isNaN(absQty) || absQty <= 0 ? 0 : side === 'SELL' ? -absQty : absQty;
    const rateNum = parseFloat(marketRate);

    const clientRes = validateTradeForm({
      accountId: clientId || undefined,
      scriptId: scriptId || undefined,
      exchangeId: exchangeId || undefined,
      brokerId: brokerId || undefined,
      rate: isNaN(rateNum) ? 0 : rateNum,
      quantity: signedQty,
      transactionType: side,
      tradeDate: date,
    });

    const errMap: Record<string, string> = {};
    if (!clientRes.isValid) {
      Object.assign(errMap, clientRes.errors);
    }
    if (!brokerId) {
      errMap.brokerId = 'Broker account is required';
    }
    if (!quantity || isNaN(absQty) || absQty <= 0) {
      errMap.quantity = 'Enter a positive integer quantity';
    }
    if (!marketRate || isNaN(rateNum) || rateNum <= 0) {
      errMap.rate = 'Enter a market rate greater than 0';
    }
    if (!expiryDate) {
      errMap.expiryDate = 'Expiry date is required';
    } else if (date) {
      const expErr = validateExpiryAgainstTradeDate(date, expiryDate);
      if (expErr) errMap.expiryDate = expErr;
    }
    return errMap;
  }, [clientId, scriptId, exchangeId, brokerId, marketRate, quantity, side, date, expiryDate]);

  const errorSummaryItems: ErrorSummaryItem[] = useMemo(() => {
    if (!hasAttemptedSubmit) return [];
    return Object.entries(errors).map(([field, message]) => ({
      field,
      label: TRADE_FIELD_LABELS[field] || field,
      message,
    }));
  }, [errors, hasAttemptedSubmit]);

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const showError = (field: string) => Boolean((touched[field] || hasAttemptedSubmit) && errors[field]);

  const handleSave = async (keepOpen = false) => {
    if (isLocked) return;
    setHasAttemptedSubmit(true);
    setTouched({
      scriptId: true,
      tradeDate: true,
      accountId: true,
      brokerId: true,
      quantity: true,
      rate: true,
      expiryDate: true,
    });

    if (Object.keys(errors).length > 0) {
      const firstKey = Object.keys(errors)[0];
      setTimeout(() => {
        const el =
          document.getElementById(`trade-field-${firstKey}`) ||
          document.querySelector(`[name="${firstKey}"]`);
        if (el instanceof HTMLElement) el.focus();
      }, 40);
      return;
    }

    const absQty = Math.abs(parseFloat(quantity));
    const rateNum = parseFloat(marketRate);

    setIsSaving(true);
    try {
      const isEdit = Boolean(initialTrade?.id);
      const endpoint = isEdit ? `/trades/${initialTrade.id}` : '/trades';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await apiFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tradeNumber:
            initialTrade?.tradeNumber || `TRD-${Date.now().toString().slice(-6)}`,
          tradeDate: date,
          tradeType,
          expiry: expiryDate || null,
          accountId: clientId,
          brokerId,
          scriptId,
          exchangeId,
          transactionType: side,
          quantity: absQty,
          rate: rateNum,
          marketLot: script?.lotSize || 1,
          remarks: initialTrade?.remarks || 'Manual Entry',
          source: initialTrade?.source || 'MANUAL',
          securityName: liveSecurityName || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to save trade');
      }

      const savedData = await res.json();
      if (expiryDate) {
        await fetchExpiries();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('expiry-dates-updated'));
        }
      }
      onSave(savedData, keepOpen);

      if (!isEdit && keepOpen) {
        notify.success(`Trade ${savedData.tradeNumber || ''} added`, {
          description: 'Ready for next trade entry.',
        });
        setQuantity('');
        setMarketRate('');
        setTouched({});
        setHasAttemptedSubmit(false);
        setTimeout(() => quantityInputRef.current?.focus(), 40);
      } else {
        notify.success(
          isEdit
            ? `Trade ${savedData.tradeNumber || ''} updated`
            : `Trade ${savedData.tradeNumber || ''} added`
        );
        onClose();
      }
    } catch (err: any) {
      notify.error(err.message || 'Failed to save trade');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTrade = async () => {
    if (!initialTrade?.id || isLocked) return;
    setIsDeleting(true);
    try {
      if (onDelete) {
        await onDelete(initialTrade.id);
      } else {
        const res = await apiFetch(`/trades/${initialTrade.id}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'Failed to delete trade');
        }
        notify.success(`Trade ${initialTrade.tradeNumber || ''} deleted`);
      }
      setIsConfirmDeleteOpen(false);
      onClose();
    } catch (err: any) {
      notify.error(err.message || 'Failed to delete trade');
    } finally {
      setIsDeleting(false);
    }
  };

  const isExisting = Boolean(initialTrade?.id);

  const footer = (
    <div className="w-full flex items-center justify-between gap-2">
      <div>
        {isExisting && (
          <Button
            type="button"
            variant="subtle-danger"
            size="md"
            disabled={isLocked || isDeleting}
            disabledReason={isLocked ? 'Settled trades cannot be deleted' : undefined}
            onClick={() => setIsConfirmDeleteOpen(true)}
            icon={<Trash2 className="w-3.5 h-3.5" />}
          >
            Delete
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {isExisting && isDirty && !isLocked && (
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={handleDiscardChanges}
            icon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            Discard
          </Button>
        )}
        <Button type="button" variant="secondary" size="md" onClick={onClose}>
          {isExisting && !isDirty ? 'Close' : 'Cancel'}
        </Button>
        {!isExisting && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={isSaving}
            onClick={() => handleSave(true)}
          >
            Save &amp; add more
          </Button>
        )}
        {!isLocked && (!isExisting || isDirty) && (
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={isSaving}
            onClick={() => handleSave(false)}
          >
            {isExisting ? 'Save changes' : 'Save trade'}
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <Modal
        isOpen={true}
        onClose={onClose}
        size="md"
        icon={<ArrowUpDown className="w-4 h-4" />}
        title={
          <span className="flex items-center gap-2 flex-wrap">
            <span>{!isExisting ? 'Add trade' : isDirty ? 'Edit trade' : 'Trade details'}</span>
            {initialTrade?.tradeNumber && (
              <span className="font-mono text-[12px] font-medium text-[#475569] bg-[#F1F5F9] border border-[#E2E8F0] px-1.5 py-0.5 rounded-[4px]">
                #{initialTrade.tradeNumber}
              </span>
            )}
            {isLocked && (
              <Badge variant="flag">
                <Lock className="w-3 h-3" />
                Locked
              </Badge>
            )}
          </span>
        }
        description="Enter execution details, client/broker assignment, and rate."
        isDirty={!isLocked && isDirty && !quickAccountType}
        preventClose={isSaving || isDeleting || Boolean(quickAccountType)}
        onSubmit={() => {
          if (!isLocked) handleSave(false);
        }}
        onSubmitAndNew={() => {
          if (!isExisting && !isLocked) handleSave(true);
        }}
        footer={footer}
      >
        <div className="space-y-4">
          {isLocked && (
            <Alert variant="warning" title="Locked settlement record">
              This trade belongs to a completed settlement cycle and cannot be modified or deleted.
            </Alert>
          )}

          {errorSummaryItems.length > 0 && (
            <ErrorSummary
              errors={errorSummaryItems}
              onJumpToField={(field) => {
                const el = document.getElementById(`trade-field-${field}`);
                if (el instanceof HTMLElement) el.focus();
              }}
            />
          )}

          {/* Script & Trade Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField
              label="Script"
              required
              error={showError('scriptId') ? errors.scriptId : undefined}
            >
              <UniversalDropdown
                value={scriptId}
                options={(scripts || []).map((s) => ({
                  value: s.id,
                  label: `${s.shortName || s.name || 'Unnamed'}${s.exchange?.code ? ` (${s.exchange.code})` : ''}`,
                  sublabel: s.fullName,
                }))}
                onChange={(val) => {
                  setScriptId(val);
                  handleBlur('scriptId');
                }}
                placeholder="Select script…"
                disabled={isLocked}
              />
            </FormField>

            <FormField label="Trade type" required>
              <UniversalDropdown
                value={tradeType}
                options={[
                  { value: 'INTERNAL', label: 'Internal trade' },
                  { value: 'CARRY_FORWARD', label: 'Carry forward' },
                  { value: 'BACK_FORWARD', label: 'Back forward' },
                  { value: 'SETTLEMENT', label: 'Settlement' },
                ]}
                onChange={(val) => setTradeType(val)}
                placeholder="Select type…"
                disabled={isLocked}
                searchable={false}
              />
            </FormField>
          </div>

          {/* Date & Expiry */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField
              label="Trade date"
              required
              error={showError('tradeDate') ? errors.tradeDate : undefined}
            >
              <UniversalDatePicker
                value={date}
                onChange={(newDate) => {
                  setDate(newDate);
                  handleBlur('tradeDate');
                }}
                placeholder="DD-MM-YYYY"
                disabled={isLocked}
              />
            </FormField>

            <FormField
              label="Expiry date"
              required
              error={showError('expiryDate') ? errors.expiryDate : undefined}
            >
              <ExpiryDropdown
                value={expiryDate}
                onChange={(newDate) => {
                  setExpiryDate(newDate);
                  handleBlur('expiryDate');
                }}
                tradeDate={date}
                disabled={isLocked}
                placeholder="Select expiry…"
              />
            </FormField>
          </div>

          {/* Client & Broker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField
              label="Client account"
              required
              error={showError('accountId') ? errors.accountId : undefined}
            >
              <UniversalDropdown
                value={clientId}
                options={(localClients || []).map((c) => ({
                  value: c.id,
                  label: c.name || c.code || 'Unnamed',
                  sublabel: c.code ? `Code: ${c.code}` : undefined,
                }))}
                onChange={(val) => {
                  setClientId(val);
                  handleBlur('accountId');
                }}
                placeholder="Select client…"
                disabled={isLocked}
                searchable={true}
                stickyTopOption={
                  !isLocked
                    ? {
                        value: '__add_client__',
                        label: 'Add new client…',
                        sublabel: 'Create client account',
                        icon: <Plus className="w-3.5 h-3.5 text-[#2358D5] shrink-0" />,
                        onClick: () => setQuickAccountType('CLIENT'),
                      }
                    : undefined
                }
              />
            </FormField>

            <FormField
              label="Broker account"
              required
              error={showError('brokerId') ? errors.brokerId : undefined}
            >
              <UniversalDropdown
                value={brokerId}
                options={(localBrokers || []).map((b) => ({
                  value: b.id,
                  label: b.name || b.code || 'Unnamed',
                  sublabel: b.code ? `Code: ${b.code}` : undefined,
                }))}
                onChange={(val) => {
                  setBrokerId(val);
                  handleBlur('brokerId');
                }}
                placeholder="Select broker…"
                disabled={isLocked}
                searchable={true}
                stickyTopOption={
                  !isLocked
                    ? {
                        value: '__add_broker__',
                        label: 'Add new broker…',
                        sublabel: 'Create broker account',
                        icon: <Plus className="w-3.5 h-3.5 text-[#2358D5] shrink-0" />,
                        onClick: () => setQuickAccountType('BROKER'),
                      }
                    : undefined
                }
              />
            </FormField>
          </div>

          {/* Side (decoupled SegmentedControl), Quantity & Market Rate */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <FormField label="Side" required>
              <SegmentedControl<'BUY' | 'SELL'>
                options={[
                  { value: 'BUY', label: 'BUY', disabled: isLocked },
                  { value: 'SELL', label: 'SELL', disabled: isLocked },
                ]}
                value={side}
                onChange={(v) => setSide(v)}
                fullWidth
                size="md"
              />
            </FormField>

            <FormField
              label="Quantity"
              htmlFor="trade-field-quantity"
              required
              helperText="Positive whole lots"
              error={showError('quantity') ? errors.quantity : undefined}
            >
              <Input
                ref={quantityInputRef}
                id="trade-field-quantity"
                name="quantity"
                type="text"
                inputMode="numeric"
                tabular
                value={quantity}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  setQuantity(val);
                }}
                onBlur={() => handleBlur('quantity')}
                placeholder="e.g. 10"
                disabled={isLocked}
                error={showError('quantity')}
              />
            </FormField>

            <FormField
              label="Market rate"
              htmlFor="trade-field-rate"
              required
              error={showError('rate') ? errors.rate : undefined}
            >
              <Input
                id="trade-field-rate"
                name="rate"
                type="number"
                step="0.0001"
                min="0"
                tabular
                prefix={currSym.trim()}
                value={marketRate}
                onChange={(e) => setMarketRate(e.target.value)}
                onBlur={() => handleBlur('rate')}
                placeholder="0.00"
                disabled={isLocked}
                error={showError('rate')}
              />
            </FormField>
          </div>

          {/* Live Canonical Security Preview */}
          {liveSecurityName && (
            <div className="px-3 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] flex items-center justify-between gap-2 text-[12.5px]">
              <div className="min-w-0">
                <span className="text-[11px] text-[#64748B] block leading-tight">
                  Canonical security name
                </span>
                <span className="font-medium text-[#0F172A] truncate block">
                  {liveSecurityName}
                </span>
              </div>
              <Badge variant={side === 'BUY' ? 'buy' : 'sell'} uppercase>
                {side}
              </Badge>
            </div>
          )}

          {/* Calculated Execution Summary */}
          {displayMetrics && (
            <div className="grid grid-cols-3 gap-2.5 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] tabular-nums">
              <div>
                <div className="text-[11px] text-[#64748B]">Client rate</div>
                <div className="text-[13.5px] font-semibold text-[#0F172A] mt-0.5">
                  {formatRate(displayMetrics.clientRate, { currencyCode })}
                </div>
                <div className="text-[11px] text-[#64748B]">
                  {displayMetrics.clientBrokerage > 0
                    ? `+${formatRate(displayMetrics.clientBrokerage, { currencyCode })} brk`
                    : 'No brokerage'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Broker rate</div>
                <div className="text-[13.5px] font-semibold text-[#0F172A] mt-0.5">
                  {formatRate(displayMetrics.brokerRate, { currencyCode })}
                </div>
                <div className="text-[11px] text-[#64748B]">
                  {displayMetrics.brokerBrokerage > 0
                    ? `+${formatRate(displayMetrics.brokerBrokerage, { currencyCode })} brk`
                    : 'No brokerage'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Net value</div>
                <div className="text-[13.5px] font-semibold text-[#2358D5] mt-0.5">
                  {formatMoney(netTradeValue ?? 0, currencyCode)}
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Lot {formatQty(displayMetrics.marketLot)} · {formatQty(displayMetrics.totalUnits)} units
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {quickAccountType && (
        <AccountFormModal
          entityLabel={quickAccountType === 'CLIENT' ? 'Client' : 'Broker'}
          groupName={quickAccountType === 'CLIENT' ? 'Sundry Debtors' : 'Sundry Creditors'}
          accounts={quickAccountType === 'CLIENT' ? localClients : localBrokers}
          onClose={() => setQuickAccountType(null)}
          onSuccess={(saved) => {
            if (saved?.id) {
              if (quickAccountType === 'CLIENT') {
                setLocalClients((prev) => [...prev, saved]);
                setClientId(saved.id);
              } else {
                setLocalBrokers((prev) => [...prev, saved]);
                setBrokerId(saved.id);
              }
            }
            setQuickAccountType(null);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={isConfirmDeleteOpen}
        title="Delete trade"
        message={
          <span>
            Delete trade{' '}
            <strong className="font-mono">{initialTrade?.tradeNumber}</strong>? It will be
            soft-deleted and removed from live position calculations.
          </span>
        }
        confirmLabel={isDeleting ? 'Deleting…' : 'Delete trade'}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleDeleteTrade}
        onCancel={() => setIsConfirmDeleteOpen(false)}
      />
    </>
  );
}
