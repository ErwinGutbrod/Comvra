import { Fragment, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { isProduct, type Product } from './api.ts';
import { DeleteProduct } from './DeleteProduct.tsx';
import { EditProduct } from './EditProduct.tsx';
import { Entries } from './Entries.tsx';
import { formatWholeNumber } from './format.ts';
import { PagedList, type Announce, type PagedListHandle } from './PagedList.tsx';
import { ProductForm } from './ProductForm.tsx';

const texts = {
  loading: 'Loading products…',
  empty: 'There are no products yet.',
  error: 'The products could not be loaded.',
};

type ProductAction = { kind: 'edit' | 'delete'; product: Product };

type Form = { kind: 'add' } | ProductAction;

export function Products({ announce }: { announce: Announce }) {
  const list = useRef<PagedListHandle>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  // Undefined when no form is open.
  const [form, setForm] = useState<Form>();
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => (confirmation ? announce(confirmation) : undefined), [announce, confirmation]);

  function open(newForm: Form) {
    setConfirmation('');
    setForm(newForm);
  }

  // Also used with the id of a deleted product: the list then stays on its page and highlights
  // nothing. Without an id, "Loading products…" would replace the confirmation in the status.
  function finish(id: number, newConfirmation: string) {
    // The buttons must be on the page before the focus moves.
    flushSync(() => {
      setForm(undefined);
      setConfirmation(newConfirmation);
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

  return (
    <>
      {form?.kind === 'add' && (
        <ProductForm
          announce={announce}
          onSaved={({ id, name }) => finish(id, `“${name}” was added.`)}
          onCancel={cancel}
        />
      )}
      {form?.kind === 'edit' && (
        <EditProduct
          product={form.product}
          announce={announce}
          onSaved={({ id, name }) => finish(id, `“${name}” was saved.`)}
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
              `“${form.product.name}” ${wasMissing ? 'no longer exists' : 'was deleted'}.`,
            )
          }
          onCancel={cancel}
        />
      )}
      {!form && (
        <div className="add">
          <button ref={addButton} type="button" onClick={() => open({ kind: 'add' })}>
            Add product
          </button>
          {confirmation && <p>{confirmation}</p>}
        </div>
      )}
      <PagedList
        ref={list}
        label="Products"
        path="/products"
        isItem={isProduct}
        texts={texts}
        announce={announce}
      >
        {(products, newId) => (
          <ProductTable
            products={products}
            newId={newId}
            announce={announce}
            onOpen={form ? undefined : open}
          />
        )}
      </PagedList>
    </>
  );
}

type TableProps = {
  products: Product[];
  newId?: number;
  announce: Announce;
  // Without it, there are no "Edit" and "Delete" buttons.
  onOpen?: (action: ProductAction) => void;
};

function ProductTable({ products, newId, announce, onOpen }: TableProps) {
  // The table is removed while another page loads, which also closes the open product.
  const [openId, setOpenId] = useState<number>();
  // The row of the product that was added or changed.
  const newRow = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    // In new browsers it returns a promise, which an effect must not return.
    void newRow.current?.scrollIntoView({ block: 'nearest' });
  }, [newId]);

  return (
    <table className="products">
      <thead>
        <tr>
          <th scope="col" className="sku">
            SKU
          </th>
          <th scope="col">Name</th>
          <th scope="col" className="number total">
            Total quantity
          </th>
        </tr>
      </thead>
      <tbody>
        {products.map((product) => {
          const isOpen = product.id === openId;
          const isNew = product.id === newId;
          return (
            <Fragment key={product.id}>
              <tr
                ref={isNew ? newRow : undefined}
                className={
                  [isOpen && 'open', isNew && 'new'].filter(Boolean).join(' ') || undefined
                }
              >
                <td>{product.sku}</td>
                <td>
                  <button
                    type="button"
                    className="name"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? undefined : product.id)}
                  >
                    {product.name}
                  </button>
                </td>
                <td className="number">{formatWholeNumber(product.totalQuantity)}</td>
              </tr>
              {isOpen && (
                <tr className="details">
                  <td colSpan={3}>
                    {product.description && <p>{product.description}</p>}
                    {onOpen && (
                      <>
                        <button
                          id={`edit-${product.id}`}
                          type="button"
                          className="action"
                          aria-label={`Edit “${product.name}”`}
                          onClick={() => onOpen({ kind: 'edit', product })}
                        >
                          Edit
                        </button>
                        <button
                          id={`delete-${product.id}`}
                          type="button"
                          className="action"
                          aria-label={`Delete “${product.name}”`}
                          onClick={() => onOpen({ kind: 'delete', product })}
                        >
                          Delete
                        </button>
                      </>
                    )}
                    <Entries key={product.id} product={product} announce={announce} />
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
