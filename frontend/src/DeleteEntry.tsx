import { deleteEntry, type Entry, type Product } from './api.ts';
import { DeletePanel } from './DeletePanel.tsx';
import { entryColumns } from './entryColumns.ts';
import type { Announce } from './PagedList.tsx';

const errorTexts = {
  unknown: 'No sabemos si el lote se borró. Podés probar de nuevo.',
  rejected: 'El lote no se borró.',
};

type Props = {
  product: Product;
  // As it is in the list, which can be out of date.
  entry: Entry;
  announce: Announce;
  onDone: (result: 'deleted' | 'entryNotFound' | 'productNotFound') => void;
  onCancel: (isListOld: boolean) => void;
};

export function DeleteEntry({ product, entry, announce, onDone, onCancel }: Props) {
  return (
    <DeletePanel
      title={`¿Querés borrar este lote de “${product.name}”?`}
      errorTexts={errorTexts}
      send={() => deleteEntry(product.id, entry.id)}
      announce={announce}
      onDone={onDone}
      onCancel={onCancel}
    >
      <div id="delete-rule">
        <dl>
          {entryColumns(entry.measure).map(({ title, text }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{text(entry) || '-'}</dd>
            </div>
          ))}
        </dl>
        <p>Esto no se puede deshacer.</p>
      </div>
    </DeletePanel>
  );
}
