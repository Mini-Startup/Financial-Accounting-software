'use client';

import { useState } from 'react';
import { CheckCircle2, AlertTriangle, FileSpreadsheet, ExternalLink, Replace, CheckSquare } from 'lucide-react';
import { generateElecFnoSecurityName } from './tradeImportHelpers';
import { TradeRowDrawer } from './TradeRowDrawer';
import { CustomCheckbox } from '../ui/CustomCheckbox';
import { CustomSelect } from '../ui/CustomSelect';
import { FindAndReplace, type FindAndReplaceColumn } from '../ui/FindAndReplace';
import type { ElecFnoParsedTrade } from '../../lib/tradeParser';
import { splitSearchTokens } from '@/utils/tableFilter';
import { ElecTableRow } from './ElecTableRow';

interface ElecPreviewTableProps {
  elecFnoPreviewRows: ElecFnoParsedTrade[];
  setElecFnoPreviewRows: React.Dispatch<React.SetStateAction<ElecFnoParsedTrade[]>>;
  clients: any[];
  exchanges: any[];
  scripts: any[];
  brokerages?: any[];
  getElecFnoRowValidation: (row: ElecFnoParsedTrade) => {
    isValid: boolean;
    errors: string[];
    resolvedClientId?: string;
    resolvedScriptId?: string;
    resolvedExchangeId?: string;
    resolvedCurrencyId?: string;
    dealerCode?: string;
  };
  searchQuery: string;
  searchColumn: string;
  exactMatch: boolean;
  showValidOnly: boolean;
  statusFilter: string;
  elecFnoCurrentPage: number;
  setElecFnoCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  elecFnoPageSize: number;
  setElecFnoPageSize: React.Dispatch<React.SetStateAction<number>>;
  elecFnoDebugSample?: string;
  isValidatingMasterData?: boolean;
  onDoubleClickClient: (code: string) => void;
  onDoubleClickScript: (shortName: string, fullName: string, exchangeCode: string, marketLot?: any, currencyCode?: string) => void;
  onDoubleClickExchange: (code: string) => void;
  onDoubleClickCurrency: (code: string) => void;
}

