import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STAMP = '<!-- readme-schema: R1-web-app v1 -->';
const HEADINGS = [
  '# Pi Shoreline',
  '## Demo',
  '## What it does',
  '## Quickstart',
  '## Built at Pi Next Hackathon 2026',
  '## How it works',
  '## Tech stack',
  '## Run locally',
  '## Roadmap',
  '## License',
];

function fail(reason) {
  console.error(`FAIL: ${reason}`);
  process.exitCode = 1;
}

function outsideFences(source) {
  const visible = [];
  let fence = null;
  for (const line of source.split(/\r?\n/)) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line);
    if (marker !== null) {
      const character = marker[1][0];
      if (fence === null) fence = character;
      else if (character === fence) fence = null;
      continue;
    }
    if (fence === null) visible.push(line);
  }
  return visible;
}

let source;
try {
  source = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
} catch (error) {
  fail('README.md is missing (schema R1-web-app v1)');
}

if (source !== undefined) {
  const visible = outsideFences(source);
  const stamps = visible.filter((line) => line.trim() === STAMP).length;
  if (stamps !== 1) fail(`expected exactly one stamp "${STAMP}", found ${stamps}`);
  for (const heading of HEADINGS) {
    const count = visible.filter((line) => line === heading).length;
    if (count !== 1) fail(`expected exactly one literal heading "${heading}", found ${count}`);
  }
  if (process.exitCode !== 1) console.log('PASS');
}
