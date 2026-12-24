import { NodeType } from '../../../json/NodeType.js';
import { monaco } from '../../monaco.js';
import { DocumentTrees } from '../DocumentTrees.js';
import { Provider } from './Provider.js';

export class SelectionProvider extends Provider {
  register(selector) {
    return monaco.languages.registerSelectionRangeProvider(selector, this);
  }

  provideSelectionRanges(model, positions) {
    const tree = this.trees.of(model);
    return positions.map((position) => this.expand(model, tree, model.getOffsetAt(position)));
  }

  expand(model, tree, offset) {
    const ranges = [];
    const add = (start, end) => {
      if (end >= start) ranges.push({ range: DocumentTrees.rangeOf(model, start, end) });
    };
    for (let id = tree.locate(offset); id >= 0; id = tree.parent[id]) {
      const inKey = tree.hasKey(id) && offset <= tree.keyEnd[id] && offset >= tree.keyStart[id];
      if (inKey) {
        add(tree.keyStart[id] + 1, tree.keyEnd[id] - 1);
        add(tree.keyStart[id], tree.keyEnd[id]);
      } else {
        if (tree.type[id] === NodeType.String || tree.count[id] > 0) add(tree.start[id] + 1, tree.end[id] - 1);
        add(tree.start[id], tree.end[id]);
      }
      if (tree.hasKey(id)) add(tree.keyStart[id], tree.end[id]);
    }
    return ranges;
  }
}
