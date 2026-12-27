import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry, Product } from './api.ts';
import { App } from './App.tsx';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const list = (items: unknown[], totalCount = items.length) => json({ items, totalCount });

const product = (id: number, values: Partial<Product> = {}): Product => ({
  id,
  sku: `SKU-${id}`,
  name: `Product ${id}`,
  description: null,
  totalQuantity: id,
  ...values,
});

const entry = (id: number, values: Partial<Entry> = {}): Entry => ({
  id,
  quantity: 5,
  cost: 1,
  price: 2,
  expiryDate: null,
  serialNumber: null,
  location: `Shelf ${id}`,
  ...values,
});

const productsUrl = (page = 1) => `/api/products?page=${page}&pageSize=20`;
const entriesUrl = (id: number, page = 1) => `/api/products/${id}/entries?page=${page}&pageSize=20`;

type Reply = Response | Promise<Response>;

// Each address has its answers in order. An address without answers fails the request.
function answerWith(answers: Record<string, (() => Reply)[]>) {
  fetchMock.mockImplementation(async (url) => {
    const next = answers[String(url)]?.shift();
    if (!next) {
      throw new TypeError(`Unexpected request: ${String(url)}`);
    }
    return next();
  });
}

function pending() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((r) => (resolve = r));
  return { promise, answer: (response: Response) => act(async () => resolve(response)) };
}

// Like fetch, fails when the request is cancelled.
const neverAnswer: typeof fetch = (_, init) =>
  new Promise((_, reject) => {
    init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
  });

const requests = () => fetchMock.mock.calls.map(([url]) => url);
const announced = () => screen.getByRole('status').textContent;
const button = (name: string) => screen.getByRole('button', { name });
const findButton = (name: string) => screen.findByRole('button', { name });
const isOpen = (name: string) => button(name).getAttribute('aria-expanded') === 'true';
const click = (name: string) => act(async () => fireEvent.click(button(name)));

const cellsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .map((row) => [...row.children].map((cell) => cell.textContent));

const twentyFrom = (first: number) => Array.from({ length: 20 }, (_, i) => product(first + i));

describe('products', () => {
  it('shows a loading message, then the products in the order of the API', async () => {
    const products = pending();
    answerWith({ [productsUrl()]: [() => products.promise] });
    render(<App />);
    expect(announced()).toBe('Loading products…');
    expect(screen.getAllByText('Loading products…')).toHaveLength(2);
    expect(screen.queryByRole('table')).toBeNull();

    await products.answer(
      list([
        product(3, { name: 'zinc', totalQuantity: 4_000_000_000 }),
        product(1, { name: '<b>Apple</b>', totalQuantity: 0 }),
      ]),
    );

    expect(cellsOf(screen.getByRole('table'))).toEqual([
      ['SKU', 'Name', 'Total quantity'],
      ['SKU-3', 'zinc', '4,000,000,000'],
      ['SKU-1', '<b>Apple</b>', '0'],
    ]);
    expect(screen.getAllByRole('columnheader')).toHaveLength(3);
    expect(announced()).toBe('');
    expect(screen.queryByText(/API status/)).toBeNull();
    expect(requests()).toEqual([productsUrl()]);
  });

  it('shows a message instead of a table when there are none', async () => {
    answerWith({ [productsUrl()]: [() => list([])] });
    render(<App />);
    await waitFor(() => expect(announced()).toBe('There are no products yet.'));
    expect(screen.getAllByText('There are no products yet.')).toHaveLength(2);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows 45 products in 3 pages', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45)],
      [productsUrl(2)]: [() => list(twentyFrom(21), 45), () => list(twentyFrom(21), 45)],
      [productsUrl(3)]: [() => list(twentyFrom(41).slice(0, 5), 45)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');
    expect(button('Previous').getAttribute('aria-disabled')).toBe('true');
    expect(button('Next').getAttribute('aria-disabled')).toBe('false');
    await click('Previous');
    expect(requests()).toHaveLength(1);

    await click('Next');
    screen.getByText('Page 2 of 3');
    button('Product 21');
    expect(screen.queryByRole('button', { name: 'Product 1' })).toBeNull();

    await click('Next');
    screen.getByText('Page 3 of 3');
    button('Product 45');
    expect(button('Previous').getAttribute('aria-disabled')).toBe('false');
    expect(button('Next').getAttribute('aria-disabled')).toBe('true');
    await click('Next');
    expect(requests()).toHaveLength(3);

    await click('Previous');
    screen.getByText('Page 2 of 3');
    button('Product 40');
  });

  it('has no paging controls with 20 products', async () => {
    answerWith({ [productsUrl()]: [() => list(twentyFrom(1))] });
    render(<App />);
    await findButton('Product 20');
    expect(screen.queryByText(/^Page/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });

  it('goes to the last page when the page no longer exists', async () => {
    const lastPage = pending();
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45), () => lastPage.promise],
      [productsUrl(2)]: [() => list([], 20)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');

    await click('Next');
    expect(announced()).toBe('Loading products…');
    expect(screen.queryByRole('table')).toBeNull();

    await lastPage.answer(list(twentyFrom(1)));
    button('Product 1');
    expect(requests()).toEqual([productsUrl(1), productsUrl(2), productsUrl(1)]);
  });

  it('shows the empty message when all the products were deleted meanwhile', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45), () => list([])],
      [productsUrl(2)]: [() => list([])],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');

    await click('Next');
    await waitFor(() => expect(announced()).toBe('There are no products yet.'));
    expect(screen.queryByText(/^Page/)).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(requests()).toEqual([productsUrl(1), productsUrl(2), productsUrl(1)]);
  });

  it('ignores a late answer after changing the page quickly', async () => {
    const page2 = pending();
    const page3 = pending();
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45)],
      [productsUrl(2)]: [() => page2.promise],
      [productsUrl(3)]: [() => page3.promise],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');
    await click('Next');
    await click('Next');

    await page2.answer(list(twentyFrom(21), 45));
    expect(announced()).toBe('Loading products…');
    expect(screen.queryByRole('table')).toBeNull();

    await page3.answer(list([product(41)], 45));
    button('Product 41');
  });
});

