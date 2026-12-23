// Typst grid flattening plugin for MyST. Version 1.0.0. Self-contained: needs no npm install.
// Source of truth: https://github.com/nucleus-eng/devnote-template/tree/main/plugins/typst-grid
//
// The MyST Typst exporter has no handler for a `grid` node, so it drops the grid and
// everything in it (figures, tables, text). This transform replaces each `grid` with
// the content of its cards, in order, so the Typst PDF keeps that content. A card with a
// title or a link is kept as a card. The grid is flattened in every export, so the web
// version shows the same figures one after another instead of in columns.
function flatten(node) {
  if (!node.children) return;
  const out = [];
  for (const child of node.children) {
    flatten(child);
    if (child.type === 'grid') {
      for (const card of child.children || []) {
        const plain =
          card.type === 'card' &&
          !card.url &&
          !(card.children || []).some((k) => k.type === 'cardTitle');
        if (plain) out.push(...(card.children || []));
        else out.push(card);
      }
    } else {
      out.push(child);
    }
  }
  node.children = out;
}

const plugin = {
  name: 'typst-grid',
  transforms: [
    {
      name: 'flatten-grid',
      doc: 'Flatten grids so the Typst export keeps their content',
      stage: 'document',
      plugin: () => (tree) => flatten(tree),
    },
  ],
};

export { flatten };
export default plugin;
