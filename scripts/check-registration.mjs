import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC = path.join(ROOT, 'docs/gates/pi-sandbox-accounts.md');
const HEADINGS = ['# Pi sandbox registration', '## Accounts', '## Development URL'];
const TOKEN_LIKE = /Bearer\s+[A-Za-z0-9._-]{16,}|[A-Za-z0-9_-]{32,}/;

function fail(reason) {
  console.error(`FAIL: ${reason}`);
  process.exitCode = 1;
}

let source;
try {
  source = readFileSync(DOC, 'utf8');
} catch (error) {
  fail('docs/gates/pi-sandbox-accounts.md is missing');
}

if (source !== undefined) {
  for (const heading of HEADINGS) {
    if (!source.split(/\r?\n/).includes(heading)) fail(`docs/gates/pi-sandbox-accounts.md is missing "${heading}"`);
  }
  if (TOKEN_LIKE.test(source)) fail('docs/gates/pi-sandbox-accounts.md contains a token-like string');
}

if (process.exitCode !== 1) console.log('PASS');
