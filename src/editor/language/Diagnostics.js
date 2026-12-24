import { DuplicateKeyFinder } from '../../json/DuplicateKeyFinder.js';
import { Emitter } from '../../shared/Emitter.js';
import { t } from '../../shared/I18n.js';
import { debounce } from '../../shared/dom.js';
import { monaco } from '../monaco.js';
import { DocumentTrees } from './DocumentTrees.js';

const OWNER = 'json-code';
const DUPLICATES_LIMIT = 8e6;
const DELAY = 250;

export class Diagnostics {
  constructor(trees) {
    this.trees = trees;
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
  }

  watch(model) {
    const refresh = debounce(() => model.isDisposed() || this.check(model), DELAY);
    const listener = model.onDidChangeContent(refresh);
    refresh();
    return {
      dispose: () => {
        refresh.cancel();
        listener.dispose();
      },
    };
  }

  check(model) {
    const tree = this.trees.of(model);
    const duplicates = tree.text.length < DUPLICATES_LIMIT ? new DuplicateKeyFinder(tree).find() : [];
    const markers = [...tree.errors, ...duplicates].map((error) => this.marker(model, error));
    monaco.editor.setModelMarkers(model, OWNER, markers);
    this.changed.fire({ model, ...Diagnostics.count(model) });
  }

  marker(model, error) {
    return {
      ...DocumentTrees.rangeOf(model, error.offset, error.offset + error.length),
      message: t(`error.${error.code}`, error.details),
      severity: error.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
      source: 'json',
    };
  }

  static count(model) {
    const markers = monaco.editor.getModelMarkers({ resource: model.uri });
    return {
      errors: markers.filter((marker) => marker.severity === monaco.MarkerSeverity.Error).length,
      warnings: markers.filter((marker) => marker.severity === monaco.MarkerSeverity.Warning).length,
    };
  }
}
