import { useCallback, useRef, useState } from 'react';
import { Products } from './Products.tsx';

export function App() {
  const [message, setMessage] = useState({ id: 0, text: '' });
  const lastId = useRef(0);

  const announce = useCallback((text: string) => {
    const id = ++lastId.current;
    setMessage({ id, text });
    // A message that another one has replaced must not clear it.
    return () => setMessage((current) => (current.id === id ? { id: 0, text: '' } : current));
  }, []);

  return (
    <main>
      <h1>Convra</h1>
      {/* Always on the page: screen readers often skip a status that appears with its text. */}
      <p role="status" className="visually-hidden">
        {/* The key makes a new element, so that the same text is announced again. */}
        <span key={message.id}>{message.text}</span>
      </p>
      <Products announce={announce} />
    </main>
  );
}
