import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

// Every Docker command names it, so the development database is never touched.
export const containerName = 'convra-e2e';

const repository = path.join(import.meta.dirname, '../..');
const results = path.join(import.meta.dirname, '../test-results');
const buildFolder = path.join(results, 'build');
const apiProject = path.join('backend', 'src', 'Convra.Api');

/** Starts an empty database with its tables, and builds the API. */
export default async function globalSetup() {
  run('docker', ['version'], 'Docker is needed. Install it, start it and run the tests again.');
  run('dotnet', ['--version'], 'The .NET 10 SDK is needed. Install it and run the tests again.');

  // The run before can have been cut off. Without the container, this does nothing.
  removeContainer();
  // Also after an error or Ctrl+C.
  process.once('exit', removeContainer);

  console.log('Starting the database. The first time, it downloads the image…');
  startDatabase();
  console.log('Building the API and applying the migrations…');
  buildApi();
  process.env.E2E_API_FOLDER = await copyApi();
}

function startDatabase() {
  // The workers and every command from here on also get these values.
  Object.assign(process.env, {
    POSTGRES_HOST: '127.0.0.1',
    POSTGRES_DB: 'convra',
    POSTGRES_USER: 'convra',
    POSTGRES_PASSWORD: randomUUID(),
  });
  run('docker', [
    'run',
    '--detach',
    `--name=${containerName}`,
    '--publish=127.0.0.1::5432',
    '--tmpfs=/var/lib/postgresql',
    '--env=POSTGRES_DB',
    '--env=POSTGRES_USER',
    '--env=POSTGRES_PASSWORD',
    'postgres:18',
  ]);
  const address = run('docker', ['port', containerName, '5432/tcp']).trim();
  process.env.POSTGRES_PORT = address.split(':').at(-1);

  // Over TCP, because the image first runs a temporary server that listens only on a socket.
  const isReady = 'pg_isready -h 127.0.0.1 -U convra -d convra';
  const wait = `until ${isReady}; do sleep 0.2; done`;
  run('docker', ['exec', containerName, 'timeout', '60', 'sh', '-c', wait]);
}

function buildApi() {
  Object.assign(process.env, {
    // Only in Development, the API reads `.env`. The second name has priority over the first.
    ASPNETCORE_ENVIRONMENT: 'Production',
    DOTNET_ENVIRONMENT: 'Production',
    // Moves `bin` and `obj`, because a running API locks its files on Windows.
    ArtifactsPath: buildFolder,
    // No build process stays behind.
    MSBUILDDISABLENODEREUSE: '1',
    UseSharedCompilation: 'false',
  });
  run('dotnet', ['tool', 'restore']);
  run('dotnet', ['build', apiProject]);
  run('dotnet', ['ef', 'database', 'update', '--no-build', '--project', apiProject]);
}

// An API that stayed after an earlier run locks only its own copy on Windows, not the build.
async function copyApi() {
  await mkdir(results, { recursive: true });
  for (const name of await readdir(results)) {
    if (name.startsWith('api-')) {
      await rm(path.join(results, name), { recursive: true, force: true }).catch(() => undefined);
    }
  }
  const copy = await mkdtemp(path.join(results, 'api-'));
  await cp(path.join(buildFolder, 'bin', 'Convra.Api', 'debug'), copy, { recursive: true });
  return copy;
}

function removeContainer() {
  spawnSync('docker', ['rm', '--force', containerName]);
}

// Without a shell, so that spaces in a path work the same on Windows and Linux.
function run(command: string, args: string[], help = '') {
  const { status, error, stdout, stderr } = spawnSync(command, args, {
    cwd: repository,
    encoding: 'utf8',
    maxBuffer: Infinity,
  });
  if (error || status !== 0) {
    const reason = error?.message ?? `${stdout}${stderr}`.trim();
    throw new Error([help, `"${command} ${args.join(' ')}" failed:`, reason].join('\n').trim());
  }
  return stdout;
}
