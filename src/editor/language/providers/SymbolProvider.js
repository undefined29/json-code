import { NodeType } from '../../../json/NodeType.js';
import { monaco } from '../../monaco.js';
import { DocumentTrees } from '../DocumentTrees.js';
import { Provider } from './Provider.js';

const MAX_SYMBOLS = 12000;

export class SymbolProvider extends Provider {
  static kinds = new Map([
    [NodeType.Object, monaco.languages.SymbolKind.Object],
    [NodeType.Array, monaco.languages.SymbolKind.Array],
    [NodeType.String, monaco.languages.SymbolKind.String],
    [NodeType.Number, monaco.languages.SymbolKind.Number],
    [NodeType.Boolean, monaco.languages.SymbolKind.Boolean],
    [NodeType.Null, monaco.languages.SymbolKind.Null],
    [NodeType.Invalid, monaco.languages.SymbolKind.Constant],
  ]);

  register(selector) {
    return monaco.languages.registerDocumentSymbolProvider(selector, this);
  }

  get displayName() {
    return 'JSON';
  }

  provideDocumentSymbols(model) {
    const tree = this.trees.of(model);
    const roots = [];
    const queue = tree.isEmpty ? [] : [{ id: tree.hasManyRoots ? -1 : 0, symbols: roots }];
    let total = 0;
    for (let head = 0; head < queue.length && total < MAX_SYMBOLS; head++) {
      const { id, symbols } = queue[head];
      for (const child of tree.children(id)) {
        if (++total > MAX_SYMBOLS) break;
        const symbol = this.describe(model, tree, child);
        symbols.push(symbol);
        if (tree.count[child] > 0) queue.push({ id: child, symbols: symbol.children });
      }
    }
    return roots;
  }

  describe(model, tree, id) {
    return {
      name: tree.key(id) || String(tree.index[id]),
      detail: tree.isContainer(id) ? '' : tree.preview(id, 60),
      kind: SymbolProvider.kinds.get(tree.type[id]),
      tags: [],
      range: DocumentTrees.fullRange(model, tree, id),
      selectionRange: DocumentTrees.keyRange(model, tree, id),
      children: [],
    };
  }
}
