import { TableSkeleton } from '@/components/ui/Skeleton';

export default function ExpiryDatesLoading() {
  return <TableSkeleton columns={4} rows={10} />;
}
