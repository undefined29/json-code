import { JsonPath } from '../../../json/JsonPath.js';
import { NodeType } from '../../../json/NodeType.js';
import { t } from '../../../shared/I18n.js';
import { monaco } from '../../monaco.js';
import { DocumentTrees } from '../DocumentTrees.js';
import { TimeReader } from '../TimeReader.js';
import { Provider } from './Provider.js';

const IMAGE = /^https?:\/\/[^\s<>|"]+\.(?:png|jpe?g|gif|webp|svg|avif|ico|bmp)(?:[?#][^\s<>|"]*)?$/i;
const MAX_EMBEDDED = 200000;

export class HoverProvider extends Provider {
  static openEmbeddedCommand = 'jsonCode.openEmbedded';

  register(selector) {
    return monaco.languages.registerHoverProvider(selector, this);
  }

  provideHover(model, position) {
    if (!this.settings.get('jsonCode.hover.details')) return null;
    const { tree, id } = this.trees.nodeAt(model, position);
    if (id < 0 || !this.touches(model, tree, id, position)) return null;
    const contents = [{ value: `${this.pathLine(tree, id)}\n\n${this.describe(tree, id)}` }, ...this.extras(tree, id)];
    return { contents, range: DocumentTrees.keyRange(model, tree, id) };
  }

  touches(model, tree, id, position) {
    const offset = model.getOffsetAt(position);
    if (tree.hasKey(id) && offset >= tree.keyStart[id] && offset <= tree.keyEnd[id]) return true;
    if (tree.isContainer(id)) return offset <= tree.start[id] + 1 || offset === tree.end[id];
    return offset >= tree.start[id] && offset <= tree.end[id];
  }

  pathLine(tree, id) {
    const path = new JsonPath(tree.path(id)).toString(this.settings.get('jsonCode.pathFormat')) || t('hover.root');
    const fence = '`'.repeat(Math.max(0, ...(path.match(/`+/g) ?? []).map((run) => run.length)) + 1);
    return `${fence} ${path.slice(0, 400)} ${fence}`;
  }

  describe(tree, id) {
    const count = tree.count[id];
    switch (tree.type[id]) {
      case NodeType.Object:
        return `${t('type.object')} · ${t('hint.keys', { count })}`;
      case NodeType.Array:
        return `${t('type.array')} · ${t('hint.items', { count })}`;
      case NodeType.String:
        return `${t('type.string')} · ${t('hover.characters', { count: [...tree.value(id)].length })}`;
      case NodeType.Number:
        return t('type.number');
      case NodeType.Boolean:
        return t('type.boolean');
      case NodeType.Null:
        return t('type.null');
      default:
        return t('type.invalid');
    }
  }

  extras(tree, id) {
    const extras = [];
    const type = tree.type[id];
    if (type === NodeType.Number || type === NodeType.String) {
      const time = new TimeReader(this.settings.get('jsonCode.hover.timeZone')).read(tree.value(id), type === NodeType.Number);
      if (time) extras.push({ value: `$(calendar) ${time}`, supportThemeIcons: true });
    }
    if (type === NodeType.Number && HoverProvider.losesPrecision(tree.raw(id))) extras.push({ value: `$(warning) ${t('hover.bigNumber')}`, supportThemeIcons: true });
    if (type === NodeType.String) extras.push(...this.stringExtras(tree, id));
    return extras;
  }

  stringExtras(tree, id) {
    const value = tree.value(id);
    const extras = [];
    if (value.length < MAX_EMBEDDED && HoverProvider.isJson(value)) {
      const argument = encodeURIComponent(JSON.stringify([id]));
      extras.push({
        value: `$(json) ${t('hover.embedded')} [${t('hover.openEmbedded')}](command:${HoverProvider.openEmbeddedCommand}?${argument})`,
        supportThemeIcons: true,
        isTrusted: { enabledCommands: [HoverProvider.openEmbeddedCommand] },
      });
    }
    if (this.settings.get('jsonCode.hover.images') && IMAGE.test(value)) extras.push({ value: `![](<${value}|height=160>)` });
    return extras;
  }

  static losesPrecision(raw) {
    return /^-?\d{16,}$/.test(raw) && String(Number(raw)) !== raw;
  }

  static isJson(value) {
    if (!/^\s*[[{]/.test(value)) return false;
    try {
      return typeof JSON.parse(value) === 'object';
    } catch {
      return false;
    }
  }
}
