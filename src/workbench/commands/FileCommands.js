import { JsonFormatter } from '../../json/JsonFormatter.js';
import { FormattingProvider } from '../../editor/language/providers/FormattingProvider.js';
import { Messenger } from '../../shared/Messenger.js';
import { t } from '../../shared/I18n.js';
import { DiffPane } from '../panes/DiffPane.js';
import { Clipboard } from '../widgets/Clipboard.js';
import { FilePicker } from '../widgets/FilePicker.js';
import { CommandGroup } from './CommandGroup.js';

export class FileCommands extends CommandGroup {
  get commands() {
    const { workbench } = this;
    const isReady = () => Boolean(this.document);
    const isEditorPage = () => !workbench.host.isPage;
    const define = (id, key, run, options = {}) => ({ id: `jsonCode.${id}`, title: t(`command.${key}`), category: this.categories.file, run, ...options });
    return [
      define('newFile', 'newFile', () => workbench.host.newFile(workbench), { isAvailable: isEditorPage }),
      define('openFile', 'openFile', () => workbench.host.openFiles(workbench), { keys: ['ctrl+o'], isAvailable: isEditorPage }),
      define('openClipboard', 'openClipboard', () => workbench.host.openClipboard(workbench), { isAvailable: isEditorPage }),
      define('openUrl', 'openUrl', () => workbench.host.openUrl(workbench), { isAvailable: isEditorPage }),
      define('save', 'save', () => this.save(), { keys: ['ctrl+s'], isAvailable: isReady }),
      define('saveAs', 'saveAs', () => this.save({ isNew: true }), { keys: ['ctrl+shift+s'], isAvailable: isReady }),
      define('openInEditor', 'openInEditor', () => this.openInEditor(), { isAvailable: () => isReady() && workbench.host.isPage }),
      define('openEditor', 'openEditor', () => Messenger.send('editor.open'), { isAvailable: () => workbench.host.isPage }),
      define('compareWithClipboard', 'compareWithClipboard', () => this.compareWithClipboard(), { isAvailable: isReady }),
      define('compareWithFile', 'compareWithFile', () => this.compareWithFile(), { isAvailable: isReady }),
      define('compareWithFresh', 'compareWithFresh', () => this.compareWithFresh(), { isAvailable: () => Boolean(this.document?.url) }),
      define('compareWithOriginal', 'compareWithOriginal', () => this.compare(this.document.source, t('diff.original'), { isBefore: true }), { isAvailable: isReady }),
    ];
  }

  async save(options) {
    if (!this.document) return;
    if (await this.workbench.host.save(this.document, options)) this.document.markSaved();
  }

  openInEditor() {
    return Messenger.send('editor.open', { draft: { text: this.document.text, name: this.pane.title, url: this.document.url } });
  }

  normalize(text) {
    return new JsonFormatter({ ...FormattingProvider.options(this.workbench.settings) }).format(text);
  }

  compare(other, otherName, { isBefore = false } = {}) {
    const current = { text: this.normalize(this.document.text), name: this.pane.title };
    const second = { text: this.normalize(other), name: otherName };
    const [original, modified] = isBefore ? [second, current] : [current, second];
    this.workbench.editorArea.open(new DiffPane(this.workbench, { original: original.text, modified: modified.text, originalName: original.name, modifiedName: modified.name }));
  }

  async compareWithClipboard() {
    const text = await Clipboard.read();
    if (!text?.trim()) this.workbench.messages.info(t('diff.emptyClipboard'));
    else this.compare(text, t('diff.clipboard'));
  }

  async compareWithFile() {
    const [file] = await FilePicker.pick('.json,.jsonc,.txt,application/json');
    if (file) this.compare(await file.text(), file.name);
  }

  async compareWithFresh() {
    if (!this.document?.url) return;
    const close = this.workbench.messages.status(t('diff.requesting'));
    try {
      const { text } = await Messenger.send('page.fetch', { url: this.document.url });
      this.compare(text, t('diff.fresh', { time: new Date().toLocaleTimeString() }));
    } catch {
      this.workbench.messages.error(t('diff.requestFailed'));
    } finally {
      close.close();
    }
  }
}
