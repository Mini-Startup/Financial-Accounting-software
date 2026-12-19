import { TableSkeleton, PageHeaderSkeleton } from '@/components/ui/Skeleton';

export default function OpenPositionLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-4 animate-in fade-in duration-150">
      <PageHeaderSkeleton titleWidth="w-48" />
      <TableSkeleton columns={8} rows={12} />
    </div>
  );
}
