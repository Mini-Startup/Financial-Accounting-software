'use client';

import React from 'react';
import { Plus, AlertTriangle, CheckCircle2, Edit3 } from 'lucide-react';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { generateElecFnoSecurityName } from './tradeImportHelpers';
import type { ElecFnoParsedTrade } from '../../lib/tradeParser';
import {
  calculateTradeRates,
  calculateBrokerBrokerage,
  resolveClientRule,
  round,
} from '@/utils/brokerage';
import { formatDateToDDMMYY } from '@/utils/dateUtils';

export interface ElecTableRowProps {
  row: ElecFnoParsedTrade;
  mainIdx: number;
  relativeIdx: number;
  elecFnoCurrentPage: number;
  elecFnoPageSize: number;
  val: {
    isValid: boolean;
    errors: string[];
    resolvedClientId?: string;
    resolvedScriptId?: string;
    resolvedExchangeId?: string;
    resolvedCurrencyId?: string;
    dealerCode?: string;
  };
  scripts: any[];
  brokerages?: any[];
  isValidatingMasterData?: boolean;
  onToggleRow: (mainIdx: number) => void;
  onSelectRow: (mainIdx: number) => void;
  onDoubleClickClient: (code: string) => void;
  onDoubleClickScript: (
    shortName: string,
    fullName: string,
    exchangeCode: string,
    marketLot?: any,
    currencyCode?: string
  ) => void;
  onDoubleClickExchange: (code: string) => void;
  onDoubleClickCurrency: (code: string) => void;
}

