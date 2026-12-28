import { useEffect, useRef, useState } from 'react';
import { deleteProduct, type DeleteResult, type Product } from './api.ts';
import type { Announce } from './PagedList.tsx';

const deletingText = 'Deleting…';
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
  // `isListOld` is true after an error, because the list can be out of date.
  onCancel: (isListOld: boolean) => void;
};

export function DeleteProduct({ product: { id, name }, announce, onDeleted, onCancel }: Props) {
  const [error, setError] = useState<Exclude<DeleteResult, 'deleted' | 'notFound'>>();
  const [isDeleting, setIsDeleting] = useState(false);
  // The state changes too late to stop a double click.
  const isBusy = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const errorText = error && errorTexts[error];
  const status = isDeleting ? deletingText : errorText;

  // Not on a button, so that pressing Enter twice doesn't delete.
  useEffect(() => title.current?.focus(), []);

  useEffect(() => (status ? announce(status) : undefined), [announce, status]);

  async function confirm() {
    if (isBusy.current) {
      return;
    }
    isBusy.current = true;
    setError(undefined);
    setIsDeleting(true);
    const result = await deleteProduct(id);
    if (result === 'deleted' || result === 'notFound') {
      // Still busy: a click can arrive before the panel is removed.
      onDeleted(result === 'notFound');
      return;
    }
    isBusy.current = false;
    setIsDeleting(false);
    setError(result);
  }

  function cancel() {
    if (!isBusy.current) {
      onCancel(error !== undefined);
    }
  }

  return (
    <div className="form" role="group" aria-labelledby="delete-title">
      <h2 ref={title} id="delete-title" tabIndex={-1} aria-describedby="delete-rule">
        Delete “{name}”?
      </h2>
      <p id="delete-rule">
        This can't be undone. Only a product without inventory entries can be deleted.
      </p>
      {errorText && <p className="error">{errorText}</p>}
      {/* With `disabled`, Chromium loses the keyboard position while deleting. */}
      <div className="buttons">
        <button type="button" aria-disabled={isDeleting} onClick={confirm}>
          {isDeleting ? deletingText : 'Delete'}
        </button>
        <button type="button" aria-disabled={isDeleting} onClick={cancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
