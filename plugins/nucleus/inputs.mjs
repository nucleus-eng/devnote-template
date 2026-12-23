import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const INPUTS = [
  './nucleus.src.mjs',
  '../seqviz/seqviz.mjs',
  '../platemap/platemap.mjs',
  '../typst-grid/typst-grid.mjs',
  '../typst-fallbacks/typst-fallbacks.mjs',
];

export function inputsHash() {
  const hash = createHash('sha256');
  for (const file of INPUTS) hash.update(readFileSync(new URL(file, import.meta.url)));
  return hash.digest('hex');
}
