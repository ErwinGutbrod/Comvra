import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';
import type { Answer, ItemCheck } from './api.ts';
import { formatWholeNumber } from './format.ts';
import { usePagedList } from './usePagedList.ts';

// Announces a text, and returns a function that clears it if it is still the current one.
export type Announce = (text: string) => () => void;

export type PagedListHandle = {
  // Repeats the current page, or goes to the page that has the item with the id `pageOf`.
  // If that item doesn't exist, it repeats the current page. A quiet request doesn't announce
  // "Cargando…". By default, it is quiet when there is a `pageOf`.
  reload: (pageOf?: number, isQuiet?: boolean) => void;
};

type Texts = {
  loading: string;
  empty: string;
  error: string;
  // Without it, 404 is shown as an error.
  notFound?: string;
};

type Props<T> = {
  ref?: Ref<PagedListHandle>;
  label: string;
  path: string;
  isItem: ItemCheck<T>;
  texts: Texts;
  announce: Announce;
  // The section scrolls sideways, so the keyboard must be able to reach it.
  scrolls?: boolean;
  // `pageOf` is the id of the item that the list looked for, if any.
  children: (items: T[], pageOf?: number) => ReactNode;
};

export function PagedList<T>({
  ref,
  label,
  path,
  isItem,
  texts,
  announce,
  scrolls = false,
  children,
}: Props<T>) {
  const { page, pageOf, isQuiet, pageCount, answer, goTo, retry } = usePagedList(path, isItem);
  const section = useRef<HTMLElement>(null);
  const message = getMessage(answer, texts);

  // "Cargando…" would cut off the message about an item that was added, changed or deleted.
  const announcement = isQuiet && !answer ? '' : message;

  useImperativeHandle(ref, () => ({
    reload: (newPageOf, newIsQuiet = newPageOf !== undefined) => goTo(page, newPageOf, newIsQuiet),
  }));

  useEffect(() => (announcement ? announce(announcement) : undefined), [announce, announcement]);

  function tryAgain() {
    // The button disappears, so keep the keyboard position in this list.
    section.current?.focus();
    retry();
  }

  return (
    <section
      ref={section}
      className={scrolls ? 'scrolls' : undefined}
      aria-label={label}
      tabIndex={scrolls ? 0 : -1}
    >
      {pageCount > 1 && (
        <div className="paging">
          <PageButton enabled={page > 1} onClick={() => goTo(page - 1)}>
            Anterior
          </PageButton>
          <span>
            Página {formatWholeNumber(page)} de {formatWholeNumber(pageCount)}
          </span>
          <PageButton enabled={page < pageCount} onClick={() => goTo(page + 1)}>
            Siguiente
          </PageButton>
        </div>
      )}
      {message && (
        <div className="message">
          <p>{message}</p>
          {message === texts.error && (
            <button type="button" onClick={tryAgain}>
              Probar de nuevo
            </button>
          )}
        </div>
      )}
      {answer?.kind === 'ready' && answer.items.length > 0 && children(answer.items, pageOf)}
    </section>
  );
}

function getMessage(answer: Answer<unknown> | undefined, texts: Texts) {
  switch (answer?.kind) {
    case undefined:
      return texts.loading;
    case 'ready':
      return answer.items.length === 0 ? texts.empty : '';
    case 'notFound':
      return texts.notFound ?? texts.error;
    case 'error':
      return texts.error;
  }
}

type PageButtonProps = { enabled: boolean; onClick: () => void; children: string };

// With `disabled`, Chromium loses the keyboard position when the user reaches the last page.
function PageButton({ enabled, onClick, children }: PageButtonProps) {
  return (
    <button type="button" aria-disabled={!enabled} onClick={enabled ? onClick : undefined}>
      {children}
    </button>
  );
}
