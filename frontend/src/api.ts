// The names of the API: by unit, or by weight in kilos.
export type Measure = 'unit' | 'weight';

export type Product = {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  measure: Measure;
  // Null when the product has no price. 0 is a real price.
  price: number | null;
  totalQuantity: number;
};

export type Entry = {
  id: number;
  // That of its product.
  measure: Measure;
  quantity: number;
  cost: number;
  expiryDate: string | null;
  serialNumber: string | null;
  location: string | null;
};

export type Answer<T> =
  | { kind: 'ready'; items: T[]; totalCount: number; page: number }
  | { kind: 'notFound' }
  | { kind: 'error' };

export type ProductValues = Omit<Product, 'id' | 'totalQuantity'>;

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

export type EntryValues = Omit<Entry, 'id'>;

export type EntryErrors = Partial<Record<keyof EntryValues, string>>;

type MissingKind = 'productNotFound' | 'entryNotFound';

export type EntryAnswer =
  { kind: 'ready'; entry: Entry } | { kind: MissingKind } | { kind: 'error' };

export type EntrySaveResult =
  | { kind: 'saved'; entry: Entry }
  | { kind: 'rejected'; errors: EntryErrors; isConflict: boolean }
  | { kind: MissingKind }
  // The entry may or may not have been saved.
  | { kind: 'unknown' };

export type EntryDeleteResult =
  | 'deleted'
  | MissingKind
  // The entry was not deleted, for another reason.
  | 'rejected'
  // The entry may or may not have been deleted.
  | 'unknown';

export type ItemCheck<T> = (item: unknown) => item is T;

// In the order of each form.
export const productFields = ['sku', 'name', 'description', 'measure', 'price'] as const;
// Without `measure`, which the form doesn't show.
export const entryFields = ['quantity', 'cost', 'expiryDate', 'serialNumber', 'location'] as const;

export const pageSize = 20;

const timeoutMs = 5000;

type Reply = { status: number; body: unknown };

// Doesn't throw. Returns undefined without an answer in time. A body that can't be read is undefined,
// because the status can be enough to know the result.
async function send(
  method: string,
  url: string,
  { values, signal }: { values?: object; signal?: AbortSignal } = {},
): Promise<Reply | undefined> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      ...(values && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      }),
      signal: signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal,
    });
    const body: unknown = await response.json().catch(() => undefined);
    return { status: response.status, body };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

// Doesn't throw. Only a missing product is `notFound`. With `pageOf`, returns the page that has the
// item with that id, or `page` if it doesn't exist.
export async function getPage<T>(
  path: string,
  page: number,
  isItem: ItemCheck<T>,
  signal: AbortSignal,
  pageOf?: number,
): Promise<Answer<T>> {
  const query = `page=${page}&pageSize=${pageSize}`;
  const reply = await send(
    'GET',
    `/api${path}?${query}${pageOf === undefined ? '' : `&pageOf=${pageOf}`}`,
    { signal },
  );
  if (getMissing(reply) === 'productNotFound') {
    return { kind: 'notFound' };
  }
  if (reply?.status !== 200 || !isPageBody(reply.body, isItem)) {
    return { kind: 'error' };
  }
  const { items, totalCount } = reply.body;
  const answerPage = pageOf === undefined ? page : reply.body.page;
  if (!isPageNumber(answerPage)) {
    return { kind: 'error' };
  }
  // An existing page without items must not look like an empty list.
  if (items.length === 0 && (answerPage - 1) * pageSize < totalCount) {
    return { kind: 'error' };
  }
  return { kind: 'ready', items, totalCount, page: answerPage };
}

// Doesn't throw. Only a missing product is `notFound`.
export async function getProduct(id: number, signal: AbortSignal): Promise<ProductAnswer> {
  const reply = await send('GET', `/api/products/${id}`, { signal });
  if (getMissing(reply) === 'productNotFound') {
    return { kind: 'notFound' };
  }
  return reply?.status === 200 && isProduct(reply.body)
    ? { kind: 'ready', product: reply.body }
    : { kind: 'error' };
}

// Doesn't throw.
export async function getEntry(
  productId: number,
  id: number,
  signal: AbortSignal,
): Promise<EntryAnswer> {
  const reply = await send('GET', `/api/products/${productId}/entries/${id}`, { signal });
  const kind = getMissing(reply);
  if (kind) {
    return { kind };
  }
  return reply?.status === 200 && isEntry(reply.body)
    ? { kind: 'ready', entry: reply.body }
    : { kind: 'error' };
}

