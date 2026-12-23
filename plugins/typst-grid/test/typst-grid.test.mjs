// Run from the repository root with: node --test plugins/
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import plugin, { flatten } from '../typst-grid.mjs';

const fig = (label) => ({ type: 'container', kind: 'figure', label, children: [] });
const card = (...children) => ({ type: 'card', children });

describe('typst-grid transform', () => {
  it('is a document-stage transform', () => {
    assert.equal(plugin.transforms[0].stage, 'document');
    assert.equal(typeof plugin.transforms[0].plugin()({ type: 'root', children: [] }), 'undefined');
  });

  it('replaces a grid with the content of its cards, in order', () => {
    const tree = {
      type: 'root',
      children: [
        { type: 'paragraph', children: [] },
        { type: 'grid', children: [card(fig('a')), card(fig('b'), fig('c'))] },
        { type: 'paragraph', children: [] },
      ],
    };
    flatten(tree);
    assert.deepEqual(tree.children.map((n) => n.label ?? n.type), ['paragraph', 'a', 'b', 'c', 'paragraph']);
  });

  it('flattens a grid nested in a tab item', () => {
    const tree = {
      type: 'root',
      children: [{ type: 'tabItem', children: [{ type: 'grid', children: [card(fig('x'))] }] }],
    };
    flatten(tree);
    assert.deepEqual(tree.children[0].children.map((n) => n.label), ['x']);
  });

  it('keeps a card that has a title or a link', () => {
    const titled = card({ type: 'cardTitle', children: [] }, fig('t'));
    const linked = { type: 'card', url: 'https://example.org', children: [fig('u')] };
    const tree = { type: 'root', children: [{ type: 'grid', children: [titled, linked] }] };
    flatten(tree);
    assert.deepEqual(tree.children, [titled, linked]);
  });

  it('leaves a tree with no grid unchanged', () => {
    const tree = { type: 'root', children: [fig('a'), { type: 'paragraph', children: [] }] };
    const before = JSON.stringify(tree);
    flatten(tree);
    assert.equal(JSON.stringify(tree), before);
  });
});
