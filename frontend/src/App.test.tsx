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
  measure: 'unit',
  price: null,
  totalQuantity: id,
  ...values,
});

const entry = (id: number, values: Partial<Entry> = {}): Entry => ({
  id,
  measure: 'unit',
  quantity: 5,
  cost: 1,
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
    expect(announced()).toBe('Cargando productos…');
    expect(screen.getAllByText('Cargando productos…')).toHaveLength(2);
    expect(screen.queryByRole('table')).toBeNull();

    await products.answer(
      list([
        product(3, { name: 'zinc', price: 1250, totalQuantity: 4_000_000_000 }),
        product(1, { name: '<b>Apple</b>', price: 0, totalQuantity: 0 }),
        product(2, { name: 'nail', totalQuantity: 1 }),
      ]),
    );

    expect(cellsOf(screen.getByRole('table'))).toEqual([
      ['Código', 'Nombre', 'Precio', 'Stock'],
      ['SKU-3', 'zinc', '$\u00A01.250,00', '4.000.000.000'],
      ['SKU-1', '<b>Apple</b>', '$\u00A00,00', '0'],
      ['SKU-2', 'nail', 'Sin precio', '1'],
    ]);
    expect(screen.getAllByRole('columnheader')).toHaveLength(4);
    expect(announced()).toBe('');
    expect(screen.queryByText(/API status/)).toBeNull();
    expect(requests()).toEqual([productsUrl()]);
  });

  it('shows the price and the stock of products by weight in kilos', async () => {
    const values = { measure: 'weight', totalQuantity: 0 } as const;
    answerWith({
      [productsUrl()]: [
        () =>
          list([
            product(1, { ...values, price: 12_500, totalQuantity: 1251.6 }),
            product(2, { ...values, price: 0 }),
            product(3, values),
            product(4, { price: 1250 }),
          ]),
      ],
    });
    render(<App />);
    await findButton('Product 1');
    expect(
      cellsOf(screen.getByRole('table'))
        .slice(1)
        .map((cells) => cells.slice(2)),
    ).toEqual([
      ['$\u00A012.500,00 por\u00A0kilo', '1.251,600 kg'],
      ['$\u00A00,00 por\u00A0kilo', '0,000 kg'],
      ['Sin precio', '0,000 kg'],
      ['$\u00A01.250,00', '4'],
    ]);
  });

  it('shows a message instead of a table when there are none', async () => {
    answerWith({ [productsUrl()]: [() => list([])] });
    render(<App />);
    await waitFor(() => expect(announced()).toBe('Todavía no hay productos.'));
    expect(screen.getAllByText('Todavía no hay productos.')).toHaveLength(2);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByRole('button')).toEqual([button('Agregar producto')]);
  });

  it('shows 45 products in 3 pages', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45)],
      [productsUrl(2)]: [() => list(twentyFrom(21), 45), () => list(twentyFrom(21), 45)],
      [productsUrl(3)]: [() => list(twentyFrom(41).slice(0, 5), 45)],
    });
    render(<App />);
    await screen.findByText('Página 1 de 3');
    expect(button('Anterior').getAttribute('aria-disabled')).toBe('true');
    expect(button('Siguiente').getAttribute('aria-disabled')).toBe('false');
    await click('Anterior');
    expect(requests()).toHaveLength(1);

    await click('Siguiente');
    screen.getByText('Página 2 de 3');
    button('Product 21');
    expect(screen.queryByRole('button', { name: 'Product 1' })).toBeNull();

    await click('Siguiente');
    screen.getByText('Página 3 de 3');
    button('Product 45');
    expect(button('Anterior').getAttribute('aria-disabled')).toBe('false');
    expect(button('Siguiente').getAttribute('aria-disabled')).toBe('true');
    await click('Siguiente');
    expect(requests()).toHaveLength(3);

    await click('Anterior');
    screen.getByText('Página 2 de 3');
    button('Product 40');
  });

  it('has no paging controls with 20 products', async () => {
    answerWith({ [productsUrl()]: [() => list(twentyFrom(1))] });
    render(<App />);
    await findButton('Product 20');
    expect(screen.queryByText(/^Página/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull();
  });

  it('goes to the last page when the page no longer exists', async () => {
    const lastPage = pending();
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45), () => lastPage.promise],
      [productsUrl(2)]: [() => list([], 20)],
    });
    render(<App />);
    await screen.findByText('Página 1 de 3');

    await click('Siguiente');
    expect(announced()).toBe('Cargando productos…');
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
    await screen.findByText('Página 1 de 3');

    await click('Siguiente');
    await waitFor(() => expect(announced()).toBe('Todavía no hay productos.'));
    expect(screen.queryByText(/^Página/)).toBeNull();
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
    await screen.findByText('Página 1 de 3');
    await click('Siguiente');
    await click('Siguiente');

    await page2.answer(list(twentyFrom(21), 45));
    expect(announced()).toBe('Cargando productos…');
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
    await waitFor(() => expect(announced()).toBe('No se pudieron cargar los productos.'));
    expect(screen.queryByText('Todavía no hay productos.')).toBeNull();

    await click('Probar de nuevo');
    expect(announced()).toBe('Cargando productos…');
    expect(screen.queryByRole('button', { name: 'Probar de nuevo' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Productos' }));

    await second.answer(list([product(1)]));
    button('Product 1');
    expect(requests()).toEqual([productsUrl(), productsUrl()]);
  });

  it.each([
    [400, 'Bad Request'],
    [404, 'Not Found'],
    [500, 'An error occurred while processing your request.'],
  ])('never shows the text of the answer for %s', async (status, title) => {
    const failure = () => json({ title, status }, status);
    answerWith({
      [productsUrl()]: [failure, () => list([product(1)])],
      [entriesUrl(1)]: [failure],
      '/api/products/1': [failure, failure],
    });
    render(<App />);
    await waitFor(() => expect(announced()).toBe('No se pudieron cargar los productos.'));
    expect(document.body.textContent).not.toContain(title);

    await click('Probar de nuevo');
    await click('Product 1');
    expect(announced()).toBe('No se pudieron cargar los lotes.');
    expect(document.body.textContent).not.toContain(title);

    await click('Editar “Product 1”');
    expect(announced()).toBe('No se pudo cargar el producto.');
    expect(document.body.textContent).not.toContain(title);
    await click('Cancelar');

    await click('Borrar “Product 1”');
    await click('Borrar');
    expect(announced()).toBe(
      status === 500
        ? 'No sabemos si el producto se borró. Podés probar de nuevo.'
        : 'El producto no se borró.',
    );
    expect(document.body.textContent).not.toContain(title);
  });

  it('can leave or repeat a page that fails', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 45), () => list(twentyFrom(1), 45)],
      [productsUrl(2)]: [() => json({}, 500), () => json({}, 500)],
    });
    render(<App />);
    await screen.findByText('Página 1 de 3');

    await click('Siguiente');
    screen.getByText('Página 2 de 3');
    expect(announced()).toBe('No se pudieron cargar los productos.');

    await click('Probar de nuevo');
    screen.getByText('Página 2 de 3');
    expect(requests()).toEqual([productsUrl(1), productsUrl(2), productsUrl(2)]);

    await click('Anterior');
    screen.getByText('Página 1 de 3');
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
    expect(announced()).toBe('Cargando productos…');

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(announced()).toBe('No se pudieron cargar los productos.');
    button('Probar de nuevo');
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
    expect(announced()).toBe('Cargando lotes…');

    await entries.answer(
      list([
        entry(1, {
          quantity: 1000,
          cost: 1234.5,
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
      ['Cantidad', 'Costo', 'Vencimiento', 'Número de serie', 'Ubicación', 'Acciones'],
      ['1.000', '$\u00A01.234,50', '31/12/2026', 'SN-1', 'Shelf A', 'EditarBorrar'],
      ['0', '$\u00A01,00', '-', '-', '-', 'EditarBorrar'],
    ]);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(6);
  });

  it('starts the name of every button with its visible text', async () => {
    answerWith({
      [productsUrl()]: [() => list(products, 21)],
      [entriesUrl(1)]: [() => list([entry(1), entry(2)], 21)],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    const names = screen.getAllByRole('button').map((item) => {
      const name = item.getAttribute('aria-label') ?? item.textContent;
      expect(name.startsWith(item.textContent)).toBe(true);
      expect(item.textContent).not.toBe('');
      return name;
    });
    expect(names).toEqual([
      'Agregar producto',
      'Anterior',
      'Siguiente',
      'Drill',
      'Editar “Drill”',
      'Borrar “Drill”',
      'Agregar lote a “Drill”',
      'Anterior',
      'Siguiente',
      'Editar lote: cantidad 5, costo $\u00A01,00, ubicación Shelf 1',
      'Borrar lote: cantidad 5, costo $\u00A01,00, ubicación Shelf 1',
      'Editar lote: cantidad 5, costo $\u00A01,00, ubicación Shelf 2',
      'Borrar lote: cantidad 5, costo $\u00A01,00, ubicación Shelf 2',
      'Hammer',
    ]);
  });

  it('writes the roles of the table of products, which narrow windows show as a grid', async () => {
    answerWith({
      [productsUrl()]: [() => list(products)],
      [entriesUrl(1)]: [() => list([entry(1)])],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    const table = document.querySelector('.products')!;
    const roles = [table, ...table.querySelectorAll('thead, tbody, tr, th, td')]
      .filter((element) => !element.closest('.entries'))
      .map((element) => element.getAttribute('role'));
    const row = ['row', ...Array<string>(4).fill('cell')];
    expect(roles).toEqual([
      'table',
      ...['rowgroup', 'row', ...Array<string>(4).fill('columnheader')],
      ...['rowgroup', ...row, 'row', 'cell', ...row],
    ]);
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
    expect(screen.queryByRole('region', { name: /Lotes/ })).toBeNull();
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

    await click('Siguiente');
    await click('Anterior');
    expect(isOpen('Product 1')).toBe(false);
    expect(screen.queryByText('Shelf 1')).toBeNull();
  });

  it.each([
    ['has no entries', () => list([]), 'Este producto no tiene lotes.'],
    ['was deleted', () => json({ title: 'Product not found' }, 404), 'Este producto ya no existe.'],
  ])('shows a message when the product %s', async (_, answer, expected) => {
    answerWith({ [productsUrl()]: [() => list(products)], [entriesUrl(1)]: [answer] });
    render(<App />);
    await findButton('Drill');
    await click('Drill');

    expect(announced()).toBe(expected);
    within(screen.getByRole('region', { name: 'Lotes de Drill' })).getByText(expected);
    expect(screen.queryByRole('button', { name: 'Probar de nuevo' })).toBeNull();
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
    screen.getByText('Página 1 de 2');

    await click('Siguiente');
    screen.getByText('Página 2 de 2');
    screen.getByText('Shelf 21');
    expect(isOpen('Drill')).toBe(true);

    await click('Hammer');
    screen.getByText('Shelf 30');
    expect(screen.queryByText(/^Página/)).toBeNull();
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
    expect(announced()).toBe('No se pudieron cargar los lotes.');
    button('Hammer');

    await click('Probar de nuevo');
    screen.getByText('Shelf 1');
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Lotes de Drill' }));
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
  const added = 'Se agregó “Drill”.';
  const createUrl = '/api/products';
  const findUrl = (page = 1) => `${productsUrl(page)}&pageOf=46`;
  const found = (items: Product[], totalCount: number, page: number) =>
    json({ items, totalCount, page });
  const form = () => screen.queryByRole('form', { name: 'Agregar producto' });
  const field = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label);
  const newRows = () => [...document.querySelectorAll('tr.new')];

  const type = (label: RegExp, value: string) =>
    act(async () => fireEvent.change(field(label), { target: { value } }));

  async function fillAndSave() {
    await click('Agregar producto');
    await type(/^Código/, 'AB-1');
    await type(/^Nombre/, 'Drill');
    await click('Guardar');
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
    await screen.findByText('Página 1 de 3');
    expect(document.activeElement).toBe(document.body);
    await waitFor(() => expect(announced()).toBe(''));
    const statuses = recordStatus();

    await fillAndSave();
    expect(announced()).toBe('Guardando…');
    button('Product 1');

    await saved.answer(json(drill, 201));
    expect(form()).toBeNull();
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect(screen.getAllByText(added)).toHaveLength(2);
    // The list is loading, but the status keeps the confirmation.
    screen.getByText('Cargando productos…');
    expect(announced()).toBe(added);

    await page2.answer(found([drill, product(21)], 46, 2));
    screen.getByText('Página 2 de 3');
    expect(newRows()).toEqual([button('Drill').closest('tr')]);
    expect(scrollMock).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });
    expect(scrollMock.mock.contexts).toEqual(newRows());
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect(statuses).toEqual(['Guardando…', added]);

    await click('Siguiente');
    screen.getByText('Página 3 de 3');
    await click('Anterior');
    button('Drill');
    expect(newRows()).toEqual([]);
    // The visible confirmation stays until the form is opened again.
    screen.getByText(added);
    await click('Agregar producto');
    expect(screen.queryByText(added)).toBeNull();
    expect(field(/^Código/).value).toBe('');
  });

  it('replaces the empty message with the table', async () => {
    answerWith({
      [productsUrl()]: [() => list([])],
      [createUrl]: [() => json(drill, 201)],
      [findUrl()]: [() => found([drill], 1, 1)],
    });
    render(<App />);
    await screen.findAllByText('Todavía no hay productos.');

    await fillAndSave();
    expect(cellsOf(screen.getByRole('table'))[1]).toEqual(['AB-1', 'Drill', 'Sin precio', '0']);
    expect(screen.queryByText('Todavía no hay productos.')).toBeNull();
    expect(announced()).toBe(added);
  });

  it('writes long page numbers as in Argentina', async () => {
    answerWith({
      [productsUrl()]: [() => list(twentyFrom(1), 40_000)],
      [createUrl]: [() => json(drill, 201)],
      [findUrl()]: [() => found([drill], 40_000, 1250)],
    });
    render(<App />);
    await screen.findByText('Página 1 de 2.000');
    await fillAndSave();
    screen.getByText('Página 1.250 de 2.000');
  });

  it('uses the page of the answer when there are fewer pages than before', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 21)],
      [productsUrl(2)]: [() => list([product(21)], 21)],
      [createUrl]: [() => json(drill, 201)],
      [findUrl(2)]: [() => found([drill], 1, 1)],
    });
    render(<App />);
    await screen.findByText('Página 1 de 2');
    await click('Siguiente');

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
    await screen.findByText('Página 1 de 3');

    await fillAndSave();
    screen.getByText(added);
    expect(announced()).toBe('No se pudieron cargar los productos.');

    await click('Probar de nuevo');
    expect(announced()).toBe('Cargando productos…');
    await second.answer(found([drill], 46, 2));
    screen.getByText('Página 2 de 3');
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
    await screen.findByText('Página 1 de 2');
    await click('Siguiente');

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

    await click('Agregar producto');
    screen.getByText('Shelf 1');
    await click('Cancelar');
    screen.getByText('Shelf 1');
    expect(form()).toBeNull();
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect(requests()).toEqual([productsUrl(), entriesUrl(1)]);
  });

  it('opens the form while the list loads, and after it fails', async () => {
    const products = pending();
    answerWith({ [productsUrl()]: [() => products.promise] });
    render(<App />);
    await click('Agregar producto');
    expect(document.activeElement).toBe(field(/^Código/));
    await type(/^Código/, 'AB-1');

    await products.answer(json({}, 500));
    button('Probar de nuevo');
    expect(field(/^Código/).value).toBe('AB-1');
    await click('Cancelar');
    await click('Agregar producto');
    expect(field(/^Código/).value).toBe('');
  });

  it('announces the same error again when an empty SKU is saved twice', async () => {
    answerWith({ [productsUrl()]: [() => list([product(1)])] });
    render(<App />);
    await findButton('Product 1');
    await click('Agregar producto');

    await click('Guardar');
    expect(announced()).toBe('Escribí un código.');
    const first = screen.getByRole('status').firstChild;
    await click('Guardar');
    expect(announced()).toBe('Escribí un código.');
    // Screen readers read a new element, also with the same text.
    expect(screen.getByRole('status').firstChild).not.toBe(first);

    await type(/^Código/, 'A');
    expect(announced()).toBe('');
  });

  it('keeps "Guardando…" in the status when the list ends loading', async () => {
    const products = pending();
    const saved = pending();
    answerWith({ [productsUrl()]: [() => products.promise], [createUrl]: [() => saved.promise] });
    render(<App />);
    await fillAndSave();

    await products.answer(list([product(1)]));
    button('Product 1');
    expect(announced()).toBe('Guardando…');
  });

  it('loads the current page again on "Cancelar" after an unknown result', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(1), 21)],
      [productsUrl(2)]: [() => list([product(21)], 21), () => list([product(21), drill], 22)],
      [createUrl]: [() => json({}, 500)],
    });
    render(<App />);
    await screen.findByText('Página 1 de 2');
    await click('Siguiente');

    await fillAndSave();
    await click('Cancelar');
    button('Drill');
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect(requests().slice(-2)).toEqual([createUrl, productsUrl(2)]);
  });
});

