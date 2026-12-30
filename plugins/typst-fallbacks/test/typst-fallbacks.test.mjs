// Run from the repository root with: node --test "plugins/**/*.test.mjs"
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import plugin, { convert, markNotebookFigures } from '../typst-fallbacks.mjs';

const root = (...children) => ({ type: 'root', children });
const para = (t = 'x') => ({ type: 'paragraph', children: [{ type: 'text', value: t }] });

describe('typst-fallbacks transform', () => {
  it('is a document-stage transform', () => {
    assert.equal(plugin.transforms[0].stage, 'document');
  });

  it('gives a kindless admonition a kind and keeps its content', () => {
    const t = root({ type: 'admonition', class: 'dropdown', children: [para('table')] });
    convert(t);
    assert.equal(t.children[0].kind, 'note');
    assert.equal(t.children[0].children[0].children[0].value, 'table');
  });

  it('leaves an admonition that has a kind alone', () => {
    const t = root({ type: 'admonition', kind: 'warning', children: [para()] });
    convert(t);
    assert.equal(t.children[0].kind, 'warning');
  });

  it('turns details into a dropdown note titled by its summary', () => {
    const t = root({
      type: 'details',
      children: [{ type: 'summary', children: [{ type: 'text', value: 'Title' }] }, para('body')],
    });
    convert(t);
    const [note] = t.children;
    assert.equal(note.type, 'admonition');
    assert.equal(note.class, 'dropdown');
    assert.equal(note.children[0].type, 'admonitionTitle');
    assert.equal(note.children[0].children[0].value, 'Title');
    assert.equal(note.children[1].children[0].value, 'body');
  });

  it('converts details without a summary and keeps all children', () => {
    const t = root({ type: 'details', children: [para('a'), para('b')] });
    convert(t);
    assert.equal(t.children[0].children.length, 3);
  });

  it('keeps an anywidget and adds a notice that carries its label', () => {
    const t = root({ type: 'anywidget', identifier: 'my-widget' });
    convert(t);
    assert.deepEqual(t.children.map((n) => n.type), ['anywidget', 'raw']);
    assert.match(t.children[1].typst, /not shown in this PDF/);
    assert.match(t.children[1].typst, /<my-widget>/);
  });

  it('keeps a mermaid node and adds a notice with the escaped source', () => {
    const t = root({ type: 'mermaid', value: 'graph TD\n  A["x"] --> B' });
    convert(t);
    assert.equal(t.children[0].type, 'mermaid');
    assert.match(t.children[1].typst, /Diagram not rendered/);
    assert.match(t.children[1].typst, /graph TD\\n  A\[\\"x\\"\]/);
  });

  it('does not put an unsafe label in the notice', () => {
    const t = root({ type: 'anywidget', identifier: 'bad id)' });
    convert(t);
    assert.doesNotMatch(t.children[1].typst, /<bad/);
  });

  it('writes a label for an empty anchor block, and leaves a block with content alone', () => {
    const t = root({ type: 'block', identifier: 'my-target', children: [] }, { type: 'block', identifier: 'b', children: [para()] });
    convert(t);
    assert.equal(t.children[0].type, 'raw');
    assert.match(t.children[0].typst, /#metadata\(none\) <my-target>/);
    assert.equal(t.children[1].type, 'block');
  });

  it('writes a label before a tab set that carries an anchor', () => {
    const t = root({ type: 'tabSet', identifier: 'my-tabs', children: [] });
    convert(t);
    assert.deepEqual(t.children.map((n) => n.type), ['raw', 'tabSet']);
    assert.match(t.children[0].typst, /<my-tabs>/);
  });

  it('turns a link to another page into plain text and keeps web links', () => {
    const text = { type: 'text', value: 'viewer' };
    const t = root({ type: 'paragraph', children: [
      { type: 'link', url: './viewer.md#x', children: [text] },
      { type: 'link', url: 'https://example.org/a.md', children: [text] },
      { type: 'link', url: '#local', children: [text] },
    ] });
    convert(t);
    assert.deepEqual(t.children[0].children.map((n) => n.type), ['text', 'link', 'link']);
  });

  it('removes a bibliography block', () => {
    const t = root(para(), { type: 'bibliography', children: [] });
    convert(t);
    assert.equal(t.children.length, 1);
  });

  it('works on nodes nested in tab items', () => {
    const t = root({ type: 'tabSet', children: [{ type: 'tabItem', children: [{ type: 'anywidget' }] }] });
    convert(t);
    assert.equal(t.children[0].children[0].children.length, 2);
  });

  it('prints a card header and footer as ordinary content', () => {
    const t = root({ type: 'card', children: [{ type: 'header', children: [para('h')] }, para('body'), { type: 'footer', children: [para('f')] }] });
    convert(t);
    assert.deepEqual(t.children[0].children.map((n) => n.children[0].value), ['h', 'body', 'f']);
  });

  it('turns a ul node into an unordered list', () => {
    const item = { type: 'listItem', children: [{ type: 'text', value: 'a' }] };
    const t = root({ type: 'paragraph', children: [{ type: 'ul', children: [item] }] });
    convert(t);
    const [list] = t.children[0].children;
    assert.equal(list.type, 'list');
    assert.equal(list.ordered, false);
    assert.deepEqual(list.children, [item]);
  });

  it('turns a titled aside into a note and keeps its title and body', () => {
    const t = root({
      type: 'aside',
      kind: 'topic',
      children: [{ type: 'admonitionTitle', children: [{ type: 'text', value: 'TL;DR' }] }, para('body')],
    });
    convert(t);
    const [note] = t.children;
    assert.equal(note.type, 'admonition');
    assert.equal(note.kind, 'note');
    assert.equal(note.class, undefined);
    assert.deepEqual(note.children.map((n) => n.type), ['admonitionTitle', 'paragraph']);
    assert.equal(note.children[0].children[0].value, 'TL;DR');
  });

  it('prints an untitled aside in line without inventing a title', () => {
    const t = root({ type: 'aside', children: [para('margin text')] });
    convert(t);
    assert.deepEqual(t.children.map((n) => n.type), ['paragraph']);
  });

  it('keeps the label of an aside', () => {
    const t = root({ type: 'aside', identifier: 'my-aside', children: [para()] });
    convert(t);
    assert.match(t.children[0].typst, /<my-aside>/);
  });

  it('adds a notice after an iframe that has no placeholder image', () => {
    const t = root({ type: 'container', kind: 'figure', children: [{ type: 'iframe', src: 'https://example.org/v' }] });
    convert(t);
    assert.deepEqual(t.children[0].children.map((n) => n.type), ['iframe', 'legend']);
    assert.match(t.children[0].children[1].children[0].typst, /not shown in this PDF/);
  });

  it('adds no notice after an iframe that has a placeholder image', () => {
    const t = root({ type: 'iframe', children: [{ type: 'image', placeholder: true }] });
    convert(t);
    assert.equal(t.children.length, 1);
  });

  it('guards bold or italic that opens a parent and runs into a letter', () => {
    for (const type of ['strong', 'emphasis']) {
      const t = root({ type: 'tableCell', children: [{ type, children: [{ type: 'text', value: 'G' }] }, { type: 'text', value: 'AATACG' }] });
      convert(t);
      assert.deepEqual(t.children[0].children.map((n) => n.type), ['text', type, 'text']);
      assert.equal(t.children[0].children[0].value, '');
    }
  });

  it('leaves bold that is followed by a space or punctuation alone', () => {
    const t = root({ type: 'paragraph', children: [{ type: 'strong', children: [] }, { type: 'text', value: ' then' }] });
    convert(t);
    assert.equal(t.children[0].children.length, 2);
  });

  it('puts a notice for a figure in its caption, so the figure keeps one child', () => {
    for (const type of ['iframe', 'anywidget', 'mermaid']) {
      const t = root({ type: 'container', kind: 'figure', children: [{ type }, { type: 'caption', children: [para('c')] }] });
      convert(t);
      const [figure] = t.children;
      assert.deepEqual(figure.children.map((n) => n.type), [type, 'caption']);
      assert.deepEqual(figure.children[1].children.map((n) => n.type), ['paragraph', 'raw']);
    }
  });
});

describe('task lists', () => {
  const item = (checked, ...children) => ({ type: 'listItem', checked, children });
  const first = (li) => li.children[0].children[0];

  it('marks task items and leaves ordinary items alone', () => {
    const t = root({ type: 'list', children: [item(false, para()), item(true, para()), item(undefined, para()), item(null, para())] });
    convert(t);
    const [todo, done, plain, nul] = t.children[0].children;
    assert.equal(first(todo).typst, '☐ ');
    assert.equal(first(done).typst, '☑ ');
    assert.equal(first(plain).value, 'x');
    assert.equal(first(nul).value, 'x');
  });

  it('marks a task item that MyST left without `checked` because of blank lines', () => {
    const [task, plain] = [item(undefined, para(' x')), item(undefined, para('x'))];
    convert(root({ type: 'list', children: [task, plain] }));
    assert.equal(first(task).typst, '☐ ');
    assert.equal(first(plain).value, 'x');
  });

  it('does not mark an ordinary item that opens with an empty link to another page', () => {
    const li = item(undefined, { type: 'paragraph', children: [{ type: 'link', url: './other.md', children: [] }, { type: 'text', value: ' (see also)' }] });
    convert(root({ type: 'list', children: [li] }));
    assert.equal(first(li).value, ' (see also)');
  });

  it('marks an item whose text is not wrapped in a paragraph, and nested items', () => {
    const inner = item(false, { type: 'text', value: 'b' });
    const outer = item(false, { type: 'text', value: 'a' }, { type: 'list', children: [inner] });
    convert(root({ type: 'list', children: [outer] }));
    assert.deepEqual([outer.children[0].typst, outer.children[1].value, inner.children[0].typst], ['☐ ', 'a', '☐ ']);
  });
});

describe('notebook figures', () => {
  const caption = () => ({ type: 'caption', children: [para('c')] });
  const figure = (...children) => ({ type: 'container', kind: 'figure', children });
  const outputs = () => ({ type: 'outputs', children: [{ type: 'output', children: [] }] });
  const lines = (node) =>
    (node.typst?.includes('Analysis notebook available') ? 1 : 0) + (node.children || []).reduce((n, c) => n + lines(c), 0);

  it('runs at the project stage, after MyST has put the outputs in place', () => {
    assert.equal(plugin.transforms[1].stage, 'project');
  });

  it('adds one line to the caption of a figure made by a notebook', () => {
    const t = root(figure(outputs(), caption()));
    markNotebookFigures(t);
    assert.equal(lines(t.children[0].children[1]), 1);
    assert.equal(lines(t), 1);
  });

  it('gives a figure without a caption one that holds the line', () => {
    const t = root(figure(outputs()));
    markNotebookFigures(t);
    assert.equal(t.children[0].children[1].type, 'caption');
    assert.equal(lines(t), 1);
  });

  it('leaves an image file alone', () => {
    const t = root(figure({ type: 'image', url: 'photo.png' }, caption()));
    markNotebookFigures(t);
    assert.equal(lines(t), 0);
  });

  it('marks only the notebook-made part of a figure with sub-figures', () => {
    const t = root(figure(figure(outputs(), caption()), figure({ type: 'image' }, caption()), caption()));
    markNotebookFigures(t);
    assert.equal(lines(t), 1);
    assert.equal(lines(t.children[0].children[0]), 1);
  });
});
