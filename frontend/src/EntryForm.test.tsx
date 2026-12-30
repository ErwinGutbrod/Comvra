import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry } from './api.ts';
import { EntryForm } from './EntryForm.tsx';

const fetchMock = vi.fn<typeof fetch>();
const onSaved = vi.fn();
const onMayBeAdded = vi.fn();
const onCancel = vi.fn();
const announce = vi.fn(() => () => {});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  announce.mockImplementation(() => () => {});
});

const product = { id: 1, sku: 'AB-1', name: 'Drill', description: null, totalQuantity: 0 };
const entry: Entry = {
  id: 46,
  quantity: 1,
  cost: 1234.5,
  price: 20,
  expiryDate: '2026-12-31',
  serialNumber: 'SN-1',
  location: 'Shelf A',
};
const labels = [
  'Cantidad (obligatoria)',
  'Costo por unidad (obligatorio)',
  'Precio por unidad (obligatorio)',
  'Vencimiento (opcional)',
  'Número de serie (opcional)',
  'Ubicación (opcional)',
];

const duplicate = 'Este producto ya tiene un lote con este número de serie.';
const withSerial = 'Si hay número de serie, la cantidad solo puede ser 0 o 1.';
const wrongAmount = (name: string) =>
  `Escribí el ${name} sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50.`;
const wrongDate =
  'Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026.';
const canAddTwice =
  'No sabemos si el lote se agregó. Si guardás de nuevo, puede quedar repetido. Primero fijate en los lotes del producto.';
const canAddAgain =
  'No sabemos si el lote se agregó. Podés guardar de nuevo: con el mismo número de serie, no se va a agregar dos veces.';
const unknownChange = 'No sabemos si los cambios se guardaron. Podés guardarlos de nuevo.';
const entryGone = 'Este lote ya no existe, así que no se pueden guardar los cambios.';
const productGone = 'Este producto ya no existe, así que no se puede guardar el lote.';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
const conflict = () => json({ errors: { serialNumber: [duplicate] } }, 409);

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

const fields = () => labels.map((label) => screen.getByLabelText<HTMLInputElement>(label));
const [quantity, cost, price, date, serialNumber, location] = labels.map(
  (label) => () => screen.getByLabelText<HTMLInputElement>(label),
);
const button = (text: string) => screen.getByRole('button', { name: text });
const click = (text: string) => act(async () => fireEvent.click(button(text)));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const bodyOf = (call: number) => JSON.parse(fetchMock.mock.calls[call][1]!.body as string);

const errorOf = (field: HTMLElement) => {
  // The date always has a description too.
  const ids = field.getAttribute('aria-describedby')?.split(' ') ?? [];
  const id = ids.find((item) => item.endsWith('-error')) ?? null;
  expect(field.getAttribute('aria-invalid')).toBe(String(id !== null));
  return id && document.getElementById(id)!.textContent;
};

const show = (toEdit?: Entry) =>
  render(
    <EntryForm
      product={product}
      entry={toEdit}
      announce={announce}
      onSaved={onSaved}
      onMayBeAdded={onMayBeAdded}
      onCancel={onCancel}
    />,
  );

function open(serial = '') {
  show();
  type(quantity(), '1');
  type(cost(), '12,50');
  type(price(), '20');
  type(serialNumber(), serial);
}

const unclearAnswers: [string, () => Promise<Response>][] = [
  ['status 500', async () => json({}, 500)],
  ['HTML', async () => new Response('<!doctype html>')],
  ['a wrong body', async () => json({}, 201)],
  ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
];

// Like fetch, fails when the request is cancelled.
const neverAnswer: typeof fetch = (_, init) =>
  new Promise((_, reject) => {
    init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
  });

