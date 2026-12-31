'use client';

import React from 'react';
import { Scale, CheckCircle2, AlertTriangle } from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatDateToDDMMMYYYY } from '@/utils/dateUtils';
import { TableFooterBar } from '@/components/ui/TableFooterBar';

export interface SettlementSummaryRowLike {
  accountId?: string;
  brokerId?: string;
  accountCode?: string;
  brokerCode?: string;
  accountName?: string;
  brokerName?: string;
  netAmount: number;
  type: 'Dr' | 'Cr' | 'Nil' | string;
  ledgerBalance?: number;
  finalAmount?: number;
}

interface SettlementBalanceSheetProps {
  settlementName: string;
  fromDate: string;
  toDate: string;
  clientRows: SettlementSummaryRowLike[];
  brokerRows?: SettlementSummaryRowLike[];
  brokerageAccountRow?: {
    code: string;
    name: string;
    netAmount: number;
    debit: number;
    credit: number;
  };
  reconciliation?: {
    isBalanced: boolean;
    imbalanceDelta: number;
    firmNetRealizedProfit: number;
  };
}

function fmtSigned(val: number | null | undefined) {
  if (val === null || val === undefined || Math.abs(val) < 0.005) return '0.00';
  return Number(Math.abs(val)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDrCr(val: number | null | undefined): string {
  if (val === null || val === undefined || Math.abs(val) < 0.005) return '—';
  return `${fmtSigned(val)} ${val >= 0 ? 'Cr' : 'Dr'}`;
}

export function SettlementBalanceSheetTable({
  settlementName,
  fromDate,
  toDate,
  clientRows = [],
  brokerRows = [],
  brokerageAccountRow,
  reconciliation,
}: SettlementBalanceSheetProps) {
  const sortAlpha = (a: { name: string; code: string }, b: { name: string; code: string }) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) ||
    a.code.localeCompare(b.code, undefined, { sensitivity: 'base', numeric: true });

  const clients = clientRows
    .map((c) => {
      const code = c.accountCode || '';
      const name = c.accountName || '';
      const absNet = Math.abs(c.netAmount || 0);
      const debit = c.type === 'Dr' ? absNet : 0;
      const credit = c.type === 'Cr' ? absNet : 0;
      const accountBalance = c.ledgerBalance ?? 0;
      const finalAmount = c.finalAmount ?? accountBalance + (c.netAmount || 0);
      return { id: `C-${c.accountId || code}`, code, name, accountBalance, debit, credit, finalAmount };
    })
    .sort(sortAlpha);

  const brokers = brokerRows
    .map((b) => {
      const code = b.brokerCode || '';
      const name = b.brokerName || '';
      const absNet = Math.abs(b.netAmount || 0);
      const debit = b.type === 'Dr' ? absNet : 0;
      const credit = b.type === 'Cr' ? absNet : 0;
      const accountBalance = b.ledgerBalance ?? 0;
      const finalAmount = b.finalAmount ?? accountBalance + (b.netAmount || 0);
      return { id: `B-${b.brokerId || code}`, code, name, accountBalance, debit, credit, finalAmount };
    })
    .sort(sortAlpha);

  const clientTotals = clients.reduce(
    (acc, r) => ({
      accountBalance: acc.accountBalance + r.accountBalance,
      debit: acc.debit + r.debit,
      credit: acc.credit + r.credit,
      finalAmount: acc.finalAmount + r.finalAmount,
    }),
    { accountBalance: 0, debit: 0, credit: 0, finalAmount: 0 }
  );

  const brokerTotals = brokers.reduce(
    (acc, r) => ({
      accountBalance: acc.accountBalance + r.accountBalance,
      debit: acc.debit + r.debit,
      credit: acc.credit + r.credit,
      finalAmount: acc.finalAmount + r.finalAmount,
    }),
    { accountBalance: 0, debit: 0, credit: 0, finalAmount: 0 }
  );

  // Use real backend brokerageAccountRow (ZZZ); fallback only if absent from legacy response
  const zzzDebit = brokerageAccountRow?.debit ?? 0;
  const zzzCredit = brokerageAccountRow?.credit ?? 0;
  const zzzNet = brokerageAccountRow?.netAmount ?? 0;
  const zzzCode = brokerageAccountRow?.code || 'ZZZ';
  const zzzName = brokerageAccountRow?.name || 'Brokerage Account';

  const grandTotals = {
    accountBalance: clientTotals.accountBalance + brokerTotals.accountBalance,
    debit: clientTotals.debit + brokerTotals.debit + zzzDebit,
    credit: clientTotals.credit + brokerTotals.credit + zzzCredit,
    finalAmount: clientTotals.finalAmount + brokerTotals.finalAmount + zzzNet,
  };

  const isBalanced = reconciliation
    ? reconciliation.isBalanced
    : Math.abs(grandTotals.debit - grandTotals.credit) < 0.01;

  const displayRange = `${formatDateToDDMMMYYYY(fromDate) || fromDate} – ${formatDateToDDMMMYYYY(toDate) || toDate}`;

  const renderSectionRow = (row: {
    id: string;
    name: string;
    code: string;
    accountBalance: number;
    debit: number;
    credit: number;
    finalAmount: number;
  }) => (
    <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
      <td className="py-2 px-4 font-sans font-medium text-slate-900 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <span>{row.name}</span>
          {row.code && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200/80">
              {row.code}
            </span>
          )}
        </div>
      </td>
      <td className="py-2 px-4 text-right font-mono text-slate-700 whitespace-nowrap">
        {fmtDrCr(row.accountBalance)}
      </td>
      <td className="py-2 px-4 text-right font-mono font-medium text-slate-900 whitespace-nowrap">
        {row.debit > 0.005 ? fmtSigned(row.debit) : '—'}
      </td>
      <td className="py-2 px-4 text-right font-mono font-medium text-slate-900 whitespace-nowrap">
        {row.credit > 0.005 ? fmtSigned(row.credit) : '—'}
      </td>
      <td className="py-2 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
        {fmtDrCr(row.finalAmount)}
      </td>
    </tr>
  );

  return (
    <div className="w-full flex flex-col flex-1 min-h-0 bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
      {/* Compact Header Strip */}
      <div className="shrink-0 px-4 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#2652C8]" />
          <span className="text-xs font-bold text-slate-900">
            {settlementName || 'Futures Settlement'}
          </span>
          <span className="text-[11px] font-mono text-slate-500">· {displayRange}</span>
        </div>

        <div
          className={cn(
            'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border',
            isBalanced
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          )}
        >
          {isBalanced ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Balanced Equilibrium</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Variance: {fmtSigned(reconciliation?.imbalanceDelta ?? grandTotals.debit - grandTotals.credit)}</span>
            </>
          )}
        </div>
      </div>

      {/* Scrollable Statement Table */}
      <div className="fin-table-scroll">
        <table className="data-table data-table-dense w-full text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
            <tr className="whitespace-nowrap">
              <th className="py-2.5 px-4 text-left">Account Name</th>
              <th className="py-2.5 px-4 text-right">Account Balance</th>
              <th className="py-2.5 px-4 text-right">Debit</th>
              <th className="py-2.5 px-4 text-right">Credit</th>
              <th className="py-2.5 px-4 text-right">Final Amount</th>
            </tr>
          </thead>
          <tbody>
            {/* 1. Clients Section */}
            {clients.length > 0 && (
              <>
                <tr className="bg-slate-100/70 border-y border-slate-200/80">
                  <td colSpan={5} className="py-1.5 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Clients ({clients.length})
                  </td>
                </tr>
                {clients.map(renderSectionRow)}
                <tr className="bg-slate-50 border-t border-slate-300 font-semibold text-slate-900">
                  <td className="py-2 px-4 font-sans">Clients Total</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtDrCr(clientTotals.accountBalance)}</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtSigned(clientTotals.debit)}</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtSigned(clientTotals.credit)}</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtDrCr(clientTotals.finalAmount)}</td>
                </tr>
              </>
            )}

            {/* 2. Brokers Section */}
            {brokers.length > 0 && (
              <>
                <tr className="bg-slate-100/70 border-y border-slate-200/80">
                  <td colSpan={5} className="py-1.5 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Brokers ({brokers.length})
                  </td>
                </tr>
                {brokers.map(renderSectionRow)}
                <tr className="bg-slate-50 border-t border-slate-300 font-semibold text-slate-900">
                  <td className="py-2 px-4 font-sans">Brokers Total</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtDrCr(brokerTotals.accountBalance)}</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtSigned(brokerTotals.debit)}</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtSigned(brokerTotals.credit)}</td>
                  <td className="py-2 px-4 text-right font-mono">{fmtDrCr(brokerTotals.finalAmount)}</td>
                </tr>
              </>
            )}

            {/* 3. Brokerage Account (ZZZ) Difference Row */}
            <tr className="bg-blue-50/50 hover:bg-blue-50/70 border-t border-blue-200/80 font-semibold text-[#2652C8]">
              <td className="py-2.5 px-4 font-sans whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <span>{zzzName}</span>
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-blue-100 text-[#2652C8] border border-blue-200">
                    {zzzCode}
                  </span>
                </div>
              </td>
              <td className="py-2.5 px-4 text-right font-mono text-slate-400">—</td>
              <td className="py-2.5 px-4 text-right font-mono">{zzzDebit > 0.005 ? fmtSigned(zzzDebit) : '—'}</td>
              <td className="py-2.5 px-4 text-right font-mono">{zzzCredit > 0.005 ? fmtSigned(zzzCredit) : '—'}</td>
              <td className="py-2.5 px-4 text-right font-mono">{fmtDrCr(zzzNet)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Unified Grand Total Footer */}
      <TableFooterBar
        left={
          <span>
            Accounts: <strong className="text-slate-900">{clients.length + brokers.length}</strong>{' '}
            <span className="text-slate-500">({clients.length} clients · {brokers.length} brokers)</span>
          </span>
        }
        right={
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
              Bal: <strong>{fmtDrCr(grandTotals.accountBalance)}</strong>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-900">
              Dr: <strong>{fmtSigned(grandTotals.debit)}</strong>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-900">
              Cr: <strong>{fmtSigned(grandTotals.credit)}</strong>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 text-slate-900 font-semibold">
              Final: <strong>{fmtDrCr(grandTotals.finalAmount)}</strong>
            </span>
          </div>
        }
      />
    </div>
  );
}
