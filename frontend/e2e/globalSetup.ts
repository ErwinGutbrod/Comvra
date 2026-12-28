import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const composeFile = path.join(import.meta.dirname, '../../compose.yaml');

/** Starts the full app from its images, with its own empty database and free ports. */
export default function globalSetup() {
  run('docker', ['version'], 'Docker is needed. Install it, start it and run the tests again.');

  // The workers and every command from here on also get these values.
  Object.assign(process.env, {
    // Without this, Compose reads the developer's `.env`.
    COMPOSE_DISABLE_ENV_FILE: '1',
    POSTGRES_PASSWORD: randomUUID(),
    // 0 is any free port.
    POSTGRES_PORT: '0',
    WEB_PORT: '0',
  });

  // The run before can have been cut off.
  compose('down', '--volumes', '--remove-orphans');
  // Also after an error or Ctrl+C.
  process.once('exit', () => {
    spawnSync('docker', composeArgs('down', '--volumes', '--remove-orphans', '--rmi', 'local'));
  });

  console.log('Building the images and starting the app. The first time, it takes some minutes…');
  try {
    compose('up', '--detach', '--build', '--wait');
  } catch (error) {
    // The reason is often only here, for example why a migration failed.
    console.error(compose('logs', '--no-color', '--tail=50'));
    throw error;
  }
  process.env.E2E_WEB_URL = `http://${compose('port', 'web', '8080').trim()}`;
}

/** Runs a Docker Compose command on the app of the tests, never on the one of the developer. */
export function compose(...args: string[]) {
  return run('docker', composeArgs(...args));
}

const composeArgs = (...args: string[]) => [
  'compose',
  `--file=${composeFile}`,
  '--project-name=convra-e2e',
  '--profile=app',
  ...args,
];

// Without a shell, so that spaces in a path work the same on Windows and Linux.
function run(command: string, args: string[], help = '') {
  const { status, error, stdout, stderr } = spawnSync(command, args, {
    encoding: 'utf8',
    maxBuffer: Infinity,
  });
  if (error || status !== 0) {
    const reason = error?.message ?? `${stdout}${stderr}`.trim();
    throw new Error([help, `"${command} ${args.join(' ')}" failed:`, reason].join('\n').trim());
  }
  return stdout;
}
