import { clsx } from 'clsx';
import { format, formatDistanceToNow } from 'date-fns';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const formatDate = (value) => (value ? format(new Date(value), 'd MMM yyyy') : '—');

export const formatDateTime = (value) =>
  value ? format(new Date(value), 'd MMM yyyy, HH:mm') : '—';

export const timeAgo = (value) =>
  value ? formatDistanceToNow(new Date(value), { addSuffix: true }) : '';

export const toIsoDay = (date) => format(date, 'yyyy-MM-dd');

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

export function stockTone(available, total) {
  if (!total || available <= 0) return 'out';
  const ratio = available / total;
  if (ratio <= 0.2) return 'low';
  if (ratio <= 0.5) return 'medium';
  return 'high';
}

export const capitalize = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);
