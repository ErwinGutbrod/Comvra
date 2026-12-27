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
  | { kind: 'ready'; items: T[]; totalCount: number; page: number }
  | { kind: 'notFound' }
  | { kind: 'error' };

export type ProductValues = { sku: string; name: string; description: string | null };

export type FieldErrors = Partial<Record<keyof ProductValues, string>>;

export type ProductAnswer =
  { kind: 'ready'; product: Product } | { kind: 'notFound' } | { kind: 'error' };

export type SaveResult =
  | { kind: 'saved'; product: Product }
  | { kind: 'rejected'; errors: FieldErrors; isConflict: boolean }
  // The product to change doesn't exist.
  | { kind: 'notFound' }
  // The product may or may not have been saved.
  | { kind: 'unknown' };

export type DeleteResult =
  | 'deleted'
  | 'notFound'
  | 'hasEntries'
  // The product was not deleted, for another reason.
  | 'rejected'
  // The product may or may not have been deleted.
  | 'unknown';

export type ItemCheck<T> = (item: unknown) => item is T;

export const pageSize = 20;

const timeoutMs = 5000;

// With `pageOf`, returns the page that has the item with that id, or `page` if it doesn't exist.
export async function getPage<T>(
  path: string,
  page: number,
  isItem: ItemCheck<T>,
  signal: AbortSignal,
  pageOf?: number,
): Promise<Answer<T>> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const query = `page=${page}&pageSize=${pageSize}`;
    const response = await fetch(
      `/api${path}?${query}${pageOf === undefined ? '' : `&pageOf=${pageOf}`}`,
      { signal: AbortSignal.any([signal, timeout.signal]) },
    );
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
    const answerPage = pageOf === undefined ? page : body.page;
    if (!isPageNumber(answerPage)) {
      return { kind: 'error' };
    }
    // An existing page without items must not look like an empty list.
    if (items.length === 0 && (answerPage - 1) * pageSize < totalCount) {
      return { kind: 'error' };
    }
    return { kind: 'ready', items, totalCount, page: answerPage };
  } catch {
    return { kind: 'error' };
  } finally {
    clearTimeout(timer);
  }
}

// Doesn't throw. Only a missing product is `notFound`.
export async function getProduct(id: number, signal: AbortSignal): Promise<ProductAnswer> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const response = await fetch(`/api/products/${id}`, {
      signal: AbortSignal.any([signal, timeout.signal]),
    });
    const body: unknown = await response.json();
    if (isProductNotFound(response, body)) {
      return { kind: 'notFound' };
    }
    return response.status === 200 && isProduct(body)
      ? { kind: 'ready', product: body }
      : { kind: 'error' };
  } catch {
    return { kind: 'error' };
  } finally {
    clearTimeout(timer);
  }
}

export function createProduct(values: ProductValues) {
  return saveProduct('POST', '/api/products', 201, values);
}

export function updateProduct(id: number, values: ProductValues) {
  return saveProduct('PUT', `/api/products/${id}`, 200, values);
}

async function saveProduct(
  method: string,
  url: string,
  savedStatus: number,
  values: ProductValues,
): Promise<SaveResult> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
      signal: timeout.signal,
    });
    if (response.status >= 400 && response.status < 500) {
      // The status is enough to know that nothing was saved, even if the body can't be read.
      const body: unknown = await response.json().catch(() => undefined);
      if (isProductNotFound(response, body)) {
        return { kind: 'notFound' };
      }
      return {
        kind: 'rejected',
        errors: readFieldErrors(body),
        isConflict: response.status === 409,
      };
    }
    if (response.status !== savedStatus) {
      return { kind: 'unknown' };
    }
    const product: unknown = await response.json();
    return isProduct(product) ? { kind: 'saved', product } : { kind: 'unknown' };
  } catch {
    return { kind: 'unknown' };
  } finally {
    clearTimeout(timer);
  }
}

// Doesn't throw. Only a missing product is `notFound`.
export async function deleteProduct(id: number): Promise<DeleteResult> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const response = await fetch(`/api/products/${id}`, {
      method: 'DELETE',
      signal: timeout.signal,
    });
    if (response.status >= 400 && response.status < 500) {
      // The status is enough to know that nothing was deleted, even if the body can't be read.
      const body: unknown = await response.json().catch(() => undefined);
      if (isProductNotFound(response, body)) {
        return 'notFound';
      }
      return response.status === 409 && hasEntriesError(body) ? 'hasEntries' : 'rejected';
    }
    return response.status === 204 ? 'deleted' : 'unknown';
  } catch {
    return 'unknown';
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
): body is { items: T[]; totalCount: number; page?: unknown } {
  return (
    isObject(body) &&
    Array.isArray(body.items) &&
    body.items.every(isItem) &&
    Number.isInteger(body.totalCount)
  );
}

function isPageNumber(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1;
}

// The title tells a missing product from any other 404, such as an unknown address or a proxy.
function isProductNotFound(response: Response, body: unknown) {
  return response.status === 404 && isObject(body) && body.title === 'Product not found';
}

function hasEntriesError(body: unknown) {
  return isObject(body) && isObject(body.errors) && 'entries' in body.errors;
}

// The first text of each known field. Everything else is ignored.
function readFieldErrors(body: unknown): FieldErrors {
  const errors: FieldErrors = {};
  if (isObject(body) && isObject(body.errors)) {
    for (const field of ['sku', 'name', 'description'] as const) {
      const texts = body.errors[field];
      const text: unknown = Array.isArray(texts) ? texts[0] : undefined;
      if (typeof text === 'string' && text !== '') {
        errors[field] = text;
      }
    }
  }
  return errors;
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
