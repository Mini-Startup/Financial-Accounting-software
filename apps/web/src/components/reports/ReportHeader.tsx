'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Download,
  FileText,
  FileSpreadsheet,
  ExternalLink,
  ChevronDown,
  Loader2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDisplayDate } from '@/utils/formatters';

interface ReportHeaderProps {
  title: string;
  subtitle: string;
  periodLabel?: string;
  asOfDate?: string;
  /** Optional pre-formatted period display text (e.g. "01 Nov 2026 – 24 Nov 2026") */
  periodText?: string;
  isLoading?: boolean;
  onRefresh?: () => void;
  onExportCsv?: () => void | Promise<void>;
  csvLabel?: string;
  onExportPdf?: () => void | Promise<void>;
  onPreviewReport?: () => void;
  onPrint?: () => void;
  onGenerateReport?: () => void;
  showTitle?: boolean;
}

export function ReportHeader({
  title,
  subtitle,
  periodLabel = 'As of',
  asOfDate,
  periodText,
  isLoading = false,
  onRefresh,
  onExportCsv,
  csvLabel = 'Export Excel (.xlsx)',
  onExportPdf,
  onPreviewReport,
  onPrint,
  onGenerateReport,
  showTitle = false,
}: ReportHeaderProps) {
  const formattedDate =
    periodText || (asOfDate ? formatDisplayDate(asOfDate) : formatDisplayDate(new Date()));
  const printTimestamp = `${formatDisplayDate(new Date())} ${new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
  const [exportOpen, setExportOpen] = useState(false);
  const [exportingType, setExportingType] = useState<'pdf' | 'csv' | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  const runExport = async (type: 'pdf' | 'csv', fn?: () => void | Promise<void>) => {
    if (!fn || exportingType) return;
    setExportOpen(false);
    setExportingType(type);
    try {
      await fn();
    } finally {
      setExportingType(null);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handlePreview = onPreviewReport || onGenerateReport;
  const hasExport = Boolean(onExportPdf || onExportCsv);

  return (
    <>
      {/* Print-only document header */}
      <div className="hidden print:block print:mb-6 border-b border-slate-300 pb-4">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-black">{title}</h1>
            <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>
          </div>
          <div className="text-right text-xs text-slate-700 space-y-0.5 tabular-nums">
            <div>
              <span className="font-semibold">{periodLabel}:</span> {formattedDate}
            </div>
            <div>
              <span className="font-semibold">Printed:</span> {printTimestamp}
            </div>
          </div>
        </div>
      </div>

      {/* Screen header — avoids repeating AppHeader title unless showTitle=true */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
        <div className="min-w-0">
          {showTitle ? (
            <h1 className="text-lg font-semibold tracking-tight text-[#0F172A] truncate">
              {title}
            </h1>
          ) : null}
          <p className="text-[13px] text-[#64748B] truncate">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onRefresh && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Refresh report"
            >
              <RefreshCw className={isLoading ? 'w-3.5 h-3.5 animate-spin' : 'w-3.5 h-3.5'} />
              <span>Refresh</span>
            </Button>
          )}

          {onPrint && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onPrint}
              disabled={isLoading}
              className="hidden sm:inline-flex"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </Button>
          )}

          {hasExport && (
            <div className="relative" ref={exportRef}>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setExportOpen((prev) => !prev)}
                disabled={isLoading || Boolean(exportingType)}
                isLoading={Boolean(exportingType)}
                loadingText={exportingType === 'pdf' ? 'Exporting…' : 'Exporting…'}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#64748B] transition-transform duration-150 ${
                    exportOpen ? 'rotate-180' : ''
                  }`}
                />
              </Button>

              {exportOpen && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white border border-[#E2E8F0] rounded-[10px] shadow-md py-1 z-50">
                  {onExportPdf && (
                    <button
                      type="button"
                      onClick={() => runExport('pdf', onExportPdf)}
                      className="w-full px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#2358D5]" />
                      <span>Export PDF</span>
                    </button>
                  )}
                  {onExportCsv && (
                    <button
                      type="button"
                      onClick={() => runExport('csv', onExportCsv)}
                      className="w-full px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#067647]" />
                      <span>{csvLabel}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {handlePreview && (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handlePreview}
              disabled={isLoading || Boolean(exportingType)}
              isLoading={isLoading}
              loadingText="Loading…"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              <span>Preview Report</span>
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
