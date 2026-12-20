// Run from the repository root with: node --test plugins/
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import plugin from '../lorem.mjs';

const [directive] = plugin.directives;

describe('{lorem-ipsum} directive', () => {
  it('is available as lorem-ipsum, lorem, and lipsum', () => {
    assert.equal(directive.name, 'lorem-ipsum');
    assert.deepEqual(directive.alias, ['lorem', 'lipsum']);
  });

  it('writes the number of paragraphs that the argument asks for', () => {
    const nodes = directive.run({ arg: '3' });
    assert.equal(nodes.length, 3);
    for (const node of nodes) {
      assert.equal(node.type, 'paragraph');
      assert.equal(node.children[0].type, 'text');
      assert.ok(node.children[0].value.length > 20);
    }
  });

  it('writes one paragraph when the argument is missing or not a number', () => {
    assert.equal(directive.run({}).length, 1);
    assert.equal(directive.run({ arg: 'many' }).length, 1);
  });
});
