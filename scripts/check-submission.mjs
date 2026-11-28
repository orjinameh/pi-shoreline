import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC = path.join(ROOT, 'docs/gates/submission-draft.md');

function fail(reason) {
  console.error(`FAIL: ${reason}`);
  process.exitCode = 1;
}

let source;
try {
  source = readFileSync(DOC, 'utf8');
} catch (error) {
  fail('docs/gates/submission-draft.md is missing');
}

if (source !== undefined) {
  const pending = source.split(/\r?\n/).filter((line) => line.includes('TBD-post-build:'));
  if (pending.length !== 0) fail(`docs/gates/submission-draft.md has ${pending.length} unresolved TBD-post-build lines`);
}

if (process.exitCode !== 1) console.log('PASS');
