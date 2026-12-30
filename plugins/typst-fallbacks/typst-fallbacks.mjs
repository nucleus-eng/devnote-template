// Typst fallbacks plugin for MyST. Version 1.2.0. Self-contained: needs no npm install.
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
//   - an embedded video or page (`iframe`) with no placeholder image cannot be printed. A one-line notice follows it.
//   - bold or italic text that opens a paragraph or table cell and runs into a letter (`**G**AATACG`) would
//     break the Typst build. An empty text node before it makes the exporter write it safely.
//   - a `ul` node, which some plugins emit, becomes an ordinary bullet list.
//   - a `bibliography` block is removed. The template prints the references list itself.
//   - a figure or table drawn by a notebook cell (`{figure} #my-cell`) gets a line in its caption that says so.
//   - a task list item, `- [ ]` or `- [x]`, loses its brackets. It starts with ☐ or ☑, which the DevNote template draws as a box.
// Notices are raw Typst nodes. The web version ignores them and keeps the widget and the diagram.
// Inside a figure the notice goes in the caption: the exporter would print a second child as a sub-figure.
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
  fallbackNotice: true,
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

// The exporter skips its "next character is a letter" check for a first child, and writes `*G*AATACG`,
// which Typst cannot parse. With a node in front, it writes `#strong[G]AATACG`.
function guardLeadingEmphasis(node) {
  const [first, next] = node.children;
  if ((first?.type === 'strong' || first?.type === 'emphasis') && next?.type === 'text' && /^[A-Za-z0-9_-]/.test(next.value)) {
    node.children.unshift({ type: 'text', value: '' });
  }
}

// The exporter ignores `checked`. A raw node keeps the mark out of the web version, which draws its own box.
// MyST 1.9 does not set `checked` when blank lines separate the items: it only takes the brackets out and
// leaves the space after them. Markdown never leaves a space at the start of an ordinary item, so that space
// marks a task. Whether it was `[x]` is lost, so it prints an empty box.
function markTask(item) {
  const [first] = item.children || [];
  const [opening] = first?.type === 'paragraph' ? first.children || [] : [];
  const blankLineTask = opening?.type === 'text' && opening.value.startsWith(' ');
  if (typeof item.checked !== 'boolean' && !blankLineTask) return;
  const mark = { type: 'raw', typst: item.checked ? '☑ ' : '☐ ' };
  if (first?.type === 'paragraph') first.children = [mark, ...(first.children || [])];
  else item.children = [mark, ...(item.children || [])];
}

function noticesIntoCaption(children) {
  const notices = children.filter((n) => n.fallbackNotice);
  if (!notices.length) return children;
  const rest = children.filter((n) => !n.fallbackNotice);
  const caption = rest.find((n) => n.type === 'caption' || n.type === 'legend');
  if (!caption) return [...rest, { type: 'legend', children: notices }];
  caption.children = [...(caption.children || []), ...notices];
  return rest;
}

function convert(node) {
  if (!node.children) return;
  // First, because taking out a link below can leave a space at the start of an ordinary item.
  if (node.type === 'listItem') markTask(node);
  guardLeadingEmphasis(node);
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
    } else if (child.type === 'iframe' && !(child.children || []).some((k) => k.placeholder)) {
      out.push(child, notice('Embedded video or page is not shown in this PDF. See the online version.', child));
    } else if (child.type === 'mermaid') {
      const source = `#raw(block: true, ${typstString(child.value || '')})`;
      out.push(child, notice('Diagram not rendered in this PDF. Its source follows.', child, source));
    } else {
      out.push(child);
    }
  }
  node.children = node.type === 'container' ? noticesIntoCaption(out) : out;
}

// MyST replaces `{figure} #my-cell` with the cell's saved outputs only after the document stage,
// so this runs at the project stage. An image file has no `outputs` node and gets no line.
const NOTEBOOK_LINE = 'Analysis notebook available in the computational archive.';
const contains = (node, type) => (node.children || []).some((n) => n.type === type || contains(n, type));

function markNotebookFigures(node) {
  for (const child of node.children || []) {
    markNotebookFigures(child);
    if (child.type !== 'container' || !contains(child, 'outputs')) continue;
    // A figure made of sub-figures: each part made by a notebook already carries the line.
    if (contains(child, 'container')) continue;
    const line = { type: 'raw', typst: `\n#v(2pt)#text(size: 0.85em, style: "italic")[${NOTEBOOK_LINE}]\n` };
    const caption = child.children.find((n) => n.type === 'caption' || n.type === 'legend');
    if (caption) caption.children = [...(caption.children || []), line];
    else child.children.push({ type: 'caption', children: [line] });
  }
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
    {
      name: 'typst-notebook-figures',
      doc: 'Say in the PDF that a figure was made by a notebook in the computational archive',
      stage: 'project',
      plugin: () => (tree) => markNotebookFigures(tree),
    },
  ],
};

export { convert, markNotebookFigures };
export default plugin;
