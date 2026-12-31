import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from './api.ts';
import { EditEntry } from './EditEntry.tsx';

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

const product: Product = {
  id: 1,
  sku: 'AB-1',
  name: 'Drill',
  description: null,
  measure: 'unit',
  price: null,
  totalQuantity: 0,
};
const saved = {
  id: 46,
  measure: 'unit',
  quantity: 7,
  cost: 1,
  expiryDate: null,
  serialNumber: null,
  location: 'Shelf B',
};
const loading = 'Cargando el lote…';
const failed = 'No se pudo cargar el lote.';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const title = () => screen.getByRole('heading', { level: 2 });
const quantity = () => screen.getByLabelText<HTMLInputElement>(/^Cantidad/);
const buttons = () => screen.getAllByRole('button').map((button) => button.textContent);
const click = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })));

const open = () =>
  act(async () =>
    render(
      <EditEntry
        product={product}
        entryId={46}
        announce={announce}
        onSaved={onSaved}
        onCancel={onCancel}
      />,
    ),
  );

describe('EditEntry', () => {
  it('waits without fields, then shows the values that are saved now', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await open();
    expect(title().textContent).toBe('Editar lote de “Drill”');
    expect(document.activeElement).toBe(title());
    screen.getByText(loading);
    expect(screen.queryAllByRole('textbox')).toEqual([]);
    expect(buttons()).toEqual(['Cancelar']);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/products/1/entries/46',
      expect.objectContaining({ method: 'GET' }),
    );

    await act(async () => answer(json(saved)));
    screen.getByRole('form', { name: 'Editar lote de “Drill”' });
    expect(quantity().value).toBe('7');
    expect(document.activeElement).toBe(quantity());
    expect(announce.mock.calls).toEqual([[loading]]);

    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each([
    ['status 500', () => Promise.resolve(json({}, 500))],
    ['404 with another title', () => Promise.resolve(json({ title: 'Not Found' }, 404))],
    ['404 with HTML', () => Promise.resolve(new Response('<!doctype html>', { status: 404 }))],
    ['a wrong body', () => Promise.resolve(json({}))],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('shows an error for %s, and tries again', async (_, failure) => {
    fetchMock.mockImplementationOnce(failure).mockResolvedValueOnce(json(saved));
    await open();
    screen.getByText(failed);
    expect(buttons()).toEqual(['Probar de nuevo', 'Cancelar']);

    await click('Probar de nuevo');
    expect(quantity().value).toBe('7');
    expect(announce.mock.calls).toEqual([[loading], [failed], [loading]]);
  });

  it('shows an error after 5 seconds', async () => {
    vi.useFakeTimers();
    // Like fetch, fails when the request is cancelled.
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    await open();
    await act(() => vi.advanceTimersByTimeAsync(4999));
    screen.getByText(loading);
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(failed);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each([
    ['Entry not found', 'Este lote ya no existe.'],
    ['Product not found', 'Este producto ya no existe.'],
  ])('says what is missing for "%s"', async (missing, text) => {
    fetchMock.mockResolvedValue(json({ title: missing }, 404));
    await open();
    screen.getByText(text);
    expect(announce).toHaveBeenLastCalledWith(text);
    expect(buttons()).toEqual(['Cancelar']);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
  });
});
