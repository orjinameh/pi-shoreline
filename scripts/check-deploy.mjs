import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC = path.join(ROOT, 'docs/gates/deployment.md');
const HEADINGS = ['# Deployment record', '## Live URL', '## Environment variables'];
const SECRET_KEY_NAMES = ['PI_API_KEY', 'PI_NETWORK_API' + '_KEY', 'PI_WALLET' + '_SEED', 'SESSION_SECRET'];
const ASSIGNMENT = /^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/;
const BEARER_TOKEN = /Bearer\s+[A-Za-z0-9._-]{16,}/;

function fail(reason) {
  console.error(`FAIL: ${reason}`);
  process.exitCode = 1;
}

let source;
try {
  source = readFileSync(DOC, 'utf8');
} catch (error) {
  fail('docs/gates/deployment.md is missing');
}

if (source !== undefined) {
  for (const heading of HEADINGS) {
    if (!source.split(/\r?\n/).includes(heading)) fail(`docs/gates/deployment.md is missing "${heading}"`);
  }
  if (BEARER_TOKEN.test(source)) fail('docs/gates/deployment.md contains a bearer token value');
  for (const line of source.split(/\r?\n/)) {
    const assignment = ASSIGNMENT.exec(line.trim());
    if (assignment !== null && SECRET_KEY_NAMES.includes(assignment[1]) && assignment[2].trim() !== '') {
      fail('docs/gates/deployment.md contains a secret value');
    }
  }
}

if (process.exitCode !== 1) console.log('PASS');
