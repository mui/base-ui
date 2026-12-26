'use client';
import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import codes from 'docs/data/errors/error-codes.json';

function ErrorMessageWithArgs() {
  const searchParams = useSearchParams();

  return React.useMemo(() => {
    const code = searchParams.get('code');
    const msg = code ? (codes as Partial<Record<string, string>>)[code] : undefined;
    if (msg === undefined) {
      return `Unknown error code: ${code}`;
    }
    const args = searchParams.getAll('args[]');
    let index = 0;
    const message = msg.replace(/%s/g, () => {
      const replacement = args[index];
      index += 1;
      return replacement === undefined ? '[missing argument]' : replacement;
    });
    // Matches the development message, which starts with the same prefix.
    return `Base UI error #${code}: ${message}`;
  }, [searchParams]);
}

/**
 * Client component that interpolates arguments in an error message. Must be
 * a client component because it reads the search params.
 */
export default function ErrorDisplay() {
  return (
    <code>
      <React.Suspense fallback="…">
        <ErrorMessageWithArgs />
      </React.Suspense>
    </code>
  );
}
