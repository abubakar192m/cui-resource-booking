import Head from 'next/head';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { SITE } from '@/lib/site';

// Next.js serves this static page when a page fails while it is first generated on the
// server, for example an ISR detail page whose API call failed. Nothing is cached, so the
// next request tries again.
export default function ServerErrorPage() {
  return (
    <div className="flex min-h-screen flex-col antialiased">
      <Head>
        <title>{`Temporarily unavailable · ${SITE.short}`}</title>
      </Head>
      <SiteHeader
        account={
          <Link href="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        }
      />
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-12">
        <section role="alert" className="mx-auto flex max-w-xl flex-col gap-4 text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-danger">500</p>
          <h1 className="text-2xl font-bold">This page could not be loaded</h1>
          <p className="text-muted">
            The equipment service did not answer. It may be waking up; try again in a few seconds.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
            >
              Try again
            </button>
            <Link
              href="/resources"
              className="rounded-md border border-line bg-card px-4 py-2 font-medium hover:bg-paper"
            >
              All equipment
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
