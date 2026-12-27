import Link from 'next/link';
import { SITE } from '@/lib/site';

const LINKS = [
  { href: '/resources', label: 'Equipment' },
  { href: '/dashboard', label: 'My loans' },
  { href: '/staff', label: 'Staff desk' },
];

// A Server Component: it must not read the session, or every page would turn dynamic.
// The signed-in part is the small Client Component passed in as `account`.
export function SiteHeader({ account }: { account?: React.ReactNode }) {
  return (
    <header className="border-b border-line bg-card">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold text-ink">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-md bg-accent text-sm font-bold text-white"
          >
            ED
          </span>
          <span>{SITE.short}</span>
        </Link>
        <nav
          aria-label="Main"
          className="order-last flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:order-none sm:w-auto sm:flex-1"
        >
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded px-1 py-1 text-muted hover:text-ink hover:underline"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto text-sm">{account}</div>
      </div>
    </header>
  );
}
