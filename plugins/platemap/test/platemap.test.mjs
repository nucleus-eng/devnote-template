// Run from the repository root with: node --test plugins/
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, mock } from 'node:test';
import { fileURLToPath } from 'node:url';

import plugin from '../platemap.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginDir = path.resolve(here, '..');
const plate = path.join(here, 'fixtures', 'plate.csv');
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

const logged = (errors) => errors.mock.calls.map((c) => String(c.arguments[0]));

afterEach(() => mock.restoreAll());

describe('{platemap} directive', () => {
  it('registers under the name platemap', () => {
    assert.equal(directive.name, 'platemap');
  });

  it('uses the default height and sets no label', () => {
    const [node] = directive.run({ arg: './p.csv', options: {} });
    assert.equal(node.kind, 'platemap');
    assert.equal(node.data.height, '560px');
    assert.equal(node.identifier, undefined);
  });

  it('turns a label into a lower-case identifier without quotes', () => {
    const [node] = directive.run({ arg: './p.csv', options: { label: 'My "Plate" Map' } });
    assert.equal(node.identifier, 'my plate map');
    assert.equal(node.label, 'My "Plate" Map');
  });
});

describe('{platemap} transform', () => {
  it('rewrites the block into a native anywidget node', async () => {
    captureErrors();
    const node = await convert(plate, { height: '300px' });
    assert.equal(node.type, 'anywidget');
    assert.equal(node.kind, undefined);
    assert.equal(node.data, undefined);
    assert.equal(node.model.experiment, 'Exp1');
    assert.equal(node.model.height, '300px');
  });

  it('reads wells, infers a 96-well plate, and skips an unreadable well', async () => {
    const errors = captureErrors();
    const { model } = await convert(plate);
    assert.equal(model.plateSize, 96);
    assert.deepEqual(
      model.wells.map(({ row, col, name, type }) => `${row}${col} ${name} (${type})`),
      ['A1 blank (Negative control)', 'A2 low ATC (Sample)', 'B1 high ATC (Sample)', 'H12 positive (Positive control)'],
    );
    assert.match(logged(errors).join('\n'), /unreadable Well "Q1"/);
  });

  it('shows the first three columns outside the standard schema by default', async () => {
    captureErrors();
    const { model } = await convert(plate);
    assert.deepEqual(
      model.wells[1].fields,
      [
        { label: '[ATC] (uM)', value: '0.1' },
        { label: '[TetR] (nM)', value: '5' },
        { label: '[GFP] (nM)', value: '2' },
      ],
    );
  });

  it('honors :fields: in order and logs names that are not in the header', async () => {
    const errors = captureErrors();
    const { model } = await convert(plate, { fields: '[GFP] (nM), nope, Group' });
    assert.deepEqual(model.wells[0].fields.map((f) => f.label), ['[GFP] (nM)', 'Group']);
    assert.match(logged(errors).join('\n'), /names not in .* header, skipping: nope/);
  });

  it('honors :wells: 384, and infers the size when the value is invalid', async () => {
    captureErrors();
    assert.equal((await convert(plate, { wells: '384' })).model.plateSize, 384);
    const errors = captureErrors();
    assert.equal((await convert(plate, { wells: '100' })).model.plateSize, 96);
    assert.match(logged(errors).join('\n'), /:wells: must be 96 or 384, got "100"/);
  });

  it('reads a tab-separated file and a path that contains spaces', async () => {
    captureErrors();
    const dir = mkdtempSync(path.join(tmpdir(), 'platemap test '));
    const file = path.join(dir, 'build - plate map.tsv');
    writeFileSync(file, 'Date\tExperiment\tWell\tName\tType\tDose\n2026-01-01\tE\tC3\tdrug\tSample\t5\n');
    const { model } = await convert(file);
    assert.deepEqual(model.wells.map((w) => `${w.row}${w.col}`), ['C3']);
    assert.deepEqual(model.wells[0].fields, [{ label: 'Dose', value: '5' }]);
  });

  it('leaves the block unconverted and logs when a required column is missing', async () => {
    const errors = captureErrors();
    const dir = mkdtempSync(path.join(tmpdir(), 'platemap-'));
    const file = path.join(dir, 'bad.csv');
    writeFileSync(file, 'Well,Name\nA1,x\n');
    const node = await convert(file);
    assert.equal(node.type, 'block');
    assert.match(logged(errors).join('\n'), /missing required column\(s\): Date, Experiment, Type/);
  });

  it('leaves the block unconverted and logs when the file is missing', async () => {
    const errors = captureErrors();
    const node = await convert(path.join(here, 'fixtures', 'nope.csv'));
    assert.equal(node.type, 'block');
    assert.match(logged(errors).join('\n'), /\[platemap\] failed to load .*nope\.csv/);
  });
});

describe('{platemap} widget path', () => {
  it('is relative to the document and points at a file that exists', async () => {
    captureErrors();
    const doc = path.join(pluginDir, '..', '..', 'devnotes', 'x', 'main.md');
    const { esm } = await convert(plate, {}, { path: doc });
    assert.equal(esm, '../../plugins/platemap/platemap-widget.mjs');
    assert.ok(existsSync(path.resolve(path.dirname(doc), esm)));
  });
});

describe('{platemap} transform with a URL', () => {
  it('rewrites a GitHub file page URL to the raw content URL', async () => {
    captureErrors();
    const text = readFileSync(plate, 'utf8');
    const fetchStub = mock.method(globalThis, 'fetch', async () => ({ ok: true, text: async () => text }));
    const node = await convert('https://github.com/nucleus-eng/DNA/blob/main/maps/plate.csv');
    assert.equal(fetchStub.mock.calls[0].arguments[0], 'https://raw.githubusercontent.com/nucleus-eng/DNA/main/maps/plate.csv');
    assert.equal(node.type, 'anywidget');
  });
});
