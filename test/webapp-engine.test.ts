// The web app runs exact copies of the engine (webapp/lib/engine, made by webapp/scripts/sync-engine.mjs).
// This fails if a copy drifts from src/, so the app and the command line can't compute different numbers.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const ENGINE_FILES = ['types', 'csv', 'prices', 'validate', 'engine'];

test('webapp engine copies match src', () => {
  for (const name of ENGINE_FILES) {
    const source = readFileSync(`src/${name}.ts`, 'utf8');
    const copy = readFileSync(`webapp/lib/engine/${name}.ts`, 'utf8');
    const header = `// Generated from src/${name}.ts by webapp/scripts/sync-engine.mjs. Do not edit.\n`;
    assert.equal(copy, header + source, `webapp/lib/engine/${name}.ts differs from src/${name}.ts; run npm run sync-engine in webapp/`);
  }
});
