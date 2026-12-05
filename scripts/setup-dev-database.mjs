// Creates a development database for apps/web and loads your data into it.
// Usage: yarn db:setup [--production]
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { finished } from 'node:stream/promises';
import { parseArgs, parseEnv } from 'node:util';

const NEON_PROJECT_NAME = "vera-voice-enhanced-reading-assistant";
const NEON_CLI = "neon@9";
const FIRST_INSTALL_COMMAND = "YARN_ENABLE_IMMUTABLE_INSTALLS=false yarn install";
const ENV_FILE = 'apps/web/.env';
const AFTER_RESTORE_DIR = "db/after-restore";
const DATABASE_DUMP_FOLDER = "database";
const PROJECT_ROOT = join(import.meta.dirname, '..');
const IS_WINDOWS = process.platform === 'win32';
// "neon claim create" links the project root to the new database here, and
// refuses to create another while the link exists.
const NEON_LINK_FILE = '.neon';
const UNLINK_INSTRUCTIONS =
  'run "npx ' + NEON_CLI + ' claim delete --yes" in the project root, which deletes the unclaimed database' +
  ' and removes ' + NEON_LINK_FILE + ' (if you claimed it, delete ' + NEON_LINK_FILE + ' instead)';

// pg_dump's psql-only lines: \restrict <key> near the top and \unrestrict <key>
// at the end, which guard psql against meta-commands hidden in the data.
// Nothing here runs meta-commands, so they are skipped.
const RESTRICT_LINE = /^\\(un)?restrict ([A-Za-z0-9]+)$/;
const COPY_FROM_STDIN = /^COPY .+ FROM stdin;$/;
// pg_dump starts every object with this header, right after a line that is
// just "--", so SQL can be sent in pieces that end before one instead of as
// one huge query.
const OBJECT_HEADER = /^-- (?:Data for )?Name: .*; Type: .*; Schema: .*; Owner: .*$/;
const MAX_QUERY_BYTES = 1024 * 1024;

class LoadError extends Error {
  constructor({ line, cause }) {
    super(cause.message);
    this.file = null;
    this.line = line;
    this.detail = cause.where || cause.detail || null;
  }
}

async function pathExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function readEnvFile() {
  try {
    return parseEnv(await readFile(join(PROJECT_ROOT, ENV_FILE), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {};
    }
    throw error;
  }
}

function createNeonDatabase() {
  const args = ['--yes', NEON_CLI, 'claim', 'create', '--file', ENV_FILE];
  if (NEON_PROJECT_NAME) {
    args.push('--project-name', NEON_PROJECT_NAME);
  }
  // npx may need your npm and proxy settings, and the Neon CLI saves the new
  // project's credentials in your credential store, so it gets your full
  // environment. Windows only runs npx.cmd through a shell; every argument
  // above is a fixed, shell-safe word.
  const result = spawnSync(IS_WINDOWS ? 'npx.cmd' : 'npx', args, {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    shell: IS_WINDOWS,
  });
  return result.status === 0;
}

async function importDatabaseDriver() {
  try {
    const [pg, copyStreams] = await Promise.all([import('pg'), import('pg-copy-streams')]);
    return { Client: pg.default.Client, copyFrom: copyStreams.default.from };
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') {
      return null;
    }
    throw error;
  }
}

