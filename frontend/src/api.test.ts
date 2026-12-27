import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPage, isEntry, isProduct } from './api.ts';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const product = { id: 1, sku: 'AB-1', name: 'Drill', description: null, totalQuantity: 0 };
const entry = {
  id: 7,
  quantity: 5,
  cost: 1234.5,
  price: 1999.99,
  expiryDate: '2026-12-31',
  serialNumber: null,
  location: 'Shelf A',
};

const getProducts = (body: unknown, status = 200, page = 1) => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
  return getPage('/products', page, isProduct, new AbortController().signal);
};

describe('getPage', () => {
  it('returns the items and the total', async () => {
    const answer = await getProducts({ items: [product], totalCount: 45 }, 200, 3);

    expect(answer).toEqual({ kind: 'ready', items: [product], totalCount: 45 });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/products?page=3&pageSize=20',
      expect.anything(),
    );
  });

  it('accepts a page past the end', async () => {
    const answer = await getProducts({ items: [], totalCount: 20 }, 200, 2);
    expect(answer).toEqual({ kind: 'ready', items: [], totalCount: 20 });
  });

  it('returns notFound for 404', async () => {
    expect(await getProducts({ title: 'Product not found' }, 404)).toEqual({ kind: 'notFound' });
  });

  it.each([
    ['status 400', { items: [], totalCount: 0 }, 400],
    ['status 500', { items: [], totalCount: 0 }, 500],
    ['null', null, 200],
    ['no items', { totalCount: 0 }, 200],
    ['no total', { items: [] }, 200],
    ['a wrong item', { items: [product, null], totalCount: 2 }, 200],
    ['an existing page without items', { items: [], totalCount: 1 }, 200],
  ])('returns error for %s', async (_, body, status) => {
    expect(await getProducts(body, status)).toEqual({ kind: 'error' });
  });
});

describe('item checks', () => {
  it('accept complete items', () => {
    expect(isProduct(product)).toBe(true);
    expect(isEntry(entry)).toBe(true);
    expect(isEntry({ ...entry, expiryDate: null, location: null })).toBe(true);
  });

  it.each(Object.keys(product))('reject a product with a wrong %s', (field) => {
    expect(isProduct({ ...product, [field]: undefined })).toBe(false);
  });

  it.each(Object.keys(entry))('reject an entry with a wrong %s', (field) => {
    expect(isEntry({ ...entry, [field]: undefined })).toBe(false);
  });

  it('reject an invalid date', () => {
    expect(isEntry({ ...entry, expiryDate: '2026-13-01' })).toBe(false);
    expect(isEntry({ ...entry, expiryDate: 'soon' })).toBe(false);
  });
});
