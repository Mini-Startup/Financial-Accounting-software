'use client';

import React from 'react';
import { cn } from '@/utils/cn';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

/**
 * Base shimmer element with smooth directional GPU shimmer
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      className={cn(
        'ft-skeleton rounded-md select-none pointer-events-none',
        className
      )}
      {...props}
    />
  );
}

/**
 * Page Header Skeleton with Title and Action Button
 */
export function PageHeaderSkeleton({
  titleWidth = 'w-48',
  hasAction = true,
}: {
  titleWidth?: string;
  hasAction?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="space-y-1.5">
        <Skeleton className={cn('h-7', titleWidth)} />
        <Skeleton className="h-3.5 w-64" />
      </div>
      {hasAction && <Skeleton className="h-9 w-32 rounded-lg" />}
    </div>
  );
}

/**
 * KPI Stat Cards Skeleton Grid
 */
export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4')}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3"
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-9 rounded-xl" />
          </div>
          <Skeleton className="h-7 w-36" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Table Toolbar Skeleton (flush inside card)
 */
export function TableToolbarSkeleton() {
  return (
    <div className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-2.5 bg-white border-b border-slate-200">
      <div className="flex items-center gap-2 w-full sm:w-72">
        <Skeleton className="h-8 w-full rounded-lg" />
      </div>
      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
    </div>
  );
}

/**
 * Footer Bar Skeleton matching <TableFooterBar />
 */
export function TableFooterBarSkeleton({ hasRight = true }: { hasRight?: boolean }) {
  return (
    <div className="shrink-0 px-4 py-2 bg-slate-50/95 border-t border-slate-200 flex items-center justify-between gap-2">
      <Skeleton className="h-3.5 w-40" />
      {hasRight && (
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-5 w-24 rounded-full" />
        </div>
      )}
    </div>
  );
}

/**
 * Full Realistic Edge-to-Edge Data Table Skeleton (no duplicate page header)
 */
export function TableSkeleton({
  columns = 7,
  rows = 20,
  showToolbar = true,
  showPagination = true,
}: {
  columns?: number;
  rows?: number;
  showToolbar?: boolean;
  showPagination?: boolean;
}) {
  return (
    <div className="w-full h-[calc(100vh-4.25rem)] flex flex-col bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
      {showToolbar && <TableToolbarSkeleton />}

      {/* Table Header */}
      <div className="shrink-0 border-b border-slate-200 bg-slate-50/80 px-3 py-2.5 flex items-center justify-between gap-4">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton
            key={i}
            className={cn(
              'h-3',
              i === 0 ? 'w-5 rounded-full shrink-0' : i === 1 ? 'w-28' : i === columns - 1 ? 'w-16' : 'w-20'
            )}
          />
        ))}
      </div>

      {/* Table Rows (fills viewport height cleanly with no blank bottom gap) */}
      <div className="flex-1 min-h-0 overflow-hidden divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="px-3 py-3 flex items-center justify-between gap-4"
          >
            {Array.from({ length: columns }).map((_, colIdx) => {
              const widths = ['w-5 rounded-full shrink-0', 'w-28', 'w-32', 'w-20', 'w-16', 'w-24', 'w-20', 'w-16'];
              const w = colIdx === 0 ? widths[0] : widths[(colIdx % (widths.length - 1)) + 1];
              return <Skeleton key={colIdx} className={cn('h-4', w)} />;
            })}
          </div>
        ))}
      </div>

      {/* Pinned Footer Bar */}
      {showPagination && <TableFooterBarSkeleton />}
    </div>
  );
}

/**
 * Accordion-style Report Skeleton (Invoice / Open Position)
 */
export function ReportAccordionSkeleton({
  groups = 12,
  kpiCount = 0,
}: {
  groups?: number;
  kpiCount?: number;
}) {
  return (
    <div className="w-full p-4 space-y-3 animate-in fade-in duration-150">
      <div className="p-3 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-8 w-36 rounded-lg" />
          <Skeleton className="h-8 w-48 rounded-lg" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-28 rounded-lg" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
      </div>

      {kpiCount > 0 && <StatCardsSkeleton count={kpiCount} />}

      <div className="space-y-2.5">
        {Array.from({ length: groups }).map((_, i) => (
          <div
            key={i}
            className="p-3.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-5 w-16 rounded-md" />
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-6 w-24 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Settlement Summary 5-column Statement Skeleton (no KPI cards)
 */
export function SettlementSummarySkeleton({ rows = 18 }: { rows?: number }) {
  return (
    <div className="w-full h-[calc(100vh-4.25rem)] flex flex-col bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
      <div className="shrink-0 p-3 border-b border-slate-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-56 rounded-lg" />
          <Skeleton className="h-8 w-36 rounded-lg" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-28 rounded-lg" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
      </div>
      <div className="shrink-0 px-4 py-2.5 bg-slate-50 border-b border-slate-200 grid grid-cols-5 gap-4">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-28 ml-auto" />
        <Skeleton className="h-3 w-16 ml-auto" />
        <Skeleton className="h-3 w-16 ml-auto" />
        <Skeleton className="h-3 w-24 ml-auto" />
      </div>
      <div className="flex-1 min-h-0 overflow-hidden divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-2.5 grid grid-cols-5 gap-4 items-center">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-4 w-14 rounded-md" />
            </div>
            <Skeleton className="h-4 w-24 ml-auto" />
            <Skeleton className="h-4 w-20 ml-auto" />
            <Skeleton className="h-4 w-20 ml-auto" />
            <Skeleton className="h-4 w-24 ml-auto" />
          </div>
        ))}
      </div>
      <TableFooterBarSkeleton />
    </div>
  );
}

/**
 * Full Page Skeleton View (no duplicate PageHeaderSkeleton by default)
 */
export function FullPageSkeleton({
  titleWidth = 'w-48',
  showHeader = false,
  showStats = false,
  columns = 7,
  rows = 10,
}: {
  titleWidth?: string;
  showHeader?: boolean;
  showStats?: boolean;
  columns?: number;
  rows?: number;
}) {
  return (
    <div className="w-full h-full flex flex-col gap-3 animate-in fade-in duration-150">
      {showHeader && <PageHeaderSkeleton titleWidth={titleWidth} />}
      {showStats && <StatCardsSkeleton count={4} />}
      <TableSkeleton columns={columns} rows={rows} />
    </div>
  );
}
