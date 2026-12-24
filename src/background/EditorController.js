import { I18n, t } from '../shared/I18n.js';
import { Controller } from './Controller.js';

const EDITOR_PAGE = 'editor.html';
const MENU = Object.freeze({ Selection: 'open-selection', Link: 'open-link', Editor: 'open-editor' });

export class EditorController extends Controller {
  get routes() {
    return {
      'editor.open': ({ draft }) => this.open(draft),
      'editor.draft': ({ id }) => this.takeDraft(id),
    };
  }

  install() {
    chrome.runtime.onInstalled.addListener(() => this.createMenus());
    chrome.contextMenus.onClicked.addListener((info, tab) => this.handleMenu(info, tab));
    chrome.commands.onCommand.addListener((command) => command === 'open-editor' && this.open());
  }

  async createMenus() {
    const settings = await this.service.settings();
    I18n.use(settings.get('jsonCode.language'));
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({ id: MENU.Selection, title: t('menu.openSelection'), contexts: ['selection'] });
    chrome.contextMenus.create({ id: MENU.Link, title: t('menu.openLink'), contexts: ['link'] });
    chrome.contextMenus.create({ id: MENU.Editor, title: t('menu.openEditor'), contexts: ['action'] });
  }

  async handleMenu(info, tab) {
    if (info.menuItemId === MENU.Editor) return this.open();
    if (info.menuItemId === MENU.Link) return this.open({ url: info.linkUrl });
    const text = await this.readSelection(tab, info);
    return this.open({ text, name: t('document.selection') });
  }

  async readSelection(tab, info) {
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
        func: () => {
          const { activeElement } = document;
          const isField = activeElement && 'selectionStart' in activeElement && activeElement.selectionEnd > activeElement.selectionStart;
          return isField ? activeElement.value.slice(activeElement.selectionStart, activeElement.selectionEnd) : String(getSelection());
        },
      });
      return result || info.selectionText;
    } catch {
      return info.selectionText;
    }
  }

  async open(draft) {
    const url = new URL(chrome.runtime.getURL(EDITOR_PAGE));
    if (draft) {
      const id = crypto.randomUUID();
      await chrome.storage.session.set({ [`draft:${id}`]: draft });
      url.hash = id;
    }
    await chrome.tabs.create({ url: url.href });
  }

  async takeDraft(id) {
    const key = `draft:${id}`;
    const stored = await chrome.storage.session.get(key);
    return stored[key] ?? null;
  }
}
