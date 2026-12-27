import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

// Static page; only the form is a Client Component. It reads ?callbackUrl= in the browser,
// so it sits in a Suspense boundary and the page itself stays static.
export default function LoginPage() {
  return (
    <section className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="text-muted">Use your desk username, for example student1.</p>
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg border border-line bg-card" />}>
        <LoginForm />
      </Suspense>
    </section>
  );
}
