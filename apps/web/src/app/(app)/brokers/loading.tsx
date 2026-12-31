import { TableSkeleton } from '@/components/ui/Skeleton';

export default function BrokersLoading() {
  return <TableSkeleton columns={5} rows={10} />;
}
