'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Download, Calendar, FileText, FileSpreadsheet, ExternalLink, ChevronDown, Loader2 } from 'lucide-react';
import { formatDateToDDMMYY, formatDateToDDMMMYYYY } from '@/utils/dateUtils';

interface ReportHeaderProps {
  title: string;
  subtitle: string;
  periodLabel?: string;
  asOfDate?: string;
  isLoading?: boolean;
  onRefresh?: () => void;
  onExportCsv?: () => void | Promise<void>;
  csvLabel?: string;
  onExportPdf?: () => void | Promise<void>;
  onPreviewReport?: () => void;
  onPrint?: () => void;
  onGenerateReport?: () => void;
}

export function ReportHeader({
  title,
  subtitle,
  periodLabel = 'As of Date',
  asOfDate,
  isLoading = false,
  onRefresh,
  onExportCsv,
  csvLabel = 'Export as CSV',
  onExportPdf,
  onPreviewReport,
  onPrint,
  onGenerateReport,
}: ReportHeaderProps) {
  const formattedDate = (() => {
    if (!asOfDate) return formatDateToDDMMMYYYY(new Date());
    const trimmed = asOfDate.trim();
    const rangeMatch = trimmed.match(/^(.+?)\s+(?:to|–|-)\s+(.+)$/i);
    if (rangeMatch && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed) && !/^\d{2}-\d{2}-\d{2,4}$/.test(trimmed)) {
      const start = formatDateToDDMMMYYYY(rangeMatch[1].trim());
      const end = formatDateToDDMMMYYYY(rangeMatch[2].trim());
      if (start && end) return start === end ? start : `${start} – ${end}`;
    }
    return formatDateToDDMMMYYYY(trimmed) || formatDateToDDMMYY(trimmed) || trimmed;
  })();
  const printTimestamp = `${formatDateToDDMMMYYYY(new Date())} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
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
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePreview = onPreviewReport || onGenerateReport;
  const hasExport = Boolean(onExportPdf || onExportCsv);

  return (
    <>
      {/* ─── PRINT-ONLY HEADER ──────────────────────────────────────────────── */}
      <div className="hidden print:block print:mb-6 border-b pb-4">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-black">{title}</h1>
            <p className="text-xs text-gray-600 mt-0.5">{subtitle}</p>
          </div>
          <div className="text-right text-xs text-gray-700 space-y-0.5">
            <div>
              <span className="font-semibold">{periodLabel}:</span> {formattedDate}
            </div>
            <div>
              <span className="font-semibold">Printed:</span> {printTimestamp}
            </div>
          </div>
        </div>
      </div>

      {/* ─── SCREEN HEADER ─────────────────────────────────────────────────── */}
      <div className="print:hidden flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-200/90">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
            {asOfDate && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap shrink-0">
                <Calendar className="w-3.5 h-3.5 text-[#2652C8] shrink-0" />
                {periodLabel}: {formattedDate}
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-slate-500 mt-1 font-medium">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {handlePreview && (
            <button
              type="button"
              onClick={handlePreview}
              disabled={isLoading || Boolean(exportingType)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#2652C8] text-white hover:bg-[#1E40AF] transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer disabled:opacity-60 disabled:cursor-wait shadow-xs active:scale-[0.96] shrink-0 whitespace-nowrap"
              title="Open full document preview in new tab"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isLoading ? 'Loading…' : 'Preview Report'}</span>
            </button>
          )}

          {hasExport && (
            <div className="relative" ref={exportRef}>
              <button
                type="button"
                onClick={() => setExportOpen((prev) => !prev)}
                disabled={isLoading || Boolean(exportingType)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 shadow-2xs transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] cursor-pointer disabled:opacity-60 disabled:cursor-wait whitespace-nowrap"
              >
                {exportingType ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#2652C8] animate-spin shrink-0" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-[#2652C8] shrink-0" />
                )}
                <span>
                  {exportingType === 'pdf'
                    ? 'Exporting PDF…'
                    : exportingType === 'csv'
                    ? 'Exporting…'
                    : 'Export'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                    exportOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {exportOpen && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-50 animate-in fade-in zoom-in-95 duration-150 origin-top-right">
                  {onExportPdf && (
                    <button
                      type="button"
                      onClick={() => runExport('pdf', onExportPdf)}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#2652C8]" />
                      <span>Export as PDF</span>
                    </button>
                  )}
                  {onExportCsv && (
                    <button
                      type="button"
                      onClick={() => runExport('csv', onExportCsv)}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{csvLabel}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
