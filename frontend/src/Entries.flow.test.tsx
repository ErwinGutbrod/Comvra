import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  scrollMock.mockReset();
});

const product = (id: number, values: Partial<Product> = {}): Product => ({
  id,
  sku: `SKU-${id}`,
  name: `Product ${id}`,
  description: null,
  measure: 'unit',
  price: null,
  totalQuantity: 0,
  ...values,
});
const drill = product(1, { name: 'Drill', totalQuantity: 5 });
const hammer = product(2, { name: 'Hammer', totalQuantity: 8 });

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
const entriesFrom = (first: number, count = 20) =>
  Array.from({ length: count }, (_, i) => entry(first + i));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const list =
  (items: unknown[], totalCount = items.length, page = 1) =>
  () =>
    json({ items, totalCount, page });
const total =
  (totalQuantity: number, of = drill) =>
  () =>
    json({ ...of, totalQuantity });
const deleted = () => new Response(null, { status: 204 });
const missing = (title: string) => () => json({ title }, 404);
const fails = () => json({}, 500);

const products = (page = 1) => `GET /api/products?page=${page}&pageSize=20`;
const entries = (id = 1, page = 1) => `GET /api/products/${id}/entries?page=${page}&pageSize=20`;
const readProduct = (id = 1) => `GET /api/products/${id}`;
const create = 'POST /api/products/1/entries';
const one = (method: string, id = 1) => `${method} /api/products/1/entries/${id}`;

type Reply = () => Response | Promise<Response>;
let answers: Record<string, Reply[]>;

const nameOf = (url: unknown, init?: RequestInit) => `${init!.method} ${String(url)}`;

// Each request has its answers in order. One without answers fails.
function answerWith(newAnswers: Record<string, Reply[]>) {
  answers = newAnswers;
  fetchMock.mockImplementation(async (url, init) => {
    const next = answers[nameOf(url, init)]?.shift();
    if (!next) {
      throw new TypeError(`Unexpected request: ${nameOf(url, init)}`);
    }
    return next();
  });
}

function pending() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((r) => (resolve = r));
  return { wait: () => promise, answer: (reply: Reply) => act(async () => resolve(await reply())) };
}

const requests = () => fetchMock.mock.calls.map(([url, init]) => nameOf(url, init));
const announced = () => screen.getByRole('status').textContent;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => act(async () => fireEvent.click(button(name)));
const heading = () => screen.queryByRole('heading', { level: 2 })?.textContent;
const field = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: RegExp, value: string) =>
  act(async () => fireEvent.change(field(label), { target: { value } }));
const totalOf = (name: string) => button(name).closest('tr')!.lastElementChild!.textContent;
const newRows = () => [...document.querySelectorAll('tr.new')].map((row) => row.textContent);
const isOpen = (name: string) => button(name).getAttribute('aria-expanded') === 'true';
const region = (name: string) => within(screen.getByRole('region', { name }));

const addToDrill = 'Agregar lote a “Drill”';
const editFirst = /^Editar lote: .*ubicación Shelf 1$/;
const deleteFirst = /^Borrar lote: .*ubicación Shelf 1$/;
const added = 'Se agregó el lote a “Drill”.';
const wasSaved = 'Se guardaron los cambios del lote de “Drill”.';
const wasDeleted = 'Se borró el lote de “Drill”.';
const canAddTwice =
  'No sabemos si el lote se agregó. Si guardás de nuevo, puede quedar repetido. Primero fijate en los lotes del producto.';
const totalFailed = 'No se pudo cargar el stock.';
const entriesFailed = 'No se pudieron cargar los lotes.';

// Where the message is on the page, apart from the status.
function expectMessage(text: string, place: 'in the product' | 'above the list') {
  const [message, ...others] = screen
    .getAllByText(text)
    .filter((element) => !element.closest('[role="status"]'));
  expect(others).toEqual([]);
  const nextTo = place === 'in the product' ? button(addToDrill) : button('Agregar producto');
  expect(message.previousElementSibling).toBe(nextTo);
}

async function start(newAnswers: Record<string, Reply[]>, open = 'Drill') {
  answerWith({ [products()]: [list([drill, hammer])], ...newAnswers });
  render(<App />);
  await screen.findByRole('button', { name: open });
  await click(open);
  fetchMock.mockClear();
}

async function fill() {
  await type(/^Cantidad/, '3');
  await type(/^Costo/, '12,50');
}

