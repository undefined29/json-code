import { Disposable } from '../../shared/Disposables.js';
import { debounce } from '../../shared/dom.js';

const COLORS = 6;
const MAX_LEVELS = 40;

export class IndentRainbow extends Disposable {
  constructor(editor, settings) {
    super();
    this.editor = editor;
    this.settings = settings;
    this.decorations = editor.createDecorationsCollection();
    const refresh = debounce(() => this.update(), 30);
    this.register(editor.onDidScrollChange(refresh));
    this.register(editor.onDidChangeModelContent(refresh));
    this.register(editor.onDidChangeModel(refresh));
    this.register(editor.onDidChangeHiddenAreas(refresh));
    this.register(editor.onDidLayoutChange(refresh));
    this.register(settings.onDidChange((change) => (change.affects('jsonCode.indentRainbow') || change.affects('editor.tabSize')) && this.update()));
    refresh();
  }

  update() {
    const model = this.editor.getModel();
    if (!model || !this.settings.get('jsonCode.indentRainbow')) return this.decorations.clear();
    const decorations = [];
    for (const range of this.editor.getVisibleRanges()) {
      for (let line = range.startLineNumber; line <= range.endLineNumber; line++) this.decorateLine(model, line, decorations);
    }
    this.decorations.set(decorations);
  }

  decorateLine(model, line, decorations) {
    const width = model.getOptions().insertSpaces ? model.getOptions().tabSize : 1;
    const indent = /^[ \t]*/.exec(model.getLineContent(line))[0].length;
    for (let level = 0; level < Math.min(Math.floor(indent / width), MAX_LEVELS); level++) {
      decorations.push({
        range: { startLineNumber: line, startColumn: level * width + 1, endLineNumber: line, endColumn: (level + 1) * width + 1 },
        options: { className: `jc-rainbow jc-rainbow-${level % COLORS}` },
      });
    }
  }
}
