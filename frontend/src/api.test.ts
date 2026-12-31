import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEntry,
  createProduct,
  deleteEntry,
  deleteProduct,
  getEntry,
  getPage,
  getProduct,
  isEntry,
  isProduct,
  updateEntry,
  updateProduct,
  type Entry,
  type Product,
  type ProductValues,
} from './api.ts';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const product: Product = {
  id: 1,
  sku: 'AB-1',
  name: 'Drill',
  description: null,
  measure: 'unit',
  price: 1250.5,
  totalQuantity: 0,
};
const entry: Entry = {
  id: 7,
  measure: 'unit',
  quantity: 5,
  cost: 1234.5,
  expiryDate: '2026-12-31',
  serialNumber: null,
  location: 'Shelf A',
};

const getProducts = (body: unknown, status = 200, page = 1, pageOf?: number) => {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  fetchMock.mockResolvedValue(new Response(text, { status }));
  return getPage('/products', page, isProduct, new AbortController().signal, pageOf);
};

describe('getPage', () => {
  it('returns the items and the total', async () => {
    const answer = await getProducts({ items: [product], totalCount: 45 }, 200, 3);

    expect(answer).toEqual({ kind: 'ready', items: [product], totalCount: 45, page: 3 });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/products?page=3&pageSize=20',
      expect.anything(),
    );
  });

  it('accepts a page past the end', async () => {
    const answer = await getProducts({ items: [], totalCount: 20 }, 200, 2);
    expect(answer).toEqual({ kind: 'ready', items: [], totalCount: 20, page: 2 });
  });

  it('looks for a product, and returns the page of the answer', async () => {
    const answer = await getProducts({ items: [product], totalCount: 45, page: 2 }, 200, 1, 46);

    expect(answer).toEqual({ kind: 'ready', items: [product], totalCount: 45, page: 2 });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/products?page=1&pageSize=20&pageOf=46',
      expect.anything(),
    );
  });

  it('uses the page of the answer to recognize an existing page without items', async () => {
    const pastTheEnd = { items: [], totalCount: 20, page: 2 };
    expect(await getProducts(pastTheEnd, 200, 1, 46)).toMatchObject({ kind: 'ready', page: 2 });
    const existing = { items: [], totalCount: 21, page: 2 };
    expect(await getProducts(existing, 200, 3, 46)).toEqual({ kind: 'error' });
  });

  it.each([undefined, null, '2', 1.5, 0])('returns error for the page %s', async (page) => {
    const body = { items: [product], totalCount: 45, page };
    expect(await getProducts(body, 200, 1, 46)).toEqual({ kind: 'error' });
  });

  it('returns notFound only for 404 with the title', async () => {
    expect(await getProducts({ title: 'Product not found' }, 404)).toEqual({ kind: 'notFound' });
  });

  it.each([
    ['404 with another title', { title: 'Not Found' }, 404],
    ['404 with the title of an entry', { title: 'Entry not found' }, 404],
    ['404 with HTML', '<!doctype html>', 404],
    ['404 without a body', '', 404],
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

describe('createProduct', () => {
  const values: ProductValues = {
    sku: 'AB-1',
    name: 'Drill',
    description: null,
    measure: 'unit',
    price: 1250.5,
  };
  const unknown = { kind: 'unknown' };
  const rejected = (errors = {}, isConflict = false) => ({ kind: 'rejected', errors, isConflict });

  const create = (body: string | object, status: number) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    fetchMock.mockResolvedValue(new Response(text, { status }));
    return createProduct(values);
  };

  it('sends the values and returns the saved product', async () => {
    expect(await create(product, 201)).toEqual({ kind: 'saved', product });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/products');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"sku":"AB-1","name":"Drill","description":null,"measure":"unit","price":1250.5}',
    });
  });

  it('returns the first text of each known field', async () => {
    const errors = { sku: ['One', 'Two'], description: ['Three'], price: ['Four'], id: ['Five'] };
    expect(await create({ errors }, 400)).toEqual(
      rejected({ sku: 'One', description: 'Three', price: 'Four' }),
    );
  });

  it('says whether the status was 409', async () => {
    expect(await create({ errors: { sku: ['One'] } }, 409)).toEqual(rejected({ sku: 'One' }, true));
  });

  it.each<[string, string | object, number]>([
    ['400 without errors', { status: 400 }, 400],
    ['400 with another field', { errors: { Sku: ['One'] } }, 400],
    ['400 with wrong errors', { errors: { sku: 'One', name: [], description: [5] } }, 400],
    ['400 with null', 'null', 400],
    ['404 with HTML', '<!doctype html>', 404],
    ['415 without a body', '', 415],
  ])('returns rejected without fields for %s', async (_, body, status) => {
    expect(await create(body, status)).toEqual(rejected());
  });

  it.each<[string, string | object, number]>([
    ['500', { errors: { sku: ['One'] } }, 500],
    ['200', product, 200],
    ['201 with a wrong body', { ...product, id: null }, 201],
    ['201 with HTML', '<!doctype html>', 201],
  ])('returns unknown for %s', async (_, body, status) => {
    expect(await create(body, status)).toEqual(unknown);
  });

  it('returns unknown without a connection', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await createProduct(values)).toEqual(unknown);
  });

  it('returns unknown after 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    const done = vi.fn();
    void createProduct(values).then(done);

    await vi.advanceTimersByTimeAsync(4999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledExactlyOnceWith(unknown);
  });
});

