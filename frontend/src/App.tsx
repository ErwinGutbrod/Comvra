import { useEffect, useState } from 'react';
import { getHealth, type Health } from './health.ts';

export function App() {
  const [health, setHealth] = useState<Health | 'Checking'>('Checking');

  useEffect(() => {
    const controller = new AbortController();
    void getHealth(controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setHealth(result);
      }
    });
    // StrictMode runs this effect twice. Left running, the first request would hold up the second.
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Convra</h1>
      <p role="status">API status: {health}</p>
    </main>
  );
}
