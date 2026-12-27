import { useEffect, useRef, useState } from 'react';
import { getProduct, type Product, type ProductAnswer } from './api.ts';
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
  const [attempt, setAttempt] = useState(1);
  // Undefined while loading.
  const [answer, setAnswer] = useState<ProductAnswer>();
  const title = useRef<HTMLHeadingElement>(null);
  const kind = answer?.kind ?? 'loading';
  const message = kind === 'ready' ? '' : texts[kind];

  useEffect(() => title.current?.focus(), []);

  useEffect(() => {
    const controller = new AbortController();
    void getProduct(id, controller.signal).then((newAnswer) => {
      if (!controller.signal.aborted) {
        setAnswer(newAnswer);
      }
    });
    return () => controller.abort();
  }, [id, attempt]);

  useEffect(() => (message ? announce(message) : undefined), [announce, message]);

  function tryAgain() {
    // The button disappears, so keep the keyboard position in the form.
    title.current?.focus();
    setAnswer(undefined);
    setAttempt(attempt + 1);
  }

  return (
    <>
      <h2 ref={title} tabIndex={-1}>
        Edit “{answer?.kind === 'ready' ? answer.product.name : name}”
      </h2>
      {answer?.kind === 'ready' ? (
        <ProductForm
          product={answer.product}
          announce={announce}
          onSaved={onSaved}
          onCancel={onCancel}
        />
      ) : (
        <div className="form">
          <p>{message}</p>
          <div className="buttons">
            {kind === 'error' && (
              <button type="button" onClick={tryAgain}>
                Try again
              </button>
            )}
            <button type="button" onClick={() => onCancel(kind === 'notFound')}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}
