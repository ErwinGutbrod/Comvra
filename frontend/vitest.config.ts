import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts, so that tests don't read API_URL.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // React Testing Library needs it to clean up after each test. Tests still import what they use.
    globals: true,
    coverage: {
      include: ['src/**/*.{ts,tsx}', 'apiUrl.ts'],
      reporter: ['text', 'html'],
    },
  },
});
