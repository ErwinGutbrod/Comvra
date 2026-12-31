import type { Ref } from 'react';
import { isEntry, type Entry, type Product } from './api.ts';
import { describeEntry, entryColumns } from './entryColumns.ts';
import { PagedList, type Announce, type PagedListHandle } from './PagedList.tsx';

const texts = {
  loading: 'Cargando lotes…',
  empty: 'Este producto no tiene lotes.',
  error: 'No se pudieron cargar los lotes.',
  notFound: 'Este producto ya no existe.',
};

export type OpenEntry = (kind: 'editEntry' | 'deleteEntry', entry: Entry) => void;

type Props = {
  ref?: Ref<PagedListHandle>;
  product: Product;
  announce: Announce;
  // Without it, there are no "Editar" and "Borrar" buttons.
  onOpen?: OpenEntry;
};

export function Entries({ ref, product, announce, onOpen }: Props) {
  return (
    <PagedList
      ref={ref}
      label={`Lotes de ${product.name}`}
      path={`/products/${product.id}/entries`}
      isItem={isEntry}
      texts={texts}
      announce={announce}
      scrolls
    >
      {(entries, newId) => (
        <table className="entries">
          <thead>
            <tr>
              {entryColumns(entries[0].measure).map(({ title, headerClass }) => (
                <th key={title} scope="col" className={headerClass}>
                  {title}
                </th>
              ))}
              {onOpen && (
                <th scope="col">
                  <span className="visually-hidden">Acciones</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              // Not scrolled into view, which could hide the message next to "Agregar lote".
              <tr key={entry.id} className={entry.id === newId ? 'new' : undefined}>
                {entryColumns(entry.measure).map(({ title, cellClass, text }) => (
                  <td key={title} className={cellClass}>
                    {text(entry) || '-'}
                  </td>
                ))}
                {onOpen && <EntryButtons entry={entry} onOpen={onOpen} />}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </PagedList>
  );
}

function EntryButtons({ entry, onOpen }: { entry: Entry; onOpen: OpenEntry }) {
  const description = describeEntry(entry);
  return (
    <td className="actions">
      <button
        id={`editEntry-${entry.id}`}
        type="button"
        aria-label={`Editar lote: ${description}`}
        onClick={() => onOpen('editEntry', entry)}
      >
        Editar
      </button>
      <button
        id={`deleteEntry-${entry.id}`}
        type="button"
        aria-label={`Borrar lote: ${description}`}
        onClick={() => onOpen('deleteEntry', entry)}
      >
        Borrar
      </button>
    </td>
  );
}