describe('getProduct', () => {
  const get = (body: string | object, status: number) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    fetchMock.mockResolvedValue(new Response(text, { status }));
    return getProduct(1, new AbortController().signal);
  };

  it('returns the product', async () => {
    expect(await get(product, 200)).toEqual({ kind: 'ready', product });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/products/1', expect.anything());
  });

  it('returns notFound only for 404 with the title', async () => {
    expect(await get({ title: 'Product not found' }, 404)).toEqual({ kind: 'notFound' });
  });

  it.each<[string, string | object, number]>([
    ['404 with another title', { title: 'Not Found' }, 404],
    ['404 with HTML', '<!doctype html>', 404],
    ['404 without a body', '', 404],
    ['500 with the title', { title: 'Product not found' }, 500],
    ['201', product, 201],
    ['200 with a wrong body', { ...product, id: null }, 200],
    ['200 with HTML', '<!doctype html>', 200],
  ])('returns error for %s', async (_, body, status) => {
    expect(await get(body, status)).toEqual({ kind: 'error' });
  });

  it('returns error without a connection', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await getProduct(1, new AbortController().signal)).toEqual({ kind: 'error' });
  });
});

describe('updateProduct', () => {
  const update = (body: string | object, status: number) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    fetchMock.mockResolvedValue(new Response(text, { status }));
    return updateProduct(1, {
      sku: 'AB-1',
      name: 'Drill',
      description: null,
      measure: 'unit',
      price: 1250.5,
    });
  };

  it('sends the values to the address of the product', async () => {
    expect(await update(product, 200)).toEqual({ kind: 'saved', product });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/products/1');
    expect(init).toMatchObject({
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{"sku":"AB-1","name":"Drill","description":null,"measure":"unit","price":1250.5}',
    });
  });

  it('returns notFound only for 404 with the title', async () => {
    expect(await update({ title: 'Product not found' }, 404)).toEqual({ kind: 'notFound' });
  });

  it.each<[string, string | object, number]>([
    ['404 with another title', { title: 'Not Found' }, 404],
    ['404 with HTML', '<!doctype html>', 404],
    ['404 without a body', '', 404],
    ['400 with the title', { title: 'Product not found' }, 400],
  ])('returns rejected without fields for %s', async (_, body, status) => {
    const rejected = { kind: 'rejected', errors: {}, isConflict: false };
    expect(await update(body, status)).toEqual(rejected);
  });

  it('returns unknown for 201', async () => {
    expect(await update(product, 201)).toEqual({ kind: 'unknown' });
  });
});

