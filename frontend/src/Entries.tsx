import { isEntry, type Product } from './api.ts';
import { formatDate, formatMoney, formatWholeNumber } from './format.ts';
import { PagedList } from './PagedList.tsx';

const texts = {
  loading: 'Loading entries…',
  empty: 'This product has no entries.',
  error: 'The entries could not be loaded.',
  notFound: 'This product no longer exists.',
};

type Props = { product: Product; announce: (message: string) => void };

export function Entries({ product, announce }: Props) {
  return (
    <PagedList
      label={`Entries of ${product.name}`}
      path={`/products/${product.id}/entries`}
      isItem={isEntry}
      texts={texts}
      announce={announce}
      scrolls
    >
      {(entries) => (
        <table className="entries">
          <thead>
            <tr>
              <th scope="col" className="number">
                Quantity
              </th>
              <th scope="col" className="number">
                Cost
              </th>
              <th scope="col" className="number">
                Price
              </th>
              <th scope="col">Expiry date</th>
              <th scope="col" className="text">
                Serial number
              </th>
              <th scope="col" className="text">
                Location
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="number">{formatWholeNumber(entry.quantity)}</td>
                <td className="number">{formatMoney(entry.cost)}</td>
                <td className="number">{formatMoney(entry.price)}</td>
                <td className="date">{entry.expiryDate ? formatDate(entry.expiryDate) : '-'}</td>
                <td>{entry.serialNumber || '-'}</td>
                <td>{entry.location || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </PagedList>
  );
}