async function add() {
  await click(addToDrill);
  await fill();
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

describe('adding an entry', () => {
  it('goes to the page of the entry, and shows the new total without closing the product', async () => {
    const saved = pending();
    const newTotal = pending();
    const page2 = pending();
    await start({
      [entries()]: [list(entriesFrom(1), 45)],
      [create]: [saved.wait],
      [readProduct()]: [newTotal.wait],
      [`${entries()}&pageOf=46`]: [page2.wait],
    });
    const statuses = recordStatus();
    expect(button(addToDrill).textContent).toBe('Agregar lote');

    await click(addToDrill);
    expect(heading()).toBe('Agregar lote a “Drill”');
    const form = screen.getByRole('form', { name: 'Agregar lote a “Drill”' });
    const table = screen.getByRole('region', { name: 'Productos' });
    expect(form.compareDocumentPosition(table)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(document.activeElement).toBe(field(/^Cantidad/));
    await fill();
    await click('Guardar');
    await saved.answer(() => json(entry(46, { quantity: 3 }), 201));

    expect(heading()).toBeUndefined();
    expect(document.activeElement).toBe(button(addToDrill));
    expectMessage(added, 'in the product');
    expect(totalOf('Drill')).toBe('Cargando…');
    screen.getByText('Cargando lotes…');
    expect(scrollMock.mock.instances).toEqual([button(addToDrill).parentElement]);
    expect(scrollMock).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });

    await newTotal.answer(total(4008));
    await page2.answer(list([entry(30), entry(46, { quantity: 3 })], 46, 2));
    expect(totalOf('Drill')).toBe('4.008');
    expect(totalOf('Hammer')).toBe('8');
    region('Lotes de Drill').getByText('Página 2 de 3');
    expect(newRows()).toEqual(['3$\u00A01,00--Shelf 46EditarBorrar']);
    expect(isOpen('Drill')).toBe(true);
    expect(document.activeElement).toBe(button(addToDrill));
    // The row isn't scrolled into view.
    expect(scrollMock).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['Guardando…', added]);
    // Not the list of products.
    expect(requests()).toEqual([create, readProduct(), `${entries()}&pageOf=46`]);

    // Enter on "Agregar lote" starts the next one, empty.
    await click(addToDrill);
    expect(screen.queryByText(added)).toBeNull();
    expect(field(/^Cantidad/).value).toBe('');
  });

  it('works in a product without entries, and shows its values as in the list', async () => {
    const values = { quantity: 0, cost: 0, location: null };
    await start({
      [entries()]: [list([])],
      [create]: [() => json(entry(1, values), 201)],
      [readProduct()]: [total(0)],
      [`${entries()}&pageOf=1`]: [list([entry(1, values)])],
    });
    screen.getAllByText('Este producto no tiene lotes.');
    await add();
    expect(newRows()).toEqual(['0$\u00A00,00---EditarBorrar']);
    button('Editar lote: cantidad 0, costo $\u00A00,00');
  });

  it('announces the same message for the next entry', async () => {
    await start({
      [entries()]: [list([])],
      [create]: [() => json(entry(1), 201), () => json(entry(2), 201)],
      [readProduct()]: [total(5), total(10)],
      [`${entries()}&pageOf=1`]: [list([entry(1)])],
      [`${entries()}&pageOf=2`]: [list([entry(1), entry(2)])],
    });
    const statuses = recordStatus();
    await add();
    await add();
    expect(statuses).toEqual(['Guardando…', added, '', 'Guardando…', added]);
    expect(totalOf('Drill')).toBe('10');
  });

  it('loads the entries and the total after an unclear answer, and keeps the warning', async () => {
    await start({
      [entries()]: [list([entry(1)]), list([entry(1), entry(2)])],
      [create]: [fails],
      [readProduct()]: [total(10)],
    });
    const statuses = recordStatus();
    await add();
    expect(requests()).toEqual([create, readProduct(), entries()]);
    screen.getByText('Shelf 2');
    expect(totalOf('Drill')).toBe('10');
    expect(newRows()).toEqual([]);
    expect(field(/^Costo/).value).toBe('12,50');
    expect((document.activeElement as HTMLElement).textContent).toBe(canAddTwice);
    expect(statuses).toEqual(['Guardando…', canAddTwice]);
  });

  it('does not ask for the entries of a closed product after an unclear answer', async () => {
    await start({
      [entries()]: [list([entry(1)])],
      [create]: [fails],
      [readProduct()]: [total(10)],
    });
    await click(addToDrill);
    await fill();
    await click('Drill');
    await click('Guardar');
    expect(requests()).toEqual([create, readProduct()]);
    expect(totalOf('Drill')).toBe('10');
    expect(isOpen('Drill')).toBe(false);
  });
});