describe('editing a product', () => {
  const drill = product(5, { name: 'Drill', description: 'Big' });
  const hammer = product(6, { name: 'Hammer' });
  const productUrl = (id: number) => `/api/products/${id}`;
  const findUrl = (id: number, page = 1) => `${productsUrl(page)}&pageOf=${id}`;
  const gone = () => json({ title: 'Product not found' }, 404);
  const sku = () => screen.getByLabelText<HTMLInputElement>(/^Código/);
  const name = () => screen.getByLabelText<HTMLInputElement>(/^Nombre/);
  const type = (field: HTMLElement, value: string) =>
    act(async () => fireEvent.change(field, { target: { value } }));
  const has = (text: string) => screen.queryByRole('button', { name: text }) !== null;
  const newRows = () => [...document.querySelectorAll('tr.new')];

  async function openForm(text = 'Drill') {
    await findButton(text);
    await click(text);
    await click(`Editar “${text}”`);
  }

  it('shows "Editar" only in an open product, between its description and entries', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [entriesUrl(5)]: [() => list([entry(1)])],
    });
    render(<App />);
    await findButton('Drill');
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();

    await click('Drill');
    const edit = button('Editar “Drill”');
    expect(edit.textContent).toBe('Editar');
    expect(edit.previousElementSibling!.textContent).toBe('Big');
    const deleteButton = button('Borrar “Drill”');
    expect(edit.nextElementSibling).toBe(deleteButton);
    const addEntry = deleteButton.nextElementSibling!;
    expect(addEntry.textContent).toBe('Agregar lote');
    expect(addEntry.nextElementSibling).toBe(
      screen.getByRole('region', { name: 'Lotes de Drill' }),
    );
    expect(screen.queryByRole('button', { name: 'Editar “Hammer”' })).toBeNull();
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

    await click('Editar “Drill”');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Editar “Drill”' }));
    expect([has('Editar “Drill”'), has('Agregar producto')]).toEqual([false, false]);
    screen.getByText('Shelf 1');

    await read.answer(json(drill));
    expect(document.activeElement).toBe(sku());
    expect([has('Editar “Drill”'), has('Agregar producto')]).toEqual([false, false]);
    await type(name(), 'Zinc drill');
    await click('Guardar');
    await saved.answer(json(changed));

    const confirmation = 'Se guardaron los cambios de “Zinc drill”.';
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect(screen.getAllByText(confirmation)).toHaveLength(2);

    await page2.answer(json({ items: [product(30), changed], totalCount: 45, page: 2 }));
    screen.getByText('Página 2 de 3');
    expect(newRows()).toEqual([button('Zinc drill').closest('tr')]);
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect(statuses).toEqual(['Cargando el producto…', '', 'Guardando…', confirmation]);
    expect(requests().slice(-3)).toEqual([productUrl(5), productUrl(5), findUrl(5)]);

    // Opening a form removes the confirmation for good.
    await click('Zinc drill');
    await click('Editar “Zinc drill”');
    await click('Cancelar');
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
    await click('Guardar');
    expect(newRows()).toEqual([button('Drill').closest('tr')]);
  });

  it('returns to the "Editar" button on "Cancelar", without loading the list', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [entriesUrl(5)]: [() => list([])],
      [productUrl(5)]: [() => json(drill)],
    });
    render(<App />);
    await openForm();
    await click('Cancelar');
    expect(document.activeElement).toBe(button('Editar “Drill”'));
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

    await click('Siguiente');
    await click('Hammer');
    expect(isOpen('Hammer')).toBe(true);
    expect([has('Editar “Hammer”'), has('Agregar producto')]).toEqual([false, false]);
    expect(name().value).toBe('Typed');
    screen.getByRole('heading', { name: 'Editar “Drill”' });

    // Its "Editar" button is no longer on the page.
    await click('Cancelar');
    expect(document.activeElement).toBe(button('Agregar producto'));
    button('Editar “Hammer”');
  });

  it('goes to "Agregar producto" on "Cancelar" when the product was closed', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill])],
      [productUrl(5)]: [() => json(drill)],
    });
    render(<App />);
    await openForm();
    await click('Drill');
    await click('Cancelar');
    expect(document.activeElement).toBe(button('Agregar producto'));
  });

  it('hides "Editar" while a product is added', async () => {
    answerWith({ [productsUrl()]: [() => list([drill])] });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    await click('Agregar producto');
    expect(has('Editar “Drill”')).toBe(false);
    await click('Cancelar');
    expect(has('Editar “Drill”')).toBe(true);
  });

  it('ignores a late answer after "Cancelar", also with another form open', async () => {
    const late = pending();
    answerWith({
      [productsUrl()]: [() => list([drill, hammer])],
      [productUrl(5)]: [() => late.promise],
      [productUrl(6)]: [() => json(hammer)],
    });
    render(<App />);
    await openForm();
    await click('Cancelar');
    await openForm('Hammer');

    await late.answer(json(drill));
    screen.getByRole('form', { name: 'Editar “Hammer”' });
    expect(name().value).toBe('Hammer');
  });

  it.each<[string, (() => Reply)[], string[]]>([
    ['was deleted before "Editar"', [gone], []],
    ['was deleted before "Guardar"', [() => json(drill), gone], ['Guardar']],
    ['may have been saved', [() => json(drill), () => json({}, 500)], ['Guardar']],
  ])('loads the list again on "Cancelar" when the product %s', async (_, answers, clicks) => {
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
    await click('Cancelar');
    expect(document.activeElement).toBe(button('Agregar producto'));

    await second.answer(list([hammer]));
    button('Hammer');
    expect(has('Drill')).toBe(false);
    expect(document.activeElement).toBe(button('Agregar producto'));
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
    await click('Guardar');
    screen.getByText('Se guardaron los cambios de “Drill”.');
    expect(announced()).toBe('No se pudieron cargar los productos.');

    await click('Probar de nuevo');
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
    await click('Guardar');
    expect(screen.getAllByText('Se guardaron los cambios de “Drill”.')).toHaveLength(2);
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
  const deletedText = 'Se borró “Drill”.';
  const goneText = '“Drill” ya no existe.';
  const blockedText =
    'Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan.';
  const unknownText = 'No sabemos si el producto se borró. Podés probar de nuevo.';
  const panel = (name = 'Drill') =>
    screen.queryByRole('group', { name: `¿Querés borrar “${name}”?` });
  const has = (text: string) => screen.queryByRole('button', { name: text }) !== null;
  const newRows = () => [...document.querySelectorAll('tr.new')];
  const deletions = () =>
    fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url);

  async function openPanel(name = 'Drill') {
    await findButton(name);
    await click(name);
    await click(`Borrar “${name}”`);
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
    await click('Borrar “Drill”');
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: '¿Querés borrar “Drill”?' }),
    );
    expect(deletions()).toEqual([]);

    await click('Borrar');
    expect(announced()).toBe('Borrando…');
    await deletion.answer(answer());
    expect(panel()).toBeNull();
    expect(screen.getAllByText(text)).toHaveLength(2);
    expect(document.activeElement).toBe(button('Agregar producto'));
    // The list is loading, but the status keeps the confirmation.
    screen.getByText('Cargando productos…');
    expect(announced()).toBe(text);

    await second.answer(page([hammer], 1, 1));
    button('Hammer');
    expect(has('Drill')).toBe(false);
    expect(newRows()).toEqual([]);
    expect(scrollMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect(statuses.filter(Boolean)).toEqual(['Borrando…', text]);
    expect(requests()).toEqual([productsUrl(), entriesUrl(5), productUrl(5), afterUrl(5)]);
    expect(deletions()).toEqual([productUrl(5)]);

    // Opening the panel again removes the confirmation for good.
    await click('Hammer');
    await click('Borrar “Hammer”');
    await click('Cancelar');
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
    await screen.findByText('Página 1 de 3');
    await click('Siguiente');
    await openPanel();
    await click('Borrar');
    screen.getByText('Página 2 de 3');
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
    await screen.findByText('Página 1 de 2');
    await click('Siguiente');
    await openPanel();
    const statuses = recordStatus();
    await click('Borrar');
    button('Product 10');
    expect(screen.queryByText(/^Página/)).toBeNull();
    expect(newRows()).toEqual([]);
    expect(announced()).toBe(deletedText);
    await waitFor(() => expect(statuses).toContain(deletedText));
    expect(statuses).not.toContain('Cargando productos…');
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
    await click('Borrar');
    screen.getByText(deletedText);
    expect(announced()).toBe('Todavía no hay productos.');
    expect(screen.queryByRole('table')).toBeNull();

    await click('Agregar producto');
    fireEvent.change(screen.getByLabelText(/^Código/), { target: { value: 'N' } });
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Nail' } });
    await click('Guardar');
    expect(newRows()).toEqual([button('Nail').closest('tr')]);
  });

  it('returns to the "Borrar" button on "Cancelar", and changes nothing', async () => {
    answerWith({
      [productsUrl(1)]: [() => list(twentyFrom(10), 22)],
      [productsUrl(2)]: [() => list([drill, hammer], 22)],
      [entriesUrl(5)]: [() => list([entry(1)])],
    });
    render(<App />);
    await screen.findByText('Página 1 de 2');
    await click('Siguiente');
    await openPanel();
    const statuses = recordStatus();
    await click('Cancelar');
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button('Borrar “Drill”'));
    screen.getByText('Página 2 de 2');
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
      ['Agregar producto', `Editar “${name}”`, `Borrar “${name}”`].every((text) => !has(text));
    render(<App />);
    await openPanel();
    expect(hidden('Drill')).toBe(true);

    await click('Siguiente');
    await click('Hammer');
    expect(isOpen('Hammer')).toBe(true);
    expect(hidden('Hammer')).toBe(true);
    expect(panel()).not.toBeNull();

    await click('Borrar');
    expect(deletions()).toEqual([productUrl(5)]);
    expect(panel()).not.toBeNull();
    expect(hidden('Hammer')).toBe(true);
  });

  it('goes to "Agregar producto" on "Cancelar" when the product was closed', async () => {
    answerWith({ [productsUrl()]: [() => list([drill])] });
    render(<App />);
    await openPanel();
    await click('Drill');
    await click('Cancelar');
    expect(document.activeElement).toBe(button('Agregar producto'));
  });

  it('hides "Borrar" while a product is added or edited', async () => {
    answerWith({
      [productsUrl()]: [() => list([drill])],
      [productUrl(5)]: [() => json(drill)],
    });
    render(<App />);
    await findButton('Drill');
    await click('Drill');
    for (const text of ['Agregar producto', 'Editar “Drill”']) {
      await click(text);
      expect(has('Borrar “Drill”')).toBe(false);
      await click('Cancelar');
      expect(has('Borrar “Drill”')).toBe(true);
    }
  });

  it.each([
    ['has entries', blocked, blockedText],
    ['may have been deleted', () => json({}, 500), unknownText],
    ['was not deleted', () => json({}, 400), 'El producto no se borró.'],
  ])('loads the list again on "Cancelar" when the product %s', async (_, answer, text) => {
    const second = pending();
    answerWith({
      [productsUrl()]: [() => list([drill, hammer]), () => second.promise],
      [entriesUrl(5)]: [() => list([])],
      [productUrl(5)]: [answer],
    });
    render(<App />);
    await openPanel();
    await click('Borrar');
    within(panel()!).getByText(text);
    expect(announced()).toBe(text);

    await click('Cancelar');
    expect(panel()).toBeNull();
    expect(announced()).toBe('Cargando productos…');
    expect(document.activeElement).toBe(button('Agregar producto'));
    await second.answer(list([{ ...drill, totalQuantity: 99 }, hammer]));
    screen.getByText('99');
    expect(document.activeElement).toBe(button('Agregar producto'));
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
    await click('Borrar');
    screen.getByText(deletedText);
    expect(announced()).toBe('No se pudieron cargar los productos.');

    await click('Probar de nuevo');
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
    await click('Borrar');
    screen.getByText(`Se borró “${name}”.`);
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
    expect(announced()).toBe('Cargando productos…');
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
