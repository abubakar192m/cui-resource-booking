// Server and browser format dates the same way (Asia/Karachi), so hydration never differs.
const DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export const formatDate = (iso: string) => DATE.format(new Date(iso));

export type AvailabilityLevel = 'available' | 'low' | 'none';

export interface Availability {
  level: AvailabilityLevel;
  label: string;
  count: string;
}

// A number and a word, never colour alone.
export function availability(available: number, total: number): Availability {
  const count = `${available} of ${total} available`;
  if (available <= 0) return { level: 'none', label: 'All lent out', count };
  if (available === 1 || available / total <= 0.2) return { level: 'low', label: 'Few left', count };
  return { level: 'available', label: 'Available', count };
}
