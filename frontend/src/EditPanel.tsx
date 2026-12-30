import { useEffect, useRef, type ReactNode } from 'react';
import type { Announce } from './PagedList.tsx';
import { useLoaded } from './useLoaded.ts';

type Answer = { kind: string };
type Ready<T> = Extract<T, { kind: 'ready' }>;

type Props<T extends Answer> = {
  // `ready` is undefined until the values are loaded.
  title: (ready?: Ready<T>) => string;
  // Must be the same function in every render.
  load: (signal: AbortSignal) => Promise<T>;
  texts: Record<Exclude<T['kind'], 'ready'> | 'loading' | 'error', string>;
  announce: Announce;
  onCancel: (isListOld: boolean) => void;
  // The form.
  children: (ready: Ready<T>) => ReactNode;
};

// Loads the values that are saved now, and then shows the form to change them.
export function EditPanel<T extends Answer>({
  title,
  load,
  texts,
  announce,
  onCancel,
  children,
}: Props<T>) {
  const { answer, retry } = useLoaded(load);
  const heading = useRef<HTMLHeadingElement>(null);
  const ready = answer?.kind === 'ready' ? (answer as Ready<T>) : undefined;
  const kind = (answer?.kind ?? 'loading') as keyof typeof texts;
  const message = ready ? '' : texts[kind];

  useEffect(() => heading.current?.focus(), []);

  useEffect(() => (message ? announce(message) : undefined), [announce, message]);

  function tryAgain() {
    // The button disappears, so keep the keyboard position in the form.
    heading.current?.focus();
    retry();
  }

  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        {title(ready)}
      </h2>
      {ready ? (
        children(ready)
      ) : (
        <div className="form">
          <p>{message}</p>
          <div className="buttons">
            {kind === 'error' && (
              <button type="button" onClick={tryAgain}>
                Probar de nuevo
              </button>
            )}
            {/* Any other answer means that the item no longer exists. */}
            <button type="button" onClick={() => onCancel(kind !== 'loading' && kind !== 'error')}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
