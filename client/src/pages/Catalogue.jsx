import { useEffect, useState } from 'react';
import { PackageSearch, Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, Pagination } from '@/components/common';
import { CategoryChips } from '@/components/equipment/CategoryChips';
import { EquipmentCard } from '@/components/equipment/EquipmentCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton, Switch } from '@/components/ui/misc';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCategories, useEquipmentList } from '@/hooks/useEquipment';

const SORTS = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: '-name', label: 'Name (Z–A)' },
  { value: 'category', label: 'Category' },
  { value: 'newest', label: 'Newest' },
];

export default function Catalogue() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') ?? '';
  const category = searchParams.get('category') ?? '';
  const available = searchParams.get('available') === 'true';
  const sort = searchParams.get('sort') ?? 'name';
  const page = Number(searchParams.get('page') ?? 1);

  const [searchInput, setSearchInput] = useState(search);

  const update = (changes) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(changes)) {
      if (v === '' || v === false || v === undefined || (k === 'page' && v === 1)) next.delete(k);
      else next.set(k, String(v));
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== search) update({ search: searchInput.trim(), page: 1 });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [searchInput]);

  const { data: categories } = useCategories();
  const { data, isLoading, isFetching, error, refetch } = useEquipmentList({
    search,
    category,
    available,
    sort,
    page,
    pageSize: 12,
  });

  const filtersActive = search || category || available;

  return (
    <div>
      <PageHeader
        title="Equipment catalogue"
        description={
          data
            ? `${data.meta.total} item${data.meta.total === 1 ? '' : 's'} · stock updates live`
            : 'Browse lab equipment'
        }
      />

      <div className="mb-6 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search equipment, labs, categories…"
              className="pl-9"
              aria-label="Search equipment"
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2">
              <Switch
                id="available-only"
                checked={available}
                onCheckedChange={(v) => update({ available: v, page: 1 })}
              />
              <Label htmlFor="available-only" className="cursor-pointer whitespace-nowrap">
                Available only
              </Label>
            </div>
            <Select
              value={sort}
              onValueChange={(v) => update({ sort: v === 'name' ? '' : v, page: 1 })}
            >
              <SelectTrigger className="w-40" aria-label="Sort by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORTS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <CategoryChips
          categories={categories}
          value={category}
          onChange={(c) => update({ category: c, page: 1 })}
        />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border bg-card">
              <Skeleton className="aspect-[16/10] rounded-none" />
              <div className="space-y-3 p-4">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-2 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="No equipment matches"
          description="Try a different search term or clear the filters."
          action={
            filtersActive && (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput('');
                  setSearchParams({}, { replace: true });
                }}
              >
                <X /> Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          <div
            className={`grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${isFetching ? 'opacity-70' : ''}`}
          >
            {data.items.map((item) => (
              <EquipmentCard key={item.id} item={item} />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={data.meta.totalPages}
            onChange={(p) => {
              update({ page: p });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      )}
    </div>
  );
}
