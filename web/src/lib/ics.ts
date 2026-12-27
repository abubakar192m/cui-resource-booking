// A calendar file (RFC 5545) for a loan: one all-day "return" event on the end date, with a
// reminder the day before. Own code: the format is a few lines of text.
import type { Loan } from './types';

const CRLF = '\r\n';

// TEXT values escape backslash, semicolon, comma and newlines.
export const escapeText = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Lines longer than 75 octets continue on the next line after a space. Cuts never split a
// UTF-8 character.
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + bytes > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateValue = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const stampValue = (d: Date) =>
  `${dateValue(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

export function loanCalendar(loan: Loan, { host = 'cui-booking', now = new Date() } = {}): string {
  const name = loan.equipment?.name ?? 'Lab equipment';
  const due = new Date(loan.endDate);
  const dayAfter = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate() + 1));
  const units = `${loan.quantity} unit${loan.quantity === 1 ? '' : 's'}`;
  const description = [
    `Return ${units} of ${name} to the lab desk.`,
    `Loan ${dateValue(new Date(loan.startDate))} to ${dateValue(due)}, status ${loan.status}.`,
    loan.purpose ? `Purpose: ${loan.purpose}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CUI ResourceHub//Lab equipment loans//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:loan-${loan.id}@${host}`,
    `DTSTAMP:${stampValue(now)}`,
    `DTSTART;VALUE=DATE:${dateValue(due)}`,
    `DTEND;VALUE=DATE:${dateValue(dayAfter)}`,
    `SUMMARY:${escapeText(`Return ${name} (${units})`)}`,
    `DESCRIPTION:${escapeText(description)}`,
    ...(loan.equipment?.location ? [`LOCATION:${escapeText(loan.equipment.location)}`] : []),
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(`${name} is due back tomorrow`)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}

export const calendarFileName = (loan: Loan) =>
  `loan-${(loan.equipment?.name ?? 'equipment').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.ics`;