describe('editing an entry', () => {
  it('names each entry, and shows the values that are saved now', async () => {
    const inList = entry(1, {
      expiryDate: '2026-12-31',
      serialNumber: 'SN-1',
      location: '<b>Shelf</b>',
    });
    const now = { ...inList, quantity: 1, location: 'Shelf B' };
    const saved = { ...now, quantity: 0 };
    await start({
      [entries()]: [list([inList, entry(2)])],
      [one('GET')]: [() => json(now)],
      [one('PUT')]: [() => json(saved)],
      [readProduct()]: [total(5)],
      [`${entries()}&pageOf=1`]: [list([saved, entry(2)])],
    });
    const statuses = recordStatus();
    const values =
      'cantidad 5, costo $\u00A01,00, vencimiento 31/12/2026, número de serie SN-1, ubicación <b>Shelf</b>';
    button(`Borrar lote: ${values}`);
    await click(`Editar lote: ${values}`);
    expect(heading()).toBe('Editar lote de “Drill”');
    expect(field(/^Ubicación/).value).toBe('Shelf B');
    expect(document.activeElement).toBe(field(/^Cantidad/));

    await type(/^Cantidad/, '0');
    await click('Guardar');
    expectMessage(wasSaved, 'in the product');
    expect(document.activeElement).toBe(button(addToDrill));
    expect(newRows()).toEqual(['0$\u00A01,0031/12/2026SN-1Shelf BEditarBorrar']);
    expect(statuses).toEqual(['Cargando el lote…', '', 'Guardando…', wasSaved]);
    expect(requests()).toEqual([one('GET'), one('PUT'), readProduct(), `${entries()}&pageOf=1`]);
  });

  it('goes back to the used button on "Cancelar", without a request', async () => {
    await start({
      [entries()]: [list(entriesFrom(1), 21)],
      [entries(1, 2)]: [list([entry(21)], 21)],
      [one('GET', 21)]: [() => json(entry(21))],
    });
    await click('Siguiente');
    await click(/^Editar lote/);
    fetchMock.mockClear();
    await click('Cancelar');
    expect(document.activeElement).toBe(button(/^Editar lote/));
    region('Lotes de Drill').getByText('Página 2 de 2');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads the entries and the total on "Cancelar" when the entry no longer exists', async () => {
    const again = pending();
    await start({
      [entries()]: [list([entry(1), entry(2)]), again.wait],
      [one('GET')]: [missing('Entry not found')],
      [readProduct()]: [total(3)],
    });
    await click(editFirst);
    expect(announced()).toBe('Este lote ya no existe.');
    await click('Cancelar');
    // This time it is announced.
    expect(announced()).toBe('Cargando lotes…');
    await again.answer(list([entry(2)]));
    expect(totalOf('Drill')).toBe('3');
    expect(document.activeElement).toBe(button(addToDrill));
  });

  it('loads the entries and the total on "Cancelar" after a repeated serial number', async () => {
    const errors = { serialNumber: ['Repeated'] };
    await start({
      [entries()]: [list([entry(1)]), list([entry(1), entry(2)])],
      [create]: [() => json({ errors }, 409)],
      [readProduct()]: [total(6)],
    });
    await add();
    screen.getByText('Repeated');
    await click('Cancelar');
    screen.getByText('Shelf 2');
    expect(totalOf('Drill')).toBe('6');
    expect(document.activeElement).toBe(button(addToDrill));
  });
});

