import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatAmountToEdit, formatDate, formatMoney, formatWholeNumber } from './format.ts';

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

  it.each([
    ['en-US', '.'],
    ['es-AR', ','],
    // Its own digits and separator, which the form rejects.
    ['ar-EG', '.'],
  ])('writes amounts to edit in %s, which read as the same number', (language, separator) => {
    useLanguage(language);
    const cents = [0, 1, 10, 1250, 123450, 999_999_999_999];
    for (let i = 1; i < 2000; i++) {
      cents.push(i * 499_999_997, 999_999_999_999 - i);
    }
    for (const value of cents) {
      const text = `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`;
      const amount = Number(text);
      const toEdit = formatAmountToEdit(amount);
      expect(toEdit).toBe(text.replace('.', separator));
      expect(Number(toEdit.replace(',', '.'))).toBe(amount);
    }
  });
});
