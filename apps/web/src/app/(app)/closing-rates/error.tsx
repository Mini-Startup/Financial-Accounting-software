'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ErrorState } from '@/components/ui/ErrorState';
import { Button } from '@/components/ui/button';

export default function ClosingRatesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Closing Rates Page Error:', error);
  }, [error]);

  return (
    <div className="p-6">
      <ErrorState
        title="Closing rates unavailable"
        message="Could not retrieve daily exchange closing rates or script mappings."
        details={error.message || 'Failed to load closing rates data.'}
        onRetry={() => reset()}
        retryLabel="Retry rates"
        secondaryAction={
          <Link href="/">
            <Button variant="secondary" icon={<ArrowLeft className="w-3.5 h-3.5" />}>
              Dashboard
            </Button>
          </Link>
        }
      />
    </div>
  );
}
