import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { WIDGET_SHA256, WIDGET_URL } from '../platemap.mjs';

test('the pinned widget URL points at the current widget', () => {
  const widget = readFileSync(new URL('../platemap-widget.mjs', import.meta.url));
  assert.equal(createHash('sha256').update(widget).digest('hex'), WIDGET_SHA256);
  assert.match(WIDGET_URL, /\/[0-9a-f]{40}\/plugins\/platemap\/platemap-widget\.mjs$/);
});
