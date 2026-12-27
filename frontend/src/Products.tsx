import { Fragment, useState } from 'react';
import { isProduct, type Product } from './api.ts';
import { Entries } from './Entries.tsx';
import { formatWholeNumber } from './format.ts';
import { PagedList } from './PagedList.tsx';

const texts = {
  loading: 'Loading products…',
  empty: 'There are no products yet.',
  error: 'The products could not be loaded.',
};

type Announce = (message: string) => void;

export function Products({ announce }: { announce: Announce }) {
  return (
    <PagedList
      label="Products"
      path="/products"
      isItem={isProduct}
      texts={texts}
      announce={announce}
    >
      {(products) => <ProductTable products={products} announce={announce} />}
    </PagedList>
  );
}

type TableProps = { products: Product[]; announce: Announce };

function ProductTable({ products, announce }: TableProps) {
  // The table is removed while another page loads, which also closes the open product.
  const [openId, setOpenId] = useState<number>();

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
          return (
            <Fragment key={product.id}>
              <tr className={isOpen ? 'open' : undefined}>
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
