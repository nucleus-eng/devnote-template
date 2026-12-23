// Bundles seqviz.src.mjs and its seqparse dependency into the single file seqviz.mjs,
// so a DevNote that uses {seqviz} needs no `npm install`. CI for DevNotes runs none.
//
//   npm run build         write seqviz.mjs
//   npm run build:check   exit 1 if the committed seqviz.mjs differs from a fresh build
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const VERSION = '1.1.0';
const header = `// {seqviz} plugin for MyST. GENERATED FILE: edit seqviz.src.mjs, then run \`npm run build\`.
// Source of truth: https://github.com/nucleus-eng/devnote-template/tree/main/plugins/seqviz
// Version ${VERSION}. Bundles seqparse (MIT), so it needs no npm install. Pair it with seqviz-widget.mjs.
`;

const result = await build({
  entryPoints: ['seqviz.src.mjs'],
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  write: false,
  logLevel: 'warning',
  // seqparse pulls in CommonJS code that requires Node built-ins such as `stream`.
  banner: {
    js: `${header}import { createRequire as __createRequire } from 'node:module';var require=__createRequire(import.meta.url);`,
  },
});

const output = result.outputFiles[0].text;
if (process.argv.includes('--check')) {
  const committed = readFileSync('seqviz.mjs', 'utf8');
  if (committed !== output) {
    console.error('seqviz.mjs is out of date. Run `npm run build` in plugins/seqviz and commit the result.');
    process.exit(1);
  }
  console.log('seqviz.mjs is up to date.');
} else {
  writeFileSync('seqviz.mjs', output);
  console.log(`Wrote seqviz.mjs (${(output.length / 1024).toFixed(0)} KB).`);
}
