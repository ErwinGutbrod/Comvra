export type Product = {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  totalQuantity: number;
};

export type Entry = {
  id: number;
  quantity: number;
  cost: number;
  price: number;
  expiryDate: string | null;
  serialNumber: string | null;
  location: string | null;
};

export type Answer<T> =
  { kind: 'ready'; items: T[]; totalCount: number } | { kind: 'notFound' } | { kind: 'error' };

export type ItemCheck<T> = (item: unknown) => item is T;

export const pageSize = 20;

const timeoutMs = 5000;

export async function getPage<T>(
  path: string,
  page: number,
  isItem: ItemCheck<T>,
  signal: AbortSignal,
): Promise<Answer<T>> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const response = await fetch(`/api${path}?page=${page}&pageSize=${pageSize}`, {
      signal: AbortSignal.any([signal, timeout.signal]),
    });
    if (response.status === 404) {
      return { kind: 'notFound' };
    }
    if (!response.ok) {
      return { kind: 'error' };
    }
    const body: unknown = await response.json();
    if (!isPageBody(body, isItem)) {
      return { kind: 'error' };
    }
    const { items, totalCount } = body;
    // An existing page without items must not look like an empty list.
    if (items.length === 0 && (page - 1) * pageSize < totalCount) {
      return { kind: 'error' };
    }
    return { kind: 'ready', items, totalCount };
  } catch {
    return { kind: 'error' };
  } finally {
    clearTimeout(timer);
  }
}

export function isProduct(item: unknown): item is Product {
  return (
    isObject(item) &&
    Number.isInteger(item.id) &&
    typeof item.sku === 'string' &&
    typeof item.name === 'string' &&
    isStringOrNull(item.description) &&
    Number.isInteger(item.totalQuantity)
  );
}

export function isEntry(item: unknown): item is Entry {
  return (
    isObject(item) &&
    Number.isInteger(item.id) &&
    Number.isInteger(item.quantity) &&
    typeof item.cost === 'number' &&
    typeof item.price === 'number' &&
    (item.expiryDate === null || isDate(item.expiryDate)) &&
    isStringOrNull(item.serialNumber) &&
    isStringOrNull(item.location)
  );
}

function isPageBody<T>(
  body: unknown,
  isItem: ItemCheck<T>,
): body is { items: T[]; totalCount: number } {
  return (
    isObject(body) &&
    Array.isArray(body.items) &&
    body.items.every(isItem) &&
    Number.isInteger(body.totalCount)
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}
