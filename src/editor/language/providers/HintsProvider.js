import { NodeType } from '../../../json/NodeType.js';
import { Emitter } from '../../../shared/Emitter.js';
import { t } from '../../../shared/I18n.js';
import { monaco } from '../../monaco.js';
import { Provider } from './Provider.js';

const MAX_LABEL = 40;

export class HintsProvider extends Provider {
  constructor(context) {
    super(context);
    this.changed = new Emitter();
    this.onDidChangeInlayHints = this.changed.event;
    this.settings.onDidChange((change) => change.affects('jsonCode.hints') && this.changed.fire());
  }

  register(selector) {
    return monaco.languages.registerInlayHintsProvider(selector, this);
  }

  provideInlayHints(model, range) {
    const tree = this.trees.of(model);
    const lines = this.trees.lines(model);
    const first = range.startLineNumber;
    const last = Math.min(range.endLineNumber, lines.count);
    const hints = [];
    const enabled = {
      size: this.settings.get('jsonCode.hints.size'),
      closing: this.settings.get('jsonCode.hints.closingKey'),
      index: this.settings.get('jsonCode.hints.arrayIndex'),
    };
    for (const id of this.candidates(tree, lines, first, last)) {
      if (tree.count[id] === 0) continue;
      const startLine = lines.lineAt(tree.start[id]);
      const endLine = lines.lineAt(tree.end[id] - 1);
      if (startLine === endLine) continue;
      if (enabled.index && startLine >= first && this.isListItem(tree, id)) hints.push(this.indexHint(model, tree, id));
      if (enabled.size && startLine >= first && startLine <= last) hints.push(this.sizeHint(model, tree, id, startLine));
      if (enabled.closing && endLine >= first && endLine <= last && endLine - startLine >= this.settings.get('jsonCode.hints.closingKeyMinLines')) {
        const hint = this.closingHint(model, tree, id, endLine);
        if (hint) hints.push(hint);
      }
    }
    return { hints, dispose: () => {} };
  }

  *candidates(tree, lines, first, last) {
    const from = lines.startOf(first);
    const to = last < lines.count ? lines.startOf(last + 1) : tree.text.length;
    const before = tree.lastStartingBefore(from - 1);
    for (let id = before; id >= 0; id = tree.parent[id]) yield id;
    for (let id = before + 1; id < tree.size && tree.outerStart(id) < to; id++) if (tree.count[id] > 0) yield id;
  }

  isListItem(tree, id) {
    const parent = tree.parent[id];
    return parent >= 0 ? tree.type[parent] === NodeType.Array : tree.hasManyRoots;
  }

  indexHint(model, tree, id) {
    return { position: model.getPositionAt(tree.start[id]), label: `${tree.index[id]}:`, paddingRight: true };
  }

  sizeHint(model, tree, id, line) {
    const count = tree.count[id];
    return {
      position: { lineNumber: line, column: model.getLineMaxColumn(line) },
      label: t(tree.type[id] === NodeType.Object ? 'hint.keys' : 'hint.items', { count }),
      paddingLeft: true,
    };
  }

  closingHint(model, tree, id, line) {
    const label = tree.hasKey(id) ? tree.key(id) : this.isListItem(tree, id) ? this.listItemName(tree, id) : null;
    if (!label) return null;
    return {
      position: { lineNumber: line, column: model.getLineMaxColumn(line) },
      label: `↑ ${label.length > MAX_LABEL ? `${label.slice(0, MAX_LABEL)}…` : label}`,
      paddingLeft: true,
    };
  }

  listItemName(tree, id) {
    const parent = tree.parent[id];
    return `${parent >= 0 && tree.hasKey(parent) ? tree.key(parent) : ''}[${tree.index[id]}]`;
  }
}