export function ElecPreviewTable({
  elecFnoPreviewRows,
  setElecFnoPreviewRows,
  clients,
  exchanges,
  scripts,
  brokerages,
  getElecFnoRowValidation,
  searchQuery,
  searchColumn,
  exactMatch,
  showValidOnly,
  statusFilter,
  elecFnoCurrentPage,
  setElecFnoCurrentPage,
  elecFnoPageSize,
  setElecFnoPageSize,
  elecFnoDebugSample,
  isValidatingMasterData = false,
  onDoubleClickClient,
  onDoubleClickScript,
  onDoubleClickExchange,
  onDoubleClickCurrency,
}: ElecPreviewTableProps) {
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);

  const activeElecFnoRows = elecFnoPreviewRows.filter((r) => !r.typeCode.toUpperCase().includes('X'));
  const excludedElecFnoRows = elecFnoPreviewRows.filter((r) => r.typeCode.toUpperCase().includes('X'));

  const filteredElecFnoRows = activeElecFnoRows.filter((row) => {
    const val = getElecFnoRowValidation(row);

    if (showValidOnly && !val.isValid) return false;
    if (statusFilter === 'VALID' && !val.isValid) return false;
    if (statusFilter === 'INVALID' && val.isValid) return false;
    if (statusFilter === 'UNMAPPED_CLIENT' && val.resolvedClientId) return false;
    if (statusFilter === 'UNMAPPED_SCRIPT' && val.resolvedScriptId) return false;
    if (statusFilter === 'UNMAPPED_EXCHANGE' && val.resolvedExchangeId) return false;

    if (!searchQuery.trim()) return true;
    const tokens = splitSearchTokens(searchQuery);
    if (tokens.length === 0) return true;

    const scriptObj = scripts.find((s) => s.shortName.toUpperCase() === (row.tickCode || '').toUpperCase());
    const secName = generateElecFnoSecurityName(row, scriptObj) || row.securityName || '';

    const matches = (fieldVal: string | number | null | undefined) => {
      if (fieldVal === null || fieldVal === undefined) return false;
      const target = String(fieldVal).toLowerCase();
      if (exactMatch) {
        return tokens.some((token) => target === token);
      }
      return tokens.some((token) => target.includes(token));
    };

    if (searchColumn === 'clientCode') return matches(row.clientCode);
    if (searchColumn === 'dealerCode') return matches(val.dealerCode);
    if (searchColumn === 'tickCode') return matches(row.tickCode);
    if (searchColumn === 'securityName') return matches(secName);
    if (searchColumn === 'marketCode') return matches(row.marketCode);
    if (searchColumn === 'orderId') return matches(row.exchOrderId);
    if (searchColumn === 'tradeDate') return matches(row.tradeDate);
    if (searchColumn === 'quantity') return matches(row.qty);
    if (searchColumn === 'price') return matches(row.price);

    return (
      matches(row.clientCode) ||
      matches(val.dealerCode) ||
      matches(row.tickCode) ||
      matches(secName) ||
      matches(row.marketCode) ||
      matches(row.exchOrderId) ||
      matches(row.tradeDate) ||
      matches(row.qty) ||
      matches(row.price)
    );
  });

  const totalElecFnoPages = Math.max(1, Math.ceil(filteredElecFnoRows.length / elecFnoPageSize));
  const safeElecFnoPage = Math.min(elecFnoCurrentPage, totalElecFnoPages);
  const paginatedElecFnoRows = filteredElecFnoRows.slice(
    (safeElecFnoPage - 1) * elecFnoPageSize,
    safeElecFnoPage * elecFnoPageSize
  );

  const handleCellChange = (index: number, field: keyof ElecFnoParsedTrade, value: string) => {
    setElecFnoPreviewRows((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const selectedRowObj = selectedRowIndex !== null ? elecFnoPreviewRows[selectedRowIndex] : null;
  const selectedRowValidation = selectedRowObj ? getElecFnoRowValidation(selectedRowObj) : undefined;

  const [showFindAndReplace, setShowFindAndReplace] = useState(false);

  // Selection calculations (default: deselected)
  const selectedCount = activeElecFnoRows.filter((r) => r.selected === true).length;
  const isAllFilteredSelected =
    filteredElecFnoRows.length > 0 && filteredElecFnoRows.every((r) => r.selected === true);

  const handleToggleSelectAll = () => {
    const target = !isAllFilteredSelected;
    const filteredSet = new Set(filteredElecFnoRows);
    setElecFnoPreviewRows((prev) =>
      prev.map((r) => {
        if (filteredSet.has(r)) {
          return { ...r, selected: target };
        }
        return r;
      })
    );
  };

  const handleToggleRow = (mainIdx: number) => {
    setElecFnoPreviewRows((prev) => {
      const copy = [...prev];
      const current = copy[mainIdx].selected === true;
      copy[mainIdx] = { ...copy[mainIdx], selected: !current };
      return copy;
    });
  };

  const handleSelectAllValid = () => {
    setElecFnoPreviewRows((prev) =>
      prev.map((r) => {
        const val = getElecFnoRowValidation(r);
        return { ...r, selected: val.isValid };
      })
    );
  };

  const handleDeselectAll = () => {
    setElecFnoPreviewRows((prev) => prev.map((r) => ({ ...r, selected: false })));
  };

  const findAndReplaceColumns: FindAndReplaceColumn[] = [
    { key: 'clientCode', label: 'Client Code' },
    { key: 'tickCode', label: 'Tick / Script Code' },
    { key: 'marketCode', label: 'Exchange / Market Code' },
    { key: 'securityName', label: 'Security Name' },
    { key: 'tradeDate', label: 'Trade Date' },
    { key: 'expiryDate', label: 'Expiry Date' },
    { key: 'qty', label: 'Quantity' },
    { key: 'price', label: 'Price' },
    { key: 'exchOrderId', label: 'Exchange Order ID' },
  ];

  const handleReplaceOne = (rowIndex: number, columnKey: string, newValue: string) => {
    handleCellChange(rowIndex, columnKey as keyof ElecFnoParsedTrade, newValue);
  };

  const handleReplaceAll = (columnKey: string, findValue: string, replaceValue: string) => {
    if (!findValue) return;
    setElecFnoPreviewRows((prev) =>
      prev.map((row) => {
        const current = String((row as any)[columnKey] || '');
        if (current.toLowerCase().includes(findValue.toLowerCase())) {
          const escaped = findValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(escaped, 'gi');
          const updated = current.replace(regex, replaceValue);
          return { ...row, [columnKey]: updated };
        }
        return row;
      })
    );
  };

  return (
    <div className="space-y-4">
      {/* Tip & Debug Sample Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-700 bg-emerald-50/70 border border-emerald-200/90 rounded-xl px-4 py-2.5 gap-2 shadow-2xs">
        <span className="flex items-center gap-2">
          <span className="font-bold text-emerald-800">Quick Tip:</span> Click any row to inspect &amp; edit all fields in the side drawer. Click unmapped client/script badges to add them immediately.
        </span>
        {elecFnoDebugSample && (
          <button
            onClick={() => {
              const blob = new Blob([elecFnoDebugSample], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.setAttribute('href', url);
              link.setAttribute('download', 'elecFno_debug_sample.csv');
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }}
            className="text-xs font-bold text-blue-600 hover:text-blue-800 shrink-0 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Download Debug Sample CSV
          </button>
        )}
      </div>

      {/* Batch Selection & Action Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200/90 shadow-2xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs">
            <CheckSquare className="w-4 h-4 text-emerald-600" />
            <span>
              <strong className="text-slate-900 font-bold">{selectedCount.toLocaleString()}</strong> of {activeElecFnoRows.length.toLocaleString()} trades selected
            </span>
          </div>

          <button
            type="button"
            onClick={handleSelectAllValid}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100/80 px-3 py-1.5 rounded-lg border border-emerald-200 transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Select All Valid</span>
          </button>

          <button
            type="button"
            onClick={handleDeselectAll}
            className="text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 transition-colors cursor-pointer shadow-2xs active:scale-95"
          >
            Deselect All
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowFindAndReplace(!showFindAndReplace)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer shadow-2xs active:scale-95 ${
            showFindAndReplace
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold shadow-xs'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Replace className="w-3.5 h-3.5 text-emerald-600" />
          <span>Find &amp; Replace</span>
        </button>
      </div>

      {/* Find & Replace Drawer / Panel */}
      {showFindAndReplace && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-200">
          <FindAndReplace<ElecFnoParsedTrade>
            data={elecFnoPreviewRows}
            columns={findAndReplaceColumns}
            onReplaceOne={handleReplaceOne}
            onReplaceAll={handleReplaceAll}
            onClose={() => setShowFindAndReplace(false)}
          />
        </div>
      )}

      {/* Main Table Card */}
      <div className="card shadow-sm border border-slate-200 overflow-hidden">
        <div className="trade-import-scroll-x">
          <table className="data-table whitespace-nowrap" style={{ tableLayout: 'auto', minWidth: '2200px' }}>
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider select-none text-[11px]">
                <th className="py-3 px-3 text-center" style={{ width: '40px' }}>
                  <CustomCheckbox
                    checked={isAllFilteredSelected}
                    onChange={handleToggleSelectAll}
                  />
                </th>
                <th className="py-3 px-3 text-center">Sr. No.</th>
                <th className="py-3 px-3">Trade Date</th>
                <th className="py-3 px-3 min-w-55">Security Name</th>
                <th className="py-3 px-3">Client</th>
                <th className="py-3 px-3">Expiry Date</th>
                <th className="py-3 px-3 text-center">Side</th>
                <th className="py-3 px-3 text-right font-bold">Qty</th>
                <th className="py-3 px-3 text-right font-bold">Mkt Value</th>

                {/* 5 Highlighted Columns: Price, Client Rate, Broker Rate, Client Brk, Broker Brk */}
                <th className="py-3 px-3 text-right font-bold bg-slate-200/90 text-slate-800 border-l border-r border-slate-300">
                  Price
                </th>
                <th className="py-3 px-3 text-right font-bold bg-slate-200/90 text-slate-800 border-r border-slate-300">
                  Client Rate
                </th>
                <th className="py-3 px-3 text-right font-bold bg-slate-200/90 text-slate-800 border-r border-slate-300">
                  Broker Rate
                </th>
                <th className="py-3 px-3 text-right font-bold bg-slate-200/90 text-slate-800 border-r border-slate-300">
                  Client Brk
                </th>
                <th className="py-3 px-3 text-right font-bold bg-slate-200/90 text-slate-800 border-r border-slate-300">
                  Broker Brk
                </th>

                <th className="py-3 px-3">Short Code</th>
                <th className="py-3 px-3 text-right">Market Lot</th>
                <th className="py-3 px-3">Call/Put</th>
                <th className="py-3 px-3 text-right">Strike Price</th>
                <th className="py-3 px-3">Bloomberg</th>
                <th className="py-3 px-3 text-right">Commission</th>
                <th className="py-3 px-3 text-right">Ex Charges</th>
                <th className="py-3 px-3 text-right">Charges 1</th>
                <th className="py-3 px-3 text-right">Charges 2</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Edit</th>

                {/* Secondary / Less-Used Columns Moved to End */}
                <th className="py-3 px-3">Trade Time</th>
                <th className="py-3 px-3">Dealer Code</th>
                <th className="py-3 px-3">Exchange</th>
                <th className="py-3 px-3">Curr</th>
                <th className="py-3 px-3">Del Month</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedElecFnoRows.length === 0 ? (
                <tr>
                  <td colSpan={30} className="py-8 text-center text-slate-400 italic">
                    No matching ElecFno trade rows found.
                  </td>
                </tr>
              ) : (
                paginatedElecFnoRows.map((row, relativeIdx) => {
                  const mainIdx = elecFnoPreviewRows.findIndex((r) => r === row);
                  const val = getElecFnoRowValidation(row);

                  return (
                    <ElecTableRow
                      key={mainIdx}
                      row={row}
                      mainIdx={mainIdx}
                      relativeIdx={relativeIdx}
                      elecFnoCurrentPage={elecFnoCurrentPage}
                      elecFnoPageSize={elecFnoPageSize}
                      val={val}
                      scripts={scripts}
                      brokerages={brokerages}
                      isValidatingMasterData={isValidatingMasterData}
                      onToggleRow={handleToggleRow}
                      onSelectRow={setSelectedRowIndex}
                      onDoubleClickClient={onDoubleClickClient}
                      onDoubleClickScript={onDoubleClickScript}
                      onDoubleClickExchange={onDoubleClickExchange}
                      onDoubleClickCurrency={onDoubleClickCurrency}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between border-t border-slate-200 p-4 bg-slate-50 gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-semibold">Rows per page:</span>
            <CustomSelect<number>
              value={elecFnoPageSize}
              options={[20, 50, 100, 200, 500]}
              onChange={(val) => {
                setElecFnoPageSize(Number(val));
                setElecFnoCurrentPage(1);
              }}
              size="xs"
              menuWidth={80}
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-slate-600 font-semibold">
              Showing {filteredElecFnoRows.length > 0 ? (safeElecFnoPage - 1) * elecFnoPageSize + 1 : 0} -{' '}
              {Math.min(safeElecFnoPage * elecFnoPageSize, filteredElecFnoRows.length)} of {filteredElecFnoRows.length}
            </span>
            <div className="flex gap-1">
              <button
                disabled={safeElecFnoPage === 1 || totalElecFnoPages === 0}
                onClick={() => setElecFnoCurrentPage((prev) => Math.max(prev - 1, 1))}
                className="btn btn--secondary py-1 px-3 text-xs disabled:opacity-50"
              >
                Previous
              </button>
              <button
                disabled={safeElecFnoPage === totalElecFnoPages || totalElecFnoPages === 0}
                onClick={() => setElecFnoCurrentPage((prev) => Math.min(prev + 1, totalElecFnoPages))}
                className="btn btn--secondary py-1 px-3 text-xs disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row Drawer Modal */}
      {selectedRowIndex !== null && selectedRowObj && (
        <TradeRowDrawer
          isOpen={selectedRowIndex !== null}
          onClose={() => setSelectedRowIndex(null)}
          isElecFno={true}
          row={selectedRowObj}
          rowIndex={selectedRowIndex}
          onSaveElecFnoCell={handleCellChange}
          clients={clients}
          exchanges={exchanges}
          scripts={scripts}
          validation={selectedRowValidation}
          onDoubleClickClient={onDoubleClickClient}
          onDoubleClickScript={onDoubleClickScript}
          onDoubleClickExchange={onDoubleClickExchange}
        />
      )}
    </div>
  );
}