export function createProduct(values: ProductValues) {
  return saveProduct('POST', '/api/products', 201, values);
}

export function updateProduct(id: number, values: ProductValues) {
  return saveProduct('PUT', `/api/products/${id}`, 200, values);
}

export function createEntry(productId: number, values: EntryValues) {
  return saveEntry('POST', `/api/products/${productId}/entries`, 201, values);
}

export function updateEntry(productId: number, id: number, values: EntryValues) {
  return saveEntry('PUT', `/api/products/${productId}/entries/${id}`, 200, values);
}

async function saveProduct(
  method: string,
  url: string,
  savedStatus: number,
  values: ProductValues,
): Promise<SaveResult> {
  const reply = await send(method, url, { values });
  if (getMissing(reply) === 'productNotFound') {
    return { kind: 'notFound' };
  }
  if (reply && isRejected(reply)) {
    return {
      kind: 'rejected',
      errors: readFieldErrors(reply.body, productFields),
      isConflict: reply.status === 409,
    };
  }
  return reply?.status === savedStatus && isProduct(reply.body)
    ? { kind: 'saved', product: reply.body }
    : { kind: 'unknown' };
}

async function saveEntry(
  method: string,
  url: string,
  savedStatus: number,
  values: EntryValues,
): Promise<EntrySaveResult> {
  const reply = await send(method, url, { values });
  const kind = getMissing(reply);
  if (kind) {
    return { kind };
  }
  if (reply && isRejected(reply)) {
    return {
      kind: 'rejected',
      errors: readFieldErrors(reply.body, ['measure', ...entryFields]),
      isConflict: reply.status === 409,
    };
  }
  return reply?.status === savedStatus && isEntry(reply.body)
    ? { kind: 'saved', entry: reply.body }
    : { kind: 'unknown' };
}

// Doesn't throw. Only a missing product is `notFound`.
export async function deleteProduct(id: number): Promise<DeleteResult> {
  const reply = await send('DELETE', `/api/products/${id}`);
  if (getMissing(reply) === 'productNotFound') {
    return 'notFound';
  }
  if (reply && isRejected(reply)) {
    return reply.status === 409 && hasEntriesError(reply.body) ? 'hasEntries' : 'rejected';
  }
  return reply?.status === 204 ? 'deleted' : 'unknown';
}

// Doesn't throw.
export async function deleteEntry(productId: number, id: number): Promise<EntryDeleteResult> {
  const reply = await send('DELETE', `/api/products/${productId}/entries/${id}`);
  if (reply && isRejected(reply)) {
    return getMissing(reply) ?? 'rejected';
  }
  return reply?.status === 204 ? 'deleted' : 'unknown';
}

export function isProduct(item: unknown): item is Product {
  return (
    isObject(item) &&
    Number.isInteger(item.id) &&
    typeof item.sku === 'string' &&
    typeof item.name === 'string' &&
    isStringOrNull(item.description) &&
    isMeasure(item.measure) &&
    (item.price === null || typeof item.price === 'number') &&
    isQuantity(item.totalQuantity, item.measure)
  );
}

export function isEntry(item: unknown): item is Entry {
  return (
    isObject(item) &&
    Number.isInteger(item.id) &&
    isMeasure(item.measure) &&
    isQuantity(item.quantity, item.measure) &&
    typeof item.cost === 'number' &&
    (item.expiryDate === null || isDate(item.expiryDate)) &&
    isStringOrNull(item.serialNumber) &&
    isStringOrNull(item.location)
  );
}

function isMeasure(value: unknown): value is Measure {
  return value === 'unit' || value === 'weight';
}

function isQuantity(value: unknown, measure: Measure) {
  return measure === 'unit' ? Number.isInteger(value) : typeof value === 'number';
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

// The title tells a missing product or entry from any other 404, such as an unknown address.
function getMissing(reply?: Reply): MissingKind | undefined {
  const title = reply?.status === 404 && isObject(reply.body) && reply.body.title;
  if (title === 'Product not found') {
    return 'productNotFound';
  }
  return title === 'Entry not found' ? 'entryNotFound' : undefined;
}

// The status is enough to know that nothing changed, even if the body can't be read.
function isRejected(reply: Reply) {
  return reply.status >= 400 && reply.status < 500;
}

function hasEntriesError(body: unknown) {
  return isObject(body) && isObject(body.errors) && 'entries' in body.errors;
}

// The first text of each known field. Everything else is ignored.
function readFieldErrors<Field extends string>(
  body: unknown,
  fields: readonly Field[],
): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (isObject(body) && isObject(body.errors)) {
    for (const field of fields) {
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
