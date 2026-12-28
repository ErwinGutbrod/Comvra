import { useCallback } from 'react';
import { getProduct, type Product } from './api.ts';
import { EditPanel } from './EditPanel.tsx';
import type { Announce } from './PagedList.tsx';
import { ProductForm } from './ProductForm.tsx';

const texts = {
  loading: 'Loading product…',
  notFound: 'This product no longer exists.',
  error: 'The product could not be loaded.',
};

type Props = {
  // As it is in the list, which can be out of date.
  product: Product;
  announce: Announce;
  onSaved: (product: Product) => void;
  onCancel: (isListOld: boolean) => void;
};

export function EditProduct({ product: { id, name }, announce, onSaved, onCancel }: Props) {
  const load = useCallback((signal: AbortSignal) => getProduct(id, signal), [id]);
  return (
    <EditPanel
      title={(ready) => `Edit “${ready?.product.name ?? name}”`}
      load={load}
      texts={texts}
      announce={announce}
      onCancel={onCancel}
    >
      {({ product }) => (
        <ProductForm product={product} announce={announce} onSaved={onSaved} onCancel={onCancel} />
      )}
    </EditPanel>
  );
}
