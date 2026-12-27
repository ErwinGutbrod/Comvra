import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { readApiUrl } from './apiUrl.ts';

export default defineConfig(({ command, mode }) => ({
  plugins: [react()],
  // Only the development server needs the API address; the build must not depend on it.
  server:
    command === 'serve'
      ? {
          port: 5173,
          strictPort: true,
          proxy: {
            '^/api/': {
              target: readApiUrl(mode, import.meta.dirname),
              changeOrigin: true,
              rewrite: (path) => path.replace(/^\/api/, ''),
            },
          },
        }
      : undefined,
}));
