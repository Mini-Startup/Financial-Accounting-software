'use client';

import React from 'react';
import { cn } from '@/utils/cn';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

/**
 * Base shimmer element (uses .ft-skeleton token from globals.css:
 * #EEF2F7 -> #F8FAFC, 100deg, 1.4s linear infinite).
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'ft-skeleton rounded-[6px] border-0 shadow-none select-none pointer-events-none',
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
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="space-y-1.5">
        <Skeleton className={cn('h-6', titleWidth)} />
        <Skeleton className="h-3.5 w-64" />
      </div>
      {hasAction && <Skeleton className="h-9 w-32 rounded-[8px]" />}
    </div>
  );
}

/**
 * KPI Stat Cards Skeleton Grid (flat, zero shadow)
 */
export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className={cn(
        'grid gap-4',
        count === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      )}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="p-4 rounded-[12px] bg-white border border-[#E2E8F0] space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-8 w-8 rounded-[8px]" />
          </div>
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

/**
 * Table Toolbar Skeleton
 */
export function TableToolbarSkeleton() {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 py-1">
      <Skeleton className="h-9 w-full sm:w-80 rounded-[8px]" />
      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
        <Skeleton className="h-9 w-24 rounded-[8px]" />
        <Skeleton className="h-9 w-28 rounded-[8px]" />
        <Skeleton className="h-9 w-9 rounded-[8px]" />
      </div>
    </div>
  );
}

/**
 * Full Realistic Data Table Skeleton (flat, no shadows)
 */
export function TableSkeleton({
  columns = 7,
  rows = 8,
  showToolbar = true,
  showPagination = true,
}: {
  columns?: number;
  rows?: number;
  showToolbar?: boolean;
  showPagination?: boolean;
}) {
  return (
    <div className="space-y-3 w-full">
      {showToolbar && <TableToolbarSkeleton />}

      <div className="rounded-[12px] border border-[#E2E8F0] bg-white overflow-hidden">
        {/* Table Header */}
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex items-center justify-between gap-4">
          {Array.from({ length: columns }).map((_, i) => (
            <Skeleton
              key={i}
              className={cn(
                'h-3',
                i === 0 ? 'w-20' : i === 1 ? 'w-36' : i === columns - 1 ? 'w-14' : 'w-24'
              )}
            />
          ))}
        </div>

        {/* Table Rows */}
        <div className="divide-y divide-[#F1F5F9]">
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className="px-4 py-3 flex items-center justify-between gap-4"
            >
              {Array.from({ length: columns }).map((_, colIdx) => {
                const widths = ['w-16', 'w-32', 'w-24', 'w-20', 'w-28', 'w-14', 'w-16'];
                return <Skeleton key={colIdx} className={cn('h-3.5', widths[colIdx % widths.length])} />;
              })}
            </div>
          ))}
        </div>

        {showPagination && (
          <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
            <Skeleton className="h-3 w-36" />
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-7 w-7 rounded-[6px]" />
              <Skeleton className="h-7 w-7 rounded-[6px]" />
              <Skeleton className="h-7 w-7 rounded-[6px]" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Full Page Skeleton View (defaults to table-only without spurious KPI cards)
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
    <div className="space-y-4 animate-in fade-in duration-150">
      {showHeader && <PageHeaderSkeleton titleWidth={titleWidth} />}
      {showStats && <StatCardsSkeleton count={4} />}
      <TableSkeleton columns={columns} rows={rows} />
    </div>
  );
}
