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
  'Quantity (required)',
  'Cost per unit (required)',
  'Price per unit (required)',
  'Expiry date (optional)',
  'Serial number (optional)',
  'Location (optional)',
];

const duplicate = 'This product already has an entry with this serial number.';
const withSerial = 'The quantity can only be 0 or 1 with a serial number.';
const wrongAmount = (name: string) =>
  `Write the ${name} with only digits, and a comma or a point before at most 2 decimals.`;
const wrongDate = 'Enter a complete date from the year 1900 on, or leave it empty.';
const canAddTwice =
  'The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first.';
const canAddAgain =
  "The entry may or may not have been added. You can save again: with the same serial number, it won't be added twice.";
const unknownChange = 'The changes may or may not have been saved. You can save them again.';
const entryGone = "This entry no longer exists, so the values can't be saved.";
const productGone = "This product no longer exists, so the values can't be saved.";

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
const conflict = () => json({ errors: { serialNumber: [duplicate] } }, 409);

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
    screen.getByRole('form', { name: 'Add entry to “Drill”' });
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
    await click('Save');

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
    button('Save').focus();
    await click('Save');

    expect(fields().map(errorOf)).toEqual([
      "The quantity can't be negative.",
      wrongAmount('cost'),
      wrongAmount('price'),
      wrongDate,
      'The serial number can have at most 100 characters.',
      'The location can have at most 100 characters.',
    ]);
    expect(fields().map((field) => field.value)).toEqual(typed);
    expect(document.activeElement).toBe(quantity());
    expect(fetchMock).not.toHaveBeenCalled();

    type(quantity(), '1');
    expect(errorOf(quantity())).toBeNull();
    await click('Save');
    expect(document.activeElement).toBe(cost());
    await click('Cancel');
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
    await click('Save');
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
    await click('Save');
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
    ['12,555', undefined],
  ])('accepts or rejects the amount "%s"', async (text, expected) => {
    fetchMock.mockResolvedValue(json(entry, 201));
    open();
    type(cost(), text);
    type(price(), text);
    await click('Save');
    if (expected === undefined) {
      expect([errorOf(cost()), errorOf(price())]).toEqual([
        wrongAmount('cost'),
        wrongAmount('price'),
      ]);
      expect(fetchMock).not.toHaveBeenCalled();
    } else {
      expect(bodyOf(0)).toMatchObject({ cost: expected, price: expected });
    }
  });

  it('removes the error about the serial number when either field changes', async () => {
    open('SN-1');
    type(quantity(), '2');
    await click('Save');
    expect(errorOf(quantity())).toBe(withSerial);
    type(serialNumber(), '');
    expect(errorOf(quantity())).toBeNull();

    type(serialNumber(), 'SN-1');
    await click('Save');
    expect(errorOf(quantity())).toBe(withSerial);
    type(quantity(), '1');
    expect(errorOf(quantity())).toBeNull();
  });

  it('keeps another error of the quantity when the serial number changes', async () => {
    open();
    type(quantity(), '-1');
    await click('Save');
    type(serialNumber(), 'SN-1');
    expect(errorOf(quantity())).toBe("The quantity can't be negative.");
  });

  it('sends one request for a double click or Enter twice', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    open();
    // Inside one `act`, React doesn't update between the events.
    await act(async () => {
      fireEvent.click(button('Save'));
      fireEvent.click(button('Save'));
      fireEvent.submit(screen.getByRole('form'));
    });
    expect(fields().every((field) => field.readOnly)).toBe(true);
    for (const name of ['Saving…', 'Cancel']) {
      expect(button(name).getAttribute('aria-disabled')).toBe('true');
      await click(name);
    }
    await act(async () => answer(json(entry, 201)));
    // The parent removes the form a moment later.
    await click('Saving…');
    await click('Cancel');
    expect(onCancel).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(announce.mock.calls).toEqual([['Saving…']]);
  });

  it('shows the errors of the API in their fields', async () => {
    const names = ['quantity', 'cost', 'price', 'expiryDate', 'serialNumber', 'location'];
    const errors = Object.fromEntries(names.map((name) => [name, [`Wrong ${name}`]]));
    fetchMock.mockResolvedValue(json({ errors }, 400));
    open();
    button('Save').focus();
    await click('Save');
    expect(fields().map(errorOf)).toEqual(names.map((name) => `Wrong ${name}`));
    expect(document.activeElement).toBe(quantity());
    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('shows a repeated serial number in its field, and then the lists are old', async () => {
    fetchMock.mockResolvedValue(conflict());
    open('SN-1');
    button('Save').focus();
    await click('Save');
    expect(errorOf(serialNumber())).toBe(duplicate);
    expect(document.activeElement).toBe(serialNumber());
    expect(serialNumber().value).toBe('SN-1');
    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each(unclearAnswers)(
    'warns that saving again can add it twice for %s, away from "Save"',
    async (_, answer) => {
      fetchMock.mockImplementation(answer);
      open();
      button('Save').focus();
      await click('Save');

      const warning = screen.getByText(canAddTwice);
      expect(document.activeElement).toBe(warning);
      expect(onMayBeAdded).toHaveBeenCalledOnce();
      expect(announce.mock.calls).toEqual([['Saving…'], [canAddTwice]]);
      expect(cost().value).toBe('12,50');

      await click('Save');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(document.activeElement).toBe(screen.getByText(canAddTwice));
      await click('Cancel');
      expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
    },
  );

  it('keeps the warning after a save that sends nothing', async () => {
    fetchMock.mockImplementation(async () => json({}, 500));
    open();
    await click('Save');
    type(cost(), '1.250');
    await click('Save');
    expect(errorOf(cost())).not.toBe('');
    expect(fetchMock).toHaveBeenCalledOnce();
    screen.getByText(canAddTwice);
  });

  it('warns after 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(neverAnswer);
    open();
    await click('Save');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button('Saving…');
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(document.activeElement).toBe(screen.getByText(canAddTwice));
  });

  it('explains a repeated serial number after an unknown result, only for the same one', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockImplementation(async () => conflict());
    open('SN-1');
    button('Save').focus();
    await click('Save');
    screen.getByText(canAddAgain);
    expect(document.activeElement).toBe(button('Save'));
    expect(onMayBeAdded).not.toHaveBeenCalled();

    type(serialNumber(), 'SN-2');
    await click('Save');
    expect(errorOf(serialNumber())).toBe(duplicate);

    type(serialNumber(), ' sn-1 ');
    await click('Save');
    expect(errorOf(serialNumber())).toBe(`${duplicate} Your earlier attempt may have saved it.`);
    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each([
    ['the product', 'Product not found', productGone],
    ['the entry', 'Entry not found', entryGone],
  ])('keeps what was typed when %s no longer exists', async (_, title, text) => {
    fetchMock.mockResolvedValue(json({ title }, 404));
    open();
    button('Save').focus();
    await click('Save');
    screen.getByText(text);
    expect(announce).toHaveBeenLastCalledWith(text);
    expect(document.activeElement).toBe(button('Save'));
    expect(cost().value).toBe('12,50');
    await click('Cancel');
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
    await click('Save');
    screen.getByText('The entry was not saved. Check the values and try again.');
    await click('Save');
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('loads the lists again on "Cancel" after a rejection without a known field', async () => {
    fetchMock.mockResolvedValue(json({}, 400));
    open();
    await click('Save');
    await click('Cancel');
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
    screen.getByRole('form', { name: 'Edit entry of “Drill”' });
    expect(fields().map((field) => field.value)).toEqual(texts);
    await click('Save');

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
    await click('Save');
    expect(bodyOf(0)).toMatchObject({ expiryDate: null, serialNumber: null, location: null });
  });

  it('shows a text that is too long complete, and does not save it', async () => {
    const long = 'a'.repeat(150);
    show({ ...entry, location: long });
    expect(location().value).toBe(long);
    await click('Save');
    expect(errorOf(location())).toBe('The location can have at most 100 characters.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(unclearAnswers)('can save again after %s', async (_, answer) => {
    fetchMock.mockImplementationOnce(answer).mockResolvedValueOnce(json(entry, 200));
    show({ ...entry, serialNumber: null });
    button('Save').focus();
    await click('Save');
    screen.getByText(unknownChange);
    expect(document.activeElement).toBe(button('Save'));
    expect(onMayBeAdded).not.toHaveBeenCalled();

    await click('Save');
    expect(bodyOf(1)).toEqual(bodyOf(0));
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('shows a repeated serial number without an earlier attempt', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(conflict());
    show(entry);
    await click('Save');
    await click('Save');
    expect(errorOf(serialNumber())).toBe(duplicate);
  });

  it('says that the changes were not saved for another rejection', async () => {
    fetchMock.mockResolvedValue(json({}, 415));
    show(entry);
    await click('Save');
    screen.getByText('The changes were not saved. Check the values and try again.');
  });
});
