import { useEffect, useState } from 'react';
import { getHealth, type Health } from './health.ts';

export function App() {
  const [health, setHealth] = useState<Health | 'Checking'>('Checking');

  useEffect(() => {
    void getHealth().then(setHealth);
  }, []);

  return (
    <main>
      <h1>Convra</h1>
      <p role="status">API status: {health}</p>
    </main>
  );
}
