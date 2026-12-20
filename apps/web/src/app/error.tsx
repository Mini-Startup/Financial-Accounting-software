'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Home } from 'lucide-react';
import { ErrorState } from '@/components/ui/ErrorState';
import { Button } from '@/components/ui/button';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Root App Error Boundary caught:', error);
  }, [error]);

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-6">
      <ErrorState
        title="Application error"
        message="An unexpected error occurred while rendering this page. You can retry the operation or return to the dashboard."
        details={
          error.digest
            ? `${error.message || 'Unknown runtime error'}\nDigest: ${error.digest}`
            : error.message || 'Unknown runtime error'
        }
        onRetry={() => reset()}
        retryLabel="Try again"
        secondaryAction={
          <Link href="/">
            <Button variant="secondary" icon={<Home className="w-3.5 h-3.5" />}>
              Dashboard
            </Button>
          </Link>
        }
      />
    </div>
  );
}
