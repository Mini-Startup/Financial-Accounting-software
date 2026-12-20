'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Badge } from '@/components/ui/badge';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { AllScriptsBrokerageTable, type ScriptRuleRow } from './AllScriptsBrokerageTable';
import { round } from '@/utils/brokerage';
import { formatCurrencySymbol } from '@/utils/currency';
import { notify } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';

interface BrokerageFormModalProps {
  accounts: any[];
  scripts: any[];
  onClose: () => void;
  initialRule?: any;
}

export function BrokerageFormModal({
  accounts,
  scripts,
  onClose,
  initialRule,
}: BrokerageFormModalProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const [appliesTo, setAppliesTo] = useState<'CLIENT' | 'BROKER'>(
    initialRule?.appliesTo || 'CLIENT'
  );
  const [accountId, setAccountId] = useState<string>(initialRule?.accountId || '');
  const [scope, setScope] = useState<'SINGLE' | 'ALL'>('SINGLE');

  const [scriptId, setScriptId] = useState<string>(initialRule?.scriptId || '');
  const [singleMode, setSingleMode] = useState<'BOTH' | 'SPLIT'>(
    initialRule?.direction === 'BUY' || initialRule?.direction === 'SELL' ? 'SPLIT' : 'BOTH'
  );
  const [bothQuantity, setBothQuantity] = useState<string>(
    initialRule?.direction === 'BOTH' && initialRule?.quantity != null
      ? String(initialRule.quantity)
      : '1'
  );
  const [bothBrokerage, setBothBrokerage] = useState<string>(
    initialRule?.direction === 'BOTH' && initialRule?.brokerage != null
      ? String(initialRule.brokerage)
      : ''
  );
  const [buyActive, setBuyActive] = useState<boolean>(
    initialRule?.direction === 'SELL' ? false : true
  );
  const [buyQuantity, setBuyQuantity] = useState<string>(
    initialRule?.direction === 'BUY' && initialRule?.quantity != null
      ? String(initialRule.quantity)
      : '1'
  );
  const [buyBrokerage, setBuyBrokerage] = useState<string>(
    initialRule?.direction === 'BUY' && initialRule?.brokerage != null
      ? String(initialRule.brokerage)
      : ''
  );
  const [sellActive, setSellActive] = useState<boolean>(
    initialRule?.direction === 'BUY' ? false : true
  );
  const [sellQuantity, setSellQuantity] = useState<string>(
    initialRule?.direction === 'SELL' && initialRule?.quantity != null
      ? String(initialRule.quantity)
      : '1'
  );
  const [sellBrokerage, setSellBrokerage] = useState<string>(
    initialRule?.direction === 'SELL' && initialRule?.brokerage != null
      ? String(initialRule.brokerage)
      : ''
  );

  const [scriptRows, setScriptRows] = useState<ScriptRuleRow[]>(() =>
    (scripts || []).map((s) => ({
      scriptId: s.id,
      shortName: s.shortName || s.symbol || s.name || 'Unnamed',
      fullName: s.fullName || s.name || '',
      exchangeCode: s.exchange?.code || s.exchangeCode || '—',
      currencySymbol: formatCurrencySymbol(s.currency?.symbol, s.currency?.code),
      marketLot: s.lotSize && s.lotSize > 0 ? s.lotSize : 1,
      mode: 'BOTH',
      bothQuantity: '1',
      bothBrokerage: '',
      buyActive: true,
      buyQuantity: '1',
      buyBrokerage: '',
      sellActive: true,
      sellQuantity: '1',
      sellBrokerage: '',
    }))
  );

  const filteredAccounts = useMemo(() => {
    const groupMatcher = appliesTo === 'CLIENT' ? 'Sundry Debtors' : 'Sundry Creditors';
    const matched = accounts.filter(
      (acc) =>
        acc.group?.name === groupMatcher ||
        acc.group?.fldGroupName === groupMatcher ||
        (appliesTo === 'CLIENT' ? acc.isDirectClient !== false : false)
    );
    return matched.length > 0 ? matched : accounts;
  }, [accounts, appliesTo]);

  const selectedScript = useMemo(
    () => (scriptId ? scripts.find((s) => s.id === scriptId) || null : null),
    [scripts, scriptId]
  );

  const handleSingleDirectionChange = (val: string) => {
    if (val === 'BOTH') {
      setSingleMode('BOTH');
    } else {
      setSingleMode('SPLIT');
      setBuyActive(true);
      setSellActive(true);
    }
  };

  const singleDirectionValue =
    singleMode === 'BOTH'
      ? 'BOTH'
      : buyActive && sellActive
      ? 'SPLIT'
      : buyActive
      ? 'BUY'
      : 'SELL';

  const singleDirectionOptions = [
    { value: 'BOTH', label: 'Both' },
    { value: 'BUY', label: 'Buy' },
    { value: 'SELL', label: 'Sell' },
    ...(singleMode === 'SPLIT' && buyActive && sellActive
      ? [{ value: 'SPLIT', label: 'Buy & Sell' }]
      : []),
  ];

  const calcPerUnit = (qStr: string, bStr: string) => {
    const q = parseFloat(qStr);
    const b = parseFloat(bStr);
    if (!isNaN(q) && q > 0 && !isNaN(b) && b >= 0) return round(b / q, 4).toFixed(4);
    return null;
  };

  const bothPerUnit = useMemo(() => calcPerUnit(bothQuantity, bothBrokerage), [bothQuantity, bothBrokerage]);
  const buyPerUnit = useMemo(() => calcPerUnit(buyQuantity, buyBrokerage), [buyQuantity, buyBrokerage]);
  const sellPerUnit = useMemo(() => calcPerUnit(sellQuantity, sellBrokerage), [sellQuantity, sellBrokerage]);

  const currSym = formatCurrencySymbol(
    selectedScript?.currency?.symbol,
    selectedScript?.currency?.code
  );

  const configuredAllCount = useMemo(
    () =>
      scriptRows.filter((r) => {
        if (r.mode === 'BOTH') {
          const b = parseFloat(String(r.bothBrokerage || '0'));
          return !isNaN(b) && b > 0;
        }
        const bBuy = r.buyActive ? parseFloat(String(r.buyBrokerage || '0')) : 0;
        const bSell = r.sellActive ? parseFloat(String(r.sellBrokerage || '0')) : 0;
        return (!isNaN(bBuy) && bBuy > 0) || (!isNaN(bSell) && bSell > 0);
      }).length,
    [scriptRows]
  );

  const isDirty = Boolean(
    (!initialRule?.id && (accountId || scriptId || bothBrokerage || buyBrokerage || sellBrokerage)) ||
      configuredAllCount > 0 ||
      (initialRule?.id &&
        (accountId !== initialRule.accountId ||
          scriptId !== initialRule.scriptId ||
          bothBrokerage !== String(initialRule.brokerage ?? '')))
  );

  const validationErrors = useMemo(() => {
    const errs: Array<{ field: string; label: string; message: string }> = [];
    if (!accountId) {
      errs.push({
        field: 'accountId',
        label: appliesTo === 'CLIENT' ? 'Client' : 'Broker',
        message: `Select a ${appliesTo.toLowerCase()} account.`,
      });
    }
    if (scope === 'SINGLE') {
      if (!scriptId) errs.push({ field: 'scriptId', label: 'Script', message: 'Select a script.' });
      if (singleMode === 'BOTH') {
        const q = parseFloat(bothQuantity);
        const b = parseFloat(bothBrokerage);
        if (isNaN(q) || q <= 0) errs.push({ field: 'bothQuantity', label: 'Quantity', message: 'Must be > 0.' });
        if (isNaN(b) || b < 0) errs.push({ field: 'bothBrokerage', label: 'Brokerage', message: 'Enter a non-negative amount.' });
      } else {
        if (!buyActive && !sellActive) {
          errs.push({ field: 'direction', label: 'Rules', message: 'Enable at least Buy or Sell.' });
        }
        if (buyActive) {
          const q = parseFloat(buyQuantity);
          const b = parseFloat(buyBrokerage);
          if (isNaN(q) || q <= 0) errs.push({ field: 'buyQuantity', label: 'Buy qty', message: 'Must be > 0.' });
          if (isNaN(b) || b < 0) errs.push({ field: 'buyBrokerage', label: 'Buy brokerage', message: 'Enter a non-negative amount.' });
        }
        if (sellActive) {
          const q = parseFloat(sellQuantity);
          const b = parseFloat(sellBrokerage);
          if (isNaN(q) || q <= 0) errs.push({ field: 'sellQuantity', label: 'Sell qty', message: 'Must be > 0.' });
          if (isNaN(b) || b < 0) errs.push({ field: 'sellBrokerage', label: 'Sell brokerage', message: 'Enter a non-negative amount.' });
        }
      }
    } else if (configuredAllCount === 0) {
      errs.push({ field: 'allScripts', label: 'Brokerage rates', message: 'Enter brokerage for at least one script.' });
    }
    return errs;
  }, [
    accountId,
    appliesTo,
    scope,
    scriptId,
    singleMode,
    bothQuantity,
    bothBrokerage,
    buyActive,
    buyQuantity,
    buyBrokerage,
    sellActive,
    sellQuantity,
    sellBrokerage,
    configuredAllCount,
  ]);

  const handleRowChange = (updatedRow: ScriptRuleRow) => {
    setScriptRows((prev) =>
      prev.map((r) => (r.scriptId === updatedRow.scriptId ? updatedRow : r))
    );
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setHasSubmitted(true);
    if (validationErrors.length > 0) return;

    setIsSubmitting(true);
    try {
      if (scope === 'SINGLE') {
        if (singleMode === 'BOTH') {
          const payload = {
            accountId,
            appliesTo,
            scope: 'SCRIPT',
            scriptId,
            direction: 'BOTH',
            quantity: parseFloat(bothQuantity),
            brokerage: parseFloat(bothBrokerage),
          };
          const url = initialRule?.id ? `/brokerages/${initialRule.id}` : '/brokerages';
          const res = await apiFetch(url, {
            method: initialRule?.id ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to save brokerage rule');
          }
          notify.success(initialRule?.id ? 'Brokerage rule updated' : 'Brokerage rule added');
          router.refresh();
          onClose();
        } else {
          const activeRules: any[] = [];
          if (buyActive) {
            activeRules.push({
              accountId,
              appliesTo,
              scope: 'SCRIPT',
              scriptId,
              direction: 'BUY',
              quantity: parseFloat(buyQuantity),
              brokerage: parseFloat(buyBrokerage),
            });
          }
          if (sellActive) {
            activeRules.push({
              accountId,
              appliesTo,
              scope: 'SCRIPT',
              scriptId,
              direction: 'SELL',
              quantity: parseFloat(sellQuantity),
              brokerage: parseFloat(sellBrokerage),
            });
          }
          const res = await apiFetch('/brokerages/bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rules: activeRules }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to save brokerage rules');
          }
          const result = await res.json();
          notify.success(`Saved ${result.count || activeRules.length} brokerage rule(s)`);
          router.refresh();
          onClose();
        }
      } else {
        const activeRules: any[] = [];
        for (const row of scriptRows) {
          if (row.mode === 'BOTH') {
            const b = parseFloat(String(row.bothBrokerage || '0'));
            const q = parseFloat(String(row.bothQuantity || '1'));
            if (!isNaN(b) && b > 0 && !isNaN(q) && q > 0) {
              activeRules.push({ accountId, appliesTo, scope: 'SCRIPT', scriptId: row.scriptId, direction: 'BOTH', quantity: q, brokerage: b });
            }
          } else {
            if (row.buyActive) {
              const b = parseFloat(String(row.buyBrokerage || '0'));
              const q = parseFloat(String(row.buyQuantity || '1'));
              if (!isNaN(b) && b > 0 && !isNaN(q) && q > 0) {
                activeRules.push({ accountId, appliesTo, scope: 'SCRIPT', scriptId: row.scriptId, direction: 'BUY', quantity: q, brokerage: b });
              }
            }
            if (row.sellActive) {
              const b = parseFloat(String(row.sellBrokerage || '0'));
              const q = parseFloat(String(row.sellQuantity || '1'));
              if (!isNaN(b) && b > 0 && !isNaN(q) && q > 0) {
                activeRules.push({ accountId, appliesTo, scope: 'SCRIPT', scriptId: row.scriptId, direction: 'SELL', quantity: q, brokerage: b });
              }
            }
          }
        }
        const res = await apiFetch('/brokerages/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rules: activeRules }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'Failed to save script brokerage rules');
        }
        const result = await res.json();
        notify.success(`Saved brokerage rules for ${result.count || activeRules.length} script(s)`);
        router.refresh();
        onClose();
      }
    } catch (err: any) {
      notify.error(err.message || 'Failed to save rules');
    } finally {
      setIsSubmitting(false);
    }
  };

  const controlsSection = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Applies to" required>
          <SegmentedControl
            fullWidth
            value={appliesTo}
            onChange={(val) => {
              setAppliesTo(val);
              setAccountId('');
            }}
            options={[
              { value: 'CLIENT', label: 'Client' },
              { value: 'BROKER', label: 'Broker' },
            ]}
          />
        </FormField>

        <FormField label={appliesTo === 'CLIENT' ? 'Client account' : 'Broker account'} required>
          <UniversalDropdown
            value={accountId}
            options={filteredAccounts.map((acc) => ({
              value: acc.id,
              label: `${acc.name || acc.fldName || 'Unnamed'} (${acc.code || acc.fldClient || acc.id.substring(0, 6)})`,
              sublabel: acc.group?.name || acc.group?.fldGroupName,
            }))}
            onChange={(val) => setAccountId(val)}
            placeholder={appliesTo === 'CLIENT' ? 'Select client' : 'Select broker'}
          />
        </FormField>
      </div>

      {!initialRule?.id && (
        <FormField label="Scope">
          <SegmentedControl
            fullWidth
            value={scope}
            onChange={(val) => setScope(val)}
            options={[
              { value: 'SINGLE', label: 'Single script' },
              { value: 'ALL', label: 'All scripts', count: configuredAllCount || undefined },
            ]}
          />
        </FormField>
      )}
    </div>
  );

  const footerContent = (
    <div className="flex items-center justify-between gap-3 w-full">
      <span className="text-[11.5px] text-[#64748B] hidden sm:inline">
        {scope === 'ALL'
          ? `${configuredAllCount} of ${scriptRows.length} scripts configured`
          : 'Ctrl+Enter to save'}
      </span>
      <div className="flex items-center gap-2 ml-auto">
        <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={handleSubmit}
          loading={isSubmitting}
          loadingText="Saving…"
        >
          {scope === 'ALL'
            ? `Save ${configuredAllCount} rule${configuredAllCount === 1 ? '' : 's'}`
            : initialRule?.id
            ? 'Update rule'
            : 'Save rule'}
        </Button>
      </div>
    </div>
  );

  if (scope === 'ALL') {
    return (
      <Drawer
        isOpen
        onClose={onClose}
        size="lg"
        dimBackdrop
        isDirty={isDirty}
        preventClose={isSubmitting}
        onSubmit={handleSubmit}
        title="Configure brokerage rules"
        subtitle="Set per-quantity brokerage rates across all scripts"
        footer={footerContent}
      >
        <div className="space-y-4">
          {hasSubmitted && <ErrorSummary errors={validationErrors} />}
          {controlsSection}
          <div className="border-t border-[#E2E8F0] pt-4">
            <AllScriptsBrokerageTable rows={scriptRows} onRowChange={handleRowChange} />
          </div>
        </div>
      </Drawer>
    );
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      isDirty={isDirty}
      preventClose={isSubmitting}
      onSubmit={handleSubmit}
      title={initialRule?.id ? 'Edit brokerage rule' : 'New brokerage rule'}
      description="Quantity-based brokerage tariff formula for a client or broker"
      footer={footerContent}
    >
      <div className="space-y-4">
        {hasSubmitted && <ErrorSummary errors={validationErrors} />}
        {controlsSection}

        <div className="border-t border-[#E2E8F0] pt-4 space-y-4">
          <FormField label="Script" required>
            <UniversalDropdown
              value={scriptId}
              options={scripts.map((s) => ({
                value: s.id,
                label: `${s.shortName || s.name} - ${s.fullName || ''}`,
                sublabel: s.exchange?.code ? `Exchange: ${s.exchange.code}` : undefined,
              }))}
              onChange={(val) => setScriptId(val)}
              placeholder="Search and select script"
            />
          </FormField>

          {selectedScript && (
            <div className="flex items-center gap-4 text-[12px] text-[#475569] bg-[#F8FAFC] px-3 py-2 rounded-[8px] border border-[#E2E8F0]">
              <span>
                Exchange: <strong className="code-mono text-[#0F172A]">{selectedScript.exchange?.code || 'N/A'}</strong>
              </span>
              <span className="text-[#CBD5E1]">|</span>
              <span>
                Market lot: <strong className="tabular-nums text-[#0F172A]">{selectedScript.lotSize || 1}</strong>
              </span>
            </div>
          )}

          <FormField label="Direction" required>
            <UniversalDropdown
              value={singleDirectionValue}
              options={singleDirectionOptions}
              onChange={handleSingleDirectionChange}
              searchable={false}
              placeholder="Select direction"
            />
          </FormField>

          {singleMode === 'BOTH' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <FormField label="Rule quantity" htmlFor="brk-bothQty" required>
                  <Input
                    id="brk-bothQty"
                    type="number"
                    step="any"
                    min="0.0001"
                    tabular
                    value={bothQuantity}
                    onChange={(e) => setBothQuantity(e.target.value)}
                    className="text-right"
                  />
                </FormField>
                <FormField label={`Brokerage (${currSym.trim() || 'unit'})`} htmlFor="brk-bothBrk" required>
                  <Input
                    id="brk-bothBrk"
                    type="number"
                    step="any"
                    min="0"
                    tabular
                    value={bothBrokerage}
                    onChange={(e) => setBothBrokerage(e.target.value)}
                    placeholder="0.00"
                    className="text-right"
                  />
                </FormField>
              </div>
              {bothPerUnit && (
                <div className="flex items-center justify-between text-[12px] px-3 py-2 rounded-[8px] bg-[#EAF0FD] text-[#1849A9]">
                  <span>Effective rate ({currSym.trim()}{bothBrokerage} ÷ {bothQuantity})</span>
                  <strong className="tabular-nums">{currSym}{bothPerUnit} / qty</strong>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {buyActive && (
                <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Badge variant="buy">Buy rule</Badge>
                    <button
                      type="button"
                      onClick={() => setBuyActive(false)}
                      className="p-1 text-[#64748B] hover:text-[#B42318] rounded cursor-pointer"
                      aria-label="Remove buy rule"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label="Rule quantity" htmlFor="brk-buyQty">
                      <Input id="brk-buyQty" type="number" step="any" min="0.0001" tabular value={buyQuantity} onChange={(e) => setBuyQuantity(e.target.value)} className="text-right" />
                    </FormField>
                    <FormField label={`Brokerage (${currSym.trim()})`} htmlFor="brk-buyBrk">
                      <Input id="brk-buyBrk" type="number" step="any" min="0" tabular value={buyBrokerage} onChange={(e) => setBuyBrokerage(e.target.value)} placeholder="0.00" className="text-right" />
                    </FormField>
                  </div>
                  {buyPerUnit && (
                    <div className="text-right text-[11.5px] text-[#475569] tabular-nums">
                      Effective: <strong className="text-[#0F172A]">{currSym}{buyPerUnit} / qty</strong>
                    </div>
                  )}
                </div>
              )}

              {sellActive && (
                <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Badge variant="sell">Sell rule</Badge>
                    <button
                      type="button"
                      onClick={() => setSellActive(false)}
                      className="p-1 text-[#64748B] hover:text-[#B42318] rounded cursor-pointer"
                      aria-label="Remove sell rule"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label="Rule quantity" htmlFor="brk-sellQty">
                      <Input id="brk-sellQty" type="number" step="any" min="0.0001" tabular value={sellQuantity} onChange={(e) => setSellQuantity(e.target.value)} className="text-right" />
                    </FormField>
                    <FormField label={`Brokerage (${currSym.trim()})`} htmlFor="brk-sellBrk">
                      <Input id="brk-sellBrk" type="number" step="any" min="0" tabular value={sellBrokerage} onChange={(e) => setSellBrokerage(e.target.value)} placeholder="0.00" className="text-right" />
                    </FormField>
                  </div>
                  {sellPerUnit && (
                    <div className="text-right text-[11.5px] text-[#475569] tabular-nums">
                      Effective: <strong className="text-[#0F172A]">{currSym}{sellPerUnit} / qty</strong>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2">
                {!buyActive && (
                  <Button type="button" size="sm" variant="secondary" onClick={() => setBuyActive(true)}>
                    <Plus className="w-3.5 h-3.5" /> Add buy rule
                  </Button>
                )}
                {!sellActive && (
                  <Button type="button" size="sm" variant="secondary" onClick={() => setSellActive(true)}>
                    <Plus className="w-3.5 h-3.5" /> Add sell rule
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
