import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Announce } from './PagedList.tsx';

const deletingText = 'Borrando…';

type Props<Result extends string, Failure extends Result> = {
  title: string;
  // The results that keep the panel open. Any other one closes it.
  errorTexts: Record<Failure, string>;
  send: () => Promise<Result>;
  announce: Announce;
  onDone: (result: Exclude<Result, Failure>) => void;
  // `isListOld` is true after an error, because the list can be out of date.
  onCancel: (isListOld: boolean) => void;
  // The element with the id `delete-rule` is read together with the title.
  children: ReactNode;
};

export function DeletePanel<Result extends string, Failure extends Result>({
  title,
  errorTexts,
  send,
  announce,
  onDone,
  onCancel,
  children,
}: Props<Result, Failure>) {
  const [error, setError] = useState<Failure>();
  const [isDeleting, setIsDeleting] = useState(false);
  // The state changes too late to stop a double click.
  const isBusy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorText = error && errorTexts[error];
  const status = isDeleting ? deletingText : errorText;

  // Not on a button, so that pressing Enter twice doesn't delete.
  useEffect(() => heading.current?.focus(), []);

  useEffect(() => (status ? announce(status) : undefined), [announce, status]);

  async function confirm() {
    if (isBusy.current) {
      return;
    }
    isBusy.current = true;
    setError(undefined);
    setIsDeleting(true);
    const result = await send();
    if (!(result in errorTexts)) {
      // Still busy: a click can arrive before the panel is removed.
      onDone(result as Exclude<Result, Failure>);
      return;
    }
    isBusy.current = false;
    setIsDeleting(false);
    setError(result as Failure);
  }

  function cancel() {
    if (!isBusy.current) {
      onCancel(error !== undefined);
    }
  }

  return (
    <div className="form" role="group" aria-labelledby="delete-title">
      <h2 ref={heading} id="delete-title" tabIndex={-1} aria-describedby="delete-rule">
        {title}
      </h2>
      {children}
      {errorText && <p className="error">{errorText}</p>}
      {/* With `disabled`, Chromium loses the keyboard position while deleting. */}
      <div className="buttons">
        <button type="button" aria-disabled={isDeleting} onClick={confirm}>
          {isDeleting ? deletingText : 'Borrar'}
        </button>
        <button type="button" aria-disabled={isDeleting} onClick={cancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
