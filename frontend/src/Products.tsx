import { Fragment, useEffect, useRef, useState } from 'react';
import { isProduct, type Product } from './api.ts';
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
  const [form, setForm] = useState<'unused' | 'open' | 'closed'>('unused');
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => (confirmation ? announce(confirmation) : undefined), [announce, confirmation]);

  function open() {
    setConfirmation('');
    setForm('open');
  }

  function showSaved(product: Product) {
    setForm('closed');
    setConfirmation(`“${product.name}” was added.`);
    list.current?.reload(product.id);
  }

  function cancel(mayHaveSaved: boolean) {
    setForm('closed');
    if (mayHaveSaved) {
      list.current?.reload();
    }
  }

  return (
    <>
      {form === 'open' ? (
        <ProductForm announce={announce} onSaved={showSaved} onCancel={cancel} />
      ) : (
        <div className="add">
          {/* Takes the keyboard position back from the form, but not when the page opens. */}
          <button type="button" autoFocus={form === 'closed'} onClick={open}>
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
          <ProductTable products={products} newId={newId} announce={announce} />
        )}
      </PagedList>
    </>
  );
}

type TableProps = { products: Product[]; newId?: number; announce: Announce };

function ProductTable({ products, newId, announce }: TableProps) {
  // The table is removed while another page loads, which also closes the open product.
  const [openId, setOpenId] = useState<number>();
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
