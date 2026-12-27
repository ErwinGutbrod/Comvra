// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readApiUrl } from './apiUrl.ts';

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'convra-'));
  vi.stubEnv('API_URL', undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true });
});

const read = () => readApiUrl('development', directory);
const writeEnvLocal = (text: string) => writeFileSync(join(directory, '.env.local'), text);

describe('readApiUrl', () => {
  it('uses the local API by default', () => {
    expect(read()).toBe('http://localhost:5080/');
  });

  it('reads .env.local', () => {
    writeEnvLocal('API_URL=http://localhost:6000\n');
    expect(read()).toBe('http://localhost:6000/');
  });

  it('prefers the environment over .env.local', () => {
    writeEnvLocal('API_URL=http://localhost:6000\n');
    vi.stubEnv('API_URL', 'https://api.example.com');
    expect(read()).toBe('https://api.example.com/');
  });

  it('gives the same address with a trailing slash', () => {
    vi.stubEnv('API_URL', 'http://localhost:6000/');
    expect(read()).toBe('http://localhost:6000/');
  });

  it.each(['', 'localhost:5080', 'ftp://localhost', 'http://', 'not a url'])(
    'rejects "%s"',
    (value) => {
      vi.stubEnv('API_URL', value);
      expect(read).toThrow('API_URL');
    },
  );

  it('rejects an empty value in .env.local', () => {
    writeEnvLocal('API_URL=\n');
    expect(read).toThrow('API_URL');
  });
});
