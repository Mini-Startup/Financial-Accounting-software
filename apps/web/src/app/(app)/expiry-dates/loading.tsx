import { TableSkeleton, PageHeaderSkeleton } from '@/components/ui/Skeleton';

export default function ExpiryDatesLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-4 animate-in fade-in duration-150">
      <PageHeaderSkeleton titleWidth="w-36" />
      <TableSkeleton columns={4} rows={10} />
    </div>
  );
}
