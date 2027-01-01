// Checks that Nx builds the website again when one of its files changes, and only then.
// A cache that is too eager would put an old website online.
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const PAGE = join(ROOT, 'dist/web/browser/index.html');
// One in the website, and one in a library that it uses.
const PROBES = ['apps/web/src', 'libs/identity/contract/src'];
const probeIn = (folder) => join(ROOT, folder, 'build-cache-probe.txt');
const FROM_CACHE = /\[(local|remote) cache\]|existing outputs match the cache/;

/** Builds the website, and says whether Nx took it from its cache. */
function buildIsCached() {
  const output = execFileSync('npx', ['nx', 'run', 'web:build', '--output-style=static'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return FROM_CACHE.test(output);
}

function expect(what, isTrue) {
  console.log(`${isTrue ? 'ok  ' : 'FAIL'} ${what}`);
  if (!isTrue) {
    process.exitCode = 1;
  }
}

try {
  buildIsCached();
  expect('an unchanged website comes from the cache', buildIsCached());

  rmSync(join(ROOT, 'dist/web'), { recursive: true, force: true });
  buildIsCached();
  expect('a website that was deleted is put back', existsSync(PAGE));

  // Git never sees these files: they are removed below, even when a check fails.
  for (const folder of PROBES) {
    writeFileSync(probeIn(folder), String(Date.now()));
    expect(`a changed file in ${folder} builds the website again`, !buildIsCached());
  }
} finally {
  for (const folder of PROBES) {
    rmSync(probeIn(folder), { force: true });
  }
}
