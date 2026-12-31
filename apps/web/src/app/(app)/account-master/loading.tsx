import { TableSkeleton } from '@/components/ui/Skeleton';

export default function AccountMasterLoading() {
  return <TableSkeleton columns={7} rows={10} />;
}
