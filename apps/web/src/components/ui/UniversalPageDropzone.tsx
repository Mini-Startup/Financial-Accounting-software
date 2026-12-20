'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { UploadCloud, FileSpreadsheet } from 'lucide-react';
import { notify } from '@/utils/toastNotify';

export interface UniversalPageDropzoneProps {
  onFileDrop: (file: File) => void;
  title?: string;
  subtitle?: string;
  acceptedExtensions?: string[]; // e.g. ['.csv', '.txt', '.xlsx', '.xls']
  disabled?: boolean;
}

export function UniversalPageDropzone({
  onFileDrop,
  title = 'Drop file to start import',
  subtitle = 'Supports CSV, TXT, and Excel (.xlsx, .xls) files',
  acceptedExtensions = ['.csv', '.txt', '.xlsx', '.xls'],
  disabled = false,
}: UniversalPageDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);

  const handleValidatedFile = useCallback(
    (file: File) => {
      const lowerName = file.name.toLowerCase();
      const matchesExt =
        acceptedExtensions.length === 0 ||
        acceptedExtensions.some((ext) => lowerName.endsWith(ext.toLowerCase()));

      if (!matchesExt) {
        const list = acceptedExtensions.map((e) => e.toUpperCase()).join(', ');
        notify.error('Unsupported file type', `"${file.name}" is not allowed. Accepted: ${list}.`);
        return;
      }
      onFileDrop(file);
    },
    [acceptedExtensions, onFileDrop]
  );

  useEffect(() => {
    if (disabled) return;

    const handleDragEnter = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        dragCounter.current += 1;
        setIsDragging(true);
      }
    };

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter.current -= 1;
      if (dragCounter.current <= 0) {
        dragCounter.current = 0;
        setIsDragging(false);
      }
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounter.current = 0;
      setIsDragging(false);

      if (e.dataTransfer?.files?.[0]) {
        handleValidatedFile(e.dataTransfer.files[0]);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dragCounter.current = 0;
        setIsDragging(false);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleValidatedFile, disabled]);

  if (!isDragging || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[2px] animate-in fade-in duration-150 select-none pointer-events-auto"
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter.current = 0;
        setIsDragging(false);
        if (e.dataTransfer?.files?.[0]) {
          handleValidatedFile(e.dataTransfer.files[0]);
        }
      }}
    >
      <div className="w-full max-w-md p-6 rounded-[12px] bg-white border-2 border-dashed border-[#2358D5] shadow-[0_20px_50px_rgba(15,23,42,0.18)] flex flex-col items-center justify-center text-center gap-3 pointer-events-none">
        <div className="w-12 h-12 rounded-[10px] bg-[#EAF0FD] border border-[#C8DCFC] flex items-center justify-center text-[#2358D5]">
          <UploadCloud className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <h3 className="text-[16px] font-semibold text-[#0F172A]">{title}</h3>
          <p className="text-[12.5px] text-[#64748B]">{subtitle}</p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0] text-[11.5px] text-[#475569]">
          <FileSpreadsheet className="w-3.5 h-3.5 text-[#2358D5]" />
          <span>Release anywhere to validate &amp; preview (Esc to cancel)</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
