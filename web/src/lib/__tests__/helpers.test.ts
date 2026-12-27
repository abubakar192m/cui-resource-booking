import { availability } from '../format';
import { safeCallbackUrl } from '../safe-redirect';
import { cleanPage, cleanQuery, resourcesHref } from '../search-params';

describe('URL search state', () => {
  it('turns bad page values into 1', () => {
    expect(cleanPage('3')).toBe(3);
    for (const bad of ['abc', '-1', '0', '1.5', '', undefined, ' ', '99999999']) {
      expect(cleanPage(bad)).toBe(1);
    }
    expect(cleanPage(['2', '5'])).toBe(2);
  });

  it('trims and shortens the query', () => {
    expect(cleanQuery('  thermal   camera ')).toBe('thermal camera');
    expect(cleanQuery('x'.repeat(300))).toHaveLength(100);
    expect(cleanQuery(undefined)).toBe('');
  });

  it('builds clean URLs (no page 1, no empty q)', () => {
    expect(resourcesHref('', 1)).toBe('/resources');
    expect(resourcesHref('scope', 1)).toBe('/resources?q=scope');
    expect(resourcesHref('a&b', 3)).toBe('/resources?q=a%26b&page=3');
  });
});

describe('safeCallbackUrl', () => {
  it('accepts same-site paths only', () => {
    expect(safeCallbackUrl('/dashboard')).toBe('/dashboard');
    expect(safeCallbackUrl('/staff?status=pending')).toBe('/staff?status=pending');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'dashboard', '/login', '', null]) {
      expect(safeCallbackUrl(bad)).toBeNull();
    }
  });
});

describe('availability', () => {
  it('labels every level in words', () => {
    expect(availability(0, 4)).toEqual({ level: 'none', label: 'All lent out', count: '0 of 4 available' });
    expect(availability(1, 9).label).toBe('Few left');
    expect(availability(5, 9).label).toBe('Available');
  });
});
