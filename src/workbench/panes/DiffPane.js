import { Language } from '../../editor/language/JsonLanguage.js';
import { monaco } from '../../editor/monaco.js';
import { h } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { Pane } from './Pane.js';

let lastId = 0;

export class DiffPane extends Pane {
  constructor(workbench, { original, modified, originalName, modifiedName }) {
    super(workbench, { id: `diff-${++lastId}`, title: `${originalName} ↔ ${modifiedName}`, icon: 'diff' });
    this.texts = { original, modified };
    this.isInline = false;
  }

  get codeEditor() {
    return this.editor?.getModifiedEditor() ?? null;
  }

  get actions() {
    return [
      { icon: 'arrow-up', title: t('diff.previous'), run: () => this.editor.goToDiff('previous') },
      { icon: 'arrow-down', title: t('diff.next'), run: () => this.editor.goToDiff('next') },
      { icon: this.isInline ? 'split-horizontal' : 'list-flat', title: t(this.isInline ? 'diff.sideBySide' : 'diff.inline'), run: () => this.toggleInline() },
    ];
  }

  create() {
    const host = h('div', { class: 'jc-code' });
    this.element.append(host);
    this.notice = h('div', { class: 'jc-notice', hidden: true }, t('diff.same'));
    this.element.prepend(this.notice);
    this.editor = this.register(monaco.editor.createDiffEditor(host, this.options));
    const createModel = (text) => {
      const model = this.register(monaco.editor.createModel(text, Language.Json));
      this.workbench.trees.configure(model, { allowComments: true, allowManyRoots: true });
      return model;
    };
    const models = { original: createModel(this.texts.original), modified: createModel(this.texts.modified) };
    this.editor.setModel(models);
    this.register(
      this.editor.onDidUpdateDiff(() => {
        const changes = this.editor.getLineChanges();
        this.notice.hidden = changes === null || changes.length > 0;
      }),
    );
    this.register(this.settings.onDidChange((change) => (change.affects('editor') || change.affects('diffEditor')) && this.editor.updateOptions(this.options)));
  }

  get options() {
    return {
      ...this.workbench.editorSettings.diffOptions(),
      automaticLayout: true,
      fixedOverflowWidgets: true,
      readOnly: true,
      originalEditable: false,
      renderSideBySide: !this.isInline,
      stickyScroll: { enabled: false },
    };
  }

  toggleInline() {
    this.isInline = !this.isInline;
    this.editor.updateOptions({ renderSideBySide: !this.isInline, useInlineViewWhenSpaceIsLimited: this.isInline });
    this.changed.fire();
  }

  focus() {
    this.editor?.getModifiedEditor().focus();
  }

  dispose() {
    this.editor?.setModel(null);
    super.dispose();
  }
}
