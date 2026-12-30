# DevNote plugins

This folder is the source of truth for the MyST plugins that DevNotes use. A plugin adds a directive (a block command such as `{seqviz}`) to `main.md`. Other repositories hold copies of these files. When a copy and this folder differ, this folder is correct.

## Plugins

| Plugin | Directive | Files that a DevNote needs | Version |
| --- | --- | --- | --- |
| `lorem` | `{lorem-ipsum}` | `lorem/lorem.mjs` | 1.0.0 |
| `seqviz` | `{seqviz}` | `seqviz/seqviz.mjs`, `seqviz/seqviz-widget.mjs` | 1.1.0 |
| `platemap` | `{platemap}` | `platemap/platemap.mjs`, `platemap/platemap-widget.mjs` | 1.1.0 |
| `typst-grid` | none (a transform that flattens `{grid}`) | `typst-grid/typst-grid.mjs` | 1.0.0 |
| `typst-fallbacks` | none (a transform for the Typst export) | `typst-fallbacks/typst-fallbacks.mjs` | 1.2.0 |

Every file in the table starts with its version and a link to this folder. A plugin file with no link is not a copy of this source.

The `typst-grid` plugin adds no directive. The Typst exporter cannot convert `{grid}`, so without it a grid and every figure inside it is missing from the PDF. The plugin puts the content of each grid's cards in its place, one after another, in every export.

The `typst-fallbacks` plugin keeps as much as it can in the PDF where the Typst exporter would drop content without a word:

- Dropdown blocks (`:class: dropdown`, and `{dropdown}`) print as open notes. They stay collapsed on the web.
- An interactive widget or a mermaid diagram is kept, and a one-line notice follows it in the PDF (the mermaid source is printed under its notice). The web version is unchanged.
- A link anchor such as `(my-target)=` becomes a label, so links to it work in the PDF.
- A link to another page of the DevNote prints as plain text.
- An aside (`{aside}`, `{margin}`, `{sidebar}`, `{topic}`) prints in line, as a note when it has a title.
- A card header or footer prints as ordinary text. The exporter would otherwise drop both.
- An embedded video or page (`{iframe}`) with no placeholder image gets a one-line notice in the PDF. In a figure, this and the other notices print in the caption.
- Bold or italic text that opens a paragraph or table cell and runs into a letter (`**G**AATACG`) builds. Without this, the PDF fails.
- A `ul` node, which some plugins emit, prints as a bullet list.
- A task list item (`- [ ]`) prints with a box to tick, and an ordinary bullet does not. The exporter would otherwise print both as bullets.

It also adds one line to the caption of a figure or table that a notebook cell made (`{figure} #my-cell`): "Analysis notebook available in the computational archive." Image files get no line. The line prints only in the PDF.

The `{anywidget}` directive that embeds Vizarr is part of MyST, so it needs no plugin file.

## Use a plugin in a DevNote

1. Copy the plugin folder, or only the files in the table, into the DevNote.
2. List the plugin file in `curvenote.yml` or `base.yml`: `plugins: [plugins/seqviz/seqviz.mjs]`.
3. Write the directive in `main.md`, for example `:::{seqviz} ./plasmids/pOpen-deGFP.gb`.

The widget file must sit in the same folder as its plugin file. The plugin finds the widget and gives MyST a path from your `main.md` to it. You do not copy the widget into each DevNote. A shared plugin folder outside the DevNote also works.

A plugin file must not need `npm install`, because CI for DevNotes does not run it. If a plugin file imports an npm package, the tests fail.

## Clients of this folder

These repositories copy files from here. Change a plugin here first, then copy it outward.

- `nucleus-eng/devstudio-board` keeps a shared copy in `plugins/`.
- `nucleus-eng/nucleus-devnote-archive-1` keeps a copy in each DevNote.
- `nucleus-eng/nucleus-skills` describes the plugins and their paths in its DevStudio skills.

Do not fix a bug only in a client copy. The next sync will remove the fix.

## Change a plugin

1. Edit the plugin in this folder. For `seqviz`, edit `seqviz/seqviz.src.mjs`, not `seqviz/seqviz.mjs`.
2. Run the tests from the repository root: `node --test plugins/`.
3. Raise the version in the headers of the changed files and in the table above.
4. Open a pull request.

The tests use no npm packages and run in about one second.

### Load every plugin with one URL

`nucleus/nucleus.mjs` holds all the plugins except `lorem`. A DevNote lists one URL, pinned to a commit, and keeps no copies:

```yaml
plugins:
  - https://raw.githubusercontent.com/nucleus-eng/devnote-template/<commit>/plugins/nucleus/nucleus.mjs
```

After you edit a plugin, rebuild the bundle and commit it. A test fails until you do:

```bash
cd plugins/seqviz && npm ci && node ../nucleus/build.mjs
```

### Load a plugin by URL

A DevNote can list a plugin by URL, pinned to a commit, and keep no copy:

```yaml
plugins:
  - https://raw.githubusercontent.com/nucleus-eng/devnote-template/<commit>/plugins/seqviz/seqviz.mjs
```

`seqviz` and `platemap` download their widget from the commit in `WIDGET_URL`. After you edit a widget, commit it, then update `WIDGET_URL` and `WIDGET_SHA256` in the plugin. A test fails until you do.

### Rebuild seqviz

`seqviz/seqviz.mjs` is a generated file. It contains the `seqparse` library, so DevNotes need no install. Rebuild it after any change to `seqviz.src.mjs`:

```bash
cd plugins/seqviz
npm install
npm run build
```

Commit the new `seqviz.mjs`. Run `npm run build:check` to make sure that the committed file matches the source.

The `package.json` in `plugins/seqviz/` is only for this build. Do not copy it, `node_modules`, or `seqviz.src.mjs` into a DevNote.