export function ElecTableRow({
  row,
  mainIdx,
  relativeIdx,
  elecFnoCurrentPage,
  elecFnoPageSize,
  val,
  scripts,
  brokerages,
  isValidatingMasterData = false,
  onToggleRow,
  onSelectRow,
  onDoubleClickClient,
  onDoubleClickScript,
  onDoubleClickExchange,
  onDoubleClickCurrency,
}: ElecTableRowProps) {
  const scriptObj = scripts.find(
    (s) => s.shortName.toUpperCase() === (row.tickCode || '').toUpperCase()
  );
  const generatedSecurityName = generateElecFnoSecurityName(row, scriptObj);

  const isMappedScript = Boolean(val.resolvedScriptId);
  const displaySecName = generatedSecurityName || row.securityName || row.tickCode || '—';

  const isBuy = (row.buySellFlag || '').toUpperCase().startsWith('B') || row.buySellFlag === '1';
  const side: 'BUY' | 'SELL' = isBuy ? 'BUY' : 'SELL';

  const cleanTradeDate = row.tradeDate ? formatDateToDDMMYY(row.tradeDate) : '—';
  const cleanExpiryDate = row.expiryDate ? formatDateToDDMMYY(row.expiryDate) : '—';

  // ── Calculation ──────────────────────────────────────────────────────────
  const qtyNum = Math.abs(parseFloat(String(row.qty || 0))) || 0;
  const priceNum = parseFloat(String(row.price || 0)) || 0;
  const lotNum =
    row.marketLot && parseFloat(String(row.marketLot)) > 0
      ? parseFloat(String(row.marketLot))
      : 1;

  const brokerChargesSum = calculateBrokerBrokerage(
    row.clnCommission ? parseFloat(String(row.clnCommission)) : 0,
    row.clnExCharges ? parseFloat(String(row.clnExCharges)) : 0,
    row.clnCharges1 ? parseFloat(String(row.clnCharges1)) : 0,
    row.clnCharges2 ? parseFloat(String(row.clnCharges2)) : 0
  );

  const clientRule = resolveClientRule(
    brokerages,
    val.resolvedClientId,
    val.resolvedScriptId,
    side
  );

  const calc = calculateTradeRates({
    rate: priceNum,
    quantity: qtyNum,
    marketLot: lotNum,
    side,
    clientRule: clientRule
      ? {
          quantity: clientRule.quantity,
          brokerage: clientRule.brokerage,
          direction: clientRule.direction as any,
        }
      : null,
    brokerBrokerage: brokerChargesSum,
  });

  const displayMktValue =
    row.mktValue && parseFloat(String(row.mktValue)) > 0
      ? parseFloat(String(row.mktValue))
      : calc.marketValue;

  const clientRate = calc.clientRate;
  const brokerRate = calc.brokerRate;

  return (
    <tr
      onClick={() => onSelectRow(mainIdx)}
      className={`group hover:bg-slate-50 transition-colors cursor-pointer ${
        !val.isValid && !isValidatingMasterData ? 'bg-rose-50/20' : ''
      }`}
    >
      {/* Checkbox column */}
      <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
        <CustomCheckbox
          checked={row.selected === true}
          onChange={() => onToggleRow(mainIdx)}
        />
      </td>

      {/* 1. # */}
      <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px]">
        {(elecFnoCurrentPage - 1) * elecFnoPageSize + relativeIdx + 1}
      </td>

      {/* 2. Trade Date */}
      <td className="py-3 px-3 font-mono text-slate-700">{cleanTradeDate}</td>

      {/* 3. Security Name */}
      <td className="py-3 px-3">
        {isMappedScript || isValidatingMasterData ? (
          <div className="font-semibold text-slate-800" title={displaySecName}>
            {displaySecName}
          </div>
        ) : (
          <div
            className="font-serif italic font-semibold text-rose-600 flex items-center gap-1.5"
            title="Unmapped script raw name"
          >
            <span>{displaySecName}</span>
            <span className="not-italic text-[10px] px-1.5 py-0.2 bg-rose-100 text-rose-700 font-sans rounded font-bold">
              Unmapped
            </span>
          </div>
        )}
      </td>

      {/* 4. Client */}
      <td className="py-3 px-3">
        {val.resolvedClientId || isValidatingMasterData ? (
          <div>
            <span className="font-bold text-slate-800 font-mono">{row.clientCode}</span>
            {row.substituteClientCode && (
              <span className="block text-[10px] text-blue-600 font-mono font-medium" title={`Swapped from substitute client ${row.substituteClientCode}`}>
                via {row.substituteClientCode}
              </span>
            )}
          </div>
        ) : (
          <div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDoubleClickClient(row.clientCode);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors"
              title={row.substituteClientCode ? `Unmapped client '${row.clientCode}' (swapped from ${row.substituteClientCode}). Click to create.` : 'Unmapped client. Click to create.'}
            >
              <span>{row.clientCode || 'Missing'}</span>
              <Plus className="w-3 h-3" />
            </button>
            {row.substituteClientCode && (
              <span className="block text-[10px] text-blue-600 font-mono font-medium" title={`Swapped from substitute client ${row.substituteClientCode}`}>
                via {row.substituteClientCode}
              </span>
            )}
          </div>
        )}
      </td>

      {/* 5. Expiry Date */}
      <td className="py-3 px-3 font-mono text-slate-600">{cleanExpiryDate}</td>

      {/* 6. Side */}
      <td className="py-3 px-3 text-center">
        <span
          className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
            isBuy ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
          }`}
        >
          {isBuy ? 'BUY' : 'SELL'}
        </span>
      </td>

      {/* 7. Qty */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
        {Number(row.qty).toLocaleString()}
      </td>

      {/* 8. Mkt Value */}
      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-700">
        {Number(displayMktValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}
      </td>

      {/* 9. Price - Highlighted */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 bg-slate-100/90 group-hover:bg-slate-200/60 border-l border-r border-slate-200/80">
        {Number(row.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
      </td>

      {/* 10. Client Rate - Highlighted */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 bg-slate-100/90 group-hover:bg-slate-200/60 border-r border-slate-200/80">
        {clientRate.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
        })}
      </td>

      {/* 11. Broker Rate - Highlighted */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 bg-slate-100/90 group-hover:bg-slate-200/60 border-r border-slate-200/80">
        {brokerRate.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
        })}
      </td>

      {/* 12. Client Brokerage - Highlighted */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 bg-slate-100/90 group-hover:bg-slate-200/60 border-r border-slate-200/80">
        {calc.clientBrokerage > 0 ? calc.clientBrokerage.toFixed(2) : '0.00'}
      </td>

      {/* 13. Broker Brokerage - Highlighted */}
      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 bg-slate-100/90 group-hover:bg-slate-200/60 border-r border-slate-200/80">
        {calc.brokerBrokerage > 0 ? calc.brokerBrokerage.toFixed(2) : '0.00'}
      </td>

      {/* 14. Tick / Short Code */}
      <td className="py-3 px-3 font-mono">
        {val.resolvedScriptId || isValidatingMasterData ? (
          <span className="font-bold text-slate-800">{row.tickCode}</span>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDoubleClickScript(
                row.tickCode,
                row.securityName || row.tickCode,
                row.marketCode,
                row.marketLot,
                row.currencyCode
              );
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-700 hover:bg-rose-200"
          >
            <span>{row.tickCode}</span>
            <Plus className="w-3 h-3" />
          </button>
        )}
      </td>

      {/* 15. Market Lot */}
      <td className="py-3 px-3 text-right font-mono text-slate-600">
        {row.marketLot ? Number(row.marketLot).toLocaleString() : '—'}
      </td>

      {/* 16. Call/Put */}
      <td className="py-3 px-3 font-semibold text-slate-700">{row.callPut || 'Future'}</td>

      {/* 17. Strike Price */}
      <td className="py-3 px-3 text-right font-mono text-slate-600">
        {row.strikePrice ? Number(row.strikePrice).toLocaleString() : '—'}
      </td>

      {/* 18. Bloomberg */}
      <td className="py-3 px-3 font-mono text-slate-600">{row.bloombergCode || '—'}</td>

      {/* 19. Commission */}
      <td className="py-3 px-3 text-right font-mono text-slate-600">
        {row.clnCommission ? Number(row.clnCommission).toFixed(2) : '—'}
      </td>

      {/* 20. Ex Charges */}
      <td className="py-3 px-3 text-right font-mono text-slate-600">
        {row.clnExCharges ? Number(row.clnExCharges).toFixed(2) : '—'}
      </td>

      {/* 21. Charges 1 */}
      <td className="py-3 px-3 text-right font-mono text-slate-600">
        {row.clnCharges1 ? Number(row.clnCharges1).toFixed(2) : '—'}
      </td>

      {/* 22. Charges 2 */}
      <td className="py-3 px-3 text-right font-mono text-slate-600">
        {row.clnCharges2 ? Number(row.clnCharges2).toFixed(2) : '—'}
      </td>

      {/* 23. Status */}
      <td className="py-3 px-3 text-center">
        {val.isValid ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Valid</span>
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700"
            title={val.errors.join(', ')}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
            <span>Error ({val.errors.length})</span>
          </span>
        )}
      </td>

      {/* 24. Edit Action */}
      <td className="py-3 px-3 text-center">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelectRow(mainIdx);
          }}
          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-md transition-colors"
          title="Inspect / Edit Row"
        >
          <Edit3 className="w-4 h-4" />
        </button>
      </td>

      {/* 25. Trade Time (moved to end) */}
      <td className="py-3 px-3 font-mono text-slate-600">{row.tradeTime || '—'}</td>

      {/* 26. Dealer Code (moved to end) */}
      <td className="py-3 px-3 font-mono text-slate-600">{val.dealerCode || '-'}</td>

      {/* 27. Exchange (moved to end) */}
      <td className="py-3 px-3">
        {val.resolvedExchangeId || isValidatingMasterData ? (
          <span className="font-mono font-bold text-slate-800">{row.marketCode || '—'}</span>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDoubleClickExchange(row.marketCode);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors border border-rose-200"
            title={`Unmapped Exchange '${row.marketCode}'. Click to add to database.`}
          >
            <span>{row.marketCode || 'Missing'}</span>
            <Plus className="w-3 h-3" />
          </button>
        )}
      </td>

      {/* 28. Curr (moved to end) */}
      <td className="py-3 px-3">
        {val.resolvedCurrencyId || isValidatingMasterData ? (
          <span className="font-mono text-slate-700 font-bold">{row.currencyCode || 'USD'}</span>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDoubleClickCurrency(row.currencyCode || 'USD');
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors"
            title="Unmapped currency. Click to add."
          >
            <span>{row.currencyCode || 'USD'}</span>
            <Plus className="w-3 h-3" />
          </button>
        )}
      </td>

      {/* 29. Del Month (moved to end) */}
      <td className="py-3 px-3 font-mono text-slate-600">{row.delMonth || '—'}</td>
    </tr>
  );
}
