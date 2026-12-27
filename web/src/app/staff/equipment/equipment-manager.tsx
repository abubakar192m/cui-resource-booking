'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { HttpError, requestJson } from '@/lib/http';
import type { Resource } from '@/lib/types';

type Draft = { name: string; category: string; location: string; description: string; totalQuantity: string };

const EMPTY: Draft = { name: '', category: '', location: '', description: '', totalQuantity: '1' };
const draftOf = (r: Resource): Draft => ({
  name: r.name,
  category: r.category,
  location: r.location ?? '',
  description: r.description ?? '',
  totalQuantity: String(r.totalQuantity),
});

// Browser-side checks mirror the Route Handler's Joi schema, so most mistakes are caught
// before a request; the server checks again either way.
function check(d: Draft): string | null {
  if (d.name.trim().length < 2) return 'Name must be at least 2 characters.';
  if (d.category.trim().length < 2) return 'Category must be at least 2 characters.';
  const n = Number(d.totalQuantity);
  if (d.totalQuantity.trim() === '' || !Number.isInteger(n) || n < 0 || n > 10_000) {
    return 'Total units must be a whole number from 0 to 10000.';
  }
  return null;
}

const bodyOf = (d: Draft) =>
  JSON.stringify({
    name: d.name.trim(),
    category: d.category.trim(),
    location: d.location.trim(),
    description: d.description.trim(),
    totalQuantity: Number(d.totalQuantity),
  });

const message = (err: unknown) => (err instanceof HttpError ? err.message : 'Something went wrong. Please try again.');

function Fields({ draft, onChange, prefix }: { draft: Draft; onChange: (d: Draft) => void; prefix: string }) {
  const field = (key: keyof Draft, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${prefix}-${key}`} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={`${prefix}-${key}`}
        value={draft[key]}
        onChange={(e) => onChange({ ...draft, [key]: e.target.value })}
        className="rounded-md border border-line bg-card px-3 py-2"
        {...extra}
      />
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {field('name', 'Name', { maxLength: 120 })}
      {field('category', 'Category', { maxLength: 60 })}
      {field('location', 'Location (optional)', { maxLength: 120 })}
      {field('totalQuantity', 'Total units', { type: 'number', inputMode: 'numeric', min: 0, max: 10_000 })}
      <div className="sm:col-span-2">{field('description', 'Description (optional)', { maxLength: 2000 })}</div>
    </div>
  );
}

function Alert({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
      {text}
    </p>
  );
}

function CreateForm({ onDone }: { onDone: (name: string) => void }) {
  const prefix = useId();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = check(draft);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await requestJson('/api/staff/equipment', { method: 'POST', body: bodyOf(draft) });
      setDraft(EMPTY);
      onDone(draft.name.trim());
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Add an item" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5">
      <h2 className="text-lg font-semibold">Add an item</h2>
      <Fields draft={draft} onChange={setDraft} prefix={prefix} />
      <Alert text={error} />
      <button
        type="submit"
        disabled={busy}
        className="self-start rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-60"
      >
        {busy ? 'Adding…' : 'Add item'}
      </button>
    </form>
  );
}

function Row({ item, onChanged }: { item: Resource; onChanged: (text: string) => void }) {
  const prefix = useId();
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm-delete'>('view');
  const [draft, setDraft] = useState<Draft>(() => draftOf(item));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onLoan = item.totalQuantity - item.availableQuantity;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const problem = check(draft);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await requestJson(`/api/staff/equipment/${item.id}`, { method: 'PUT', body: bodyOf(draft) });
      setMode('view');
      onChanged(`Saved ${draft.name.trim()}.`);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await requestJson(`/api/staff/equipment/${item.id}`, { method: 'DELETE' });
      onChanged(`Removed ${item.name}.`);
    } catch (err) {
      // e.g. 409 "Cannot deactivate: 2 loan(s) are still pending or confirmed"
      setError(message(err));
      setMode('view');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li aria-label={item.name} className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4">
      {mode === 'edit' ? (
        <form onSubmit={save} noValidate aria-label={`Edit ${item.name}`} className="flex flex-col gap-3">
          <Fields draft={draft} onChange={setDraft} prefix={prefix} />
          <Alert text={error} />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-60">
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(draftOf(item));
                setError(null);
                setMode('view');
              }}
              className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-paper"
            >
              Discard changes
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">{item.name}</p>
              <p className="text-sm text-muted">
                {item.category}
                {item.location ? ` · ${item.location}` : ''} · {item.availableQuantity} of {item.totalQuantity} free
                {onLoan > 0 ? ` · ${onLoan} on loan` : ''}
              </p>
            </div>
            {mode === 'view' ? (
              <div className="flex gap-2">
                <button type="button" onClick={() => setMode('edit')} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-paper">
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setMode('confirm-delete')}
                  className="rounded-md border border-danger/40 px-3 py-1.5 text-sm text-danger hover:bg-danger-soft"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>Remove {item.name} from the catalogue?</span>
                <button
                  type="button"
                  onClick={remove}
                  disabled={busy}
                  className="rounded-md bg-danger px-3 py-1.5 font-medium text-white disabled:opacity-60"
                >
                  {busy ? 'Removing…' : 'Yes, remove'}
                </button>
                <button type="button" onClick={() => setMode('view')} className="rounded-md border border-line px-3 py-1.5 hover:bg-paper">
                  Keep it
                </button>
              </div>
            )}
          </div>
          <Alert text={error} />
        </>
      )}
    </li>
  );
}

export function EquipmentManager({ items }: { items: Resource[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const refresh = (text: string) => {
    setNotice(text);
    startTransition(() => router.refresh());
  };

  return (
    <div className="flex flex-col gap-6">
      <CreateForm onDone={(name) => refresh(`Added ${name}.`)} />
      <p role="status" className={notice ? 'rounded-md bg-accent-soft px-3 py-2 text-sm text-accent-strong' : 'sr-only'}>
        {notice ?? ''}
      </p>
      <section aria-labelledby="catalogue-title" className="flex flex-col gap-3">
        <h2 id="catalogue-title" className="text-lg font-semibold">
          Catalogue ({items.length} items)
        </h2>
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            // The key includes updatedAt so a saved row starts again from the new values.
            <Row key={`${item.id}:${item.updatedAt}`} item={item} onChanged={refresh} />
          ))}
        </ul>
      </section>
    </div>
  );
}
