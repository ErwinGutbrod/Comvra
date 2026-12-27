import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const product = { id: 46, sku: 'AB-1', name: 'Drill', description: null, totalQuantity: 0 };
const duplicate = 'A product with this SKU already exists.';
const mayHaveSavedIt = `${duplicate} Your earlier attempt may have saved it.`;
const unknown =
  "The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice.";
const notSaved = 'The product was not saved. Check the values and try again.';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
const conflict = () => json({ errors: { sku: [duplicate] } }, 409);

const sku = () => screen.getByLabelText<HTMLInputElement>('SKU (required)');
const name = () => screen.getByLabelText<HTMLInputElement>('Name (required)');
const description = () => screen.getByLabelText<HTMLTextAreaElement>('Description (optional)');
const fields = () => [sku(), name(), description()];
const button = (text: string) => screen.getByRole('button', { name: text });
const click = (text: string) => act(async () => fireEvent.click(button(text)));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

const errorOf = (field: HTMLElement) => {
  const id = field.getAttribute('aria-describedby');
  expect(field.getAttribute('aria-invalid')).toBe(String(id !== null));
  return id && document.getElementById(id)!.textContent;
};

function open(values = { sku: 'AB-1', name: 'Drill', description: '' }) {
  render(<ProductForm announce={announce} onSaved={onSaved} onCancel={onCancel} />);
  type(sku(), values.sku);
  type(name(), values.name);
  type(description(), values.description);
}