describe('product errors', () => {
  it.each([
    ['status 500', () => json({ status: 500 }, 500)],
    ['status 404', () => json({ status: 404 }, 404)],
    ['a wrong body', () => json({ items: [{}], totalCount: 1 })],
    ['HTML', () => new Response('<!doctype html>')],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('shows an error for %s, and tries again', async (_, failure) => {
    const second = pending();
    answerWith({ [productsUrl()]: [failure, () => second.promise] });
    render(<App />);
    await waitFor(() => expect(announced()).toBe('The products could not be loaded.'));
    expect(screen.queryByText('There are no products yet.')).toBeNull();

    await click('Try again');
    expect(announced()).toBe('Loading products…');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Products' }));

    await second.answer(list([product(1)]));
    button('Product 1');
    expect(requests()).toEqual([productsUrl(), productsUrl()]);
  });

  it('can leave or repeat a page that fails', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45), () => list(twentyFrom(1), 45)],
      [productsUrl(2)]: [() => json({}, 500), () => json({}, 500)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');

    await click('Next');
    screen.getByText('Page 2 of 3');
    expect(announced()).toBe('The products could not be loaded.');

    await click('Try again');
    screen.getByText('Page 2 of 3');
    expect(requests()).toEqual([productsUrl(1), productsUrl(2), productsUrl(2)]);

    await click('Previous');
    screen.getByText('Page 1 of 3');
    button('Product 1');
  });

  it.each<[string, typeof fetch]>([
    ['without an answer', neverAnswer],
    [
      'with an unfinished answer',
      async (_, init) => {
        const signal = init!.signal!;
        const start = (body: ReadableStreamDefaultController) =>
          signal.addEventListener('abort', () => body.error(signal.reason));
        return new Response(new ReadableStream({ start }));
      },
    ],
  ])('shows an error after 5 seconds %s', async (_, answer) => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(answer);
    render(<App />);

    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(announced()).toBe('Loading products…');

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(announced()).toBe('The products could not be loaded.');
    button('Try again');
  });
});

