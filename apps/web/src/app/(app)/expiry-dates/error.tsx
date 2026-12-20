'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ErrorState } from '@/components/ui/ErrorState';
import { Button } from '@/components/ui/button';

export default function ExpiryDatesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Expiry Dates Page Error:', error);
  }, [error]);

  return (
    <div className="p-6">
      <ErrorState
        title="Unable to load expiry dates"
        message="Contract expiry dates could not be retrieved right now. Check your connection and try again."
        details={error.message || undefined}
        onRetry={() => reset()}
        retryLabel="Retry"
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
