import { ApiError, apiFetch } from './api';
import { isObjectId } from './ids';
import type { PageMeta, Resource } from './types';

export const PAGE_SIZE = 12;
// Cache tag of one detail page, so a booking change can refresh it at once.
export const resourceTag = (id: string) => `resource:${id}`;

// Live list for the SSR page: never cached.
export function listResources(
  { q, page, limit = PAGE_SIZE }: { q: string; page: number; limit?: number },
  correlationId?: string,
) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (q) params.set('q', q);
  return apiFetch<{ data: Resource[]; meta: PageMeta }>(`/api/v1/resources?${params}`, {
    cache: 'no-store',
    correlationId,
  });
}

// For the ISR detail page. null only when the API says 404; any other failure is thrown, so a
// sleeping API is shown as an error with a retry button and is never cached as "not found".
export async function getResource(id: string): Promise<Resource | null> {
  if (!isObjectId(id)) return null;
  try {
    const res = await apiFetch<{ data: Resource }>(`/api/v1/resources/${id}`, {
      next: { revalidate: 60, tags: [resourceTag(id)] },
    });
    return res.data;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

// Every active item (at most 20 pages of 50). Throws if the API fails.
export async function fetchAllResources(correlationId?: string): Promise<Resource[]> {
  const all: Resource[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const res = await apiFetch<{ data: Resource[]; meta: PageMeta }>(
      `/api/v1/resources?page=${page}&limit=50`,
      { cache: 'no-store', timeoutMs: 10_000, correlationId },
    );
    all.push(...res.data);
    if (page >= res.meta.totalPages) break;
  }
  return all;
}

// Every id, for generateStaticParams. [] when the API cannot be reached, so a sleeping API
// cannot fail the build; those pages are then rendered on first request instead.
export async function allResourceIds(): Promise<string[]> {
  try {
    return (await fetchAllResources()).map((r) => r.id);
  } catch {
    return [];
  }
}
