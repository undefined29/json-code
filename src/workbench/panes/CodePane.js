import { ICodeEditorService } from 'monaco-editor/editor/browser/services/codeEditorService.js';
import { monaco } from '../../editor/monaco.js';
import { service } from '../../editor/Services.js';
import { h } from '../../shared/dom.js';
import { Pane } from './Pane.js';

export class CodePane extends Pane {
  constructor(workbench, options) {
    super(workbench, options);
    this.editor = null;
  }

  get codeEditor() {
    return this.editor;
  }

  get options() {
    return {};
  }

  get model() {
    return null;
  }

  create() {
    const host = h('div', { class: 'jc-code' });
    this.element.append(host);
    this.editor = monaco.editor.create(host, { ...this.workbench.editorSettings.editorOptions(), ...CodePane.fixedOptions, ...this.options, model: this.model });
    this.register(this.editor);
    this.register(this.settings.onDidChange((change) => (change.affects('editor') || change.affects('jsonCode')) && this.applyOptions()));
  }

  static fixedOptions = { automaticLayout: true, fixedOverflowWidgets: true, lineNumbersMinChars: 3 };

  applyOptions() {
    this.editor.updateOptions({ ...this.workbench.editorSettings.editorOptions(), ...CodePane.fixedOptions, ...this.options });
  }

  show() {
    super.show();
    service(ICodeEditorService).setActiveCodeEditor(this.editor);
  }

  hide() {
    super.hide();
    if (service(ICodeEditorService).getActiveCodeEditor() === this.editor) service(ICodeEditorService).setActiveCodeEditor(null);
  }

  focus() {
    this.editor?.focus();
  }
}
