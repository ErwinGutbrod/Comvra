import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from './api.ts';
import { EditProduct } from './EditProduct.tsx';

const fetchMock = vi.fn<typeof fetch>();
const onSaved = vi.fn();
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

// The list has old values.
const inList: Product = {
  id: 46,
  sku: 'OLD',
  name: 'Drill',
  description: 'Old',
  measure: 'unit',
  price: 10,
  totalQuantity: 1,
};
const saved = {
  id: 46,
  sku: 'AB-1',
  name: 'Big drill',
  description: null,
  measure: 'unit',
  price: 1250,
  totalQuantity: 12,
};
const loading = 'Cargando el producto…';
const failed = 'No se pudo cargar el producto.';
const gone = 'Este producto ya no existe.';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const title = () => screen.getByRole('heading', { level: 2 });
const buttons = () => screen.getAllByRole('button').map((button) => button.textContent);
const click = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })));

// Like fetch, fails when the request is cancelled.
const neverAnswer: typeof fetch = (_, init) =>
  new Promise((_, reject) => {
    init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
  });

const form = (
  <EditProduct product={inList} announce={announce} onSaved={onSaved} onCancel={onCancel} />
);
const open = () => act(async () => render(form));

describe('EditProduct', () => {
  it('waits without fields, then shows the values that are saved now', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await open();
    expect(title().textContent).toBe('Editar “Drill”');
    expect(document.activeElement).toBe(title());
    screen.getByText(loading);
    expect(screen.queryAllByRole('textbox')).toEqual([]);
    expect(buttons()).toEqual(['Cancelar']);

    await act(async () => answer(json(saved)));
    expect(title().textContent).toBe('Editar “Big drill”');
    screen.getByRole('form', { name: 'Editar “Big drill”' });
    const fields = screen.getAllByRole<HTMLInputElement>('textbox');
    expect(fields.map((field) => field.value)).toEqual(['AB-1', 'Big drill', '', '1250,00']);
    expect(document.activeElement).toBe(fields[0]);
    expect(announce.mock.calls).toEqual([[loading]]);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/products/46', expect.anything());

    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each([
    [null, ''],
    [0, '0,00'],
    [1250, '1250,00'],
    [9999999999.99, '9999999999,99'],
  ])(
    'shows the price %s to edit, and keeps it after saving without changes',
    async (price, text) => {
      fetchMock.mockImplementation(async () => json({ ...saved, price }));
      await open();
      expect(screen.getByLabelText<HTMLInputElement>('Precio de venta (opcional)').value).toBe(
        text,
      );
      await click('Guardar');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(JSON.parse(fetchMock.mock.calls[1][1]!.body as string)).toEqual({
        sku: 'AB-1',
        name: 'Big drill',
        description: null,
        measure: 'unit',
        price,
      });
      expect(onSaved).toHaveBeenCalledExactlyOnceWith({ ...saved, price });
    },
  );

  it('starts from the measure that is saved now, not from the one of the list', async () => {
    fetchMock.mockImplementation(async () => json({ ...saved, measure: 'weight', price: 12_500 }));
    await open();
    const option = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
    expect(option('Por peso, en kilos').checked).toBe(true);
    const price = () => screen.getByLabelText<HTMLInputElement>(/^Precio de venta/);
    expect(price().value).toBe('12500,00');

    // By unit is what the list has, but here it is a change.
    await act(async () => fireEvent.click(option('Por unidad')));
    expect(price().value).toBe('');
    await act(async () => fireEvent.click(option('Por peso, en kilos')));
    expect(price().value).toBe('12500,00');
  });

  it('cancels the request when it is closed while waiting', async () => {
    fetchMock.mockImplementation(neverAnswer);
    const { unmount } = render(form);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);

    const { signal } = fetchMock.mock.calls[0][1]!;
    expect(signal!.aborted).toBe(false);
    // The parent removes the form.
    unmount();
    expect(signal!.aborted).toBe(true);
  });

  it.each([
    ['status 500', () => Promise.resolve(json({}, 500))],
    ['404 with another title', () => Promise.resolve(json({ title: 'Not Found' }, 404))],
    ['HTML', () => Promise.resolve(new Response('<!doctype html>'))],
    ['a wrong body', () => Promise.resolve(json({}))],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('shows an error for %s, and tries again', async (_, failure) => {
    fetchMock.mockImplementationOnce(failure).mockResolvedValueOnce(json(saved));
    await open();
    screen.getByText(failed);
    expect(screen.queryAllByRole('textbox')).toEqual([]);
    expect(buttons()).toEqual(['Probar de nuevo', 'Cancelar']);

    await click('Probar de nuevo');
    screen.getByRole('form', { name: 'Editar “Big drill”' });
    expect(announce.mock.calls).toEqual([[loading], [failed], [loading]]);
  });

  it('keeps the keyboard position while it tries again', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockImplementationOnce(neverAnswer);
    await open();
    screen.getByRole('button', { name: 'Probar de nuevo' }).focus();
    await click('Probar de nuevo');
    screen.getByText(loading);
    expect(document.activeElement).toBe(title());
  });

  it('shows an error after 5 seconds', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(neverAnswer);
    await open();
    await act(() => vi.advanceTimersByTimeAsync(4999));
    screen.getByText(loading);
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(failed);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('says that the product no longer exists', async () => {
    fetchMock.mockResolvedValue(json({ title: 'Product not found' }, 404));
    await open();
    screen.getByText(gone);
    expect(announce).toHaveBeenLastCalledWith(gone);
    expect(screen.queryAllByRole('textbox')).toEqual([]);
    expect(buttons()).toEqual(['Cancelar']);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('ignores the request that StrictMode cancels', async () => {
    let answer!: (response: Response) => void;
    fetchMock
      .mockImplementationOnce(neverAnswer)
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await act(async () => render(<StrictMode>{form}</StrictMode>));
    screen.getByText(loading);
    await act(async () => answer(json(saved)));
    screen.getByRole('form', { name: 'Editar “Big drill”' });
    expect(announce).not.toHaveBeenCalledWith(failed);
  });
});
