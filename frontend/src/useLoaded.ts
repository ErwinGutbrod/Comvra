import { useEffect, useState } from 'react';

// `load` must be the same function in every render, because a new one loads again.
export function useLoaded<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(1);
  // Undefined while loading.
  const [answer, setAnswer] = useState<T>();

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then((newAnswer) => {
      if (!controller.signal.aborted) {
        setAnswer(newAnswer);
      }
    });
    return () => controller.abort();
  }, [load, attempt]);

  function retry() {
    setAnswer(undefined);
    setAttempt(attempt + 1);
  }

  return { answer, retry };
}
