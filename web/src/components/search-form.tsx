import { MAX_QUERY } from '@/lib/search-params';

// A plain GET form: it works without JavaScript, and sending only `q` starts again at page 1.
export function SearchForm({ q }: { q: string }) {
  return (
    <form action="/resources" method="get" role="search" className="flex flex-col gap-2 sm:flex-row">
      <label htmlFor="q" className="sr-only">
        Search equipment
      </label>
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={q}
        maxLength={MAX_QUERY}
        placeholder="Search by name, category or description"
        className="min-w-0 flex-1 rounded-md border border-line bg-card px-3 py-2"
      />
      <button
        type="submit"
        className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
      >
        Search
      </button>
    </form>
  );
}
