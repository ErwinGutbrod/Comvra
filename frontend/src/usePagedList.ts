import { useEffect, useState } from 'react';
import { getPage, pageSize, type Answer, type ItemCheck } from './api.ts';

// For another path, use a new component (with `key`), so that it starts at page 1.
export function usePagedList<T>(path: string, isItem: ItemCheck<T>) {
  // Each request is a new object, so repeating a page is also a new request.
  const [request, setRequest] = useState({ page: 1 });
  const [pageCount, setPageCount] = useState(1);
  const [last, setLast] = useState<{ request: object; answer: Answer<T> }>();

  useEffect(() => {
    const controller = new AbortController();
    void getPage(path, request.page, isItem, controller.signal).then((answer) => {
      if (controller.signal.aborted) {
        return;
      }
      if (answer.kind === 'ready') {
        const newPageCount = Math.max(1, Math.ceil(answer.totalCount / pageSize));
        setPageCount(newPageCount);
        if (request.page > newPageCount) {
          setRequest({ page: newPageCount });
          return;
        }
      }
      setLast({ request, answer });
    });
    // StrictMode runs this effect twice. Left running, the first request would hold up the second.
    return () => controller.abort();
  }, [path, isItem, request]);

  return {
    page: request.page,
    pageCount,
    // Undefined while loading.
    answer: last?.request === request ? last.answer : undefined,
    goTo: (page: number) => setRequest({ page }),
  };
}
