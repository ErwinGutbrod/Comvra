import { loadEnv } from 'vite';

const defaultApiUrl = 'http://localhost:5080';

/** Reads API_URL from the environment, then from the .env files in the directory. */
export function readApiUrl(mode: string, directory: string): string {
  const value = loadEnv(mode, directory, 'API_URL').API_URL ?? defaultApiUrl;
  if (!/^https?:\/\//i.test(value) || !URL.canParse(value)) {
    throw new Error(
      `API_URL must be an http:// or https:// address, for example ${defaultApiUrl}. ` +
        'Fix or remove it in the environment or in frontend/.env.local.',
    );
  }
  return new URL(value).href;
}
