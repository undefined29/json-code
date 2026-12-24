import { monaco } from '../../monaco.js';
import { Provider } from './Provider.js';

export class FoldingProvider extends Provider {
  register(selector) {
    return monaco.languages.registerFoldingRangeProvider(selector, this);
  }

  provideFoldingRanges(model) {
    const tree = this.trees.of(model);
    const lines = this.trees.lines(model);
    const ranges = [];
    let previousLine = 0;
    for (let id = 0; id < tree.size; id++) {
      if (tree.count[id] === 0) continue;
      const start = lines.lineAt(tree.start[id]);
      const end = lines.lineAt(tree.end[id] - 1) - 1;
      if (end <= start || start === previousLine) continue;
      previousLine = start;
      ranges.push({ start, end });
    }
    return ranges;
  }
}
