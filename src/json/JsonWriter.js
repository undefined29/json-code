import { NodeType } from './NodeType.js';
import { JsonParser } from './JsonParser.js';
import { JsonStrings } from './JsonStrings.js';

const WORDS = new Map([
  ['True', 'true'],
  ['False', 'false'],
  ['None', 'null'],
  ['undefined', 'null'],
  ['nil', 'null'],
  ['NaN', 'null'],
  ['Infinity', 'null'],
  ['-Infinity', 'null'],
]);

export class JsonWriter {
  constructor(tree, { sortKeys = false } = {}) {
    this.tree = tree;
    this.sortKeys = sortKeys;
    this.collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'variant' });
  }

  write(id = this.tree.hasManyRoots ? -1 : 0) {
    const { tree } = this;
    if (tree.isEmpty) return '';
    if (id < 0) return tree.childList(-1).map((root) => this.write(root)).join('\n');
    const out = [];
    const tasks = [id];
    while (tasks.length > 0) {
      const task = tasks.pop();
      if (typeof task === 'string') {
        out.push(task);
        continue;
      }
      if (!tree.isContainer(task)) {
        out.push(this.primitive(task));
        continue;
      }
      this.expand(task, tasks);
    }
    return out.join('');
  }

  expand(id, tasks) {
    const { tree } = this;
    const isObject = tree.type[id] === NodeType.Object;
    const children = this.orderedChildren(id, isObject);
    tasks.push(isObject ? '}' : ']');
    for (let index = children.length - 1; index >= 0; index--) {
      const child = children[index];
      tasks.push(child);
      if (isObject) tasks.push(`${this.keyText(child)}:`);
      if (index > 0) tasks.push(',');
    }
    tasks.push(isObject ? '{' : '[');
  }

  keyText(id) {
    const { tree } = this;
    const raw = tree.text.slice(tree.keyStart[id], tree.keyEnd[id]);
    return JsonStrings.isValid(raw) ? raw : JSON.stringify(tree.key(id));
  }

  orderedChildren(id, isObject) {
    const { tree, collator } = this;
    const children = tree.childList(id);
    if (!isObject || !this.sortKeys) return children;
    return children
      .map((child) => [tree.key(child), child])
      .sort((left, right) => collator.compare(left[0], right[0]))
      .map((pair) => pair[1]);
  }

  primitive(id) {
    const { tree } = this;
    const raw = tree.raw(id);
    switch (tree.type[id]) {
      case NodeType.String:
        return JsonStrings.isValid(raw) ? raw : JSON.stringify(tree.value(id));
      case NodeType.Invalid:
        return this.repaired(raw);
      default:
        return raw;
    }
  }

  repaired(raw) {
    if (WORDS.has(raw)) return WORDS.get(raw);
    if (raw === '') return 'null';
    if (/^[+-]?(?:0x[0-9a-f]+|[\d_]*\.?[\d_]+|[\d_]+\.)$/i.test(raw)) {
      const number = Number(raw.replace(/_/g, ''));
      if (Number.isFinite(number)) return String(number);
    }
    return JSON.stringify(raw);
  }

  static repair(text) {
    return new JsonWriter(JsonParser.parse(text, { allowComments: true, allowTrailingCommas: true })).write();
  }
}