describe('ProductForm', () => {
  it('opens empty, with the cursor in SKU', () => {
    render(<ProductForm announce={announce} onSaved={onSaved} onCancel={onCancel} />);
    expect(fields().map((field) => field.value)).toEqual(['', '', '']);
    expect(fields().map(errorOf)).toEqual([null, null, null]);
    expect(document.activeElement).toBe(sku());
    // Enter saves in an input and adds a line in a textarea.
    expect(fields().map((field) => field.tagName)).toEqual(['INPUT', 'INPUT', 'TEXTAREA']);
    expect(announce).not.toHaveBeenCalled();
  });

  it('sends the trimmed values', async () => {
    fetchMock.mockResolvedValue(json(product, 201));
    open({ sku: ' AB-1 ', name: 'Drill\u00a0', description: ' ' });
    await click('Save');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1]!.body).toBe(
      '{"sku":"AB-1","name":"Drill","description":null}',
    );
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(product);
  });

  it('shows all the errors at once, without a request', async () => {
    open({ sku: ' ', name: '', description: 'a'.repeat(1001) });
    button('Save').focus();
    await click('Save');

    expect(fields().map(errorOf)).toEqual([
      'Enter a SKU.',
      'Enter a name.',
      'The description can have at most 1,000 characters.',
    ]);
    expect(description().value).toHaveLength(1001);
    expect(document.activeElement).toBe(sku());
    expect(fetchMock).not.toHaveBeenCalled();

    type(sku(), 'AB-1');
    expect(fields().map((field) => errorOf(field) !== null)).toEqual([false, true, true]);
    await click('Save');
    expect(document.activeElement).toBe(name());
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
      fireEvent.submit(screen.getByRole('form'));
    });

    expect(announce).toHaveBeenCalledExactlyOnceWith('Saving…');
    expect(fields().map((field) => field.readOnly)).toEqual([true, true, true]);
    expect(button('Saving…').getAttribute('aria-disabled')).toBe('true');
    expect(button('Cancel').getAttribute('aria-disabled')).toBe('true');
    await click('Saving…');
    await click('Cancel');
    expect(onCancel).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();

    await act(async () => answer(json(product, 201)));
    expect(onSaved).toHaveBeenCalledOnce();
    // The parent removes the form a moment later. Until then, it can't save again.
    await click('Saving…');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('shows a duplicate in the SKU field, keeps the values and can save again', async () => {
    fetchMock.mockResolvedValueOnce(conflict()).mockResolvedValueOnce(json(product, 201));
    open({ sku: ' ab-1', name: 'Drill', description: 'Big' });
    button('Save').focus();
    await click('Save');

    expect(fields().map(errorOf)).toEqual([duplicate, null, null]);
    expect(fields().map((field) => field.value)).toEqual([' ab-1', 'Drill', 'Big']);
    expect(fields().map((field) => field.readOnly)).toEqual([false, false, false]);
    expect(document.activeElement).toBe(sku());

    type(sku(), 'AB-2');
    expect(errorOf(sku())).toBeNull();
    await click('Save');
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('shows the errors of the API next to their fields', async () => {
    fetchMock.mockResolvedValue(json({ errors: { description: ['One'], name: ['Two'] } }, 400));
    open();
    await click('Save');
    expect(fields().map(errorOf)).toEqual([null, 'Two', 'One']);
    expect(document.activeElement).toBe(name());
  });

  it('shows the errors before the focus moves', async () => {
    open({ sku: '', name: 'Drill', description: '' });
    button('Save').focus();
    const onFocus = vi.fn(() => errorOf(sku()));
    sku().addEventListener('focus', onFocus);
    await click('Save');
    expect(onFocus).toHaveReturnedWith('Enter a SKU.');
  });

  it('does not explain another SKU error as an earlier attempt', async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 500))
      .mockResolvedValueOnce(json({ errors: { sku: ['One'] } }, 400));
    open();
    await click('Save');
    await click('Save');
    expect(errorOf(sku())).toBe('One');
  });

  it('announces the error only when its field already has the focus', async () => {
    fetchMock.mockImplementation(async () => conflict());
    open();
    button('Save').focus();
    await click('Save');
    expect(document.activeElement).toBe(sku());
    expect(announce.mock.calls).toEqual([['Saving…']]);

    await click('Save');
    await click('Save');
    expect(announce.mock.calls.slice(1)).toEqual([
      ['Saving…'],
      [duplicate],
      ['Saving…'],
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
    button('Save').focus();
    await click('Save');

    screen.getByText(notSaved);
    expect(announce).toHaveBeenLastCalledWith(notSaved);
    expect(document.activeElement).toBe(button('Save'));
    await click('Cancel');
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
    await click('Save');

    screen.getByText(unknown);
    expect(announce.mock.calls).toEqual([['Saving…'], [unknown]]);
    expect(fields().map((field) => field.value)).toEqual(['AB-1', 'Drill', '']);
    // Changing a field doesn't remove it.
    type(name(), 'Big drill');
    screen.getByText(unknown);

    await click('Save');
    expect(screen.queryByText(unknown)).toBeNull();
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
    open();
    await click('Save');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button('Saving…');
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(unknown);
    button('Save');
  });

  it('explains a duplicate after an unknown result, only for the same SKU', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockImplementation(async () => conflict());
    open();
    await click('Save');

    type(sku(), 'AB-2');
    await click('Save');
    expect(errorOf(sku())).toBe(duplicate);

    type(sku(), ' ab-1 ');
    await click('Save');
    expect(errorOf(sku())).toBe(mayHaveSavedIt);
    expect(screen.queryByText(unknown)).toBeNull();

    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('ProductForm with a product', () => {
  const drill = { ...product, description: 'Big', totalQuantity: 12 };
  const unknownChanges = 'The changes may or may not have been saved. You can save them again.';
  const changesNotSaved = 'The changes were not saved. Check the values and try again.';
  const gone = "This product no longer exists, so the changes can't be saved.";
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
    screen.getByRole('form', { name: `Edit “${longName}”` });
    expect(fields().map((field) => field.value)).toEqual(['AB-1', longName, 'Big']);
    expect(document.activeElement).toBe(sku());
  });

  it('shows an empty field for a missing description', () => {
    edit({ description: null });
    expect(description().value).toBe('');
  });

  it('sends one PUT with the trimmed values', async () => {
    const saved = { ...drill, name: 'Big drill', description: null };
    fetchMock.mockResolvedValue(json(saved, 200));
    edit();
    type(name(), ' Big drill ');
    type(description(), ' ');
    await act(async () => {
      fireEvent.click(button('Save'));
      fireEvent.click(button('Save'));
      fireEvent.submit(screen.getByRole('form'));
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/products/46');
    expect(init).toMatchObject({
      method: 'PUT',
      body: '{"sku":"AB-1","name":"Big drill","description":null}',
    });
    expect(announce.mock.calls).toEqual([['Saving…']]);
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('saves without changes, and keeps the line breaks of the description', async () => {
    fetchMock.mockResolvedValue(json(drill, 200));
    edit({ description: 'One\r\nTwo' });
    await click('Save');
    expect(fetchMock.mock.calls[0][1]!.body).toBe(
      '{"sku":"AB-1","name":"Drill","description":"One\\r\\nTwo"}',
    );
  });

  it('shows all the errors at once, also in fields that were not changed', async () => {
    edit({ name: 'a'.repeat(201), description: 'a'.repeat(1001) });
    type(sku(), '');
    await click('Save');
    expect(fields().map(errorOf)).toEqual([
      'Enter a SKU.',
      'The name can have at most 200 characters.',
      'The description can have at most 1,000 characters.',
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not save a hidden line break until the field is changed', async () => {
    fetchMock.mockResolvedValue(json(drill, 200));
    edit({ sku: 'AB\n-1' });
    await click('Save');
    expect(errorOf(sku())).toBe("The SKU has line breaks or other characters that can't be used.");
    expect(fetchMock).not.toHaveBeenCalled();

    // The browser doesn't show the line break, so a change sends the text without it.
    type(sku(), `${sku().value}2`);
    await click('Save');
    expect(fetchMock.mock.calls[0][1]!.body).toContain('"sku":"AB-12"');
  });

  it('shows a duplicate without an earlier attempt, also after an unknown result', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(conflict());
    edit();
    button('Save').focus();
    await click('Save');
    await click('Save');
    expect(errorOf(sku())).toBe(duplicate);
    expect(document.activeElement).toBe(sku());

    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('keeps what was typed when the product no longer exists', async () => {
    fetchMock.mockImplementation(async () => notFound());
    edit();
    type(name(), 'Big drill');
    await click('Save');

    screen.getByText(gone);
    expect(announce.mock.calls).toEqual([['Saving…'], [gone]]);
    expect(name().value).toBe('Big drill');
    expect(name().readOnly).toBe(false);

    await click('Save');
    screen.getByText(gone);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each([
    ['400 without errors', () => json({ status: 400 }, 400)],
    ['404 with another title', () => json({ title: 'Not Found' }, 404)],
    ['404 with HTML', () => new Response('<!doctype html>', { status: 404 })],
  ])('says that the changes were not saved for %s', async (_, answer) => {
    fetchMock.mockResolvedValue(answer());
    edit();
    await click('Save');
    screen.getByText(changesNotSaved);
    expect(announce).toHaveBeenLastCalledWith(changesNotSaved);
    await click('Cancel');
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
    await click('Save');
    screen.getByText(unknownChanges);
    expect(announce.mock.calls).toEqual([['Saving…'], [unknownChanges]]);

    await click('Save');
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
    await click('Save');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button('Saving…');
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(unknownChanges);
  });
});
