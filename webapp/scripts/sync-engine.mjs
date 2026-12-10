// Copies the Veris engine (../src/*.ts) into lib/engine/ unchanged except for a header line.
// The app can't import ../src directly: OpenNext needs webapp/ to be the build root. Runs before
// every build (npm "prebuild"); the root test test/webapp-engine.test.ts fails if the copies drift.
//
// Usage (from webapp/): node scripts/sync-engine.mjs

import { readFileSync, writeFileSync } from 'node:fs';

export const ENGINE_FILES = ['types', 'csv', 'prices', 'validate', 'engine'];
export const HEADER = (name) => `// Generated from src/${name}.ts by webapp/scripts/sync-engine.mjs. Do not edit.\n`;

for (const name of ENGINE_FILES) {
  const source = readFileSync(new URL(`../../src/${name}.ts`, import.meta.url), 'utf8');
  writeFileSync(new URL(`../lib/engine/${name}.ts`, import.meta.url), HEADER(name) + source);
}
console.log(`Engine synced: ${ENGINE_FILES.join(', ')}`);
