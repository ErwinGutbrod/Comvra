import { useEffect, useRef, type ReactNode } from 'react';
import type { Answer, ItemCheck } from './api.ts';
import { usePagedList } from './usePagedList.ts';

type Texts = {
  loading: string;
  empty: string;
  error: string;
  // Without it, 404 is shown as an error.
  notFound?: string;
};

type Props<T> = {
  label: string;
  path: string;
  isItem: ItemCheck<T>;
  texts: Texts;
  announce: (message: string) => void;
  // The section scrolls sideways, so the keyboard must be able to reach it.
  scrolls?: boolean;
  children: (items: T[]) => ReactNode;
};

export function PagedList<T>({
  label,
  path,
  isItem,
  texts,
  announce,
  scrolls = false,
  children,
}: Props<T>) {
  const { page, pageCount, answer, goTo } = usePagedList(path, isItem);
  const section = useRef<HTMLElement>(null);
  const message = getMessage(answer, texts);

  useEffect(() => {
    announce(message);
    return () => announce('');
  }, [announce, message]);

  function tryAgain() {
    // The button disappears, so keep the keyboard position in this list.
    section.current?.focus();
    goTo(page);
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
            Previous
          </PageButton>
          <span>
            Page {page} of {pageCount}
          </span>
          <PageButton enabled={page < pageCount} onClick={() => goTo(page + 1)}>
            Next
          </PageButton>
        </div>
      )}
      {message && (
        <div className="message">
          <p>{message}</p>
          {message === texts.error && (
            <button type="button" onClick={tryAgain}>
              Try again
            </button>
          )}
        </div>
      )}
      {answer?.kind === 'ready' && answer.items.length > 0 && children(answer.items)}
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
