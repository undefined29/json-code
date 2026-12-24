import { JsonParser } from '../../json/JsonParser.js';
import { LineIndex } from '../../json/LineIndex.js';

export class DocumentTrees {
  constructor() {
    this.cache = new WeakMap();
    this.options = new WeakMap();
  }

  configure(model, options) {
    this.options.set(model, options);
    this.cache.delete(model);
  }

  entry(model) {
    const version = model.getVersionId();
    const cached = this.cache.get(model);
    if (cached?.version === version) return cached;
    const entry = { version, tree: JsonParser.parse(model.getValue(), this.options.get(model)), lines: null };
    this.cache.set(model, entry);
    return entry;
  }

  of(model) {
    return this.entry(model).tree;
  }

  lines(model) {
    const entry = this.entry(model);
    return (entry.lines ??= new LineIndex(entry.tree.text));
  }

  nodeAt(model, position) {
    const tree = this.of(model);
    return { tree, id: tree.locate(model.getOffsetAt(position)) };
  }

  static rangeOf(model, start, end) {
    const from = model.getPositionAt(start);
    const to = model.getPositionAt(end);
    return { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column };
  }

  static keyRange(model, tree, id) {
    return tree.hasKey(id)
      ? DocumentTrees.rangeOf(model, tree.keyStart[id], tree.keyEnd[id])
      : DocumentTrees.rangeOf(model, tree.start[id], tree.isContainer(id) ? tree.start[id] + 1 : tree.end[id]);
  }

  static fullRange(model, tree, id) {
    return DocumentTrees.rangeOf(model, tree.outerStart(id), tree.end[id]);
  }

  static valueRange(model, tree, id) {
    return DocumentTrees.rangeOf(model, tree.start[id], tree.end[id]);
  }
}
