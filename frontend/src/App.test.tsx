import { act, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const shownStatus = () => screen.getByRole('status').textContent;

describe('App', () => {
  it('shows Checking, then Healthy', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(<App />);
    expect(shownStatus()).toBe('API status: Checking');

    await act(async () => answer(json({ status: 'Healthy' })));

    expect(shownStatus()).toBe('API status: Healthy');
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/health', expect.anything());
  });

  it.each([
    ['503 Unhealthy', () => json({ status: 'Unhealthy' }, 503), 'Unhealthy'],
    ['200 Degraded', () => json({ status: 'Degraded' }), 'Unhealthy'],
    ['503 Healthy', () => json({ status: 'Healthy' }, 503), 'Unhealthy'],
    ['502 plain text', () => new Response('', { status: 502 }), 'Unavailable'],
    ['200 HTML', () => new Response('<!doctype html>'), 'Unavailable'],
    ['200 null', () => json(null), 'Unavailable'],
    ['200 without status', () => json({}), 'Unavailable'],
    ['500 problem details', () => json({ status: 500 }, 500), 'Unavailable'],
  ])('maps %s', async (_, response, expected) => {
    fetchMock.mockResolvedValue(response());
    render(<App />);
    await screen.findByText(`API status: ${expected}`);
  });

  it('shows Unavailable when the request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<App />);
    await screen.findByText('API status: Unavailable');
  });

  it('shows Unavailable after 5 seconds without an answer', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    render(<App />);

    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(shownStatus()).toBe('API status: Checking');

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(shownStatus()).toBe('API status: Unavailable');
  });

  it('shows Unavailable after 5 seconds with an unfinished body', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async (_, init) => {
      const signal = init!.signal!;
      const start = (body: ReadableStreamDefaultController) =>
        signal.addEventListener('abort', () => body.error(signal.reason));
      return new Response(new ReadableStream({ start }));
    });
    render(<App />);

    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(shownStatus()).toBe('API status: Checking');

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(shownStatus()).toBe('API status: Unavailable');
  });

  it('ignores the request cancelled by StrictMode', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(shownStatus()).toBe('API status: Checking');
  });

  it('keeps a slow Healthy answer in StrictMode', async () => {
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
            setTimeout(() => resolve(json({ status: 'Healthy' })), 3000);
          }),
      );
      previous = answer.catch(() => {});
      return answer;
    });
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(shownStatus()).toBe('API status: Healthy');

    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(shownStatus()).toBe('API status: Healthy');
  });
});