describe('deleteProduct', () => {
  const remove = (body: string | object | null, status: number) => {
    const text = typeof body === 'string' || body === null ? body : JSON.stringify(body);
    fetchMock.mockResolvedValue(new Response(text, { status }));
    return deleteProduct(1);
  };

  it('sends one request without a body to the address of the product', async () => {
    expect(await remove(null, 204)).toBe('deleted');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/products/1');
    expect(init!.method).toBe('DELETE');
    expect(init!.body).toBeUndefined();
  });

  it('returns notFound only for 404 with the title', async () => {
    expect(await remove({ title: 'Product not found' }, 404)).toBe('notFound');
  });

  it('returns hasEntries for 409 with the key, whatever the text is', async () => {
    expect(await remove({ errors: { entries: ['Another text'] } }, 409)).toBe('hasEntries');
  });

  it.each<[string, string | object, number]>([
    ['404 with another title', { title: 'Not Found' }, 404],
    ['404 with HTML', '<!doctype html>', 404],
    ['404 without a body', '', 404],
    ['400 with the title', { title: 'Product not found' }, 400],
    ['400 with the key', { errors: { entries: ['One'] } }, 400],
    ['409 with another key', { errors: { sku: ['One'] } }, 409],
    ['409 without errors', { title: 'Conflict' }, 409],
    ['409 with wrong errors', { errors: 'entries' }, 409],
    ['409 with null', 'null', 409],
    ['409 without a body', '', 409],
  ])('returns rejected for %s', async (_, body, status) => {
    expect(await remove(body, status)).toBe('rejected');
  });

  it.each<[string, string | object, number]>([
    ['200', product, 200],
    ['202', '', 202],
    ['302', '', 302],
    ['500 with the title', { title: 'Product not found' }, 500],
    ['500 with the key', { errors: { entries: ['One'] } }, 500],
  ])('returns unknown for %s', async (_, body, status) => {
    expect(await remove(body, status)).toBe('unknown');
  });

  it('returns unknown without a connection', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await deleteProduct(1)).toBe('unknown');
  });

  it('returns unknown after 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    const done = vi.fn();
    void deleteProduct(1).then(done);

    await vi.advanceTimersByTimeAsync(4999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledExactlyOnceWith('unknown');
  });
});