describe('entries', () => {
  const products = [
    product(1, { name: 'Drill', description: 'With <i>two</i> batteries' }),
    product(2, { name: 'Hammer' }),
  ];

  it('shows the description and the entries below the product', async () => {
    const entries = pending();
    answerWith({
      [productsUrl()]: [() => list(products)],
      [entriesUrl(1)]: [() => entries.promise],
    });
    render(<App />);
    await findButton('Drill');
    expect(isOpen('Drill')).toBe(false);

    await click('Drill');
    expect(isOpen('Drill')).toBe(true);
    expect(announced()).toBe('Loading entries…');

    await entries.answer(
      list([
        entry(1, {
          quantity: 1000,
          cost: 1234.5,
          price: 1999.99,
          expiryDate: '2026-12-31',
          serialNumber: 'SN-1',
          location: 'Shelf A',
        }),
        entry(2, { quantity: 0, location: null }),
      ]),
    );

    expect(announced()).toBe('');
    const details = button('Drill').closest('tr')!.nextElementSibling as HTMLElement;
    expect(details.textContent).toMatch(/^With <i>two<\/i> batteries/);
    const table = within(details).getByRole('table');
    expect(cellsOf(table)).toEqual([
      ['Quantity', 'Cost', 'Price', 'Expiry date', 'Serial number', 'Location'],
      ['1,000', '1,234.50', '1,999.99', '12/31/2026', 'SN-1', 'Shelf A'],
      ['0', '1.00', '2.00', '-', '-', '-'],
    ]);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(6);
  });

  it('closes a product when it or another one is selected', async () => {
    answerWith({
      [productsUrl()]: [() => list(products)],
      [entriesUrl(1)]: [() => list([entry(1)])],
      [entriesUrl(2)]: [() => list([entry(2)])],
    });
    render(<App />);
    await findButton('Drill');

    await click('Drill');
    screen.getByText('Shelf 1');

    await click('Hammer');
    screen.getByText('Shelf 2');
    expect(screen.queryByText('Shelf 1')).toBeNull();
    expect([isOpen('Drill'), isOpen('Hammer')]).toEqual([false, true]);

    await click('Hammer');
    expect(isOpen('Hammer')).toBe(false);
    expect(screen.queryByRole('region', { name: /Entries/ })).toBeNull();
  });

  it('closes the product when the product page changes', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 21), () => list(twentyFrom(1), 21)],
      [productsUrl(2)]: [() => list([product(21)], 21)],
      [entriesUrl(1)]: [() => list([entry(1)])],
    });
    render(<App />);
    await findButton('Product 1');
    await click('Product 1');
    screen.getByText('Shelf 1');

    await click('Next');
    await click('Previous');
    expect(isOpen('Product 1')).toBe(false);
    expect(screen.queryByText('Shelf 1')).toBeNull();
  });

  it.each([
    ['has no entries', () => list([]), 'This product has no entries.'],
    ['was deleted', () => json({ status: 404 }, 404), 'This product no longer exists.'],
  ])('shows a message when the product %s', async (_, answer, expected) => {
    answerWith({ [productsUrl()]: [() => list(products)], [entriesUrl(1)]: [answer] });
    render(<App />);
    await findButton('Drill');
    await click('Drill');

    expect(announced()).toBe(expected);
    within(screen.getByRole('region', { name: 'Entries of Drill' })).getByText(expected);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    button('Hammer');

    await click('Drill');
    expect(announced()).toBe('');
  });

  it('pages the entries, and starts each product at page 1', async () => {
    const first = Array.from({ length: 20 }, (_, i) => entry(i + 1));
    answerWith({
      [productsUrl()]: [() => list(products)],
      [entriesUrl(1, 1)]: [() => list(first, 21)],
      [entriesUrl(1, 2)]: [() => list([entry(21)], 21)],
      [entriesUrl(2, 1)]: [() => list([entry(30)])],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    screen.getByText('Page 1 of 2');

    await click('Next');
    screen.getByText('Page 2 of 2');
    screen.getByText('Shelf 21');
    expect(isOpen('Drill')).toBe(true);

    await click('Hammer');
    screen.getByText('Shelf 30');
    expect(screen.queryByText(/^Page/)).toBeNull();
  });

  it('keeps the product list usable when only the entries fail', async () => {
    answerWith({
      [productsUrl()]: [() => list(products)],
      [entriesUrl(1)]: [() => json({}, 500), () => list([entry(1)])],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    expect(announced()).toBe('The entries could not be loaded.');
    button('Hammer');

    await click('Try again');
    screen.getByText('Shelf 1');
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Entries of Drill' }));
    expect(requests()).toEqual([productsUrl(), entriesUrl(1), entriesUrl(1)]);
  });

  it('ignores the late answer of another product', async () => {
    const drill = pending();
    const hammer = pending();
    answerWith({
      [productsUrl()]: [() => list(products)],
      [entriesUrl(1)]: [() => drill.promise],
      [entriesUrl(2)]: [() => hammer.promise],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    await click('Hammer');
    await hammer.answer(list([entry(2)]));
    await drill.answer(list([entry(1)]));

    screen.getByText('Shelf 2');
    expect(screen.queryByText('Shelf 1')).toBeNull();
  });
});

describe('StrictMode', () => {
  const renderStrict = () =>
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

  it('ignores the cancelled request', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(neverAnswer);
    renderStrict();

    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(announced()).toBe('Loading products…');
  });

  it('keeps a slow answer', async () => {
    vi.useFakeTimers();
    // Like Chromium, start a request only when the previous one to the same address has ended.
    let previous: Promise<unknown> = Promise.resolve();
    fetchMock.mockImplementation((_, init) => {
      const signal = init!.signal!;
      const answer = previous.then(
        () =>
          new Promise<Response>((resolve, reject) => {
            signal.throwIfAborted();
            signal.addEventListener('abort', () => reject(signal.reason));
            setTimeout(() => resolve(list([product(1)])), 3000);
          }),
      );
      previous = answer.catch(() => {});
      return answer;
    });
    renderStrict();

    await act(() => vi.advanceTimersByTimeAsync(3000));
    button('Product 1');

    await act(() => vi.advanceTimersByTimeAsync(3000));
    button('Product 1');
    expect(announced()).toBe('');
  });
});
