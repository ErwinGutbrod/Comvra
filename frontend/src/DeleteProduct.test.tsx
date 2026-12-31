import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from './api.ts';
import { DeleteProduct } from './DeleteProduct.tsx';

const fetchMock = vi.fn<typeof fetch>();
const onDeleted = vi.fn();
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
  id: 46,
  sku: 'AB-1',
  name: 'Drill',
  description: null,
  measure: 'unit',
  price: null,
  totalQuantity: 0,
};
const deleting = 'Borrando…';
const hasEntries =
  'Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan.';
const unknown = 'No sabemos si el producto se borró. Podés probar de nuevo.';
const rejected = 'El producto no se borró.';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
const deleted = () => new Response(null, { status: 204 });
const gone = () => json({ title: 'Product not found' }, 404);
const blocked = () => json({ errors: { entries: ['Text of the API'] } }, 409);

const title = () => screen.getByRole('heading', { level: 2 });
const button = (name: string) => screen.getByRole('button', { name });
const buttons = () => screen.getAllByRole('button').map((item) => item.textContent);
const click = (name: string) => act(async () => fireEvent.click(button(name)));

const panel = (
  <DeleteProduct product={product} announce={announce} onDeleted={onDeleted} onCancel={onCancel} />
);

describe('DeleteProduct', () => {
  it('names the product and says the rule, without a request', () => {
    render(<StrictMode>{panel}</StrictMode>);
    screen.getByRole('group', { name: '¿Querés borrar “Drill”?' });
    expect(title().textContent).toBe('¿Querés borrar “Drill”?');
    expect(document.activeElement).toBe(title());
    const rule = screen.getByText(
      'Esto no se puede deshacer. Solo se puede borrar un producto que no tenga lotes.',
    );
    expect(title().getAttribute('aria-describedby')).toBe(rule.id);
    expect(buttons()).toEqual(['Borrar', 'Cancelar']);
    expect(announce).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('only closes on "Cancelar"', async () => {
    render(panel);
    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['was deleted', deleted, false],
    ['no longer exists', gone, true],
  ])('sends one request, and stays busy when the product %s', async (_, response, wasMissing) => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(panel);
    const [deleteButton, cancelButton] = screen.getAllByRole('button');
    deleteButton.focus();
    // Both clicks arrive before React shows the new state.
    await act(async () => {
      deleteButton.click();
      deleteButton.click();
    });
    expect(buttons()).toEqual([deleting, 'Cancelar']);
    for (const item of [deleteButton, cancelButton]) {
      expect(item.getAttribute('aria-disabled')).toBe('true');
      expect(item.hasAttribute('disabled')).toBe(false);
    }
    expect(document.activeElement).toBe(deleteButton);
    await click(deleting);
    await click('Cancelar');

    await act(async () => answer(response()));
    // The parent hasn't removed the panel yet.
    await click(deleting);
    await click('Cancelar');
    expect(onDeleted).toHaveBeenCalledExactlyOnceWith(wasMissing);
    expect(onCancel).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/products/46',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(announce.mock.calls).toEqual([[deleting]]);
  });

  it.each<[string, () => Promise<Response>, string]>([
    ['409 with entries', async () => blocked(), hasEntries],
    ['409 without entries', async () => json({ errors: { sku: ['One'] } }, 409), rejected],
    ['400', async () => json({}, 400), rejected],
    ['404 with another title', async () => json({ title: 'Not Found' }, 404), rejected],
    ['404 with HTML', async () => new Response('<!doctype html>', { status: 404 }), rejected],
    ['404 without a body', async () => new Response(null, { status: 404 }), rejected],
    ['500', async () => json({}, 500), unknown],
    ['200', async () => json({}, 200), unknown],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch')), unknown],
  ])('shows an error for %s, and both buttons work', async (_, failure, text) => {
    fetchMock.mockImplementation(failure);
    render(panel);
    button('Borrar').focus();
    await click('Borrar');
    screen.getByText(text);
    expect(document.activeElement).toBe(button('Borrar'));
    for (const item of screen.getAllByRole('button')) {
      expect(item.getAttribute('aria-disabled')).toBe('false');
    }

    // The same error is announced again.
    await click('Borrar');
    screen.getByText(text);
    expect(announce.mock.calls).toEqual([[deleting], [text], [deleting], [text]]);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await click('Cancelar');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('removes the error while it tries again', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockReturnValueOnce(new Promise(() => {}));
    render(panel);
    await click('Borrar');
    await click('Borrar');
    expect(screen.queryByText(unknown)).toBeNull();
    expect(buttons()).toEqual([deleting, 'Cancelar']);
  });

  it.each([
    ['204', deleted, false],
    ['404', gone, true],
  ])('can try again after an unknown result, with %s', async (_, response, wasMissing) => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(response());
    render(panel);
    await click('Borrar');
    await click('Borrar');
    expect(onDeleted).toHaveBeenCalledExactlyOnceWith(wasMissing);
  });

  it('can try again after an unknown result, with 409', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(blocked());
    render(panel);
    await click('Borrar');
    await click('Borrar');
    screen.getByText(hasEntries);
    expect(screen.queryByText(unknown)).toBeNull();
    expect(onDeleted).not.toHaveBeenCalled();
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
    render(panel);
    await click('Borrar');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button(deleting);
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(unknown);
  });
});
