import { Fragment, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { isProduct, type Product } from './api.ts';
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

export function Products({ announce }: { announce: Announce }) {
  const list = useRef<PagedListHandle>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  // The product that is being edited, or 'new'.
  const [form, setForm] = useState<Product | 'new'>();
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => (confirmation ? announce(confirmation) : undefined), [announce, confirmation]);

  function open(newForm: Product | 'new') {
    setConfirmation('');
    setForm(newForm);
  }

  function showSaved(product: Product) {
    // The buttons must be on the page before the focus moves.
    flushSync(() => {
      setForm(undefined);
      setConfirmation(`“${product.name}” was ${form === 'new' ? 'added' : 'saved'}.`);
      list.current?.reload(product.id);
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
    const editButton = typeof form === 'object' && document.getElementById(`edit-${form.id}`);
    (editButton || addButton.current)?.focus();
  }

  return (
    <>
      {form === 'new' && <ProductForm announce={announce} onSaved={showSaved} onCancel={cancel} />}
      {typeof form === 'object' && (
        <EditProduct product={form} announce={announce} onSaved={showSaved} onCancel={cancel} />
      )}
      {!form && (
        <div className="add">
          <button ref={addButton} type="button" onClick={() => open('new')}>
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
            onEdit={form ? undefined : open}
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
  // Without it, there are no "Edit" buttons.
  onEdit?: (product: Product) => void;
};

function ProductTable({ products, newId, announce, onEdit }: TableProps) {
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
                    {onEdit && (
                      <button
                        id={`edit-${product.id}`}
                        type="button"
                        className="edit"
                        aria-label={`Edit “${product.name}”`}
                        onClick={() => onEdit(product)}
                      >
                        Edit
                      </button>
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
