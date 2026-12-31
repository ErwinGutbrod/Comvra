import { useCallback, useEffect } from 'react';
import { getProduct, type Product } from './api.ts';
import { formatQuantity } from './format.ts';
import type { Announce } from './PagedList.tsx';
import { useLoaded } from './useLoaded.ts';

const texts = {
  loading: 'Cargando…',
  notFound: 'Este producto ya no existe.',
  error: 'No se pudo cargar el stock.',
};

type Props = {
  productId: number;
  announce: Announce;
  // Must be the same function in every render.
  onLoaded: (product: Product) => void;
  // The button disappears, so the keyboard position must move.
  onTryAgain: () => void;
};

// The total after a change in the entries, when the one in the list is old. For another change, use
// a new component (with `key`), so that a late answer can't replace a newer one.
export function Total({ productId, announce, onLoaded, onTryAgain }: Props) {
  const load = useCallback((signal: AbortSignal) => getProduct(productId, signal), [productId]);
  const { answer, retry } = useLoaded(load);
  const kind = answer?.kind ?? 'loading';
  const isError = kind === 'error';
  const product = answer?.kind === 'ready' ? answer.product : undefined;

  useEffect(() => {
    if (product) {
      onLoaded(product);
    }
  }, [onLoaded, product]);

  // Only the error: "Cargando…" would cut off the message about the change.
  useEffect(() => (isError ? announce(texts.error) : undefined), [announce, isError]);

  if (product) {
    return formatQuantity(product.totalQuantity, product.measure);
  }
  return (
    <div className="total-message">
      <p>{texts[kind as keyof typeof texts]}</p>
      {isError && (
        <button
          type="button"
          onClick={() => {
            onTryAgain();
            retry();
          }}
        >
          Probar de nuevo
        </button>
      )}
    </div>
  );
}
