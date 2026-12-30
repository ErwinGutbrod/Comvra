import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry, Product } from './api.ts';
import { App } from './App.tsx';

const fetchMock = vi.fn<typeof fetch>();
const scrollMock = vi.fn<(this: Element, options?: unknown) => Promise<void>>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  // jsdom doesn't have it. In new browsers it returns a promise.
  scrollMock.mockResolvedValue();
  Element.prototype.scrollIntoView = scrollMock;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  scrollMock.mockReset();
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
      ['SKU-3', 'zinc', '4.000.000.000'],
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
    expect(screen.getAllByRole('button')).toEqual([button('Add product')]);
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
      ['Quantity', 'Cost', 'Price', 'Expiry date', 'Serial number', 'Location', 'Actions'],
      [
        '1.000',
        '$\u00A01.234,50',
        '$\u00A01.999,99',
        '31/12/2026',
        'SN-1',
        'Shelf A',
        'EditDelete',
      ],
      ['0', '$\u00A01,00', '$\u00A02,00', '-', '-', '-', 'EditDelete'],
    ]);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(7);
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
    [
      'was deleted',
      () => json({ title: 'Product not found' }, 404),
      'This product no longer exists.',
    ],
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

  it.each([
    ['status 500', () => json({}, 500)],
    ['another 404', () => json({ title: 'Not Found' }, 404)],
  ])('keeps the product list usable when only the entries fail with %s', async (_, failure) => {
    answerWith({
      [productsUrl()]: [() => list(products)],
      [entriesUrl(1)]: [failure, () => list([entry(1)])],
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

describe('adding a product', () => {
  const drill = product(46, { sku: 'AB-1', name: 'Drill', totalQuantity: 0 });
  const added = '“Drill” was added.';
  const createUrl = '/api/products';
  const findUrl = (page = 1) => `${productsUrl(page)}&pageOf=46`;
  const found = (items: Product[], totalCount: number, page: number) =>
    json({ items, totalCount, page });
  const form = () => screen.queryByRole('form', { name: 'Add product' });
  const field = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label);
  const newRows = () => [...document.querySelectorAll('tr.new')];

  const type = (label: RegExp, value: string) =>
    act(async () => fireEvent.change(field(label), { target: { value } }));

  async function fillAndSave() {
    await click('Add product');
    await type(/^SKU/, 'AB-1');
    await type(/^Name/, 'Drill');
    await click('Save');
  }

  // Every text that the status had, without repeating it while it doesn't change.
  function recordStatus() {
    const texts: (string | null)[] = [];
    const observer = new MutationObserver(() => {
      if (announced() !== texts.at(-1)) {
        texts.push(announced());
      }
    });
    observer.observe(screen.getByRole('status'), {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return texts;
  }

  it('goes to the page of the new product and highlights it', async () => {
    const saved = pending();
    const page2 = pending();
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45)],
      [createUrl]: [() => saved.promise],
      [findUrl()]: [() => page2.promise],
      [productsUrl(3)]: [() => list([product(45)], 46)],
      [productsUrl(2)]: [() => list([drill, product(21)], 46)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');
    expect(document.activeElement).toBe(document.body);
    await waitFor(() => expect(announced()).toBe(''));
    const statuses = recordStatus();

    await fillAndSave();
    expect(announced()).toBe('Saving…');
    button('Product 1');

    await saved.answer(json(drill, 201));
    expect(form()).toBeNull();
    expect(document.activeElement).toBe(button('Add product'));
    expect(screen.getAllByText(added)).toHaveLength(2);
    // The list is loading, but the status keeps the confirmation.
    screen.getByText('Loading products…');
    expect(announced()).toBe(added);

    await page2.answer(found([drill, product(21)], 46, 2));
    screen.getByText('Page 2 of 3');
    expect(newRows()).toEqual([button('Drill').closest('tr')]);
    expect(scrollMock).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });
    expect(scrollMock.mock.contexts).toEqual(newRows());
    expect(document.activeElement).toBe(button('Add product'));
    expect(statuses).toEqual(['Saving…', added]);

    await click('Next');
    screen.getByText('Page 3 of 3');
    await click('Previous');
    button('Drill');
    expect(newRows()).toEqual([]);
    // The visible confirmation stays until the form is opened again.
    screen.getByText(added);
    await click('Add product');
    expect(screen.queryByText(added)).toBeNull();
    expect(field(/^SKU/).value).toBe('');
  });

  it('replaces the empty message with the table', async () => {
    answerWith({
      [productsUrl()]: [() => list([])],
      [createUrl]: [() => json(drill, 201)],
      [findUrl()]: [() => found([drill], 1, 1)],
    });
    render(<App />);
    await screen.findAllByText('There are no products yet.');

    await fillAndSave();
    expect(cellsOf(screen.getByRole('table'))[1]).toEqual(['AB-1', 'Drill', '0']);
    expect(screen.queryByText('There are no products yet.')).toBeNull();
    expect(announced()).toBe(added);
  });

  it('writes long page numbers as in Argentina', async () => {
    answerWith({
      [productsUrl()]: [() => list(twentyFrom(1), 40_000)],
      [createUrl]: [() => json(drill, 201)],
      [findUrl()]: [() => found([drill], 40_000, 1250)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 2.000');
    await fillAndSave();
    screen.getByText('Page 1.250 of 2.000');
  });

  it('uses the page of the answer when there are fewer pages than before', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 21)],
      [productsUrl(2)]: [() => list([product(21)], 21)],
      [createUrl]: [() => json(drill, 201)],
      [findUrl(2)]: [() => found([drill], 1, 1)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 2');
    await click('Next');

    await fillAndSave();
    button('Drill');
    expect(requests().slice(-2)).toEqual([createUrl, findUrl(2)]);
  });

  it('keeps the confirmation when the list fails, and still looks for the product', async () => {
    const second = pending();
    answerWith({
      [productsUrl()]: [() => list(twentyFrom(1), 45)],
      [createUrl]: [() => json(drill, 201)],
      [findUrl()]: [() => json({}, 500), () => second.promise],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');

    await fillAndSave();
    screen.getByText(added);
    expect(announced()).toBe('The products could not be loaded.');

    await click('Try again');
    expect(announced()).toBe('Loading products…');
    await second.answer(found([drill], 46, 2));
    screen.getByText('Page 2 of 3');
    expect(newRows()).toHaveLength(1);
  });

  it('shows what exists when the new product was deleted meanwhile', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 21)],
      [productsUrl(2)]: [() => list([product(21)], 21)],
      [createUrl]: [() => json(drill, 201)],
      [findUrl(2)]: [() => found([], 20, 2)],
      [findUrl(1)]: [() => found(twentyFrom(1), 20, 1)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 2');
    await click('Next');

    await fillAndSave();
    button('Product 1');
    expect(screen.getAllByText(added)).toHaveLength(2);
    expect(newRows()).toEqual([]);
    expect(scrollMock).not.toHaveBeenCalled();
  });

  it('keeps an open product while the form is used', async () => {
    answerWith({
      [productsUrl()]: [() => list([product(1)])],
      [entriesUrl(1)]: [() => list([entry(1)])],
    });
    render(<App />);
    await findButton('Product 1');
    await click('Product 1');

    await click('Add product');
    screen.getByText('Shelf 1');
    await click('Cancel');
    screen.getByText('Shelf 1');
    expect(form()).toBeNull();
    expect(document.activeElement).toBe(button('Add product'));
    expect(requests()).toEqual([productsUrl(), entriesUrl(1)]);
  });

  it('opens the form while the list loads, and after it fails', async () => {
    const products = pending();
    answerWith({ [productsUrl()]: [() => products.promise] });
    render(<App />);
    await click('Add product');
    expect(document.activeElement).toBe(field(/^SKU/));
    await type(/^SKU/, 'AB-1');

    await products.answer(json({}, 500));
    button('Try again');
    expect(field(/^SKU/).value).toBe('AB-1');
    await click('Cancel');
    await click('Add product');
    expect(field(/^SKU/).value).toBe('');
  });

  it('announces the same error again when an empty SKU is saved twice', async () => {
    answerWith({ [productsUrl()]: [() => list([product(1)])] });
    render(<App />);
    await findButton('Product 1');
    await click('Add product');

    await click('Save');
    expect(announced()).toBe('Enter a SKU.');
    const first = screen.getByRole('status').firstChild;
    await click('Save');
    expect(announced()).toBe('Enter a SKU.');
    // Screen readers read a new element, also with the same text.
    expect(screen.getByRole('status').firstChild).not.toBe(first);

    await type(/^SKU/, 'A');
    expect(announced()).toBe('');
  });

  it('keeps "Saving…" in the status when the list ends loading', async () => {
    const products = pending();
    const saved = pending();
    answerWith({ [productsUrl()]: [() => products.promise], [createUrl]: [() => saved.promise] });
    render(<App />);
    await fillAndSave();

    await products.answer(list([product(1)]));
    button('Product 1');
    expect(announced()).toBe('Saving…');
  });

  it('loads the current page again on "Cancel" after an unknown result', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 21)],
      [productsUrl(2)]: [() => list([product(21)], 21), () => list([product(21), drill], 22)],
      [createUrl]: [() => json({}, 500)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 2');
    await click('Next');

    await fillAndSave();
    await click('Cancel');
    button('Drill');
    expect(document.activeElement).toBe(button('Add product'));
    expect(requests().slice(-2)).toEqual([createUrl, productsUrl(2)]);
  });
});

describe('editing a product', () => {
  const drill = product(5, { name: 'Drill', description: 'Big' });
  const hammer = product(6, { name: 'Hammer' });
  const productUrl = (id: number) => `/api/products/${id}`;
  const findUrl = (id: number, page = 1) => `${productsUrl(page)}&pageOf=${id}`;
  const gone = () => json({ title: 'Product not found' }, 404);
  const sku = () => screen.getByLabelText<HTMLInputElement>(/^SKU/);
  const name = () => screen.getByLabelText<HTMLInputElement>(/^Name/);
  const type = (field: HTMLElement, value: string) =>
    act(async () => fireEvent.change(field, { target: { value } }));
  const has = (text: string) => screen.queryByRole('button', { name: text }) !== null;
  const newRows = () => [...document.querySelectorAll('tr.new')];

  async function openForm(text = 'Drill') {
    await findButton(text);
    await click(text);
    await click(`Edit “${text}”`);
  }

  it('shows "Edit" only in an open product, between its description and entries', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [entriesUrl(5)]: [() => list([entry(1)])],
    });
    render(<App />);
    await findButton('Drill');
    expect(screen.queryByRole('button', { name: /^Edit/ })).toBeNull();

    await click('Drill');
    const edit = button('Edit “Drill”');
    expect(edit.textContent).toBe('Edit');
    expect(edit.previousElementSibling!.textContent).toBe('Big');
    const deleteButton = button('Delete “Drill”');
    expect(edit.nextElementSibling).toBe(deleteButton);
    const addEntry = deleteButton.nextElementSibling!;
    expect(addEntry.textContent).toBe('Add entry');
    expect(addEntry.nextElementSibling).toBe(
      screen.getByRole('region', { name: 'Entries of Drill' }),
    );
    expect(screen.queryByRole('button', { name: 'Edit “Hammer”' })).toBeNull();
  });

  it('saves the changes, goes to the page of the product and highlights it', async () => {
    const read = pending();
    const saved = pending();
    const page2 = pending();
    const changed = { ...drill, name: 'Zinc drill' };
    answerWith({
      [productsUrl()]: [() => list([drill, ...twentyFrom(10).slice(1)], 45)],
      [entriesUrl(5)]: [() => list([entry(1)])],
      [productUrl(5)]: [() => read.promise, () => saved.promise],
      [findUrl(5)]: [() => page2.promise],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    const statuses: (string | null)[] = [];
    const observer = new MutationObserver(() => {
      if (announced() !== statuses.at(-1)) {
        statuses.push(announced());
      }
    });
    observer.observe(screen.getByRole('status'), {
      childList: true,
      characterData: true,
      subtree: true,
    });

    await click('Edit “Drill”');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Edit “Drill”' }));
    expect([has('Edit “Drill”'), has('Add product')]).toEqual([false, false]);
    screen.getByText('Shelf 1');

    await read.answer(json(drill));
    expect(document.activeElement).toBe(sku());
    expect([has('Edit “Drill”'), has('Add product')]).toEqual([false, false]);
    await type(name(), 'Zinc drill');
    await click('Save');
    await saved.answer(json(changed));

    const confirmation = '“Zinc drill” was saved.';
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(document.activeElement).toBe(button('Add product'));
    expect(screen.getAllByText(confirmation)).toHaveLength(2);

    await page2.answer(json({ items: [product(30), changed], totalCount: 45, page: 2 }));
    screen.getByText('Page 2 of 3');
    expect(newRows()).toEqual([button('Zinc drill').closest('tr')]);
    expect(document.activeElement).toBe(button('Add product'));
    expect(statuses).toEqual(['Loading product…', '', 'Saving…', confirmation]);
    expect(requests().slice(-3)).toEqual([productUrl(5), productUrl(5), findUrl(5)]);

    // Opening a form removes the confirmation for good.
    await click('Zinc drill');
    await click('Edit “Zinc drill”');
    await click('Cancel');
    expect(screen.queryByText(confirmation)).toBeNull();
  });

  it('highlights a product that stays in its place', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [productUrl(5)]: [() => json(drill), () => json(drill)],
      [findUrl(5)]: [() => json({ items: [drill, hammer], totalCount: 2, page: 1 })],
    });
    render(<App />);
    await openForm();
    await click('Save');
    expect(newRows()).toEqual([button('Drill').closest('tr')]);
  });

  it('returns to the "Edit" button on "Cancel", without loading the list', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [entriesUrl(5)]: [() => list([])],
      [productUrl(5)]: [() => json(drill)],
    });
    render(<App />);
    await openForm();
    await click('Cancel');
    expect(document.activeElement).toBe(button('Edit “Drill”'));
    expect(requests()).toEqual([productsUrl(), entriesUrl(5), productUrl(5)]);
  });

  it('keeps the form and what was typed while the list is used', async () => {
    answerWith({
      [productsUrl(1)]: [() => list([drill, ...twentyFrom(10).slice(1)], 21)],
      [productsUrl(2)]: [() => list([hammer], 21)],
      [productUrl(5)]: [() => json(drill)],
    });
    render(<App />);
    await openForm();
    await type(name(), 'Typed');

    await click('Next');
    await click('Hammer');
    expect(isOpen('Hammer')).toBe(true);
    expect([has('Edit “Hammer”'), has('Add product')]).toEqual([false, false]);
    expect(name().value).toBe('Typed');
    screen.getByRole('heading', { name: 'Edit “Drill”' });

    // Its "Edit" button is no longer on the page.
    await click('Cancel');
    expect(document.activeElement).toBe(button('Add product'));
    button('Edit “Hammer”');
  });

  it('goes to "Add product" on "Cancel" when the product was closed', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill])],
      [productUrl(5)]: [() => json(drill)],
    });
    render(<App />);
    await openForm();
    await click('Drill');
    await click('Cancel');
    expect(document.activeElement).toBe(button('Add product'));
  });

  it('hides "Edit" while a product is added', async () => {
    answerWith({ [productsUrl()]: [() => list([drill])] });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    await click('Add product');
    expect(has('Edit “Drill”')).toBe(false);
    await click('Cancel');
    expect(has('Edit “Drill”')).toBe(true);
  });

  it('ignores a late answer after "Cancel", also with another form open', async () => {
    const late = pending();
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [productUrl(5)]: [() => late.promise],
      [productUrl(6)]: [() => json(hammer)],
    });
    render(<App />);
    await openForm();
    await click('Cancel');
    await openForm('Hammer');

    await late.answer(json(drill));
    screen.getByRole('form', { name: 'Edit “Hammer”' });
    expect(name().value).toBe('Hammer');
  });

  it.each<[string, (() => Reply)[], string[]]>([
    ['was deleted before "Edit"', [gone], []],
    ['was deleted before "Save"', [() => json(drill), gone], ['Save']],
    ['may have been saved', [() => json(drill), () => json({}, 500)], ['Save']],
  ])('loads the list again on "Cancel" when the product %s', async (_, answers, clicks) => {
    const second = pending();
    answerWith({
      [productsUrl()]: [() => list([drill, hammer]), () => second.promise],
      [productUrl(5)]: answers,
    });
    render(<App />);
    await openForm();
    for (const text of clicks) {
      await click(text);
    }
    await click('Cancel');
    expect(document.activeElement).toBe(button('Add product'));

    await second.answer(list([hammer]));
    button('Hammer');
    expect(has('Drill')).toBe(false);
    expect(document.activeElement).toBe(button('Add product'));
    expect(requests().filter((url) => url === productsUrl())).toHaveLength(2);
  });

  it('keeps the confirmation when the list fails after saving', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill])],
      [productUrl(5)]: [() => json(drill), () => json(drill)],
      [findUrl(5)]: [() => json({}, 500), () => json({ items: [drill], totalCount: 1, page: 1 })],
    });
    render(<App />);
    await openForm();
    await click('Save');
    screen.getByText('“Drill” was saved.');
    expect(announced()).toBe('The products could not be loaded.');

    await click('Try again');
    expect(newRows()).toHaveLength(1);
  });

  it('shows what exists when the product was deleted after saving', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [productUrl(5)]: [() => json(drill), () => json(drill)],
      [findUrl(5)]: [() => json({ items: [hammer], totalCount: 1, page: 1 })],
    });
    render(<App />);
    await openForm();
    await click('Save');
    expect(screen.getAllByText('“Drill” was saved.')).toHaveLength(2);
    button('Hammer');
    expect(has('Drill')).toBe(false);
    expect(newRows()).toEqual([]);
  });
});

