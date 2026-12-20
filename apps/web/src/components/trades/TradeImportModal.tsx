'use client';

import React, { useState } from 'react';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useOutsideClickClose } from '../../hooks/useOutsideClickClose';
import { useTradeImport } from './TradeImportContext';
import { TradeImportManager } from './TradeImportManager';
import { X, UploadCloud, RotateCcw } from 'lucide-react';
import { cn } from '@/utils/cn';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Button } from '../ui/button';

export interface TradeImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete?: () => void;
  initialFile?: File | null;
}

export function TradeImportModal({
  isOpen,
  onClose,
  onComplete,
  initialFile,
}: TradeImportModalProps) {
  useScrollLock(isOpen);
  const modalRef = useOutsideClickClose<HTMLDivElement>(onClose);
  const { step, fileName, parsedTrades, previewRows, dubaiPreviewRows, resetImportState } =
    useTradeImport();
  const [isConfirmResetOpen, setIsConfirmResetOpen] = useState(false);

  if (!isOpen) return null;

  const totalRowCount = dubaiPreviewRows.length > 0 ? dubaiPreviewRows.length : previewRows.length;
  const hasActiveImport = Boolean(fileName || totalRowCount > 0 || parsedTrades.length > 0);

  const handleManualReset = () => {
    resetImportState();
    setIsConfirmResetOpen(false);
  };

  const handleFinish = () => {
    if (onComplete) onComplete();
    else onClose();
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/40 backdrop-blur-xs select-none"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Import trades"
        className={cn(
          'flex flex-col bg-white rounded-[12px] shadow-[0_20px_50px_rgba(15,23,42,0.18)] border border-[#E2E8F0] overflow-hidden transition-[width,max-width,height] duration-200 ease-out',
          step === 'PREVIEW'
            ? 'w-[98vw] max-w-7xl h-[94vh]'
            : 'w-[560px] max-w-[95vw] max-h-[90vh]'
        )}
      >
        {/* Header (no "Data Preserved" pulsing badge) */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#475569] shrink-0">
              <UploadCloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-tight text-[#0F172A]">
                Import trades
              </h2>
              <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
                Upload Excel or CSV trades, validate mappings, and commit to the ledger.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasActiveImport && step === 'PREVIEW' && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsConfirmResetOpen(true)}
                icon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Reset
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-[8px] transition-colors cursor-pointer"
              aria-label="Close import dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-[#F3F5F9]/60">
          <TradeImportManager onBack={handleFinish} initialFile={initialFile} />
        </div>
      </div>

      <ConfirmDialog
        isOpen={isConfirmResetOpen}
        title="Discard active import"
        message={
          <span>
            Cancel the current import and discard all parsed rows from{' '}
            <strong className="font-mono">{fileName || 'the uploaded file'}</strong>?
          </span>
        }
        confirmLabel="Discard & reset"
        variant="danger"
        onConfirm={handleManualReset}
        onCancel={() => setIsConfirmResetOpen(false)}
      />
    </div>
  );
}
