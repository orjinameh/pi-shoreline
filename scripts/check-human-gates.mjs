import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '.next', 'coverage', 'playwright-report', 'test-results']);
const SKIP_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.ico', '.woff', '.woff2']);
const SECRET_KEY_NAMES = ['PI_API_KEY', 'PI_NETWORK_API' + '_KEY', 'PI_WALLET' + '_SEED', 'SESSION_SECRET'];
const ASSIGNMENT = /^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/;
const BEARER_TOKEN = /Bearer\s+[A-Za-z0-9._-]{16,}/;

function fail(reason) {
  console.error(`FAIL: ${reason}`);
  process.exitCode = 1;
}

function walk(directory) {
  const paths = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) paths.push(...walk(full));
    else if (entry.isFile() && !SKIP_EXTENSIONS.has(path.extname(entry.name))) paths.push(full);
  }
  return paths;
}

for (const file of walk(ROOT)) {
  let source;
  try {
    source = readFileSync(file, 'utf8');
  } catch (error) {
    continue;
  }
  const relative = path.relative(ROOT, file);
  if (BEARER_TOKEN.test(source)) fail(`${relative} contains a bearer token value`);
  for (const line of source.split(/\r?\n/)) {
    const assignment = ASSIGNMENT.exec(line.trim());
    if (assignment !== null && SECRET_KEY_NAMES.includes(assignment[1]) && assignment[2].trim() !== '') {
      fail(`${relative} contains a committed secret assignment`);
    }
  }
}

const envExamplePath = path.join(ROOT, '.env.example');
let envExample;
try {
  envExample = readFileSync(envExamplePath, 'utf8');
} catch (error) {
  fail('.env.example is missing');
}

if (envExample !== undefined) {
  for (const line of envExample.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const assignment = ASSIGNMENT.exec(trimmed);
    if (assignment === null) {
      fail(`.env.example line is not an env var NAME: ${trimmed}`);
    } else if (SECRET_KEY_NAMES.includes(assignment[1]) && assignment[2].trim() !== '') {
      fail(`.env.example must declare ${assignment[1]} as a name with an empty value`);
    }
  }
}

if (process.exitCode !== 1) console.log('PASS');