function withoutCarriageReturn(line) {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

// Split on \n only: readline would also split on a lone \r inside a string
// literal and change it. A trailing \r is dropped because a dump saved with
// Windows line endings has one on every line; pg_dump itself writes \r in
// data as an escape, never raw.
async function* readLines(path) {
  let rest = '';
  for await (const chunk of createReadStream(path, { encoding: 'utf8' })) {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop();
    yield* lines.map(withoutCarriageReturn);
  }
  if (rest !== '') {
    yield withoutCarriageReturn(rest);
  }
}

// pg 8 treats sslmode=require (what the Neon CLI writes) as verify-full but
// prints a security warning about it. Neon's certificates are publicly
// trusted, so ask for verify-full directly.
function withVerifiedSsl(databaseUrl) {
  const url = new URL(databaseUrl);
  if (['prefer', 'require', 'verify-ca'].includes(url.searchParams.get('sslmode'))) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.toString();
}

function lineOfPosition(text, position) {
  return text.slice(0, Math.max(0, Number(position) - 1)).split('\n').length - 1;
}

async function runQuery({ client, lines, firstLine }) {
  const text = lines.join('\n');
  if (text.trim() === '') {
    return;
  }
  try {
    await client.query(text);
  } catch (error) {
    const offset = error.position ? lineOfPosition(text, error.position) : 0;
    throw new LoadError({ line: firstLine + offset, cause: error });
  }
}

// A failed COPY closes the stream without draining it; the error itself is
// picked up by the stream's error listener.
async function waitForDrain(stream) {
  const controller = new AbortController();
  const { signal } = controller;
  await Promise.race([once(stream, 'drain', { signal }), once(stream, 'close', { signal })])
    .catch(() => {})
    .finally(() => controller.abort());
}

// Sends the SQL between COPY blocks as multi-statement queries, which
// Postgres parses itself (function bodies, dollar quoting), and streams each
// COPY block's rows to the server like psql does.
async function loadSqlFile({ client, copyFrom, file }) {
  let lineNumber = 0;
  let restrictKey = null;
  let pending = [];
  let pendingBytes = 0;
  let pendingFirstLine = 1;
  let copy = null;
  let copyFirstLine = 0;
  let copyError = null;

  const flush = async () => {
    const lines = pending;
    pending = [];
    pendingBytes = 0;
    await runQuery({ client, lines, firstLine: pendingFirstLine });
  };

  for await (const line of readLines(join(PROJECT_ROOT, file))) {
    lineNumber += 1;
    if (copy !== null) {
      if (copyError !== null) {
        break;
      }
      if (line === '\\.') {
        copy.end();
        await finished(copy).catch((error) => {
          copyError = error;
        });
        if (copyError !== null) {
          break;
        }
        copy = null;
      } else if (!copy.write(line + '\n')) {
        await waitForDrain(copy);
      }
      continue;
    }
    const restrict = RESTRICT_LINE.exec(line);
    if (restrict !== null) {
      const [, un, key] = restrict;
      if (!un && restrictKey === null) {
        restrictKey = key;
        continue;
      }
      if (un && key === restrictKey) {
        continue;
      }
    }
    if (COPY_FROM_STDIN.test(line)) {
      await flush();
      copy = client.query(copyFrom(line.slice(0, -1)));
      copyFirstLine = lineNumber;
      copy.on('error', (error) => {
        copyError = error;
      });
      continue;
    }
    if (pendingBytes >= MAX_QUERY_BYTES && pending.at(-1) === '--' && OBJECT_HEADER.test(line)) {
      const headerStart = pending.pop();
      await flush();
      pendingFirstLine = lineNumber - 1;
      pending.push(headerStart);
    }
    if (pending.length === 0) {
      pendingFirstLine = lineNumber;
    }
    pending.push(line);
    pendingBytes += line.length + 1;
  }

  if (copyError !== null) {
    throw new LoadError({ line: copyFirstLine, cause: copyError });
  }
  if (copy !== null) {
    copy.destroy();
    throw new LoadError({
      line: copyFirstLine,
      cause: new Error('The file ends in the middle of this COPY block. Download the dump again.'),
    });
  }
  await flush();
}

async function loadSqlFiles({ driver, databaseUrl, files }) {
  // PG* variables in your shell would otherwise fill in anything the URL
  // leaves out, such as PGOPTIONS changing search_path.
  for (const name of Object.keys(process.env)) {
    if (name.startsWith('PG')) {
      delete process.env[name];
    }
  }
  for (const file of files) {
    console.log('\nLoading ' + file + '...');
    // A fresh session per file, like psql, so settings a dump makes (such as
    // an empty search_path) don't leak into the after-restore scripts.
    const client = new driver.Client({ connectionString: withVerifiedSsl(databaseUrl) });
    try {
      await client.connect();
      await loadSqlFile({ client, copyFrom: driver.copyFrom, file });
    } catch (error) {
      const loadError = error instanceof LoadError ? error : new LoadError({ line: null, cause: error });
      loadError.file = file;
      throw loadError;
    } finally {
      await client.end();
    }
  }
}

// A code export that includes the database has its dumps in
// database/<folder>/; the separate database export is unzipped by hand, so
// its dump is wherever the user put it, which the docs say is the root.
async function findDumpFiles(dumpFile) {
  if (await pathExists(join(PROJECT_ROOT, dumpFile))) {
    return [dumpFile];
  }
  const dumpFolder = join(PROJECT_ROOT, DATABASE_DUMP_FOLDER);
  if (!(await pathExists(dumpFolder))) {
    return [];
  }
  const candidates = (await readdir(dumpFolder, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => DATABASE_DUMP_FOLDER + '/' + entry.name + '/' + dumpFile);
  const found = await Promise.all(candidates.map((path) => pathExists(join(PROJECT_ROOT, path))));
  return candidates.filter((_, index) => found[index]).sort();
}

async function sqlFilesToLoad(dumpFile) {
  const afterRestoreDir = join(PROJECT_ROOT, AFTER_RESTORE_DIR);
  const afterRestoreScripts = (await pathExists(afterRestoreDir))
    ? (await readdir(afterRestoreDir))
        .filter((name) => name.endsWith('.sql'))
        .sort()
        .map((name) => AFTER_RESTORE_DIR + '/' + name)
    : [];
  return [dumpFile, ...afterRestoreScripts];
}

function printClaimReminder(production) {
  console.log(
    '\nThis Neon database is free and is deleted after 72 hours unless you claim it.' +
      (production
        ? ' Claim it before you publish: run "npx ' + NEON_CLI + ' claim accept" in the project root and sign in to Neon.' +
          ' Claiming resets the database password, so copy the new pooled connection string from the Neon console into' +
          " your host's DATABASE_URL (and DATABASE_URL_UNPOOLED, if you use it)."
        : ' To keep it, run "npx ' + NEON_CLI + ' claim accept" in the project root and sign in to Neon.' +
          ' Claiming resets the database password, so copy the new connection string from the Neon console into ' +
          ENV_FILE + ' afterwards.')
  );
}

async function main() {
  const { values } = parseArgs({ options: { production: { type: 'boolean', default: false } } });
  const dumpFile = values.production ? 'production.sql' : 'development.sql';

  if ((await readEnvFile()).DATABASE_URL) {
    console.error(
      ENV_FILE + ' already sets DATABASE_URL, so no new database was created.' +
        ' To create a fresh development database, remove DATABASE_URL (and DATABASE_URL_UNPOOLED, if present) from ' +
        ENV_FILE + ' and run "yarn db:setup" again. To load ' + dumpFile +
        ' into your existing database instead, see the Database section of MIGRATION.md.'
    );
    return 1;
  }

  if (await pathExists(join(PROJECT_ROOT, NEON_LINK_FILE))) {
    console.error(
      NEON_LINK_FILE + ' already links this project to a Neon database, probably from an earlier' +
        ' "yarn db:setup", so no new database was created. To start over, ' + UNLINK_INSTRUCTIONS +
        ', then run "yarn db:setup" again.'
    );
    return 1;
  }

  const dumpFiles = await findDumpFiles(dumpFile);
  if (dumpFiles.length > 1) {
    console.error(
      'Found more than one ' + dumpFile + ', one per database:\n\n' +
        dumpFiles.map((path) => '  ' + path).join('\n') +
        '\n\nCopy the one you want to the project root and run "yarn db:setup" again.'
    );
    return 1;
  }
  const [foundDumpFile] = dumpFiles;
  if (foundDumpFile === undefined) {
    console.error(
      'No ' + dumpFile + ' in the project root or ' + DATABASE_DUMP_FOLDER + '/, so no database was created.' +
        ' Download the database export from your project in Anything (Database, then Export database),' +
        ' put ' + dumpFile + ' in the project root, and run "yarn db:setup" again.'
    );
    return 1;
  }
  const driver = await importDatabaseDriver();
  if (driver === null) {
    console.error(
      'The database driver is not installed yet, so no database was created. Run "' + FIRST_INSTALL_COMMAND +
        '" in the project root, then run "yarn db:setup" again.'
    );
    return 1;
  }

  console.log('Creating a free Neon Postgres database (no account needed)...');
  if (!createNeonDatabase()) {
    console.error('\nCould not create the database. Check the Neon CLI output above and try again.');
    return 1;
  }
  const env = await readEnvFile();
  const databaseUrl = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('\nThe Neon CLI finished but did not write DATABASE_URL to ' + ENV_FILE + '.');
    return 1;
  }
  console.log('\nSaved the database connection to ' + ENV_FILE + '.');

  try {
    await loadSqlFiles({ driver, databaseUrl, files: await sqlFilesToLoad(foundDumpFile) });
  } catch (error) {
    if (!(error instanceof LoadError)) {
      throw error;
    }
    const where = error.line === null ? error.file : error.file + ', line ' + error.line;
    console.error(
      '\nLoading ' + where + ' failed: ' + error.message +
        (error.detail ? ' (' + error.detail + ')' : '') +
        '\nTo start over, ' + UNLINK_INSTRUCTIONS + ', remove DATABASE_URL and' +
        ' DATABASE_URL_UNPOOLED from ' + ENV_FILE + ', and run "yarn db:setup" again.'
    );
    printClaimReminder(values.production);
    return 1;
  }

  console.log(
    values.production
      ? '\nYour production database is ready.'
      : '\nYour development database is ready. Start the web app with: cd apps/web && yarn dev'
  );
  printClaimReminder(values.production);
  return 0;
}

process.exitCode = await main();