describe('an entry when the measure of its product changed', () => {
  const changed =
    'El lote no se guardó porque cambió cómo se vende este producto. Cancelá y probá de nuevo.';

  it('uses the new measure in the list and the next form after "Cancelar"', async () => {
    const cheese = { ...drill, name: 'Cheese', measure: 'weight' as const, price: 12_500 };
    const piece = entry(1, { measure: 'weight', quantity: 0.35 });
    await start({
      [entries()]: [list([]), list([])],
      [create]: [
        () => json({ errors: { measure: [changed] } }, 409),
        () => json({ ...piece, id: 2 }, 201),
      ],
      [readProduct()]: [total(0, cheese), total(0.35, cheese)],
      [`${entries()}&pageOf=2`]: [list([piece])],
    });
    await add();
    screen.getByText(changed, { selector: 'form p' });
    expect(announced()).toBe(changed);
    expect(field(/^Cantidad/).value).toBe('3');

    await click('Cancelar');
    const cells = [...button('Cheese').closest('tr')!.children].map((cell) => cell.textContent);
    expect(cells).toEqual(['SKU-1', 'Cheese', '$\u00A012.500,00 por\u00A0kilo', '0,000 kg']);
    expect(isOpen('Cheese')).toBe(true);
    expect(document.activeElement).toBe(button('Agregar lote a “Cheese”'));

    await click('Agregar lote a “Cheese”');
    await type(/^Cantidad en kilos/, '0,350');
    await type(/^Costo por kilo/, '9800');
    await click('Guardar');
    expect(totalOf('Cheese')).toBe('0,350 kg');
    expect(requests()).toEqual([
      create,
      readProduct(),
      entries(),
      create,
      readProduct(),
      `${entries()}&pageOf=2`,
    ]);
  });
});

describe('entries by weight', () => {
  it('show their weight and the cost per kilo, also in the names of the buttons', async () => {
    const values = { measure: 'weight', cost: 9800, location: null } as const;
    await start({
      [entries()]: [
        list([
          entry(1, { ...values, quantity: 0.35 }),
          entry(2, { ...values, quantity: 1.25 }),
          entry(3, { ...values, quantity: 1250 }),
        ]),
      ],
    });
    const lotes = region('Lotes de Drill');
    lotes.getByRole('columnheader', { name: 'Costo por kilo' });
    expect(lotes.queryByRole('columnheader', { name: 'Costo' })).toBeNull();
    expect(lotes.getAllByRole('row').map((row) => row.firstElementChild!.textContent)).toEqual([
      'Cantidad',
      '0,350 kg',
      '1,250 kg',
      '1.250,000 kg',
    ]);
    button('Editar lote: cantidad 0,350 kg, costo por kilo $\u00A09.800,00');
    button('Borrar lote: cantidad 1.250,000 kg, costo por kilo $\u00A09.800,00');
  });
});

describe('deleting an entry', () => {
  it('confirms, and stays on the page without a highlight', async () => {
    await start({
      [entries()]: [list([entry(1), entry(2)]), list([entry(2)])],
      [one('DELETE')]: [deleted],
      [readProduct()]: [total(5)],
    });
    const statuses = recordStatus();
    await click(deleteFirst);
    expect(heading()).toBe('¿Querés borrar este lote de “Drill”?');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
    expect(fetchMock).not.toHaveBeenCalled();

    await click('Borrar');
    expectMessage(wasDeleted, 'in the product');
    expect(document.activeElement).toBe(button(addToDrill));
    expect(screen.queryByText('Shelf 1')).toBeNull();
    expect(newRows()).toEqual([]);
    expect(statuses).toEqual(['Borrando…', wasDeleted]);
    expect(requests()).toEqual([one('DELETE'), readProduct(), entries()]);
  });

  it('goes to the new last page when its page no longer exists', async () => {
    await start({
      [entries()]: [list(entriesFrom(1), 21), list(entriesFrom(1))],
      [entries(1, 2)]: [list([entry(21)], 21), list([], 20, 2)],
      [one('DELETE', 21)]: [deleted],
      [readProduct()]: [total(100)],
    });
    await click('Siguiente');
    const statuses = recordStatus();
    await click(/^Borrar lote/);
    await click('Borrar');
    button(editFirst);
    expect(screen.queryByText(/^Página/)).toBeNull();
    expect(statuses).toEqual(['Borrando…', wasDeleted]);
  });

  it('shows an empty product with the total 0 after its last entry', async () => {
    await start({
      [entries()]: [list([entry(1)]), list([])],
      [one('DELETE')]: [deleted],
      [readProduct()]: [total(0)],
    });
    await click(deleteFirst);
    await click('Borrar');
    region('Lotes de Drill').getByText('Este producto no tiene lotes.');
    expect(totalOf('Drill')).toBe('0');
    expectMessage(wasDeleted, 'in the product');
    button('Borrar “Drill”');
  });

  it('says that the entry no longer exists', async () => {
    await start({
      [entries()]: [list([entry(1), entry(2)]), list([entry(2)])],
      [one('DELETE')]: [missing('Entry not found')],
      [readProduct()]: [total(5)],
    });
    await click(deleteFirst);
    await click('Borrar');
    expect(heading()).toBeUndefined();
    expectMessage('Este lote de “Drill” ya no existe.', 'in the product');
    expect(screen.queryByText('Shelf 1')).toBeNull();
  });

  it('says that the product no longer exists', async () => {
    await start({
      [entries()]: [list([entry(1)]), missing('Product not found')],
      [one('DELETE')]: [missing('Product not found')],
      [readProduct()]: [missing('Product not found')],
    });
    await click(deleteFirst);
    await click('Borrar');
    expect(heading()).toBeUndefined();
    expectMessage('“Drill” ya no existe.', 'in the product');
    expect(totalOf('Drill')).toBe('Este producto ya no existe.');
    region('Lotes de Drill').getByText('Este producto ya no existe.');
  });
});

