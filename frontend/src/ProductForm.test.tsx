import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Measure, Product, ProductValues } from './api.ts';
import { ProductForm } from './ProductForm.tsx';

const fetchMock = vi.fn<typeof fetch>();
const onSaved = vi.fn();
const onCancel = vi.fn();
const clearStatus = vi.fn();
const announce = vi.fn(() => clearStatus);

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  announce.mockImplementation(() => clearStatus);
});

const product: Product = {
  id: 46,
  sku: 'AB-1',
  name: 'Drill',
  description: null,
  measure: 'unit',
  price: null,
  totalQuantity: 0,
};
const duplicate = 'Ya hay un producto con este código.';
const mayHaveSavedIt = `${duplicate} Puede que se haya guardado en tu intento anterior.`;
const unknown =
  'No sabemos si el producto se guardó. Podés guardar de nuevo: como el código no se puede repetir, no se va a agregar dos veces.';
const notSaved = 'El producto no se guardó. Revisá los datos y probá de nuevo.';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
const conflict = () => json({ errors: { sku: [duplicate] } }, 409);

// The default texts of .NET, which are in English and have no known field.
const defaultAnswers: [string, () => Response][] = [
  [
    '400',
    () =>
      json(
        {
          type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
          title: 'Bad Request',
          status: 400,
        },
        400,
      ),
  ],
  [
    '400 with an unknown field',
    () =>
      json(
        {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: { page: ['The field page must be between 1 and 2147483647.'] },
        },
        400,
      ),
  ],
  [
    '404',
    () =>
      json(
        {
          type: 'https://tools.ietf.org/html/rfc9110#section-15.5.5',
          title: 'Not Found',
          status: 404,
        },
        404,
      ),
  ],
  [
    '500',
    () =>
      json(
        {
          type: 'https://tools.ietf.org/html/rfc9110#section-15.6.1',
          title: 'An error occurred while processing your request.',
          status: 500,
        },
        500,
      ),
  ],
];
const defaultTexts =
  /Bad Request|Not Found|validation errors|The field page|error occurred|tools\.ietf\.org/;

const sku = () => screen.getByLabelText<HTMLInputElement>('Código (obligatorio)');
const name = () => screen.getByLabelText<HTMLInputElement>('Nombre (obligatorio)');
const description = () => screen.getByLabelText<HTMLTextAreaElement>('Descripción (opcional)');
const price = () => screen.getByLabelText<HTMLInputElement>('Precio de venta (opcional)');
const fields = () => [sku(), name(), description(), price()];
const button = (text: string) => screen.getByRole('button', { name: text });
const click = (text: string) => act(async () => fireEvent.click(button(text)));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

const errorOf = (field: HTMLElement) => {
  // The price always has a description too.
  const ids = field.getAttribute('aria-describedby')?.split(' ') ?? [];
  const id = ids.find((item) => item.endsWith('-error')) ?? null;
  expect(field.getAttribute('aria-invalid')).toBe(String(id !== null));
  return id && document.getElementById(id)!.textContent;
};

function open(values = { sku: 'AB-1', name: 'Drill', description: '', price: '' }) {
  render(<ProductForm announce={announce} onSaved={onSaved} onCancel={onCancel} />);
  type(sku(), values.sku);
  type(name(), values.name);
  type(description(), values.description);
  type(price(), values.price);
}

