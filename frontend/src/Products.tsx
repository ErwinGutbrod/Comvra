import {
  Fragment,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from 'react';
import { flushSync } from 'react-dom';
import { isProduct, type Entry, type Product } from './api.ts';
import { DeleteEntry } from './DeleteEntry.tsx';
import { DeleteProduct } from './DeleteProduct.tsx';
import { EditEntry } from './EditEntry.tsx';
import { EditProduct } from './EditProduct.tsx';
import { Entries } from './Entries.tsx';
import { EntryForm } from './EntryForm.tsx';
import { formatPrice, formatQuantity } from './format.ts';
import { PagedList, type Announce, type PagedListHandle } from './PagedList.tsx';
import { ProductForm } from './ProductForm.tsx';
import { Total } from './Total.tsx';

const texts = {
  loading: 'Cargando productos…',
  empty: 'Todavía no hay productos.',
  error: 'No se pudieron cargar los productos.',
};

// By the result of deleting an entry.
const deletedTexts = {
  deleted: (name: string) => `Se borró el lote de “${name}”.`,
  entryNotFound: (name: string) => `Este lote de “${name}” ya no existe.`,
  productNotFound: (name: string) => `“${name}” ya no existe.`,
};

type EntryAction =
  | { kind: 'addEntry'; product: Product }
  | { kind: 'editEntry' | 'deleteEntry'; product: Product; entry: Entry };

type ProductAction = { kind: 'edit' | 'delete'; product: Product } | EntryAction;

type Form = { kind: 'add' } | ProductAction;

// With `productId`, it is shown in that product. Without it, above the list.
type Confirmation = { text: string; productId?: number };

export function Products({ announce }: { announce: Announce }) {
  const list = useRef<PagedListHandle>(null);
  // Null while the list loads, and when it failed or is empty.
  const table = useRef<TableHandle>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  // Undefined when no form is open.
  const [form, setForm] = useState<Form>();
  const [confirmation, setConfirmation] = useState<Confirmation>();

  useEffect(
    () => (confirmation ? announce(confirmation.text) : undefined),
    [announce, confirmation],
  );

  function open(newForm: Form) {
    setConfirmation(undefined);
    setForm(newForm);
  }

  // Also used with the id of a deleted product: the list then stays on its page and highlights
  // nothing. Without an id, "Cargando productos…" would replace the confirmation in the status.
  function finish(id: number, text: string) {
    // The buttons must be on the page before the focus moves.
    flushSync(() => {
      setForm(undefined);
      setConfirmation({ text });
      list.current?.reload(id);
    });
    addButton.current?.focus();
  }

  function cancel(isListOld: boolean) {
    flushSync(() => {
      setForm(undefined);
      if (isListOld) {
        list.current?.reload();
      }
    });
    const usedButton =
      form && form.kind !== 'add' && document.getElementById(`${form.kind}-${form.product.id}`);
    (usedButton || addButton.current)?.focus();
  }

  // Loads the total of a product again and, if it is open, its entries. The product stays open and
  // the list on its page.
  function refresh(productId: number, entryId?: number, isQuiet = true) {
    if (table.current) {
      table.current.refresh(productId, entryId, isQuiet);
    } else {
      // The list can have been requested before the change, and then its total is old.
      list.current?.reload(undefined, isQuiet);
    }
  }

  function finishEntry(productId: number, text: string, entryId?: number) {
    flushSync(() => {
      setForm(undefined);
      const isOpen = table.current?.openId === productId;
      setConfirmation({ text, productId: isOpen ? productId : undefined });
      refresh(productId, entryId);
    });
    const button = document.getElementById(`addEntry-${productId}`) ?? addButton.current;
    button?.focus();
    // The confirmation is next to the button. In new browsers it returns a promise.
    void button?.parentElement?.scrollIntoView({ block: 'nearest' });
  }

  function cancelEntry(action: EntryAction, isListOld: boolean) {
    const { kind, product } = action;
    flushSync(() => {
      setForm(undefined);
      if (isListOld) {
        refresh(product.id, undefined, false);
      }
    });
    const usedButton = kind !== 'addEntry' && document.getElementById(`${kind}-${action.entry.id}`);
    const addEntryButton = document.getElementById(`addEntry-${product.id}`);
    (usedButton || addEntryButton || addButton.current)?.focus();
  }

  return (
    <>
      {form?.kind === 'add' && (
        <ProductForm
          announce={announce}
          onSaved={({ id, name }) => finish(id, `Se agregó “${name}”.`)}
          onCancel={cancel}
        />
      )}
      {form?.kind === 'edit' && (
        <EditProduct
          product={form.product}
          announce={announce}
          onSaved={({ id, name }) => finish(id, `Se guardaron los cambios de “${name}”.`)}
          onCancel={cancel}
        />
      )}
      {form?.kind === 'delete' && (
        <DeleteProduct
          product={form.product}
          announce={announce}
          onDeleted={(wasMissing) =>
            finish(
              form.product.id,
              wasMissing
                ? `“${form.product.name}” ya no existe.`
                : `Se borró “${form.product.name}”.`,
            )
          }
          onCancel={cancel}
        />
      )}
      {form?.kind === 'addEntry' && (
        <>
          <h2>Agregar lote a “{form.product.name}”</h2>
          <EntryForm
            product={form.product}
            announce={announce}
            onSaved={({ id }) =>
              finishEntry(form.product.id, `Se agregó el lote a “${form.product.name}”.`, id)
            }
            onMayBeAdded={() => refresh(form.product.id)}
            onCancel={(isListOld) => cancelEntry(form, isListOld)}
          />
        </>
      )}
      {form?.kind === 'editEntry' && (
        <EditEntry
          product={form.product}
          entryId={form.entry.id}
          announce={announce}
          onSaved={({ id }) =>
            finishEntry(
              form.product.id,
              `Se guardaron los cambios del lote de “${form.product.name}”.`,
              id,
            )
          }
          onCancel={(isListOld) => cancelEntry(form, isListOld)}
        />
      )}
      {form?.kind === 'deleteEntry' && (
        <DeleteEntry
          product={form.product}
          entry={form.entry}
          announce={announce}
          onDone={(result) => finishEntry(form.product.id, deletedTexts[result](form.product.name))}
          onCancel={(isListOld) => cancelEntry(form, isListOld)}
        />
      )}
      {!form && (
        <div className="add">
          <button ref={addButton} type="button" onClick={() => open({ kind: 'add' })}>
            Agregar producto
          </button>
          {confirmation && !confirmation.productId && <p>{confirmation.text}</p>}
        </div>
      )}
      <PagedList
        ref={list}
        label="Productos"
        path="/products"
        isItem={isProduct}
        texts={texts}
        announce={announce}
      >
        {(products, newId) => (
          <ProductTable
            ref={table}
            products={products}
            newId={newId}
            confirmation={confirmation}
            announce={announce}
            onOpen={form ? undefined : open}
          />
        )}
      </PagedList>
    </>
  );
}

type TableHandle = {
  openId?: number;
  refresh: (productId: number, entryId?: number, isQuiet?: boolean) => void;
};

type TableProps = {
  ref: Ref<TableHandle>;
  products: Product[];
  newId?: number;
  confirmation?: Confirmation;
  announce: Announce;
  // Without it, no button opens a form.
  onOpen?: (action: ProductAction) => void;
};

function ProductTable({ ref, products, newId, confirmation, announce, onOpen }: TableProps) {
  // The table is removed while another page loads, which also closes the open product.
  const [openId, setOpenId] = useState<number>();
  const entries = useRef<PagedListHandle>(null);
  // How many times the entries of each product changed since the list was loaded, by product id.
  const [changes, setChanges] = useState<Record<number, number>>({});
  // Those loaded again after a change in their entries, by id. They replace the ones of the list,
  // whose measure can be old.
  const [loaded, setLoaded] = useState<Record<number, Product>>({});
  const keepLoaded = useCallback(
    (product: Product) => setLoaded((current) => ({ ...current, [product.id]: product })),
    [],
  );
  // The row of the product that was added or changed.
  const newRow = useRef<HTMLTableRowElement>(null);

  useImperativeHandle(ref, () => ({
    openId,
    refresh(productId, entryId, isQuiet) {
      setChanges((current) => ({ ...current, [productId]: (current[productId] ?? 0) + 1 }));
      if (productId === openId) {
        entries.current?.reload(entryId, isQuiet);
      }
    },
  }));

  useEffect(() => {
    // In new browsers it returns a promise, which an effect must not return.
    void newRow.current?.scrollIntoView({ block: 'nearest' });
  }, [newId]);

  // In narrow windows the table is a grid, and some browsers then forget that it is a table. The
  // roles say it.
  return (
    <table role="table" className="products">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col" className="sku">
            Código
          </th>
          <th role="columnheader" scope="col">
            Nombre
          </th>
          <th role="columnheader" scope="col" className="number price">
            Precio
          </th>
          <th role="columnheader" scope="col" className="number total">
            Stock
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {products.map((listed) => {
          const product = loaded[listed.id] ?? listed;
          const isOpen = product.id === openId;
          const isNew = product.id === newId;
          return (
            <Fragment key={product.id}>
              <tr
                role="row"
                ref={isNew ? newRow : undefined}
                className={
                  [isOpen && 'open', isNew && 'new'].filter(Boolean).join(' ') || undefined
                }
              >
                <td role="cell">{product.sku}</td>
                <td role="cell">
                  <button
                    id={`name-${product.id}`}
                    type="button"
                    className="name"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? undefined : product.id)}
                  >
                    {product.name}
                  </button>
                </td>
                <td role="cell" className="number">
                  {product.price === null
                    ? 'Sin precio'
                    : formatPrice(product.price, product.measure)}
                </td>
                <td role="cell" className="number">
                  {changes[product.id] ? (
                    <Total
                      key={changes[product.id]}
                      productId={product.id}
                      announce={announce}
                      onLoaded={keepLoaded}
                      onTryAgain={() => document.getElementById(`name-${product.id}`)?.focus()}
                    />
                  ) : (
                    formatQuantity(product.totalQuantity, product.measure)
                  )}
                </td>
              </tr>
              {isOpen && (
                <tr role="row" className="details">
                  <td role="cell" colSpan={4}>
                    {product.description && <p>{product.description}</p>}
                    {onOpen && (
                      <>
                        <button
                          id={`edit-${product.id}`}
                          type="button"
                          className="action"
                          aria-label={`Editar “${product.name}”`}
                          onClick={() => onOpen({ kind: 'edit', product })}
                        >
                          Editar
                        </button>
                        <button
                          id={`delete-${product.id}`}
                          type="button"
                          className="action"
                          aria-label={`Borrar “${product.name}”`}
                          onClick={() => onOpen({ kind: 'delete', product })}
                        >
                          Borrar
                        </button>
                        <div className="add">
                          <button
                            id={`addEntry-${product.id}`}
                            type="button"
                            aria-label={`Agregar lote a “${product.name}”`}
                            onClick={() => onOpen({ kind: 'addEntry', product })}
                          >
                            Agregar lote
                          </button>
                          {confirmation?.productId === product.id && <p>{confirmation.text}</p>}
                        </div>
                      </>
                    )}
                    <Entries
                      key={product.id}
                      ref={entries}
                      product={product}
                      announce={announce}
                      onOpen={onOpen && ((kind, entry) => onOpen({ kind, product, entry }))}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
