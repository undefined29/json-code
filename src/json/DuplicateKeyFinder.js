import { NodeType } from './NodeType.js';

export class DuplicateKeyFinder {
  constructor(tree, limit = 100) {
    this.tree = tree;
    this.limit = limit;
  }

  find() {
    const { tree } = this;
    const found = [];
    for (let id = 0; id < tree.size && found.length < this.limit; id++) {
      if (tree.type[id] === NodeType.Object && tree.count[id] > 1) this.check(id, found);
    }
    return found;
  }

  check(id, found) {
    const { tree } = this;
    const seen = new Set();
    for (const child of tree.children(id)) {
      const key = tree.key(child);
      if (seen.has(key)) {
        found.push({
          code: 'duplicateKey',
          offset: tree.keyStart[child],
          length: tree.keyEnd[child] - tree.keyStart[child],
          details: { key },
          severity: 'warning',
        });
      }
      seen.add(key);
    }
  }
}
