import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDate, formatMoney, formatWholeNumber } from './format.ts';

const useLanguage = (language: string) =>
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language]);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('format', () => {
  it.each([
    ['en-US', '4,000,000,000', '1,234.50', '9,999,999,999.99', '12/31/2026'],
    ['es-AR', '4.000.000.000', '1.234,50', '9.999.999.999,99', '31/12/2026'],
  ])('uses the language %s', (language, total, cost, highest, date) => {
    useLanguage(language);
    expect(formatWholeNumber(4_000_000_000)).toBe(total);
    expect(formatMoney(1234.5)).toBe(cost);
    expect(formatMoney(9_999_999_999.99)).toBe(highest);
    expect(formatDate('2026-12-31')).toBe(date);
  });

  it('keeps the day in a time zone behind UTC', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    useLanguage('en-US');
    // Proves that the time zone is active.
    expect(new Date('2026-12-31').getDate()).toBe(30);
    expect(formatDate('2026-12-31')).toBe('12/31/2026');
  });
});