describe('errors after a change', () => {
  it('keeps the message when the total fails, and tries again', async () => {
    await start({
      [entries()]: [list([])],
      [create]: [() => json(entry(1), 201)],
      [readProduct()]: [fails, total(10)],
      [`${entries()}&pageOf=1`]: [list([entry(1)])],
    });
    await add();
    expectMessage(added, 'in the product');
    expect(totalOf('Drill')).toBe(`${totalFailed}Probar de nuevo`);
    expect(announced()).toBe(totalFailed);

    fetchMock.mockClear();
    await click('Probar de nuevo');
    expect(totalOf('Drill')).toBe('10');
    expect(document.activeElement).toBe(button('Drill'));
    expect(requests()).toEqual([readProduct()]);
    expectMessage(added, 'in the product');
  });

  it('keeps the message when the entries fail, and still looks for the entry', async () => {
    const again = pending();
    await start({
      [entries()]: [list([])],
      [create]: [() => json(entry(1), 201)],
      [readProduct()]: [total(10)],
      [`${entries()}&pageOf=1`]: [fails, again.wait],
    });
    await add();
    expectMessage(added, 'in the product');
    expect(announced()).toBe(entriesFailed);
    expect(totalOf('Drill')).toBe('10');

    await click('Probar de nuevo');
    expect(announced()).toBe('Cargando lotes…');
    await again.answer(list([entry(1)]));
    expect(newRows()).toHaveLength(1);
  });

  it('shows both errors, never the old total', async () => {
    await start({
      [entries()]: [list([entry(1)]), fails],
      [one('DELETE')]: [deleted],
      [readProduct()]: [fails],
    });
    await click(deleteFirst);
    await click('Borrar');
    expectMessage(wasDeleted, 'in the product');
    expect(totalOf('Drill')).toBe(`${totalFailed}Probar de nuevo`);
    region('Lotes de Drill').getByText(entriesFailed);
    expect(screen.getAllByRole('button', { name: 'Probar de nuevo' })).toHaveLength(2);
  });

  it('ignores the late total of an earlier change', async () => {
    const first = pending();
    await start({
      [entries()]: [list([])],
      [create]: [() => json(entry(1), 201), () => json(entry(2), 201)],
      [readProduct()]: [first.wait, total(10)],
      [`${entries()}&pageOf=1`]: [list([entry(1)])],
      [`${entries()}&pageOf=2`]: [list([entry(1), entry(2)])],
    });
    await add();
    expect(totalOf('Drill')).toBe('Cargando…');
    await add();
    expect(totalOf('Drill')).toBe('10');
    await first.answer(total(5));
    expect(totalOf('Drill')).toBe('10');
  });
});

