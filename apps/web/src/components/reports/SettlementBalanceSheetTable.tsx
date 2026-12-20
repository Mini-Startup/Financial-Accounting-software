'use client';

import React from 'react';
import { Scale, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatDisplayDateRange, formatMoney, EMPTY_PLACEHOLDER } from '@/utils/formatters';
import type { ClientSummaryRow } from './ClientSummarySection';
import type { BrokerSummaryRow } from './BrokerSummarySection';

interface SettlementBalanceSheetProps {
  settlementName: string;
  fromDate: string;
  toDate: string;
  clientRows: ClientSummaryRow[];
  brokerRows?: BrokerSummaryRow[];
  isBalanced?: boolean;
  imbalanceDelta?: number;
  viewMode?: 'CLIENT' | 'BROKER';
}

export function SettlementBalanceSheetTable({
  settlementName,
  fromDate,
  toDate,
  clientRows = [],
  brokerRows = [],
  isBalanced,
  imbalanceDelta,
}: SettlementBalanceSheetProps) {
  const rawRows = [
    ...clientRows.map((c) => ({
      id: `CLIENT-${c.accountId}`,
      role: 'CLIENT' as const,
      code: c.accountCode,
      name: c.accountName,
      netAmount: Math.abs(c.netAmount),
      type: c.type,
    })),
    ...brokerRows.map((b) => ({
      id: `BROKER-${b.brokerId}`,
      role: 'BROKER' as const,
      code: b.brokerCode,
      name: b.brokerName,
      netAmount: Math.abs(b.netAmount),
      type: b.type,
    })),
  ].sort(
    (a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) ||
      a.code.localeCompare(b.code, undefined, { sensitivity: 'base', numeric: true })
  );

  let sumDebit = 0;
  let sumCredit = 0;

  const rowsWithDebitsCredits = rawRows.map((r) => {
    const debit = r.type === 'Dr' ? r.netAmount : null;
    const credit = r.type === 'Cr' ? r.netAmount : null;
    if (debit) sumDebit += debit;
    if (credit) sumCredit += credit;
    return { ...r, debit, credit };
  });

  // Balancing Brokerage Account (ZZZZ) plug difference
  const variance = Math.round((sumDebit - sumCredit) * 100) / 100;
  let brokerageDebit: number | null = null;
  let brokerageCredit: number | null = null;

  if (variance > 0) {
    brokerageCredit = variance;
    sumCredit += variance;
  } else if (variance < 0) {
    brokerageDebit = Math.abs(variance);
    sumDebit += Math.abs(variance);
  }

  // Verify actual post-plug totals AND backend reconciliation flag before claiming balanced
  const computedDelta = Math.round((sumDebit - sumCredit) * 100) / 100;
  const actuallyBalanced =
    Math.abs(computedDelta) < 0.01 && (isBalanced === undefined ? true : isBalanced);
  const displayDelta =
    imbalanceDelta !== undefined && !isBalanced ? imbalanceDelta : computedDelta;

  const fmtNum = (val: number | null | undefined) =>
    val === null || val === undefined
      ? EMPTY_PLACEHOLDER
      : formatMoney(val, null, { showSymbol: false, decimals: 2 });

  return (
    <div className="bg-white rounded-[12px] border border-[#E2E8F0] overflow-hidden">
      <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Scale className="w-4 h-4 text-[#64748B] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-[#0F172A] truncate">
              {settlementName || 'Settlement'} · {formatDisplayDateRange(fromDate, toDate)}
            </h3>
            <p className="text-[12px] text-[#64748B]">
              Combined client &amp; broker clearing sheet (settled via Brokerage Account)
            </p>
          </div>
        </div>

        {actuallyBalanced ? (
          <Badge variant="success">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Balanced
          </Badge>
        ) : (
          <Badge variant="danger">
            <AlertTriangle className="w-3 h-3 mr-1" />
            Imbalance: {formatMoney(displayDelta, null, { showSymbol: false })}
          </Badge>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[#475569] font-semibold uppercase text-[11px] tracking-[0.04em] select-none">
              <th className="py-2.5 px-4 text-left">Account</th>
              <th className="py-2.5 px-3 text-left">Code</th>
              <th className="py-2.5 px-3 text-right">Debit (Dr)</th>
              <th className="py-2.5 px-4 text-right">Credit (Cr)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rowsWithDebitsCredits.map((row) => (
              <tr key={row.id} className="hover:bg-[#F1F5F9]/60 transition-colors">
                <td className="py-2 px-4 font-medium text-[#0F172A]">
                  <div className="flex items-center gap-2">
                    <span>{row.name}</span>
                    <Badge variant={row.role === 'CLIENT' ? 'info' : 'category'}>
                      {row.role === 'CLIENT' ? 'Client' : 'Broker'}
                    </Badge>
                  </div>
                </td>
                <td className="py-2 px-3 font-mono text-[12px] text-[#64748B]">
                  {row.code}
                </td>
                <td className="py-2 px-3 text-right tabular-nums font-medium text-[#B42318]">
                  {row.debit !== null ? fmtNum(row.debit) : EMPTY_PLACEHOLDER}
                </td>
                <td className="py-2 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                  {row.credit !== null ? fmtNum(row.credit) : EMPTY_PLACEHOLDER}
                </td>
              </tr>
            ))}

            {/* Brokerage Account balancing entry */}
            <tr className="bg-[#EAF0FD]/50 border-t border-[#CBD5E1] font-medium">
              <td className="py-2.5 px-4 text-[#2358D5]">Brokerage Account</td>
              <td className="py-2.5 px-3 font-mono text-[12px] text-[#2358D5]">ZZZZ</td>
              <td className="py-2.5 px-3 text-right tabular-nums text-[#2358D5]">
                {brokerageDebit !== null ? fmtNum(brokerageDebit) : EMPTY_PLACEHOLDER}
              </td>
              <td className="py-2.5 px-4 text-right tabular-nums text-[#2358D5]">
                {brokerageCredit !== null ? fmtNum(brokerageCredit) : EMPTY_PLACEHOLDER}
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr className="bg-[#F8FAFC] border-t border-[#CBD5E1] font-semibold text-[#0F172A]">
              <td className="py-2.5 px-4 text-[12px] uppercase tracking-[0.04em] text-[#475569]">
                Total
              </td>
              <td className="py-2.5 px-3" />
              <td className="py-2.5 px-3 text-right tabular-nums">{fmtNum(sumDebit)}</td>
              <td className="py-2.5 px-4 text-right tabular-nums">{fmtNum(sumCredit)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
