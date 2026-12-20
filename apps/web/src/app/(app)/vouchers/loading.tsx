import { Skeleton } from '@/components/ui/Skeleton';

export default function VouchersLoading() {
  return (
    <div className="p-4 sm:p-6 max-w-4xl space-y-4 animate-in fade-in duration-150">
      <div className="flex items-center gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-24 rounded-[8px]" />
        ))}
      </div>
      <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-9 w-full rounded-[8px]" />
            </div>
          ))}
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Skeleton className="h-9 sm:col-span-2 rounded-[8px]" />
              <Skeleton className="h-9 rounded-[8px]" />
              <Skeleton className="h-9 rounded-[8px]" />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
          <Skeleton className="h-9 w-24 rounded-[8px]" />
          <Skeleton className="h-9 w-32 rounded-[8px]" />
        </div>
      </div>
    </div>
  );
}
