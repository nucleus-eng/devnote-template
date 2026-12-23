import seqviz from '../seqviz/seqviz.mjs';
import platemap from '../platemap/platemap.mjs';
import typstGrid from '../typst-grid/typst-grid.mjs';
import typstFallbacks from '../typst-fallbacks/typst-fallbacks.mjs';

// Order matters: the typst transforms must see the nodes the other plugins make.
const plugins = [seqviz, platemap, typstGrid, typstFallbacks];

export default {
  name: 'Nucleus DevNote plugins',
  directives: plugins.flatMap((p) => p.directives ?? []),
  roles: plugins.flatMap((p) => p.roles ?? []),
  transforms: plugins.flatMap((p) => p.transforms ?? []),
};
