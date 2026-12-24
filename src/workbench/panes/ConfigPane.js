import { parse } from 'jsonc-parser';
import { Language } from '../../editor/language/JsonLanguage.js';
import { monaco } from '../../editor/monaco.js';
import { debounce } from '../../shared/dom.js';
import { CodePane } from './CodePane.js';

export class ConfigPane extends CodePane {
  constructor(workbench, { id, title, source }) {
    super(workbench, { id, title, description: title, icon: 'settings-gear' });
    this.source = source;
    this.config = null;
    this.save = debounce(() => this.write(), 350);
    this.register(source.onDidChange(() => this.receive()));
  }

  get model() {
    if (!this.config) {
      this.config = this.register(monaco.editor.createModel(this.source.text, Language.Settings, monaco.Uri.from({ scheme: 'json-code', path: `/${this.title}` })));
      this.workbench.trees.configure(this.config, { allowComments: true, allowTrailingCommas: true });
      this.register(this.workbench.diagnostics.watch(this.config));
      this.register(this.config.onDidChangeContent(() => this.save()));
    }
    return this.config;
  }

  write() {
    const text = this.config.getValue();
    const errors = [];
    parse(text, errors, { allowTrailingComma: true });
    if (errors.length === 0 && text !== this.source.text) this.source.write(text);
  }

  receive() {
    if (!this.config || this.config.getValue() === this.source.text || this.editor?.hasTextFocus()) return;
    this.config.setValue(this.source.text);
  }

  revealKey(key) {
    const offset = this.config.getValue().indexOf(`"${key}"`);
    if (offset < 0) return;
    const position = this.config.getPositionAt(offset);
    this.editor.setPosition(position);
    this.editor.revealPositionInCenter(position);
  }

  dispose() {
    this.save.cancel();
    if (this.config) this.write();
    super.dispose();
  }
}
