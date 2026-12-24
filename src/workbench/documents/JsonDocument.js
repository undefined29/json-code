import { FormattingProvider } from '../../editor/language/providers/FormattingProvider.js';
import { Language } from '../../editor/language/JsonLanguage.js';
import { monaco } from '../../editor/monaco.js';
import { JsonFormatter } from '../../json/JsonFormatter.js';
import { JsonMinifier } from '../../json/JsonMinifier.js';
import { JsonParser } from '../../json/JsonParser.js';
import { JsonWriter } from '../../json/JsonWriter.js';
import { Disposable } from '../../shared/Disposables.js';
import { Emitter } from '../../shared/Emitter.js';

export const DocumentView = Object.freeze({ Formatted: 'formatted', Raw: 'raw' });

let lastId = 0;

export class JsonDocument extends Disposable {
  constructor(workbench, { name, text, url = null, origin = '', isLines = false, allowsComments = false, isFile = false, handle = null, view }) {
    super();
    this.workbench = workbench;
    this.id = `document-${++lastId}`;
    this.name = name;
    this.url = url;
    this.origin = origin;
    this.source = text;
    this.isLines = isLines;
    this.allowsComments = allowsComments;
    this.isFile = isFile;
    this.handle = handle;
    this.view = isFile ? DocumentView.Raw : view ?? workbench.settings.get('jsonCode.openAs');
    this.isReadOnly = !isFile && workbench.settings.get('jsonCode.readOnly');
    this.models = new Map();
    this.savedVersion = 0;
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
    this.register(workbench.settings.onDidChange((change) => this.handleSettings(change)));
  }

  get parseOptions() {
    return { allowComments: this.allowsComments, allowTrailingCommas: this.allowsComments, allowManyRoots: this.isLines };
  }

  get model() {
    return this.modelOf(this.view);
  }

  modelOf(view) {
    if (!this.models.has(view)) this.models.set(view, this.createModel(view));
    return this.models.get(view);
  }

  createModel(view) {
    const text = view === DocumentView.Raw ? this.source : this.format(this.source);
    const path = `/${this.id}/${view}/${this.name.replace(/[\\/]/g, '_')}`;
    const model = monaco.editor.createModel(text, Language.Json, monaco.Uri.from({ scheme: 'json-code', path }));
    this.workbench.trees.configure(model, this.parseOptions);
    this.register(this.workbench.diagnostics.watch(model));
    this.register(model.onDidChangeContent(() => this.changed.fire('content')));
    this.register(model);
    if (view === this.view) this.savedVersion = model.getAlternativeVersionId();
    return model;
  }

  get tree() {
    return this.workbench.trees.of(this.model);
  }

  get text() {
    return this.model.getValue();
  }

  get isDirty() {
    const model = this.models.get(this.view);
    return Boolean(model) && !this.isReadOnly && model.getAlternativeVersionId() !== this.savedVersion;
  }

  markSaved() {
    this.savedVersion = this.model.getAlternativeVersionId();
    this.changed.fire('state');
  }

  format(text) {
    const { settings } = this.workbench;
    const formatter = new JsonFormatter(FormattingProvider.options(settings));
    return formatter.format(settings.get('jsonCode.format.sortKeys') ? this.sorted(text) : text);
  }

  sorted(text) {
    const tree = JsonParser.parse(text, this.parseOptions);
    return tree.isEmpty || tree.hasComments || tree.errors.length > 0 ? text : new JsonWriter(tree, { sortKeys: true }).write();
  }

  handleSettings(change) {
    if (change.affects('jsonCode.readOnly') && !this.isFile) this.setReadOnly(this.workbench.settings.get('jsonCode.readOnly'));
    const isFormatChanged = change.affects('jsonCode.format') || change.affects('editor.tabSize') || change.affects('editor.insertSpaces');
    if (!isFormatChanged || this.isFile || this.isDirty || !this.models.has(DocumentView.Formatted)) return;
    this.models.get(DocumentView.Formatted).setValue(this.format(this.source));
    if (this.view === DocumentView.Formatted) this.markSaved();
  }

  setReadOnly(isReadOnly) {
    if (this.isReadOnly === isReadOnly) return;
    this.isReadOnly = isReadOnly;
    this.savedVersion = this.model.getAlternativeVersionId();
    this.changed.fire('state');
  }

  setView(view) {
    if (this.view === view || this.isFile) return;
    this.view = view;
    this.savedVersion = this.model.getAlternativeVersionId();
    this.changed.fire('view');
  }

  replaceText(text) {
    const { model } = this;
    model.pushStackElement();
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
    model.pushStackElement();
  }

  sortKeys() {
    this.replaceText(new JsonFormatter(FormattingProvider.options(this.workbench.settings)).format(new JsonWriter(this.tree, { sortKeys: true }).write()));
  }

  minify() {
    this.replaceText(new JsonMinifier().minify(this.text, { manyRoots: this.isLines }));
  }

  reformat() {
    this.replaceText(new JsonFormatter(FormattingProvider.options(this.workbench.settings)).format(this.text));
  }

  repair() {
    this.replaceText(new JsonFormatter(FormattingProvider.options(this.workbench.settings)).format(JsonWriter.repair(this.text)));
  }

  fragment(id) {
    return this.tree.raw(id);
  }
}
