// Tests the shipped plugin file (seqviz.mjs), not the source, so a stale or broken
// bundle fails here. Run from the repository root with: node --test plugins/
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, it, mock } from 'node:test';
import { fileURLToPath } from 'node:url';

import plugin from '../seqviz.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginDir = path.resolve(here, '..');
const mini = path.join(here, 'fixtures', 'mini.gb');
const miniText = readFileSync(mini, 'utf8');
const [directive] = plugin.directives;
const [transform] = plugin.transforms;

async function convert(arg, options = {}, vfile = { path: path.join(pluginDir, 'doc.md') }) {
  const tree = { type: 'root', children: directive.run({ arg, options }) };
  await transform.plugin()(tree, vfile);
  return tree.children[0];
}

function captureErrors() {
  return mock.method(console, 'error', () => {});
}

afterEach(() => mock.restoreAll());

describe('{seqviz} directive', () => {
  it('registers under the name seqviz', () => {
    assert.equal(directive.name, 'seqviz');
  });

  it('uses defaults when no options are given', () => {
    const [node] = directive.run({ arg: './a.gb', options: {} });
    assert.equal(node.type, 'block');
    assert.equal(node.kind, 'seqviz');
    assert.equal(node.data.file, './a.gb');
    assert.equal(node.data.viewer, 'both');
    assert.equal(node.data.height, '600px');
  });

  it('passes viewer and height options through', () => {
    const [node] = directive.run({ arg: './a.gb', options: { viewer: 'circular', height: '300px' } });
    assert.equal(node.data.viewer, 'circular');
    assert.equal(node.data.height, '300px');
  });
});

describe('{seqviz} transform with a local file', () => {
  it('rewrites the block into a native anywidget node', async () => {
    const node = await convert(mini, { viewer: 'linear', height: '250px' });
    assert.equal(node.type, 'anywidget');
    assert.equal(node.kind, undefined);
    assert.equal(node.data, undefined);
    assert.equal(node.children, undefined);
    assert.equal(typeof node.id, 'string');
    assert.equal(node.model.viewer, 'linear');
    assert.equal(node.model.height, '250px');
  });

  it('parses the sequence and annotations with seqparse', async () => {
    const { model } = await convert(mini);
    assert.equal(model.name, 'mini');
    assert.equal(model.seq.length, 60);
    assert.deepEqual(
      model.annotations.map(({ name, start, end }) => ({ name, start, end })),
      [
        { name: 'geneA', start: 0, end: 30 },
        { name: 'termB', start: 39, end: 55 },
      ],
    );
  });

  it('leaves the block unconverted and logs when the file is missing', async () => {
    const errors = captureErrors();
    const node = await convert(path.join(here, 'fixtures', 'does-not-exist.gb'));
    assert.equal(node.type, 'block');
    assert.equal(errors.mock.callCount(), 1);
    assert.match(String(errors.mock.calls[0].arguments[0]), /\[seqviz\] failed to load .*does-not-exist\.gb/);
  });
});

describe('{seqviz} widget path', () => {
  it('is relative to the document and points at a file that exists', async () => {
    const doc = path.join(pluginDir, '..', '..', 'devnotes', 'x', 'main.md');
    const { esm } = await convert(mini, {}, { path: doc });
    assert.equal(esm, '../../plugins/seqviz/seqviz-widget.mjs');
    assert.ok(existsSync(path.resolve(path.dirname(doc), esm)));
  });

  it('works for a document in the plugin folder', async () => {
    const { esm } = await convert(mini);
    assert.equal(esm, './seqviz-widget.mjs');
  });

  it('falls back to the working directory when the document path is unknown', async () => {
    const { esm } = await convert(mini, {}, null);
    assert.equal(path.resolve(process.cwd(), esm), path.join(pluginDir, 'seqviz-widget.mjs'));
  });
});

describe('{seqviz} transform with a URL', () => {
  const GITHUB_PAGE = 'https://github.com/nucleus-eng/DNA/blob/main/reporters/pOpen-amajLime.gb';
  const RAW = 'https://raw.githubusercontent.com/nucleus-eng/DNA/main/reporters/pOpen-amajLime.gb';

  function stubFetch(response) {
    return mock.method(globalThis, 'fetch', async () => response);
  }
  const ok = (text) => ({ ok: true, text: async () => text });

  it('rewrites a GitHub file page URL to the raw content URL', async () => {
    const fetchStub = stubFetch(ok(miniText));
    const node = await convert(GITHUB_PAGE);
    assert.equal(fetchStub.mock.calls[0].arguments[0], RAW);
    assert.equal(node.type, 'anywidget');
    assert.equal(node.model.seq.length, 60);
  });

  it('fetches a raw GitHub URL and any other URL unchanged', async () => {
    const fetchStub = stubFetch(ok(miniText));
    await convert(RAW);
    await convert('https://example.org/plasmids/a.gb');
    assert.equal(fetchStub.mock.calls[0].arguments[0], RAW);
    assert.equal(fetchStub.mock.calls[1].arguments[0], 'https://example.org/plasmids/a.gb');
  });

  it('leaves the block unconverted and logs the status on an HTTP error', async () => {
    stubFetch({ ok: false, status: 404, statusText: 'Not Found' });
    const errors = captureErrors();
    const node = await convert(GITHUB_PAGE);
    assert.equal(node.type, 'block');
    assert.match(String(errors.mock.calls[0].arguments[0]), /404 Not Found for https:\/\/raw\.githubusercontent\.com/);
  });
});
