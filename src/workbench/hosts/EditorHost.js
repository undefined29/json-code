import { Messenger } from '../../shared/Messenger.js';
import { t } from '../../shared/I18n.js';
import { DocumentView, JsonDocument } from '../documents/JsonDocument.js';
import { DocumentPane } from '../panes/DocumentPane.js';
import { UpdatePane } from '../panes/UpdatePane.js';
import { WelcomePane } from '../panes/WelcomePane.js';
import { Clipboard } from '../widgets/Clipboard.js';
import { FilePicker } from '../widgets/FilePicker.js';
import { WorkbenchHost } from './WorkbenchHost.js';

const FILE_TYPES = [{ description: 'JSON', accept: { 'application/json': ['.json', '.jsonc', '.json5', '.geojson', '.webmanifest', '.har', '.ndjson', '.jsonl', '.map'] } }];
const NEW_FILE = '{\n  \n}\n';
const UPDATE_PAGE = 'update';
const THEME_FILE = /(?:\.vsix|color-theme\.jsonc?)$/i;

export class EditorHost extends WorkbenchHost {
  constructor() {
    super();
    this.untitled = 0;
  }

  prepare(root) {
    document.body.replaceChildren(root);
  }

  async open(workbench) {
    this.acceptDrops(workbench);
    window.addEventListener('beforeunload', (event) => {
      if (workbench.editorArea.panes.some((pane) => pane.isDirty && pane.document?.isFile)) event.preventDefault();
    });
    const id = location.hash.slice(1);
    if (id === UPDATE_PAGE) {
      document.title = t('update.title');
      workbench.layoutState.isTemporary = true;
      workbench.sideBar.hide({ focus: false });
      workbench.editorArea.open(new UpdatePane(workbench));
      return;
    }
    const draft = id ? await Messenger.send('editor.draft', { id }) : null;
    if (draft?.url && draft.text === undefined) await this.loadUrl(workbench, draft.url);
    else if (draft) this.openText(workbench, draft);
    if (!workbench.editorArea.active) this.showEmpty(workbench);
    if (id) history.replaceState(null, '', location.pathname);
  }

  showEmpty(workbench) {
    workbench.editorArea.open(new WelcomePane(workbench), { focus: false });
  }

  openText(workbench, { text, name, url = null }) {
    const document = new JsonDocument(workbench, { name: name || t('document.untitled', { count: ++this.untitled }), text, url, view: DocumentView.Formatted });
    document.setReadOnly(false);
    this.show(workbench, document);
  }

  show(workbench, document) {
    const pane = workbench.editorArea.open(new DocumentPane(workbench, document));
    const welcome = workbench.editorArea.find('welcome');
    if (welcome) workbench.editorArea.close(welcome);
    return pane;
  }

  newFile(workbench) {
    const pane = this.show(workbench, new JsonDocument(workbench, { name: `untitled-${++this.untitled}.json`, text: NEW_FILE, isFile: true }));
    pane.codeEditor.setPosition({ lineNumber: 2, column: 3 });
  }

  async openFiles(workbench) {
    if (window.showOpenFilePicker) {
      let handles;
      try {
        handles = await window.showOpenFilePicker({ multiple: true, types: FILE_TYPES });
      } catch {
        return;
      }
      for (const handle of handles) await this.openFile(workbench, await handle.getFile(), handle);
      return;
    }
    for (const file of await FilePicker.pick('.json,.jsonc,.ndjson,.jsonl,application/json', { multiple: true })) await this.openFile(workbench, file);
  }

  async openFile(workbench, file, handle = null) {
    const text = await file.text();
    this.show(
      workbench,
      new JsonDocument(workbench, { name: file.name, text, isFile: true, handle, isLines: /\.(?:ndjson|jsonl)$/i.test(file.name), allowsComments: /\.jsonc$/i.test(file.name) }),
    );
  }

  async openClipboard(workbench) {
    const text = await Clipboard.read();
    if (!text?.trim()) workbench.messages.info(t('diff.emptyClipboard'));
    else this.openText(workbench, { text, name: t('diff.clipboard') });
  }

  async openUrl(workbench) {
    const url = await workbench.input({ prompt: t('url.prompt'), placeHolder: 'https://', validateInput: async (value) => (/^https?:\/\/\S+$/i.test(value) ? undefined : t('url.invalid')) });
    if (url) await this.loadUrl(workbench, url);
  }

  async loadUrl(workbench, url) {
    try {
      const { text } = await Messenger.send('page.fetch', { url });
      this.openText(workbench, { text, url, name: decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? new URL(url).host) });
    } catch {
      workbench.messages.error(t('url.failed', { url }));
    }
  }

  acceptDrops(workbench) {
    const { root } = workbench;
    const hasFiles = (event) => event.dataTransfer?.types.includes('Files');
    root.addEventListener('dragover', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      root.classList.add('dropping');
    }, true);
    root.addEventListener('dragleave', (event) => event.relatedTarget === null && root.classList.remove('dropping'));
    root.addEventListener('drop', async (event) => {
      root.classList.remove('dropping');
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const entries = [...event.dataTransfer.items].filter((item) => item.kind === 'file').map((item) => ({ file: item.getAsFile(), handle: item.getAsFileSystemHandle?.() }));
      for (const { file, handle } of entries) {
        if (THEME_FILE.test(file.name)) await workbench.importThemeFiles([file]);
        else await this.openFile(workbench, file, await handle);
      }
    }, true);
  }

  async save(document, { isNew = false } = {}) {
    if (!window.showSaveFilePicker) return super.save(document);
    try {
      if (!document.handle || isNew) document.handle = await window.showSaveFilePicker({ suggestedName: /\.\w+$/.test(document.name) ? document.name : `${document.name}.json`, types: FILE_TYPES });
      const stream = await document.handle.createWritable();
      await stream.write(document.text);
      await stream.close();
      document.name = document.handle.name;
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false;
      throw error;
    }
  }
}
