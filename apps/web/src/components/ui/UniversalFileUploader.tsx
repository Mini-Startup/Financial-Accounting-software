'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { UploadCloud, FileSpreadsheet, FileWarning, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from './button';

export interface UniversalFileUploaderProps {
  onFileSelect: (file: File) => void;
  accept?: string;
  maxSizeMB?: number;
  fileName?: string;
  isProcessing?: boolean;
  progress?: number; // 0 to 100
  progressPhase?: string;
  onClear?: () => void;
  title?: string;
  description?: string;
  className?: string;
  isInvalid?: boolean;
  statusText?: string;
}

function matchesAccept(file: File, accept: string): boolean {
  if (!accept || !accept.trim()) return true;
  const tokens = accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const lowerName = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  return tokens.some((token) => {
    if (token.startsWith('.')) {
      return lowerName.endsWith(token);
    }
    if (token.endsWith('/*')) {
      return mime.startsWith(token.slice(0, -1));
    }
    return mime === token;
  });
}

export function UniversalFileUploader({
  onFileSelect,
  accept = '.csv, .xlsx, .xls, .txt',
  maxSizeMB = 20,
  fileName,
  isProcessing = false,
  progress,
  progressPhase,
  onClear,
  title = 'Select or drop file',
  description = 'Supports CSV, XLSX, XLS, TXT (up to 20MB). You can also paste (Ctrl+V).',
  className,
  isInvalid = false,
  statusText,
}: UniversalFileUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  const validateAndSelect = useCallback(
    (file: File) => {
      setErrorMsg(null);
      if (!matchesAccept(file, accept)) {
        const readable = accept
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean)
          .join(', ');
        setErrorMsg(`Unsupported file type "${file.name}". Accepted: ${readable}.`);
        return;
      }
      const maxSizeBytes = maxSizeMB * 1024 * 1024;
      if (file.size > maxSizeBytes) {
        setErrorMsg(`File size exceeds ${maxSizeMB}MB limit.`);
        return;
      }
      onFileSelect(file);
    },
    [accept, maxSizeMB, onFileSelect]
  );

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      validateAndSelect(files[0]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isProcessing) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  };

  // Scoped paste handler (ignores when user is typing inside an input/textarea)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const file = items[i].getAsFile();
          if (file) {
            validateAndSelect(file);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [validateAndSelect]);

  const triggerInput = () => {
    if (!isProcessing) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      fileInputRef.current?.click();
    }
  };

  return (
    <div className={cn('flex flex-col gap-2 w-full', className)}>
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) validateAndSelect(f);
        }}
        className="hidden"
      />

      {fileName && isInvalid ? (
        <div
          ref={dropZoneRef}
          role="button"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={triggerInput}
          className={cn(
            'relative flex flex-col items-center justify-center h-[180px] px-5 border-2 border-dashed rounded-[12px] transition-colors duration-150 cursor-pointer select-none text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30',
            isDragging
              ? 'border-[#2358D5] bg-[#EAF0FD]'
              : 'border-[#F5C2BE] bg-[#FDECEA]/50 hover:border-[#B42318]/60',
            isProcessing && 'pointer-events-none opacity-80'
          )}
        >
          <div className="w-10 h-10 rounded-[10px] bg-[#FDECEA] flex items-center justify-center text-[#B42318] mb-2 border border-[#F5C2BE]">
            <FileWarning className="w-5 h-5" />
          </div>

          <p className="text-[13px] font-semibold font-mono text-[#0F172A] truncate max-w-full px-4">
            {fileName}
          </p>
          <p className="text-[12px] text-[#B42318] mt-0.5 max-w-sm">
            {statusText || 'Unsupported format or mismatched columns. Drop or browse to replace.'}
          </p>

          <div className="mt-3 flex items-center justify-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                triggerInput();
              }}
            >
              Browse another file
            </Button>
            {onClear && !isProcessing && (
              <Button
                size="sm"
                variant="subtle-danger"
                icon={<X className="w-3.5 h-3.5" />}
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
              >
                Remove file
              </Button>
            )}
          </div>
        </div>
      ) : fileName ? (
        <div
          ref={dropZoneRef}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className={cn(
            'flex items-center justify-between h-[180px] px-6 rounded-[12px] border bg-white transition-colors',
            isDragging ? 'border-[#2358D5] bg-[#EAF0FD]/40 border-dashed border-2' : 'border-[#E2E8F0]'
          )}
        >
          <div className="flex items-center gap-3.5 min-w-0 mr-4">
            <div className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 border bg-[#EAF0FD] text-[#2358D5] border-[#C8DCFC]">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold font-mono text-[#0F172A] truncate">
                {fileName}
              </span>
              <span className="text-[12px] text-[#067647] font-medium mt-0.5">
                {statusText || 'Ready for processing'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isProcessing && (
              <Button size="sm" variant="secondary" onClick={triggerInput}>
                Replace
              </Button>
            )}
            {onClear && !isProcessing && (
              <Button
                size="sm"
                variant="ghost"
                icon={<X className="w-3.5 h-3.5" />}
                onClick={onClear}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={dropZoneRef}
          role="button"
          tabIndex={0}
          aria-label={title}
          onKeyDown={handleKeyDown}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={triggerInput}
          className={cn(
            'relative flex flex-col items-center justify-center h-[180px] px-6 border-2 border-dashed rounded-[12px] bg-[#F8FAFC] transition-colors duration-150 cursor-pointer select-none text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30',
            isDragging
              ? 'border-[#2358D5] bg-[#EAF0FD]'
              : 'border-[#CBD5E1] hover:border-[#2358D5] hover:bg-white',
            isProcessing && 'pointer-events-none opacity-80'
          )}
        >
          <div className="w-10 h-10 rounded-[10px] bg-[#EAF0FD] flex items-center justify-center text-[#2358D5] mb-2.5 border border-[#C8DCFC]">
            <UploadCloud className="w-5 h-5" />
          </div>

          <h4 className="text-[14px] font-semibold text-[#0F172A]">{title}</h4>
          <p className="text-[12px] text-[#64748B] mt-0.5 max-w-md">{description}</p>

          <Button
            size="sm"
            variant="secondary"
            className="mt-3"
            onClick={(e) => {
              e.stopPropagation();
              triggerInput();
            }}
          >
            Browse local files
          </Button>
        </div>
      )}

      {/* Progress Bar */}
      {isProcessing && progress !== undefined && (
        <div className="flex flex-col gap-1.5 px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[#0F172A] truncate mr-2">
              {progressPhase || 'Processing records…'}
            </span>
            <span className="tabular-nums font-semibold text-[#2358D5]">{progress}%</span>
          </div>
          <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#2358D5] transition-all duration-200 rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Validation Error */}
      {errorMsg && (
        <div
          role="alert"
          className="px-3 py-2 text-[12px] font-medium text-[#B42318] bg-[#FDECEA] border border-[#F5C2BE] rounded-[8px]"
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
}
