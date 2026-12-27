import type { Metadata } from 'next';
import { AccountMenu } from '@/components/account-menu';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { SITE } from '@/lib/site';
import { Providers } from './providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: SITE.title, template: `%s · ${SITE.short}` },
  description: SITE.description,
};

// No auth(), cookies() or headers() here: any of them would make every page dynamic and
// silently turn off SSG and ISR. The session is read in the browser by AccountMenu.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <Providers>
          <SiteHeader account={<AccountMenu />} />
          <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
