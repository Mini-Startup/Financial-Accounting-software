import { TableSkeleton } from '@/components/ui/Skeleton';

export default function CurrenciesLoading() {
  return <TableSkeleton columns={3} rows={10} />;
}
