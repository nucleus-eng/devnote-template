// Writes nucleus.mjs, the one file a DevNote loads. Uses the esbuild that
// plugins/seqviz installs: run `npm ci` there, then `node ../nucleus/build.mjs`.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { inputsHash } from './inputs.mjs';

const { build } = createRequire(new URL('../seqviz/package.json', import.meta.url))('esbuild');
const here = (file) => fileURLToPath(new URL(file, import.meta.url));

await build({
  entryPoints: [here('./nucleus.src.mjs')],
  outfile: here('./nucleus.mjs'),
  absWorkingDir: here('.'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'error',
  banner: {
    js: `// GENERATED FILE: every DevNote plugin in one. Do not edit; run plugins/nucleus/build.mjs.\n// inputs: ${inputsHash()}`,
  },
});
