import { deleteEntry, type Entry, type Product } from './api.ts';
import { DeletePanel } from './DeletePanel.tsx';
import { entryColumns } from './entryColumns.ts';
import type { Announce } from './PagedList.tsx';

const errorTexts = {
  unknown: 'The entry may or may not have been deleted. You can try again.',
  rejected: 'The entry was not deleted.',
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
      title={`Delete this entry of “${product.name}”?`}
      errorTexts={errorTexts}
      send={() => deleteEntry(product.id, entry.id)}
      announce={announce}
      onDone={onDone}
      onCancel={onCancel}
    >
      <div id="delete-rule">
        <dl>
          {entryColumns.map(({ title, text }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{text(entry) || '-'}</dd>
            </div>
          ))}
        </dl>
        <p>This can't be undone.</p>
      </div>
    </DeletePanel>
  );
}
