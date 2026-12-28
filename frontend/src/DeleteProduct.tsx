import { deleteProduct, type Product } from './api.ts';
import { DeletePanel } from './DeletePanel.tsx';
import type { Announce } from './PagedList.tsx';

const errorTexts = {
  hasEntries:
    "This product can't be deleted because it has inventory entries. Entries with quantity 0 also count.",
  unknown: 'The product may or may not have been deleted. You can try again.',
  rejected: 'The product was not deleted.',
};

type Props = {
  // As it is in the list, which can be out of date.
  product: Product;
  announce: Announce;
  // `wasMissing` is true when the product didn't exist any more.
  onDeleted: (wasMissing: boolean) => void;
  onCancel: (isListOld: boolean) => void;
};

export function DeleteProduct({ product: { id, name }, announce, onDeleted, onCancel }: Props) {
  return (
    <DeletePanel
      title={`Delete “${name}”?`}
      errorTexts={errorTexts}
      send={() => deleteProduct(id)}
      announce={announce}
      onDone={(result) => onDeleted(result === 'notFound')}
      onCancel={onCancel}
    >
      <p id="delete-rule">
        This can't be undone. Only a product without inventory entries can be deleted.
      </p>
    </DeletePanel>
  );
}
