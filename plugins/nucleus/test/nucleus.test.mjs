import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inputsHash } from '../inputs.mjs';
import bundle from '../nucleus.mjs';

test('nucleus.mjs was rebuilt after the last plugin edit', () => {
  const built = readFileSync(new URL('../nucleus.mjs', import.meta.url), 'utf8');
  assert.ok(built.includes(`// inputs: ${inputsHash()}\n`), 'run plugins/nucleus/build.mjs');
});

test('the bundle holds every plugin', () => {
  assert.deepEqual(bundle.directives.map((d) => d.name).sort(), ['platemap', 'seqviz']);
  assert.equal(bundle.transforms.length, 4);
});
