import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatAmountToEdit,
  formatDate,
  formatMoney,
  formatPrice,
  formatQuantity,
  formatQuantityToEdit,
  formatWholeNumber,
  parseDate,
} from './format.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('format', () => {
  it.each(['en-US', 'de-DE', 'es-AR'])(
    'writes amounts, numbers and dates as in Argentina, in a browser in %s',
    (language) => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language]);
      vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
      expect([0, 12.5, 999.99, 1250, 9_999_999_999.99].map(formatMoney)).toEqual([
        '$\u00A00,00',
        '$\u00A012,50',
        '$\u00A0999,99',
        '$\u00A01.250,00',
        '$\u00A09.999.999.999,99',
      ]);
      expect([0, 999, 1000, 1250, 4_000_000_000].map(formatWholeNumber)).toEqual([
        '0',
        '999',
        '1.000',
        '1.250',
        '4.000.000.000',
      ]);
      expect(['2026-12-31', '2027-01-05'].map(formatDate)).toEqual(['31/12/2026', '05/01/2027']);
      expect(
        [0, 0.001, 0.35, 1.25, 1250, 999_999.999].map((value) => formatQuantity(value, 'weight')),
      ).toEqual(['0,000 kg', '0,001 kg', '0,350 kg', '1,250 kg', '1.250,000 kg', '999.999,999 kg']);
      expect([0, 1250].map((value) => formatQuantity(value, 'unit'))).toEqual(['0', '1.250']);
      expect([0, 12_500].map((value) => formatPrice(value, 'weight'))).toEqual([
        '$\u00A00,00 por\u00A0kilo',
        '$\u00A012.500,00 por\u00A0kilo',
      ]);
      expect(formatPrice(1250, 'unit')).toBe('$\u00A01.250,00');
      expect([0, 0.35, 1250].map((value) => formatQuantityToEdit(value, 'weight'))).toEqual([
        '0,000',
        '0,350',
        '1250,000',
      ]);
      expect(formatQuantityToEdit(1250, 'unit')).toBe('1250');
      expect([12.5, 1250, 0].map(formatAmountToEdit)).toEqual(['12,50', '1250,00', '0,00']);
    },
  );

  it.each([
    ['America/Los_Angeles', 30],
    ['Asia/Tokyo', 31],
  ])('keeps the day in any time zone, such as %s', (timeZone, localDay) => {
    vi.stubEnv('TZ', timeZone);
    // Proves that the time zone is active.
    expect(new Date('2026-12-31').getDate()).toBe(localDay);
    expect(new Date('2026-12-31T20:00Z').getDate()).toBe(timeZone === 'Asia/Tokyo' ? 1 : 31);
    expect(formatDate('2026-12-31')).toBe('31/12/2026');
    expect(parseDate('31/12/2026')).toBe('2026-12-31');
  });
});

describe('parseDate', () => {
  it('reads back every day from 1900 to 2100', () => {
    const day = new Date('1900-01-01');
    let count = 0;
    for (; day.getUTCFullYear() <= 2100; day.setUTCDate(day.getUTCDate() + 1)) {
      const date = day.toISOString().slice(0, 10);
      const text = formatDate(date);
      if (parseDate(text) !== date || parseDate(text.replaceAll('/', '')) !== date) {
        expect.fail(`${date} is read as another date`);
      }
      count++;
    }
    expect(count).toBe(73_414);
  });

  it.each([
    ['31/12/2026', '2026-12-31'],
    ['5/1/2027', '2027-01-05'],
    ['05-01-2027', '2027-01-05'],
    ['05.01.2027', '2027-01-05'],
    ['05012027', '2027-01-05'],
    ['29/2/2028', '2028-02-29'],
    ['1/1/1900', '1900-01-01'],
    ['31/12/9999', '9999-12-31'],
  ])('reads %s', (text, expected) => {
    expect(parseDate(text)).toBe(expected);
  });

  it.each([
    '',
    '31/02/2027',
    '29/02/2027',
    '12/31/2026',
    '0/1/2027',
    '1/0/2027',
    '31/12/26',
    '12/2026',
    '31/12/1899',
    '31/12/0027',
    '1/1/10000',
    '5/1-2027',
    '2027-01-05',
    '20270105',
    '5012027',
    '5 1 2027',
    '5/1/2027 ',
    '٠٥/٠١/٢٠٢٧',
  ])('rejects "%s"', (text) => {
    expect(parseDate(text)).toBeUndefined();
  });
});
