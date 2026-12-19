import { TableSkeleton, PageHeaderSkeleton } from '@/components/ui/Skeleton';

export default function AccountMasterLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-4 animate-in fade-in duration-150">
      <PageHeaderSkeleton titleWidth="w-52" />
      <TableSkeleton columns={7} rows={10} />
    </div>
  );
}