describe('entries', () => {
  const { id: _, ...values } = entry;
  const url = '/api/products/1/entries';
  const answer = (body: string | object | null, status: number) => {
    const text = typeof body === 'string' || body === null ? body : JSON.stringify(body);
    fetchMock.mockResolvedValue(new Response(text, { status }));
  };
  const get = () => getEntry(1, 7, new AbortController().signal);
  const create = () => createEntry(1, values);
  const update = () => updateEntry(1, 7, values);
  const remove = () => deleteEntry(1, 7);
  const rejected = (errors = {}, isConflict = false) => ({ kind: 'rejected', errors, isConflict });

  it.each([
    ['getEntry', get, 'GET', `${url}/7`, 200, { kind: 'ready', entry }],
    ['createEntry', create, 'POST', url, 201, { kind: 'saved', entry }],
    ['updateEntry', update, 'PUT', `${url}/7`, 200, { kind: 'saved', entry }],
    ['deleteEntry', remove, 'DELETE', `${url}/7`, 204, 'deleted'],
  ])(
    '%s sends one request and reads its answer',
    async (_, send, method, address, status, result) => {
      answer(status === 204 ? null : entry, status);
      expect(await send()).toEqual(result);
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
        address,
        expect.objectContaining({ method }),
      );
      const { body } = fetchMock.mock.calls[0][1]!;
      const hasBody = method === 'POST' || method === 'PUT';
      expect(body).toBe(hasBody ? JSON.stringify(values) : undefined);
    },
  );

  it.each([
    ['Product not found', 'productNotFound'],
    ['Entry not found', 'entryNotFound'],
  ])('tell "%s" from the other 404', async (title, kind) => {
    for (const send of [get, create, update]) {
      answer({ title }, 404);
      expect(await send()).toEqual({ kind });
    }
    answer({ title }, 404);
    expect(await remove()).toBe(kind);
  });

  it.each<[string, string | object, number]>([
    ['404 with another title', { title: 'Not Found' }, 404],
    ['404 with HTML', '<!doctype html>', 404],
    ['404 without a body', '', 404],
    ['400 with the title', { title: 'Entry not found' }, 400],
  ])('do not say that something is missing for %s', async (_, body, status) => {
    answer(body, status);
    expect(await get()).toEqual({ kind: 'error' });
    for (const send of [create, update]) {
      answer(body, status);
      expect(await send()).toEqual(rejected());
    }
    answer(body, status);
    expect(await remove()).toBe('rejected');
  });

  it('return the known fields of a rejection, and whether it is 409', async () => {
    const errors = { quantity: ['One', 'Two'], expiryDate: ['Three'], sku: ['Four'] };
    answer({ errors }, 400);
    expect(await create()).toEqual(rejected({ quantity: 'One', expiryDate: 'Three' }));
    answer({ errors: { serialNumber: ['One'] } }, 409);
    expect(await update()).toEqual(rejected({ serialNumber: 'One' }, true));
  });

  it('return the error of the measure, which has no field in the form', async () => {
    answer({ errors: { measure: ['One'] } }, 409);
    expect(await create()).toEqual(rejected({ measure: 'One' }, true));
    answer({ errors: { measure: ['One'] } }, 409);
    expect(await update()).toEqual(rejected({ measure: 'One' }, true));
  });

  it.each<[string, string | object, number]>([
    ['500 with the title', { title: 'Entry not found' }, 500],
    ['202', entry, 202],
    ['200 with a wrong body', { ...entry, id: null }, 200],
    ['201 with a wrong body', { ...entry, id: null }, 201],
    ['HTML', '<!doctype html>', 200],
  ])('have no clear answer for %s', async (_, body, status) => {
    answer(body, status);
    expect(await get()).toEqual({ kind: 'error' });
    for (const send of [create, update]) {
      answer(body, status);
      expect(await send()).toEqual({ kind: 'unknown' });
    }
    answer(body, status);
    expect(await remove()).toBe('unknown');
  });

  it('do not throw without a connection', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await get()).toEqual({ kind: 'error' });
    expect(await create()).toEqual({ kind: 'unknown' });
    expect(await update()).toEqual({ kind: 'unknown' });
    expect(await remove()).toBe('unknown');
  });
});

describe('item checks', () => {
  it('accept complete items', () => {
    expect(isProduct(product)).toBe(true);
    expect(isProduct({ ...product, price: 0 })).toBe(true);
    expect(isProduct({ ...product, price: null })).toBe(true);
    expect(isEntry(entry)).toBe(true);
    expect(isEntry({ ...entry, expiryDate: null, location: null })).toBe(true);
  });

  it.each(Object.keys(product))('reject a product with a wrong %s', (field) => {
    expect(isProduct({ ...product, [field]: undefined })).toBe(false);
  });

  it('accept decimals only by weight', () => {
    expect(isProduct({ ...product, measure: 'weight', totalQuantity: 0.35 })).toBe(true);
    expect(isEntry({ ...entry, measure: 'weight', quantity: 0.35 })).toBe(true);
    expect(isProduct({ ...product, totalQuantity: 0.35 })).toBe(false);
    expect(isEntry({ ...entry, quantity: 0.35 })).toBe(false);
  });

  it.each([null, '', 'liter', 'Weight', 5])('reject the measure %j', (measure) => {
    expect(isProduct({ ...product, measure })).toBe(false);
    expect(isEntry({ ...entry, measure })).toBe(false);
  });

  it('reject a weight that is not a number', () => {
    expect(isProduct({ ...product, measure: 'weight', totalQuantity: '0.35' })).toBe(false);
    expect(isEntry({ ...entry, measure: 'weight', quantity: null })).toBe(false);
  });

  it('reject a price that is not a number', () => {
    expect(isProduct({ ...product, price: '1250.5' })).toBe(false);
  });

  it.each(Object.keys(entry))('reject an entry with a wrong %s', (field) => {
    expect(isEntry({ ...entry, [field]: undefined })).toBe(false);
  });

  it('reject an invalid date', () => {
    expect(isEntry({ ...entry, expiryDate: '2026-13-01' })).toBe(false);
    expect(isEntry({ ...entry, expiryDate: 'soon' })).toBe(false);
  });
});