describe('EntryForm', () => {
  it('opens empty, with the cursor in the quantity', () => {
    show();
    screen.getByRole('form', { name: 'Agregar lote a “Drill”' });
    expect(fields().map((field) => field.value)).toEqual(['', '', '', '', '', '']);
    expect(fields().map(errorOf)).toEqual([null, null, null, null, null, null]);
    expect(document.activeElement).toBe(quantity());
    expect(fields().map((field) => [field.type, field.inputMode ?? ''])).toEqual([
      ['text', 'numeric'],
      ['text', 'decimal'],
      ['text', 'decimal'],
      ['text', 'numeric'],
      ['text', ''],
      ['text', ''],
    ]);
    // Nothing cuts or replaces what is typed.
    expect(date().maxLength).toBe(-1);
    expect(date().placeholder).toBe('');
    expect(announce).not.toHaveBeenCalled();
  });

  it('sends the values with only the required ones', async () => {
    fetchMock.mockResolvedValue(json(entry, 201));
    show();
    type(quantity(), ' 0 ');
    type(cost(), '0');
    type(price(), '0');
    type(location(), ' ');
    await click('Guardar');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/products/1/entries');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: '{"quantity":0,"cost":0,"price":0,"expiryDate":null,"serialNumber":null,"location":null}',
    });
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(entry);
  });

  it('shows all the errors at once, without a request, and keeps what was typed', async () => {
    show();
    const typed = ['-1', '1.250', 'abc', '31/12/27', 'a'.repeat(101), 'a'.repeat(101)];
    fields().forEach((field, i) => type(field, typed[i]));
    button('Guardar').focus();
    await click('Guardar');

    expect(fields().map(errorOf)).toEqual([
      'La cantidad no puede ser menor que 0.',
      wrongAmount('costo'),
      wrongAmount('precio'),
      wrongDate,
      'El número de serie puede tener hasta 100 caracteres.',
      'La ubicación puede tener hasta 100 caracteres.',
    ]);
    expect(fields().map((field) => field.value)).toEqual(typed);
    expect(document.activeElement).toBe(quantity());
    expect(fetchMock).not.toHaveBeenCalled();

    type(quantity(), '1');
    expect(errorOf(quantity())).toBeNull();
    await click('Guardar');
    expect(document.activeElement).toBe(cost());
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('describes the date with an example, after its error', async () => {
    open();
    const descriptions = () =>
      date()
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => document.getElementById(id)!.textContent);
    const example = 'Día, mes y año. Por ejemplo: 31/12/2026';
    expect(descriptions()).toEqual([example]);
    expect(screen.getByText(example).nextElementSibling).toBe(date());

    type(date(), '31/12');
    await click('Guardar');
    expect(descriptions()).toEqual([wrongDate, example]);
    expect(document.activeElement).toBe(date());
  });

  it.each([
    ['31/12/2026', '2026-12-31'],
    ['5/1/2027', '2027-01-05'],
    ['05/01/2027', '2027-01-05'],
    ['05-01-2027', '2027-01-05'],
    ['05.01.2027', '2027-01-05'],
    ['05012027', '2027-01-05'],
    [' 05/01/2027 ', '2027-01-05'],
    ['', null],
    ['31/02/2027', undefined],
    ['12/31/2026', undefined],
    ['31/12/26', undefined],
    ['12/2026', undefined],
    ['31/12/1899', undefined],
    ['5/1-2027', undefined],
    ['2027-01-05', undefined],
  ])('accepts or rejects the date "%s"', async (text, expected) => {
    fetchMock.mockResolvedValue(json(entry, 201));
    open();
    type(date(), text);
    await click('Guardar');
    expect(date().value).toBe(text);
    if (expected === undefined) {
      expect(errorOf(date())).toBe(wrongDate);
      expect(fetchMock).not.toHaveBeenCalled();
    } else {
      expect(errorOf(date())).toBeNull();
      expect(bodyOf(0).expiryDate).toBe(expected);
    }
  });

  it.each([
    ['1250', 1250],
    ['1250,5', 1250.5],
    ['1250,50', 1250.5],
    ['1250.50', 1250.5],
    ['1.250', undefined],
    ['1,250', undefined],
    ['1.250,00', undefined],
    ['$ 1250', undefined],
    // As copied from the list.
    ['$\u00A01.250,00', undefined],
    ['12,555', undefined],
  ])('accepts or rejects the amount "%s"', async (text, expected) => {
    fetchMock.mockResolvedValue(json(entry, 201));
    open();
    type(cost(), text);
    type(price(), text);
    await click('Guardar');
    if (expected === undefined) {
      expect([errorOf(cost()), errorOf(price())]).toEqual([
        wrongAmount('costo'),
        wrongAmount('precio'),
      ]);
      expect(fetchMock).not.toHaveBeenCalled();
    } else {
      expect(bodyOf(0)).toMatchObject({ cost: expected, price: expected });
    }
  });

  it('removes the error about the serial number when either field changes', async () => {
    open('SN-1');
    type(quantity(), '2');
    await click('Guardar');
    expect(errorOf(quantity())).toBe(withSerial);
    type(serialNumber(), '');
    expect(errorOf(quantity())).toBeNull();

    type(serialNumber(), 'SN-1');
    await click('Guardar');
    expect(errorOf(quantity())).toBe(withSerial);
    type(quantity(), '1');
    expect(errorOf(quantity())).toBeNull();
  });

  it('keeps another error of the quantity when the serial number changes', async () => {
    open();
    type(quantity(), '-1');
    await click('Guardar');
    type(serialNumber(), 'SN-1');
    expect(errorOf(quantity())).toBe('La cantidad no puede ser menor que 0.');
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
    });
    expect(fields().every((field) => field.readOnly)).toBe(true);
    for (const name of ['Guardando…', 'Cancelar']) {
      expect(button(name).getAttribute('aria-disabled')).toBe('true');
      await click(name);
    }
    await act(async () => answer(json(entry, 201)));
    // The parent removes the form a moment later.
    await click('Guardando…');
    await click('Cancelar');
    expect(onCancel).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(announce.mock.calls).toEqual([['Guardando…']]);
  });

  it('shows the errors of the API in their fields', async () => {
    const names = ['quantity', 'cost', 'price', 'expiryDate', 'serialNumber', 'location'];
    const errors = Object.fromEntries(names.map((name) => [name, [`Wrong ${name}`]]));
    fetchMock.mockResolvedValue(json({ errors }, 400));
    open();
    button('Guardar').focus();
    await click('Guardar');
    expect(fields().map(errorOf)).toEqual(names.map((name) => `Wrong ${name}`));
    expect(document.activeElement).toBe(quantity());
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('shows a repeated serial number in its field, and then the lists are old', async () => {
    fetchMock.mockResolvedValue(conflict());
    open('SN-1');
    button('Guardar').focus();
    await click('Guardar');
    expect(errorOf(serialNumber())).toBe(duplicate);
    expect(document.activeElement).toBe(serialNumber());
    expect(serialNumber().value).toBe('SN-1');
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each(unclearAnswers)(
    'warns that saving again can add it twice for %s, away from "Guardar"',
    async (_, answer) => {
      fetchMock.mockImplementation(answer);
      open();
      button('Guardar').focus();
      await click('Guardar');

      const warning = screen.getByText(canAddTwice);
      expect(document.activeElement).toBe(warning);
      expect(onMayBeAdded).toHaveBeenCalledOnce();
      expect(announce.mock.calls).toEqual([['Guardando…'], [canAddTwice]]);
      expect(cost().value).toBe('12,50');

      await click('Guardar');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(document.activeElement).toBe(screen.getByText(canAddTwice));
      await click('Cancelar');
      expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
    },
  );

  it('keeps the warning after a save that sends nothing', async () => {
    fetchMock.mockImplementation(async () => json({}, 500));
    open();
    await click('Guardar');
    type(cost(), '1.250');
    await click('Guardar');
    expect(errorOf(cost())).toBe(wrongAmount('costo'));
    expect(fetchMock).toHaveBeenCalledOnce();
    screen.getByText(canAddTwice);
  });

  it('warns after 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(neverAnswer);
    open();
    await click('Guardar');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button('Guardando…');
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(document.activeElement).toBe(screen.getByText(canAddTwice));
  });

  it('explains a repeated serial number after an unknown result, only for the same one', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockImplementation(async () => conflict());
    open('SN-1');
    button('Guardar').focus();
    await click('Guardar');
    screen.getByText(canAddAgain);
    expect(document.activeElement).toBe(button('Guardar'));
    expect(onMayBeAdded).not.toHaveBeenCalled();

    type(serialNumber(), 'SN-2');
    await click('Guardar');
    expect(errorOf(serialNumber())).toBe(duplicate);

    type(serialNumber(), ' sn-1 ');
    await click('Guardar');
    expect(errorOf(serialNumber())).toBe(
      `${duplicate} Puede que se haya guardado en tu intento anterior.`,
    );
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each([
    ['the product', 'Product not found', productGone],
    ['the entry', 'Entry not found', entryGone],
  ])('keeps what was typed when %s no longer exists', async (_, title, text) => {
    fetchMock.mockResolvedValue(json({ title }, 404));
    open();
    button('Guardar').focus();
    await click('Guardar');
    screen.getByText(text);
    expect(announce).toHaveBeenLastCalledWith(text);
    expect(document.activeElement).toBe(button('Guardar'));
    expect(cost().value).toBe('12,50');
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each([
    ['400 without errors', () => json({}, 400)],
    ['409 without a known field', () => json({ errors: { id: ['One'] } }, 409)],
    ['404 with another title', () => json({ title: 'Not Found' }, 404)],
    ['404 with HTML', () => new Response('<!doctype html>', { status: 404 })],
  ])('says that nothing was saved for %s', async (_, answer) => {
    fetchMock.mockResolvedValueOnce(answer()).mockResolvedValueOnce(json(entry, 201));
    open();
    await click('Guardar');
    screen.getByText('El lote no se guardó. Revisá los datos y probá de nuevo.');
    await click('Guardar');
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it.each(defaultAnswers)('never shows the text of the answer for %s', async (status, answer) => {
    fetchMock.mockResolvedValue(answer());
    open();
    await click('Guardar');
    const notSaved = 'El lote no se guardó. Revisá los datos y probá de nuevo.';
    screen.getByText(status === '500' ? canAddTwice : notSaved);
    expect(document.body.textContent).not.toMatch(defaultTexts);
  });

  it('loads the lists again on "Cancelar" after a rejection without a known field', async () => {
    fetchMock.mockResolvedValue(json({}, 400));
    open();
    await click('Guardar');
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('EntryForm with an entry', () => {
  it.each<[Partial<Entry>, string[]]>([
    [{}, ['1', '1234,50', '20,00', '31/12/2026', 'SN-1', 'Shelf A']],
    [
      { quantity: 1250, cost: 12.5, price: 1250, expiryDate: '2027-01-05', serialNumber: null },
      ['1250', '12,50', '1250,00', '05/01/2027', '', 'Shelf A'],
    ],
    [
      { quantity: 0, cost: 0, price: 9999999999.99, expiryDate: null, location: null },
      ['0', '0,00', '9999999999,99', '', 'SN-1', ''],
    ],
  ])('shows %j to edit, and saves the same values without changes', async (changes, texts) => {
    const saved = { ...entry, ...changes };
    fetchMock.mockResolvedValue(json(saved, 200));
    show(saved);
    screen.getByRole('form', { name: 'Editar lote de “Drill”' });
    expect(fields().map((field) => field.value)).toEqual(texts);
    await click('Guardar');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/products/1/entries/46');
    expect(fetchMock.mock.calls[0][1]!.method).toBe('PUT');
    const { id: _, ...values } = saved;
    expect(bodyOf(0)).toEqual(values);
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('sends null for the optional fields that were emptied', async () => {
    fetchMock.mockResolvedValue(json(entry, 200));
    show(entry);
    for (const field of [date(), serialNumber(), location()]) {
      type(field, '');
    }
    await click('Guardar');
    expect(bodyOf(0)).toMatchObject({ expiryDate: null, serialNumber: null, location: null });
  });

  it('shows a text that is too long complete, and does not save it', async () => {
    const long = 'a'.repeat(150);
    show({ ...entry, location: long });
    expect(location().value).toBe(long);
    await click('Guardar');
    expect(errorOf(location())).toBe('La ubicación puede tener hasta 100 caracteres.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(unclearAnswers)('can save again after %s', async (_, answer) => {
    fetchMock.mockImplementationOnce(answer).mockResolvedValueOnce(json(entry, 200));
    show({ ...entry, serialNumber: null });
    button('Guardar').focus();
    await click('Guardar');
    screen.getByText(unknownChange);
    expect(document.activeElement).toBe(button('Guardar'));
    expect(onMayBeAdded).not.toHaveBeenCalled();

    await click('Guardar');
    expect(bodyOf(1)).toEqual(bodyOf(0));
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('shows a repeated serial number without an earlier attempt', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(conflict());
    show(entry);
    await click('Guardar');
    await click('Guardar');
    expect(errorOf(serialNumber())).toBe(duplicate);
  });

  it('says that the changes were not saved for another rejection', async () => {
    fetchMock.mockResolvedValue(json({}, 415));
    show(entry);
    await click('Guardar');
    screen.getByText('Los cambios no se guardaron. Revisá los datos y probá de nuevo.');
  });
});
