'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Provides a crisp, brief visual loading pulse when client-side filters change
 * on in-memory master tables, without delaying sorting (never pass sort keys).
 */
export function useFilterFeedback(filterDeps: unknown[], durationMs = 220): boolean {
  const [isFiltering, setIsFiltering] = useState(false);
  const isFirst = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serialized = JSON.stringify(filterDeps);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    setIsFiltering(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setIsFiltering(false);
    }, durationMs);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [serialized, durationMs]);

  return isFiltering;
}

export interface TableFilterOverlayProps {
  visible: boolean;
  label?: string;
}

/**
 * Shared animated top progress bar + centered floating pill shown over a table
 * whenever filters or search are being applied (never shown on instant sort).
 */
export function TableFilterOverlay({
  visible,
  label = 'Applying filter…',
}: TableFilterOverlayProps) {
  if (!visible) return null;

  return (
    <>
      {/* Animated top shimmer bar */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 h-0.5 bg-blue-100 overflow-hidden z-30">
        <div className="h-full w-1/2 bg-[#2652C8] animate-pulse" />
      </div>
      {/* Centered crisp loading pill */}
      <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-white/40 backdrop-blur-[1px]">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-blue-200 shadow-lg text-xs font-semibold text-[#2652C8]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>{label}</span>
        </div>
      </div>
    </>
  );
}
