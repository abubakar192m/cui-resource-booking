'use client';

import { ErrorPanel } from '@/components/error-panel';

// Covers the list and the detail page. A failed API call lands here (with a retry button),
// never on the 404 page.
export default function ResourcesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorPanel title="Equipment could not be loaded" error={error} reset={reset} />;
}
