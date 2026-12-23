// Typst fallbacks plugin for MyST. Version 1.1.0. Self-contained: needs no npm install.
// Source of truth: https://github.com/nucleus-eng/devnote-template/tree/main/plugins/typst-fallbacks
//
// The MyST Typst exporter silently drops content it has no handler for. This transform keeps
// as much as it can in the PDF, and says so where it cannot:
//   - an `admonition` with no kind (every `:class: dropdown` block) is rejected by the exporter,
//     content included. It becomes a note.
//   - a `details` block (a collapsible section) becomes a dropdown note, with its summary as the title.
//     It stays collapsed on the web and prints open in the PDF.
//   - an `anywidget` (interactive viewer) cannot be printed. A one-line notice follows it.
//   - a `mermaid` diagram cannot be drawn. A notice and the diagram source follow it.
//   - a link anchor, `(my-target)=`, on a block, tab set, admonition or list gets a Typst label, so links to it resolve.
//   - a link to another page (`./other.md#heading`) becomes plain text, since that page is not in the PDF.
//   - an `aside` (`{aside}`, `{margin}`, `{sidebar}`, `{topic}`) prints in line, as a note if it has a title.
//   - a card header or footer (`header`, `footer`) prints as ordinary text in its place.
//   - a `ul` node, which some plugins emit, becomes an ordinary bullet list.
//   - a `bibliography` block is removed. The template prints the references list itself.
// Notices are raw Typst nodes. The web version ignores them and keeps the widget and the diagram.
// A notice carries the label of the node it replaces, so links to that node still resolve.

const typstString = (s) =>
  '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '').replace(/\n/g, '\\n').replace(/\t/g, '\\t') + '"';

const label = (node) => {
  const id = node.identifier || node.label || node.html_id;
  return id && /^[A-Za-z0-9_:.-]+$/.test(id) ? ` <${id}>` : '';
};

// Node types that can carry a `(my-target)=` anchor but that the exporter writes without a label.
const UNLABELLED = new Set(['tabSet', 'tabItem', 'admonition', 'details', 'aside', 'card', 'list', 'ul', 'blockquote']);
const anchor = (node) => ({ type: 'raw', typst: `\n#metadata(none)${label(node)}\n` });

const notice = (text, node, extra = '') => ({
  type: 'raw',
  typst:
    `\n#block(width: 100%, inset: (left: 8pt, y: 4pt), stroke: (left: 1pt + luma(150)))` +
    `[#text(size: 0.85em, style: "italic")[${text}]]${label(node)}\n${extra}\n`,
});

function toNote(node, title) {
  return {
    type: 'admonition',
    kind: 'note',
    class: 'dropdown',
    open: node.open,
    identifier: node.identifier,
    label: node.label,
    html_id: node.html_id,
    children: [{ type: 'admonitionTitle', children: title }, ...(node.children || [])],
  };
}

function convert(node) {
  if (!node.children) return;
  const out = [];
  for (const child of node.children) {
    convert(child);
    if (child.type === 'bibliography') continue;
    if (child.type === 'link' && !/^[a-z]+:/i.test(child.url || '') && /\.(md|ipynb)(#.*)?$/.test(child.url || '')) {
      // A link to another page of the DevNote points at something that is not in this PDF.
      out.push(...(child.children || []));
      continue;
    }
    if (child.type === 'block' && label(child) && !(child.children || []).length) {
      // An anchor such as `(my-target)=` sits on an empty block, and the exporter writes no label for a block.
      out.push(anchor(child));
      continue;
    }
    if (UNLABELLED.has(child.type) && label(child)) out.push(anchor(child));
    if (child.type === 'header' || child.type === 'footer') {
      // The exporter has no handler for a header, and its footer handler prints nothing.
      out.push(...(child.children || []));
    } else if (child.type === 'ul') {
      out.push({ ...child, type: 'list', ordered: false });
    } else if (child.type === 'aside') {
      const [first, ...rest] = child.children || [];
      if (first && first.type === 'admonitionTitle') {
        // Not a dropdown on the web either way, so drop the aside's kind (`topic`, `sidebar`) and class.
        const note = toNote(child, first.children);
        delete note.class;
        note.children = [note.children[0], ...rest];
        out.push(note);
      } else {
        out.push(...(child.children || []));
      }
    } else if (child.type === 'admonition' && !child.kind) {
      child.kind = 'note';
      out.push(child);
    } else if (child.type === 'details') {
      const [first, ...rest] = child.children || [];
      const summary = first && first.type === 'summary';
      const note = toNote(child, summary ? first.children : []);
      note.children = [note.children[0], ...(summary ? rest : child.children || [])];
      out.push(note);
    } else if (child.type === 'anywidget') {
      out.push(child, notice('Interactive content is not shown in this PDF. See the online version.', child));
    } else if (child.type === 'mermaid') {
      const source = `#raw(block: true, ${typstString(child.value || '')})`;
      out.push(child, notice('Diagram not rendered in this PDF. Its source follows.', child, source));
    } else {
      out.push(child);
    }
  }
  node.children = out;
}

const plugin = {
  name: 'typst-fallbacks',
  transforms: [
    {
      name: 'typst-fallbacks',
      doc: 'Keep collapsible blocks in the Typst export and mark widgets and diagrams it cannot draw',
      stage: 'document',
      plugin: () => (tree) => convert(tree),
    },
  ],
};

export { convert };
export default plugin;