describe('deleting a product', () => {
  const drill = product(5, { name: 'Drill' });
  const hammer = product(6, { name: 'Hammer' });
  const productUrl = (id: number) => `/api/products/${id}`;
  const afterUrl = (id: number, page = 1) => `${productsUrl(page)}&pageOf=${id}`;
  const page = (items: Product[], totalCount: number, number: number) =>
    json({ items, totalCount, page: number });
  const deleted = () => new Response(null, { status: 204 });
  const gone = () => json({ title: 'Product not found' }, 404);
  const blocked = () => json({ errors: { entries: ['Text of the API'] } }, 409);
  const deletedText = '“Drill” was deleted.';
  const goneText = '“Drill” no longer exists.';
  const blockedText =
    "This product can't be deleted because it has inventory entries. Entries with quantity 0 also count.";
  const unknownText = 'The product may or may not have been deleted. You can try again.';
  const panel = (name = 'Drill') => screen.queryByRole('group', { name: `Delete “${name}”?` });
  const has = (text: string) => screen.queryByRole('button', { name: text }) !== null;
  const newRows = () => [...document.querySelectorAll('tr.new')];
  const deletions = () =>
    fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url);

  async function openPanel(name = 'Drill') {
    await findButton(name);
    await click(name);
    await click(`Delete “${name}”`);
  }

  // Every text that the status had, without repeating it while it doesn't change.
  function recordStatus() {
    const texts: (string | null)[] = [];
    const observer = new MutationObserver(() => {
      if (announced() !== texts.at(-1)) {
        texts.push(announced());
      }
    });
    observer.observe(screen.getByRole('status'), {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return texts;
  }

  it.each([
    ['deletes the product', deleted, deletedText],
    ['says that the product no longer exists', gone, goneText],
  ])('%s, and loads the list without it', async (_, answer, text) => {
    const deletion = pending();
    const second = pending();
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [entriesUrl(5)]: [() => list([])],
      [productUrl(5)]: [() => deletion.promise],
      [afterUrl(5)]: [() => second.promise],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    const statuses = recordStatus();
    await click('Delete “Drill”');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Delete “Drill”?' }));
    expect(deletions()).toEqual([]);

    await click('Delete');
    expect(announced()).toBe('Deleting…');
    await deletion.answer(answer());
    expect(panel()).toBeNull();
    expect(screen.getAllByText(text)).toHaveLength(2);
    expect(document.activeElement).toBe(button('Add product'));
    // The list is loading, but the status keeps the confirmation.
    screen.getByText('Loading products…');
    expect(announced()).toBe(text);

    await second.answer(page([hammer], 1, 1));
    button('Hammer');
    expect(has('Drill')).toBe(false);
    expect(newRows()).toEqual([]);
    expect(scrollMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Add product'));
    expect(statuses.filter(Boolean)).toEqual(['Deleting…', text]);
    expect(requests()).toEqual([productsUrl(), entriesUrl(5), productUrl(5), afterUrl(5)]);
    expect(deletions()).toEqual([productUrl(5)]);

    // Opening the panel again removes the confirmation for good.
    await click('Hammer');
    await click('Delete “Hammer”');
    await click('Cancel');
    expect(screen.queryByText(text)).toBeNull();
  });

  it('stays on the same page', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(10), 45)],
      [productsUrl(2)]: [() => list([drill, hammer], 45)],
      [productUrl(5)]: [deleted],
      [afterUrl(5, 2)]: [() => page([hammer], 44, 2)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 3');
    await click('Next');
    await openPanel();
    await click('Delete');
    screen.getByText('Page 2 of 3');
    button('Hammer');
    expect(newRows()).toEqual([]);
  });

  it('goes to the new last page when its page no longer exists', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(10), 21)],
      [productsUrl(2)]: [() => list([drill], 21)],
      [productUrl(5)]: [deleted],
      [afterUrl(5, 2)]: [() => page([], 20, 2)],
      [afterUrl(5, 1)]: [() => page(twentyFrom(10), 20, 1)],
    });
    render(<App />);
    await screen.findByText('Page 1 of 2');
    await click('Next');
    await openPanel();
    const statuses = recordStatus();
    await click('Delete');
    button('Product 10');
    expect(screen.queryByText(/^Page/)).toBeNull();
    expect(newRows()).toEqual([]);
    expect(announced()).toBe(deletedText);
    await waitFor(() => expect(statuses).toContain(deletedText));
    expect(statuses).not.toContain('Loading products…');
  });

  it('says that there are no products left, and then only highlights an added one', async () => {
    const nail = product(7, { name: 'Nail' });
    answerWith({
      [productsUrl()]: [() => list([drill])],
      [productUrl(5)]: [deleted],
      [afterUrl(5)]: [() => page([], 0, 1)],
      '/api/products': [() => json(nail, 201)],
      [afterUrl(7)]: [() => page([nail, product(8)], 2, 1)],
    });
    render(<App />);
    await openPanel();
    await click('Delete');
    screen.getByText(deletedText);
    expect(announced()).toBe('There are no products yet.');
    expect(screen.queryByRole('table')).toBeNull();

    await click('Add product');
    fireEvent.change(screen.getByLabelText(/^SKU/), { target: { value: 'N' } });
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Nail' } });
    await click('Save');
    expect(newRows()).toEqual([button('Nail').closest('tr')]);
  });

  it('returns to the "Delete" button on "Cancel", and changes nothing', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(10), 22)],
      [productsUrl(2)]: [() => list([drill, hammer], 22)],
      [entriesUrl(5)]: [() => list([entry(1)])],
    });
    render(<App />);
    await screen.findByText('Page 1 of 2');
    await click('Next');
    await openPanel();
    const statuses = recordStatus();
    await click('Cancel');
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button('Delete “Drill”'));
    screen.getByText('Page 2 of 2');
    screen.getByText('Shelf 1');
    expect(isOpen('Drill')).toBe(true);
    expect(statuses).toEqual([]);
    expect(requests()).toEqual([productsUrl(1), productsUrl(2), entriesUrl(5)]);
  });

  it('keeps the panel and its product while the list is used', async () => {
    answerWith({
      [productsUrl(1)]: [() => list([drill, ...twentyFrom(10).slice(1)], 21)],
      [productsUrl(2)]: [() => list([hammer], 21)],
      [productUrl(5)]: [blocked],
    });
    const hidden = (name: string) =>
      ['Add product', `Edit “${name}”`, `Delete “${name}”`].every((text) => !has(text));
    render(<App />);
    await openPanel();
    expect(hidden('Drill')).toBe(true);

    await click('Next');
    await click('Hammer');
    expect(isOpen('Hammer')).toBe(true);
    expect(hidden('Hammer')).toBe(true);
    expect(panel()).not.toBeNull();

    await click('Delete');
    expect(deletions()).toEqual([productUrl(5)]);
    expect(panel()).not.toBeNull();
    expect(hidden('Hammer')).toBe(true);
  });

  it('goes to "Add product" on "Cancel" when the product was closed', async () => {
    answerWith({ [productsUrl()]: [() => list([drill])] });
    render(<App />);
    await openPanel();
    await click('Drill');
    await click('Cancel');
    expect(document.activeElement).toBe(button('Add product'));
  });

  it('hides "Delete" while a product is added or edited', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill])],
      [productUrl(5)]: [() => json(drill)],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    for (const text of ['Add product', 'Edit “Drill”']) {
      await click(text);
      expect(has('Delete “Drill”')).toBe(false);
      await click('Cancel');
      expect(has('Delete “Drill”')).toBe(true);
    }
  });

  it.each([
    ['has entries', blocked, blockedText],
    ['may have been deleted', () => json({}, 500), unknownText],
    ['was not deleted', () => json({}, 400), 'The product was not deleted.'],
  ])('loads the list again on "Cancel" when the product %s', async (_, answer, text) => {
    const second = pending();
    answerWith({
      [productsUrl()]: [() => list([drill, hammer]), () => second.promise],
      [entriesUrl(5)]: [() => list([])],
      [productUrl(5)]: [answer],
    });
    render(<App />);
    await openPanel();
    await click('Delete');
    within(panel()!).getByText(text);
    expect(announced()).toBe(text);

    await click('Cancel');
    expect(panel()).toBeNull();
    expect(announced()).toBe('Loading products…');
    expect(document.activeElement).toBe(button('Add product'));
    await second.answer(list([{ ...drill, totalQuantity: 99 }, hammer]));
    screen.getByText('99');
    expect(document.activeElement).toBe(button('Add product'));
    expect(requests()).toEqual([productsUrl(), entriesUrl(5), productUrl(5), productsUrl()]);
  });

  it('keeps the confirmation when the list fails after deleting', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [productUrl(5)]: [deleted],
      [afterUrl(5)]: [() => json({}, 500), () => page([hammer], 1, 1)],
    });
    render(<App />);
    await openPanel();
    await click('Delete');
    screen.getByText(deletedText);
    expect(announced()).toBe('The products could not be loaded.');

    await click('Try again');
    button('Hammer');
    screen.getByText(deletedText);
    expect(newRows()).toEqual([]);
  });

  it('shows a name that looks like HTML as written', async () => {
    const name = '<b>Drill</b>';
    answerWith({
      [productsUrl()]: [() => list([{ ...drill, name }])],
      [productUrl(5)]: [deleted],
      [afterUrl(5)]: [() => page([], 0, 1)],
    });
    render(<App />);
    await openPanel(name);
    expect(panel(name)).not.toBeNull();
    await click('Delete');
    screen.getByText(`“${name}” was deleted.`);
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