describe('ProductForm', () => {
  it('opens empty, with the cursor in SKU', () => {
    render(<ProductForm announce={announce} onSaved={onSaved} onCancel={onCancel} />);
    expect(fields().map((field) => field.value)).toEqual(['', '', '', '']);
    expect(fields().map(errorOf)).toEqual([null, null, null, null]);
    expect(document.activeElement).toBe(sku());
    // Enter saves in an input and adds a line in a textarea.
    expect(fields().map((field) => field.tagName)).toEqual(['INPUT', 'INPUT', 'TEXTAREA', 'INPUT']);
    expect(announce).not.toHaveBeenCalled();
  });

  it('sends the trimmed values', async () => {
    fetchMock.mockResolvedValue(json(product, 201));
    open({ sku: ' AB-1 ', name: 'Drill\u00a0', description: ' ', price: ' 1250,5 ' });
    await click('Guardar');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1]!.body).toBe(
      '{"sku":"AB-1","name":"Drill","description":null,"measure":"unit","price":1250.5}',
    );
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(product);
  });

  it('shows all the errors at once, without a request', async () => {
    open({ sku: ' ', name: '', description: 'a'.repeat(1001), price: '-1' });
    button('Guardar').focus();
    await click('Guardar');

    expect(fields().map(errorOf)).toEqual([
      'Escribí un código.',
      'Escribí un nombre.',
      'La descripción puede tener hasta 1.000 caracteres.',
      'El precio no puede ser menor que 0.',
    ]);
    expect(description().value).toHaveLength(1001);
    expect(document.activeElement).toBe(sku());
    expect(fetchMock).not.toHaveBeenCalled();

    type(sku(), 'AB-1');
    expect(fields().map((field) => errorOf(field) !== null)).toEqual([false, true, true, true]);
    await click('Guardar');
    expect(document.activeElement).toBe(name());
  });

  it('sends one request for a double click or Enter twice', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    open();
    // Inside one `act`, React doesn't update between the events.
    await act(async () => {
      fireEvent.click(button('Guardar'));
      fireEvent.click(button('Guardar'));
      fireEvent.submit(screen.getByRole('form'));
      fireEvent.submit(screen.getByRole('form'));
    });

    expect(announce).toHaveBeenCalledExactlyOnceWith('Guardando…');
    expect(fields().map((field) => field.readOnly)).toEqual([true, true, true, true]);
    expect(button('Guardando…').getAttribute('aria-disabled')).toBe('true');
    expect(button('Cancelar').getAttribute('aria-disabled')).toBe('true');
    await click('Guardando…');
    await click('Cancelar');
    expect(onCancel).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();

    await act(async () => answer(json(product, 201)));
    expect(onSaved).toHaveBeenCalledOnce();
    // The parent removes the form a moment later. Until then, it can't save again.
    await click('Guardando…');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('shows a duplicate in the SKU field, keeps the values and can save again', async () => {
    fetchMock.mockResolvedValueOnce(conflict()).mockResolvedValueOnce(json(product, 201));
    open({ sku: ' ab-1', name: 'Drill', description: 'Big', price: '20' });
    button('Guardar').focus();
    await click('Guardar');

    expect(fields().map(errorOf)).toEqual([duplicate, null, null, null]);
    expect(fields().map((field) => field.value)).toEqual([' ab-1', 'Drill', 'Big', '20']);
    expect(fields().map((field) => field.readOnly)).toEqual([false, false, false, false]);
    expect(document.activeElement).toBe(sku());

    type(sku(), 'AB-2');
    expect(errorOf(sku())).toBeNull();
    await click('Guardar');
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('shows the errors of the API next to their fields', async () => {
    fetchMock.mockResolvedValue(
      json({ errors: { price: ['Three'], description: ['One'], name: ['Two'] } }, 400),
    );
    open();
    await click('Guardar');
    expect(fields().map(errorOf)).toEqual([null, 'Two', 'One', 'Three']);
    expect(document.activeElement).toBe(name());
  });

  it('shows the errors before the focus moves', async () => {
    open({ sku: '', name: 'Drill', description: '', price: '' });
    button('Guardar').focus();
    const onFocus = vi.fn(() => errorOf(sku()));
    sku().addEventListener('focus', onFocus);
    await click('Guardar');
    expect(onFocus).toHaveReturnedWith('Escribí un código.');
  });

  it('does not explain another SKU error as an earlier attempt', async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 500))
      .mockResolvedValueOnce(json({ errors: { sku: ['One'] } }, 400));
    open();
    await click('Guardar');
    await click('Guardar');
    expect(errorOf(sku())).toBe('One');
  });

  it('announces the error only when its field already has the focus', async () => {
    fetchMock.mockImplementation(async () => conflict());
    open();
    button('Guardar').focus();
    await click('Guardar');
    expect(document.activeElement).toBe(sku());
    expect(announce.mock.calls).toEqual([['Guardando…']]);

    await click('Guardar');
    await click('Guardar');
    expect(announce.mock.calls.slice(1)).toEqual([
      ['Guardando…'],
      [duplicate],
      ['Guardando…'],
      [duplicate],
    ]);

    clearStatus.mockClear();
    type(sku(), 'AB-2');
    expect(clearStatus).toHaveBeenCalledOnce();
  });

  it.each([
    ['without errors', () => json({ status: 400 }, 400)],
    ['with an unknown field', () => json({ errors: { id: ['One'] } }, 400)],
    ['409 without a field', () => json({}, 409)],
  ])('says that nothing was saved for a rejection %s', async (_, answer) => {
    fetchMock.mockResolvedValue(answer());
    open();
    button('Guardar').focus();
    await click('Guardar');

    screen.getByText(notSaved);
    expect(announce).toHaveBeenLastCalledWith(notSaved);
    expect(document.activeElement).toBe(button('Guardar'));
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each([
    ['status 500', () => Promise.resolve(json({}, 500))],
    ['HTML', () => Promise.resolve(new Response('<!doctype html>'))],
    ['a wrong body', () => Promise.resolve(json({}, 201))],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('says that the result is unknown for %s, and can save again', async (_, answer) => {
    fetchMock.mockImplementationOnce(answer).mockResolvedValueOnce(json(product, 201));
    open();
    await click('Guardar');

    screen.getByText(unknown);
    expect(announce.mock.calls).toEqual([['Guardando…'], [unknown]]);
    expect(fields().map((field) => field.value)).toEqual(['AB-1', 'Drill', '', '']);
    // Changing a field doesn't remove it.
    type(name(), 'Big drill');
    screen.getByText(unknown);

    await click('Guardar');
    expect(screen.queryByText(unknown)).toBeNull();
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it.each(defaultAnswers)('never shows the text of the answer for %s', async (status, answer) => {
    fetchMock.mockResolvedValue(answer());
    open();
    await click('Guardar');
    screen.getByText(status === '500' ? unknown : notSaved);
    expect(document.body.textContent).not.toMatch(defaultTexts);
  });

  it('says that the result is unknown after 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    open();
    await click('Guardar');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button('Guardando…');
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(unknown);
    button('Guardar');
  });

  it('explains a duplicate after an unknown result, only for the same SKU', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockImplementation(async () => conflict());
    open();
    await click('Guardar');

    type(sku(), 'AB-2');
    await click('Guardar');
    expect(errorOf(sku())).toBe(duplicate);

    type(sku(), ' ab-1 ');
    await click('Guardar');
    expect(errorOf(sku())).toBe(mayHaveSavedIt);
    expect(screen.queryByText(unknown)).toBeNull();

    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('the price of ProductForm', () => {
  const wrong =
    'Escribí el precio sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50.';
  const hint =
    'Lo que le cobrás al cliente por cada unidad. Si todavía no lo sabés, dejá el campo vacío.';

  it('is the last field, with a decimal keyboard, and its error is read before its hint', async () => {
    open();
    expect(screen.getAllByRole('textbox').at(-1)).toBe(price());
    expect([price().type, price().inputMode]).toEqual(['text', 'decimal']);
    const descriptions = () =>
      price()
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => document.getElementById(id)!.textContent);
    expect(descriptions()).toEqual([hint]);
    expect(screen.getByText(hint).nextElementSibling).toBe(price());

    type(price(), '1.250');
    await click('Guardar');
    expect(descriptions()).toEqual([wrong, hint]);
    expect(document.activeElement).toBe(price());
  });

  it.each<[string, number | null]>([
    ['1250', 1250],
    ['1250,5', 1250.5],
    ['1250,50', 1250.5],
    ['1250.50', 1250.5],
    ['0', 0],
    ['', null],
    ['  ', null],
    ['9999999999,99', 9999999999.99],
  ])('accepts "%s"', async (text, expected) => {
    fetchMock.mockResolvedValue(json(product, 201));
    open();
    type(price(), text);
    await click('Guardar');
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as object;
    expect(body).toHaveProperty('price', expected);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it.each([
    ['-1', 'El precio no puede ser menor que 0.'],
    ['-0,01', 'El precio no puede ser menor que 0.'],
    ['1.250', wrong],
    ['1,250', wrong],
    ['1.250,00', wrong],
    ['$ 1250', wrong],
    // As copied from the list.
    ['$\u00A01.250,00', wrong],
    ['12,555', wrong],
    ['abc', wrong],
    ['10000000000', 'El precio no puede ser mayor que 9.999.999.999,99 pesos.'],
  ])('rejects "%s", without a request', async (text, error) => {
    open();
    type(price(), text);
    await click('Guardar');
    expect(errorOf(price())).toBe(error);
    expect(price().value).toBe(text);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ProductForm with a product', () => {
  const drill = { ...product, description: 'Big', price: 1250, totalQuantity: 12 };
  const unknownChanges = 'No sabemos si los cambios se guardaron. Podés guardarlos de nuevo.';
  const changesNotSaved = 'Los cambios no se guardaron. Revisá los datos y probá de nuevo.';
  const gone = 'Este producto ya no existe, así que no se pueden guardar los cambios.';
  const notFound = () => json({ title: 'Product not found', status: 404 }, 404);

  const edit = (values = {}) =>
    render(
      <ProductForm
        product={{ ...drill, ...values }}
        announce={announce}
        onSaved={onSaved}
        onCancel={onCancel}
      />,
    );

  it('opens with the values of the product, and names it', () => {
    const longName = 'a'.repeat(300);
    edit({ name: longName });
    screen.getByRole('form', { name: `Editar “${longName}”` });
    expect(fields().map((field) => field.value)).toEqual(['AB-1', longName, 'Big', '1250,00']);
    expect(document.activeElement).toBe(sku());
  });

  it('shows an empty field for a missing description', () => {
    edit({ description: null });
    expect(description().value).toBe('');
  });

  it.each([
    [1250, '', null],
    [null, '20', 20],
    [1250, '0', 0],
  ])('changes the price %s with "%s"', async (before, text, expected) => {
    fetchMock.mockResolvedValue(json(drill, 200));
    edit({ price: before });
    type(price(), text);
    await click('Guardar');
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as object;
    expect(body).toHaveProperty('price', expected);
  });

  it('sends one PUT with the trimmed values', async () => {
    const saved = { ...drill, name: 'Big drill', description: null };
    fetchMock.mockResolvedValue(json(saved, 200));
    edit();
    type(name(), ' Big drill ');
    type(description(), ' ');
    await act(async () => {
      fireEvent.click(button('Guardar'));
      fireEvent.click(button('Guardar'));
      fireEvent.submit(screen.getByRole('form'));
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/products/46');
    expect(init).toMatchObject({
      method: 'PUT',
      body: '{"sku":"AB-1","name":"Big drill","description":null,"measure":"unit","price":1250}',
    });
    expect(announce.mock.calls).toEqual([['Guardando…']]);
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('saves without changes, and keeps the line breaks of the description', async () => {
    fetchMock.mockResolvedValue(json(drill, 200));
    edit({ description: 'One\r\nTwo' });
    await click('Guardar');
    expect(fetchMock.mock.calls[0][1]!.body).toBe(
      '{"sku":"AB-1","name":"Drill","description":"One\\r\\nTwo","measure":"unit","price":1250}',
    );
  });

  it('shows all the errors at once, also in fields that were not changed', async () => {
    edit({ name: 'a'.repeat(201), description: 'a'.repeat(1001) });
    type(sku(), '');
    await click('Guardar');
    expect(fields().map(errorOf)).toEqual([
      'Escribí un código.',
      'El nombre puede tener hasta 200 caracteres.',
      'La descripción puede tener hasta 1.000 caracteres.',
      null,
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not save a hidden line break until the field is changed', async () => {
    fetchMock.mockResolvedValue(json(drill, 200));
    edit({ sku: 'AB\n-1' });
    await click('Guardar');
    expect(errorOf(sku())).toBe(
      'El código tiene más de un renglón o símbolos que no se pueden usar.',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    // The browser doesn't show the line break, so a change sends the text without it.
    type(sku(), `${sku().value}2`);
    await click('Guardar');
    expect(fetchMock.mock.calls[0][1]!.body).toContain('"sku":"AB-12"');
  });

  it('shows a duplicate without an earlier attempt, also after an unknown result', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(conflict());
    edit();
    button('Guardar').focus();
    await click('Guardar');
    await click('Guardar');
    expect(errorOf(sku())).toBe(duplicate);
    expect(document.activeElement).toBe(sku());

    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('keeps what was typed when the product no longer exists', async () => {
    fetchMock.mockImplementation(async () => notFound());
    edit();
    type(name(), 'Big drill');
    await click('Guardar');

    screen.getByText(gone);
    expect(announce.mock.calls).toEqual([['Guardando…'], [gone]]);
    expect(name().value).toBe('Big drill');
    expect(name().readOnly).toBe(false);

    await click('Guardar');
    screen.getByText(gone);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each([
    ['400 without errors', () => json({ status: 400 }, 400)],
    ['404 with another title', () => json({ title: 'Not Found' }, 404)],
    ['404 with HTML', () => new Response('<!doctype html>', { status: 404 })],
  ])('says that the changes were not saved for %s', async (_, answer) => {
    fetchMock.mockResolvedValue(answer());
    edit();
    await click('Guardar');
    screen.getByText(changesNotSaved);
    expect(announce).toHaveBeenLastCalledWith(changesNotSaved);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each([
    ['status 500', () => Promise.resolve(json({}, 500))],
    ['HTML', () => Promise.resolve(new Response('<!doctype html>'))],
    ['a wrong body', () => Promise.resolve(json({}, 200))],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('says that the result is unknown for %s, and can save again', async (_, answer) => {
    fetchMock.mockImplementationOnce(answer).mockResolvedValueOnce(json(drill, 200));
    edit();
    await click('Guardar');
    screen.getByText(unknownChanges);
    expect(announce.mock.calls).toEqual([['Guardando…'], [unknownChanges]]);

    await click('Guardar');
    expect(fetchMock.mock.calls[1][1]!.body).toBe(fetchMock.mock.calls[0][1]!.body);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('says that the result is unknown after 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    edit();
    await click('Guardar');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button('Guardando…');
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(unknownChanges);
  });
});

describe('how a product of ProductForm is sold', () => {
  const saved: Product = { ...product, price: 3000 };
  const hasEntries =
    'No se puede cambiar cómo se vende porque este producto tiene lotes. Los lotes con cantidad 0 también cuentan. Borrá los lotes o agregá otro producto.';
  const hint = 'Solo se puede cambiar si el producto no tiene lotes.';
  const erased = {
    weight: 'Borramos el precio de este campo porque era por unidad. Escribí el precio por kilo.',
    unit: 'Borramos el precio de este campo porque era por kilo. Escribí el precio por unidad.',
  };
  const priceHints = {
    unit: 'Lo que le cobrás al cliente por cada unidad. Si todavía no lo sabés, dejá el campo vacío.',
    weight:
      'Lo que le cobrás al cliente por cada kilo. Si todavía no lo sabés, dejá el campo vacío.',
  };
  const optionNames = { unit: 'Por unidad', weight: 'Por peso, en kilos' };

  const group = () => screen.getByRole('radiogroup', { name: '¿Cómo se vende?' });
  const option = (measure: Measure) =>
    screen.getByRole<HTMLInputElement>('radio', { name: optionNames[measure] });
  const choose = (measure: Measure) => act(async () => fireEvent.click(option(measure)));
  const anyPrice = () => screen.getByLabelText<HTMLInputElement>(/^Precio de venta/);
  const descriptionsOf = (element: HTMLElement) =>
    (element.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((id) => document.getElementById(id)!.textContent);
  const body = () => JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as ProductValues;

  const edit = (values: Partial<Product> = {}) =>
    render(
      <ProductForm
        product={{ ...saved, ...values }}
        announce={announce}
        onSaved={onSaved}
        onCancel={onCancel}
      />,
    );

  it('is above the price, with "Por unidad" chosen and no hint in a new product', () => {
    open();
    expect(screen.getAllByRole('radio')).toEqual([option('unit'), option('weight')]);
    expect(option('unit').checked).toBe(true);
    expect(group().getAttribute('aria-invalid')).toBe('false');
    expect(descriptionsOf(option('unit'))).toEqual([]);
    expect(description().compareDocumentPosition(group())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(group().compareDocumentPosition(price())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it.each<Measure>(['unit', 'weight'])('adds a product by %s', async (measure) => {
    fetchMock.mockResolvedValue(json({ ...product, measure }, 201));
    open();
    if (measure === 'weight') {
      await choose(measure);
    }
    await click('Guardar');
    expect(body().measure).toBe(measure);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('changes the label and the hint of the price, and keeps what was typed in a new product', async () => {
    open({ sku: 'AB-1', name: 'Cheese', description: '', price: '12500' });
    expect(descriptionsOf(price())).toEqual([priceHints.unit]);
    await choose('weight');
    expect(screen.queryByLabelText('Precio de venta (opcional)')).toBeNull();
    const perKilo = screen.getByLabelText<HTMLInputElement>('Precio de venta por kilo (opcional)');
    expect(perKilo.value).toBe('12500');
    expect(descriptionsOf(perKilo)).toEqual([priceHints.weight]);
    await choose('unit');
    expect(price().value).toBe('12500');
    expect(announce).not.toHaveBeenCalled();
  });

  it('shows the saved option with its hint in both options', () => {
    edit({ measure: 'weight' });
    expect(option('weight').checked).toBe(true);
    expect(descriptionsOf(option('unit'))).toEqual([hint]);
    expect(descriptionsOf(option('weight'))).toEqual([hint]);
    screen.getByLabelText('Precio de venta por kilo (opcional)');
  });

  it.each<[Measure, Measure]>([
    ['unit', 'weight'],
    ['weight', 'unit'],
  ])('erases the price when it changes from %s to %s, and says it', async (before, after) => {
    fetchMock.mockResolvedValue(json({ ...saved, measure: after, price: null }, 200));
    edit({ measure: before });
    await choose(after);
    expect(anyPrice().value).toBe('');
    expect(descriptionsOf(anyPrice())).toEqual([priceHints[after], erased[after]]);
    expect(anyPrice().nextElementSibling!.textContent).toBe(erased[after]);
    expect(announce.mock.calls).toEqual([[erased[after]]]);
    await click('Guardar');
    expect(body()).toMatchObject({ measure: after, price: null });
  });

  it('says nothing when the price was already empty', async () => {
    edit({ price: null });
    await choose('weight');
    expect(anyPrice().value).toBe('');
    expect(descriptionsOf(anyPrice())).toEqual([priceHints.weight]);
    expect(announce).not.toHaveBeenCalled();
  });

  it('also erases a price that was typed and not saved', async () => {
    edit({ price: null });
    type(price(), '20');
    await choose('weight');
    expect(anyPrice().value).toBe('');
    expect(announce.mock.calls).toEqual([[erased.weight]]);
  });

  it('brings the saved price back with the saved option, also after typing another', async () => {
    edit();
    await choose('weight');
    clearStatus.mockClear();
    type(anyPrice(), '12500');
    await choose('unit');
    expect(price().value).toBe('3000,00');
    expect(descriptionsOf(price())).toEqual([priceHints.unit]);
    expect(clearStatus).toHaveBeenCalledOnce();
    expect(announce).toHaveBeenCalledOnce();
  });

  it('saves the new price with the new option', async () => {
    fetchMock.mockResolvedValue(json({ ...saved, measure: 'weight', price: 12500 }, 200));
    edit();
    await choose('weight');
    type(anyPrice(), '12500');
    await click('Guardar');
    expect(body()).toMatchObject({ measure: 'weight', price: 12500 });
  });

  it('removes the error of an erased price', async () => {
    edit();
    type(price(), '1.250');
    await click('Guardar');
    expect(errorOf(price())).not.toBeNull();
    await choose('weight');
    expect(errorOf(anyPrice())).toBeNull();
  });

  it('shows that it has entries, and moves the focus to the chosen option', async () => {
    fetchMock.mockImplementation(async () => json({ errors: { measure: [hasEntries] } }, 409));
    edit();
    await choose('weight');
    announce.mockClear();
    button('Guardar').focus();
    await click('Guardar');

    expect(group().getAttribute('aria-invalid')).toBe('true');
    expect(descriptionsOf(option('unit'))).toEqual([hasEntries, hint]);
    expect(descriptionsOf(option('weight'))).toEqual([hasEntries, hint]);
    expect(document.activeElement).toBe(option('weight'));
    expect(option('weight').checked).toBe(true);
    expect(announce.mock.calls).toEqual([['Guardando…']]);

    // Now the option already has the focus, so the status says it.
    await click('Guardar');
    expect(announce).toHaveBeenLastCalledWith(hasEntries);

    await choose('unit');
    expect(group().getAttribute('aria-invalid')).toBe('false');
    expect(descriptionsOf(option('unit'))).toEqual([hint]);
    expect(price().value).toBe('3000,00');
  });

  it('loads the list again on "Cancelar" when it has entries, also after another attempt', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ errors: { measure: [hasEntries] } }, 409))
      .mockResolvedValueOnce(conflict());
    edit();
    await choose('weight');
    await click('Guardar');
    await choose('unit');
    await click('Guardar');
    expect(errorOf(sku())).toBe(duplicate);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('ignores a change while it saves', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    edit();
    await click('Guardar');
    await choose('weight');
    expect(option('unit').checked).toBe(true);
    expect(option('weight').getAttribute('aria-disabled')).toBe('true');
    expect(price().value).toBe('3000,00');
    expect(announce.mock.calls).toEqual([['Guardando…']]);
  });
});
