import { NodeType } from '../../../json/NodeType.js';
import { monaco } from '../../monaco.js';
import { DocumentTrees } from '../DocumentTrees.js';
import { Provider } from './Provider.js';

const MAX_SCANNED = 20000;
const MAX_ITEMS = 200;

export class CompletionProvider extends Provider {
  constructor(context) {
    super(context);
    this.triggerCharacters = ['"', ':', ' '];
  }

  register(selector) {
    return monaco.languages.registerCompletionItemProvider(selector, this);
  }

  provideCompletionItems(model, position) {
    const tree = this.trees.of(model);
    const offset = model.getOffsetAt(position);
    const place = CompletionProvider.place(tree, offset);
    if (!place) return { suggestions: [] };
    const range = DocumentTrees.rangeOf(model, place.start, place.end);
    const texts = place.isKey ? this.keys(tree, place.container) : this.values(tree, place.key);
    const suggestions = [...texts].slice(0, MAX_ITEMS).map((text, order) => ({
      label: text,
      kind: place.isKey ? monaco.languages.CompletionItemKind.Property : monaco.languages.CompletionItemKind.Value,
      insertText: place.isKey && !place.hasColon ? `${text}: ` : text,
      filterText: text,
      sortText: String(order).padStart(4, '0'),
      range,
    }));
    return { suggestions };
  }

  static place(tree, offset) {
    const { text } = tree;
    let id = tree.nodeAt(offset);
    if (id < 0) return null;
    if (tree.hasKey(id) && offset >= tree.keyStart[id] && offset <= tree.keyEnd[id]) {
      return { isKey: true, container: tree.parent[id], start: tree.keyStart[id], end: tree.keyEnd[id], hasColon: /^\s*:/.test(text.slice(tree.keyEnd[id], tree.keyEnd[id] + 20)) };
    }
    if (offset < tree.start[id]) return { isKey: false, key: tree.key(id), start: offset, end: offset };
    if (!tree.isContainer(id)) return { isKey: false, key: tree.key(id), start: tree.start[id], end: tree.end[id] };
    const before = text.slice(Math.max(0, offset - 200), offset).trimEnd();
    const last = before.at(-1);
    if (last === ':') {
      const member = tree.lastStartingBefore(offset);
      return { isKey: false, key: member >= 0 ? tree.key(member) : null, start: offset, end: offset };
    }
    if (tree.type[id] === NodeType.Object && (last === '{' || last === ',')) return { isKey: true, container: id, start: offset, end: offset, hasColon: false };
    return null;
  }

  keys(tree, container) {
    const own = new Set(tree.childList(container).map((child) => tree.key(child)));
    const found = new Set();
    const parent = tree.parent[container];
    const siblings = parent >= 0 ? tree.childList(parent) : [];
    for (const sibling of siblings.slice(0, 500)) {
      if (sibling === container || tree.type[sibling] !== NodeType.Object) continue;
      for (const child of tree.children(sibling)) if (!own.has(tree.key(child))) found.add(JSON.stringify(tree.key(child)));
    }
    return found;
  }

  values(tree, key) {
    const found = new Set();
    if (key !== null) {
      for (let id = 0; id < Math.min(tree.size, MAX_SCANNED); id++) {
        if (tree.hasKey(id) && !tree.isContainer(id) && tree.type[id] !== NodeType.Invalid && tree.end[id] - tree.start[id] < 100 && tree.key(id) === key) found.add(tree.raw(id));
      }
    }
    for (const literal of ['true', 'false', 'null']) found.add(literal);
    return found;
  }
}
