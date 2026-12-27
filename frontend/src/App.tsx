import { useState } from 'react';
import { Products } from './Products.tsx';

export function App() {
  const [message, setMessage] = useState('');

  return (
    <main>
      <h1>Convra</h1>
      {/* Always on the page: screen readers often skip a status that appears with its text. */}
      <p role="status" className="visually-hidden">
        {message}
      </p>
      <Products announce={setMessage} />
    </main>
  );
}
