import { useEffect, useState } from 'react';
import { getPage, pageSize, type Answer, type ItemCheck } from './api.ts';

type Request = { page: number; pageOf?: number; isQuiet?: boolean };

// For another path, use a new component (with `key`), so that it starts at page 1.
export function usePagedList<T>(path: string, isItem: ItemCheck<T>) {
  // Each request is a new object, so repeating a page is also a new request.
  const [request, setRequest] = useState<Request>({ page: 1 });
  const [pageCount, setPageCount] = useState(1);
  const [last, setLast] = useState<{ request: Request; answer: Answer<T> }>();

  useEffect(() => {
    const controller = new AbortController();
    void getPage(path, request.page, isItem, controller.signal, request.pageOf).then((answer) => {
      if (controller.signal.aborted) {
        return;
      }
      if (answer.kind === 'ready') {
        const newPageCount = Math.max(1, Math.ceil(answer.totalCount / pageSize));
        setPageCount(newPageCount);
        if (answer.page > newPageCount) {
          setRequest({ ...request, page: newPageCount });
          return;
        }
      }
      setLast({ request, answer });
    });
    // StrictMode runs this effect twice. Left running, the first request would hold up the second.
    return () => controller.abort();
  }, [path, isItem, request]);

  // Undefined while loading.
  const answer = last?.request === request ? last.answer : undefined;

  return {
    page: answer?.kind === 'ready' ? answer.page : request.page,
    pageOf: request.pageOf,
    isQuiet: request.isQuiet,
    pageCount,
    answer,
    // With `pageOf`, goes to the page that has that item. `page` is used if the item doesn't exist.
    goTo: (page: number, pageOf?: number, isQuiet?: boolean) =>
      setRequest({ page, pageOf, isQuiet }),
    retry: () => setRequest({ page: request.page, pageOf: request.pageOf }),
  };
}
