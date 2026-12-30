import { useCallback } from 'react';
import { getEntry, type Entry, type Product } from './api.ts';
import { EditPanel } from './EditPanel.tsx';
import { EntryForm } from './EntryForm.tsx';
import type { Announce } from './PagedList.tsx';

const texts = {
  loading: 'Cargando el lote…',
  entryNotFound: 'Este lote ya no existe.',
  productNotFound: 'Este producto ya no existe.',
  error: 'No se pudo cargar el lote.',
};

type Props = {
  product: Product;
  entryId: number;
  announce: Announce;
  onSaved: (entry: Entry) => void;
  onCancel: (isListOld: boolean) => void;
};

export function EditEntry({ product, entryId, announce, onSaved, onCancel }: Props) {
  const load = useCallback(
    (signal: AbortSignal) => getEntry(product.id, entryId, signal),
    [product.id, entryId],
  );
  return (
    <EditPanel
      title={() => `Editar lote de “${product.name}”`}
      load={load}
      texts={texts}
      announce={announce}
      onCancel={onCancel}
    >
      {({ entry }) => (
        <EntryForm
          product={product}
          entry={entry}
          announce={announce}
          onSaved={onSaved}
          onCancel={onCancel}
        />
      )}
    </EditPanel>
  );
}
