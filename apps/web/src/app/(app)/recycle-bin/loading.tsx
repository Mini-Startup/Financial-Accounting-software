import { Skeleton, TableSkeleton } from '@/components/ui/Skeleton';

export default function RecycleBinLoading() {
  return (
    <div className="p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
      <div className="flex flex-wrap items-center gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-[8px]" />
        ))}
      </div>
      <TableSkeleton columns={6} rows={10} showToolbar={true} />
    </div>
  );
}
