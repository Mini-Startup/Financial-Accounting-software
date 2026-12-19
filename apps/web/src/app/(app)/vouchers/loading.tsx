import { Skeleton, PageHeaderSkeleton, TableSkeleton } from '@/components/ui/Skeleton';

export default function VouchersLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-6 animate-in fade-in duration-150">
      <PageHeaderSkeleton titleWidth="w-48" />
      {/* Voucher Entry Form Skeleton */}
      <div className="card p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
        </div>
        <div className="space-y-3 pt-2">
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
      </div>
      {/* Voucher History Skeleton */}
      <TableSkeleton columns={6} rows={6} />
    </div>
  );
}
