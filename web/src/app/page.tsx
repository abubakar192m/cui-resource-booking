import Link from 'next/link';
import { SITE } from '@/lib/site';

// SSG: nothing here depends on the request or on live data.
const STEPS = [
  {
    title: 'Find it',
    text: 'Browse oscilloscopes, kits, meters and cameras, with live counts of free units.',
  },
  {
    title: 'Request units',
    text: 'Pick a quantity and dates. If someone took the last unit first, you are told at once.',
  },
  {
    title: 'Collect and return',
    text: 'Lab staff confirm the loan, hand it over, and mark it returned when you bring it back.',
  },
];

export default function HomePage() {
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <p className="text-sm font-medium uppercase tracking-wide text-accent">
          COMSATS University Islamabad
        </p>
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{SITE.title}</h1>
        <p className="max-w-2xl text-lg text-muted">{SITE.description}</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/resources"
            className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
          >
            Browse equipment
          </Link>
          <Link
            href="/dashboard"
            className="rounded-md border border-line bg-card px-4 py-2 font-medium hover:bg-paper"
          >
            My loans
          </Link>
          <Link href="/login" className="px-2 py-2 font-medium text-accent hover:underline">
            Sign in
          </Link>
        </div>
      </section>

      <section aria-labelledby="how" className="flex flex-col gap-4">
        <h2 id="how" className="text-xl font-semibold">
          How borrowing works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="rounded-lg border border-line bg-card p-4">
              <p className="text-sm font-semibold text-accent">Step {i + 1}</p>
              <h3 className="mt-1 font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-lg border border-line bg-card p-4 text-sm text-muted">
        <h2 className="font-semibold text-ink">Who can do what</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Anyone can browse the catalogue.</li>
          <li>Students request loans and can cancel their own pending or confirmed loans.</li>
          <li>Lab staff see every loan and move it forward: confirmed, then completed.</li>
        </ul>
      </section>
    </div>
  );
}
