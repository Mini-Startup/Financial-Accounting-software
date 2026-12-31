import { TableSkeleton } from '@/components/ui/Skeleton';

export default function ClosingRatesLoading() {
  return <TableSkeleton columns={7} rows={10} />;
}
