// Guards the rules that every plugin in this folder must follow so that it works when it is
// copied into a DevNote and built by CI, which runs no `npm install`.
// Run from the repository root with: node --test plugins/
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it, mock } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const pluginsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'https://github.com/nucleus-eng/devnote-template/tree/main/plugins';

// Each entry: the plugin file that DevNotes list under `plugins:`, the files shipped beside it,
// and a small run that uses the plugin the way a build does.
const plugins = [
  {
    name: 'lorem',
    file: 'lorem/lorem.mjs',
    widgets: [],
    async exercise(plugin) {
      assert.equal(plugin.directives[0].run({ arg: '2' }).length, 2);
    },
  },
  {
    name: 'seqviz',
    file: 'seqviz/seqviz.mjs',
    widgets: ['seqviz/seqviz-widget.mjs'],
    fixture: 'seqviz/test/fixtures/mini.gb',
    async exercise(plugin, dir, fixture) {
      const [directive] = plugin.directives;
      const tree = { type: 'root', children: directive.run({ arg: fixture, options: {} }) };
      await plugin.transforms[0].plugin()(tree, { path: path.join(dir, 'main.md') });
      assert.equal(tree.children[0].type, 'anywidget');
      assert.equal(tree.children[0].model.seq.length, 60);
    },
  },
  {
    name: 'platemap',
    file: 'platemap/platemap.mjs',
    widgets: ['platemap/platemap-widget.mjs'],
    fixture: 'platemap/test/fixtures/plate.csv',
    async exercise(plugin, dir, fixture) {
      const [directive] = plugin.directives;
      const tree = { type: 'root', children: directive.run({ arg: fixture, options: {} }) };
      const quiet = mock.method(console, 'error', () => {});
      try {
        await plugin.transforms[0].plugin()(tree, { path: path.join(dir, 'main.md') });
      } finally {
        quiet.mock.restore();
      }
      assert.equal(tree.children[0].type, 'anywidget');
      assert.equal(tree.children[0].model.wells.length, 4);
    },
  },
];

const read = (rel) => readFileSync(path.join(pluginsDir, rel), 'utf8');

describe('plugin files that DevNotes copy', () => {
  for (const { name, file, widgets, fixture: fixtureRel, exercise } of plugins) {
    describe(name, () => {
      it('works from an empty folder that has no node_modules', async () => {
        // CI for DevNotes runs no `npm install`. A plugin that imports an npm package passes inside this
        // repository, where plugins/seqviz/node_modules exists, so run it in a folder outside the repository.
        const dir = mkdtempSync(path.join(tmpdir(), `plugin-${name}-`));
        const copy = (rel, as = path.basename(rel)) => {
          copyFileSync(path.join(pluginsDir, rel), path.join(dir, as));
          return path.join(dir, as);
        };
        const pluginFile = copy(file);
        for (const rel of widgets) copy(rel);
        const fixture = fixtureRel ? copy(fixtureRel) : undefined;
        const { default: plugin } = await import(pathToFileURL(pluginFile).href);
        await exercise(plugin, dir, fixture);
      });

      it('loads and exports a plugin with a directive', async () => {
        const { default: plugin } = await import(pathToFileURL(path.join(pluginsDir, file)).href);
        assert.equal(typeof plugin.name, 'string');
        assert.ok(plugin.directives.length >= 1);
      });

      it('names its source of truth and its version in the first lines', () => {
        for (const rel of [file, ...widgets]) {
          const head = read(rel).split('\n').slice(0, 6).join('\n');
          assert.ok(head.includes(`${REPO}/${name}`), `${rel}: missing the source-of-truth URL`);
          assert.match(head, /Version \d+\.\d+\.\d+/, `${rel}: missing a version`);
        }
      });

      it('ships its widget files beside it', () => {
        for (const rel of widgets) assert.ok(existsSync(path.join(pluginsDir, rel)), `${rel} is missing`);
      });

      it('is listed in plugins/README.md', () => {
        assert.ok(read('README.md').includes(`\`${name}\``), `plugins/README.md does not mention ${name}`);
      });
    });
  }
});
