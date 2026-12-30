import { deleteProduct, type Product } from './api.ts';
import { DeletePanel } from './DeletePanel.tsx';
import type { Announce } from './PagedList.tsx';

const errorTexts = {
  hasEntries:
    'Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan.',
  unknown: 'No sabemos si el producto se borró. Podés probar de nuevo.',
  rejected: 'El producto no se borró.',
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
      title={`¿Querés borrar “${name}”?`}
      errorTexts={errorTexts}
      send={() => deleteProduct(id)}
      announce={announce}
      onDone={(result) => onDeleted(result === 'notFound')}
      onCancel={onCancel}
    >
      <p id="delete-rule">
        Esto no se puede deshacer. Solo se puede borrar un producto que no tenga lotes.
      </p>
    </DeletePanel>
  );
}
