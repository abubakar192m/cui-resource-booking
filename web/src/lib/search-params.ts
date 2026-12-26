// Search state lives in the URL (?q=&page=). These turn whatever is there into safe values.

export const MAX_QUERY = 100;
const MAX_PAGE = 10_000;

type Raw = string | string[] | undefined;
const first = (value: Raw) => (Array.isArray(value) ? value[0] : value);

export function cleanPage(value: Raw): number {
  const raw = first(value)?.trim();
  if (!raw || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  return page >= 1 && page <= MAX_PAGE ? page : 1;
}

export function cleanQuery(value: Raw): string {
  return (first(value) ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY);
}

// The canonical URL for a search. Page 1 and an empty query are left out.
export function resourcesHref(q: string, page = 1): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/resources?${query}` : '/resources';
}