describe('the list while an entry is changed', () => {
  const opening: [string, string | RegExp][] = [
    ['adding a product', 'Agregar producto'],
    ['editing a product', 'Editar “Drill”'],
    ['deleting a product', 'Borrar “Drill”'],
    ['adding an entry', addToDrill],
    ['editing an entry', editFirst],
    ['deleting an entry', deleteFirst],
  ];

  it.each(opening)('has no button that opens another form while %s', async (_, name) => {
    await start({
      [entries()]: [list([entry(1)])],
      [readProduct()]: [total(5)],
      [one('GET')]: [() => json(entry(1))],
    });
    await click(name);
    const inList = within(screen.getByRole('region', { name: 'Productos' })).getAllByRole('button');
    expect(inList.map((item) => item.textContent)).toEqual(['Drill', 'Hammer']);
    expect(screen.queryByRole('button', { name: 'Agregar producto' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Acciones' })).toBeNull();

    await click('Cancelar');
    for (const [, shown] of opening) {
      button(shown);
    }
    expect(document.activeElement).toBe(button(name));
  });

  it('keeps the form, what was typed and its entry when another product is opened', async () => {
    await start({
      [entries()]: [list([entry(1)])],
      [entries(2)]: [list([entry(9)])],
      [one('GET')]: [() => json(entry(1))],
      [one('PUT')]: [() => json(entry(1))],
      [readProduct()]: [total(77)],
    });
    await click(editFirst);
    await type(/^Ubicación/, 'Shelf Z');
    await click('Hammer');
    expect(heading()).toBe('Editar lote de “Drill”');
    expect(field(/^Ubicación/).value).toBe('Shelf Z');
    fetchMock.mockClear();
    await click('Guardar');

    expect(requests()).toEqual([one('PUT'), readProduct()]);
    expectMessage(wasSaved, 'above the list');
    expect(document.activeElement).toBe(button('Agregar producto'));
    expect([isOpen('Drill'), isOpen('Hammer')]).toEqual([false, true]);
    expect([totalOf('Drill'), totalOf('Hammer')]).toEqual(['77', '8']);
    screen.getByText('Shelf 9');
    expect(scrollMock.mock.instances).toEqual([button('Agregar producto').parentElement]);
  });

  it('shows the message above the list when the product was closed', async () => {
    await start({
      [entries()]: [list([entry(1)])],
      [create]: [() => json(entry(2), 201)],
      [readProduct()]: [total(10)],
    });
    await click(addToDrill);
    await fill();
    await click('Drill');
    await click('Guardar');
    expectMessage(added, 'above the list');
    expect(isOpen('Drill')).toBe(false);
    expect(totalOf('Drill')).toBe('10');
    expect(requests()).toEqual([create, readProduct()]);
  });

  it('goes to "Agregar producto" on "Cancelar" when the product was closed', async () => {
    await start({ [entries()]: [list([entry(1)])] });
    await click(deleteFirst);
    await click('Drill');
    await click('Cancelar');
    expect(document.activeElement).toBe(button('Agregar producto'));
  });

  it('stays on another page of products', async () => {
    await start({
      [products()]: [list([drill, hammer], 21)],
      [products(2)]: [list([product(21)], 21)],
      [entries()]: [list([entry(1)])],
      [create]: [() => json(entry(2), 201)],
    });
    await click(addToDrill);
    await fill();
    await click('Siguiente');
    expect(field(/^Costo/).value).toBe('12,50');
    fetchMock.mockClear();
    await click('Guardar');
    expectMessage(added, 'above the list');
    screen.getByText('Página 2 de 2');
    button('Product 21');
    expect(requests()[0]).toBe(create);
    expect(requests()).not.toContain(products(2));
  });

  it('asks for the page again when it was still loading, because its total can be old', async () => {
    const old = pending();
    const fresh = pending();
    await start({
      [products()]: [list([drill, hammer], 21), old.wait, fresh.wait],
      [products(2)]: [list([product(21)], 21)],
      [entries()]: [list([entry(1)])],
      [create]: [() => json(entry(2), 201)],
    });
    await click(addToDrill);
    await fill();
    await click('Siguiente');
    await click('Anterior');
    fetchMock.mockClear();
    const statuses = recordStatus();
    await click('Guardar');
    expectMessage(added, 'above the list');
    // Without `pageOf`, so the list stays on its page.
    expect(requests()).toEqual([create, products()]);

    await old.answer(list([drill, hammer], 21));
    expect(screen.queryByRole('button', { name: 'Drill' })).toBeNull();
    await fresh.answer(list([{ ...drill, totalQuantity: 10 }, hammer], 21));
    expect(totalOf('Drill')).toBe('10');
    expect(statuses).toEqual(['Guardando…', added]);
  });

  it('shows a long name that looks like HTML as written', async () => {
    const name = `<b>${'W'.repeat(190)}</b>`;
    const named = { ...drill, name };
    await start(
      {
        [products()]: [list([named])],
        [entries()]: [list([entry(1)]), list([])],
        [one('DELETE')]: [deleted],
        [readProduct()]: [total(0, named)],
      },
      name,
    );
    await click(deleteFirst);
    expect(heading()).toBe(`¿Querés borrar este lote de “${name}”?`);
    await click('Borrar');
    expect(button(`Agregar lote a “${name}”`).nextElementSibling!.textContent).toBe(
      `Se borró el lote de “${name}”.`,
    );
  });
});
