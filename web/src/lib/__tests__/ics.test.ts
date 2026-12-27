/**
 * @jest-environment node
 */
import { calendarFileName, escapeText, foldLine, loanCalendar } from '@/lib/ics';
import type { Loan } from '@/lib/types';

const LOAN: Loan = {
  id: '6b303ed002a532a24937ed34',
  userId: 'u1',
  equipmentId: 'e1',
  quantity: 2,
  status: 'confirmed',
  startDate: '2026-12-20T00:00:00.000Z',
  endDate: '2026-12-27T00:00:00.000Z',
  purpose: 'Signals lab; week 6, part 2',
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
  equipment: { id: 'e1', name: 'Oscilloscope', category: 'Electronics', imageUrl: null, location: 'Electronics Lab' },
};

describe('loan calendar file', () => {
  const ics = loanCalendar(LOAN, { host: 'booking.test', now: new Date('2026-12-21T10:20:30Z') });
  const lines = ics.split('\r\n');

  it('is a VCALENDAR with CRLF line ends and one all-day event on the end date', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/);
    expect(lines).toEqual(
      expect.arrayContaining([
        'UID:loan-6b303ed002a532a24937ed34@booking.test',
        'DTSTAMP:20261221T102030Z',
        'DTSTART;VALUE=DATE:20261227',
        'DTEND;VALUE=DATE:20261228',
        'SUMMARY:Return Oscilloscope (2 units)',
        'LOCATION:Electronics Lab',
        'TRIGGER:-P1D',
      ]),
    );
  });

  it('escapes commas and semicolons in text and keeps every line within 75 octets', () => {
    expect(ics.replace(/\r\n /g, '')).toContain('Purpose: Signals lab\\; week 6\\, part 2');
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it('folds long lines without splitting a character, and escapes newlines', () => {
    const long = `DESCRIPTION:${'é'.repeat(60)}`;
    const folded = foldLine(long);
    expect(folded.split('\r\n ').join('')).toBe(long);
    for (const part of folded.split('\r\n')) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(escapeText('a\nb\\c')).toBe('a\\nb\\\\c');
  });

  it('names the file after the item', () => {
    expect(calendarFileName(LOAN)).toBe('loan-oscilloscope.ics');
  });
});
