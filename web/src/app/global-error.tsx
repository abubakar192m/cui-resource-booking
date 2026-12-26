'use client';

import { SiteFooter } from '@/components/site-footer';
import { ErrorPanel } from '@/components/error-panel';
import './globals.css';

// Replaces the root layout when the layout itself fails, so it brings its own <html>, <body>
// and footer.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-12">
          <ErrorPanel title="The site could not be loaded" error={error} reset={reset} />
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
