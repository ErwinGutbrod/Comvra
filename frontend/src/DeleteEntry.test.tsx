import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry } from './api.ts';
import { DeleteEntry } from './DeleteEntry.tsx';

const fetchMock = vi.fn<typeof fetch>();
const onDone = vi.fn();
const onCancel = vi.fn();
const announce = vi.fn(() => () => {});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  announce.mockImplementation(() => () => {});
});

const product = { id: 1, sku: 'AB-1', name: 'Drill', description: null, totalQuantity: 0 };
const entry: Entry = {
  id: 46,
  quantity: 5000,
  cost: 1234.5,
  price: 20,
  expiryDate: '2026-12-31',
  serialNumber: null,
  location: '<b>Shelf</b>',
};
const deleting = 'Deleting…';
const unknown = 'The entry may or may not have been deleted. You can try again.';
const rejected = 'The entry was not deleted.';

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
const deleted = () => new Response(null, { status: 204 });
const missing = (title: string) => () => json({ title }, 404);

const title = () => screen.getByRole('heading', { level: 2 });
const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => act(async () => fireEvent.click(button(name)));

const show = () =>
  render(
    <DeleteEntry
      product={product}
      entry={entry}
      announce={announce}
      onDone={onDone}
      onCancel={onCancel}
    />,
  );

describe('DeleteEntry', () => {
  it('names the product, and shows the values and the rule, without a request', async () => {
    show();
    screen.getByRole('group', { name: 'Delete this entry of “Drill”?' });
    expect(document.activeElement).toBe(title());
    const values = screen
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling!.textContent]);
    expect(values).toEqual([
      ['Quantity', '5,000'],
      ['Cost', '1,234.50'],
      ['Price', '20.00'],
      ['Expiry date', '12/31/2026'],
      ['Serial number', '-'],
      ['Location', '<b>Shelf</b>'],
    ]);
    // Read together with the title.
    const description = document.getElementById(title().getAttribute('aria-describedby')!)!;
    expect(description.contains(screen.getAllByRole('term')[0])).toBe(true);
    expect(description.contains(screen.getByText("This can't be undone."))).toBe(true);
    expect(screen.getAllByRole('button').map((item) => item.textContent)).toEqual([
      'Delete',
      'Cancel',
    ]);

    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['deleted', deleted],
    ['entryNotFound', missing('Entry not found')],
    ['productNotFound', missing('Product not found')],
  ])('sends one request, and stays busy after %s', async (result, response) => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    show();
    const deleteButton = button('Delete');
    // Both clicks arrive before React shows the new state.
    await act(async () => {
      deleteButton.click();
      deleteButton.click();
    });
    await click(deleting);
    await click('Cancel');
    await act(async () => answer(response()));
    // The parent hasn't removed the panel yet.
    await click(deleting);
    await click('Cancel');

    expect(onDone).toHaveBeenCalledExactlyOnceWith(result);
    expect(onCancel).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/products/1/entries/46',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(announce.mock.calls).toEqual([[deleting]]);
  });

  it.each<[string, () => Promise<Response>, string]>([
    ['400', async () => json({}, 400), rejected],
    ['404 with another title', async () => json({ title: 'Not Found' }, 404), rejected],
    ['404 with HTML', async () => new Response('<!doctype html>', { status: 404 }), rejected],
    ['500', async () => json({}, 500), unknown],
    ['200', async () => json({}, 200), unknown],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch')), unknown],
  ])('shows an error for %s, and can try again', async (_, failure, text) => {
    fetchMock.mockImplementationOnce(failure).mockImplementationOnce(failure);
    show();
    button('Delete').focus();
    await click('Delete');
    screen.getByText(text);
    expect(document.activeElement).toBe(button('Delete'));
    await click('Delete');
    expect(announce.mock.calls).toEqual([[deleting], [text], [deleting], [text]]);

    fetchMock.mockResolvedValueOnce(missing('Entry not found')());
    await click('Delete');
    expect(onDone).toHaveBeenCalledExactlyOnceWith('entryNotFound');
  });

  it('loads the lists again on "Cancel" after an error', async () => {
    fetchMock.mockResolvedValue(json({}, 500));
    show();
    await click('Delete');
    await click('Cancel');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(true);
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
    show();
    await click('Delete');
    await act(() => vi.advanceTimersByTimeAsync(4999));
    button(deleting);
    await act(() => vi.advanceTimersByTimeAsync(1));
    screen.getByText(unknown);
  });
});
