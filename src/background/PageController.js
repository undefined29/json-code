import { I18n } from '../shared/I18n.js';
import { Controller } from './Controller.js';

const SOURCE_ID = 'json-code-source';

export class PageController extends Controller {
  get routes() {
    return {
      'page.prepare': ({ languages }, sender) => this.prepare(PageController.target(sender), languages),
      'page.expose': (_, sender) => this.expose(PageController.target(sender)),
      'page.force': ({ tabId }) => this.force(tabId),
      'page.worker': () => this.worker(),
      'page.fetch': ({ url }) => this.fetch(url),
    };
  }

  static target(sender) {
    return { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] };
  }

  async prepare(target, languages) {
    const settings = await this.service.settings();
    const language = I18n.resolve(settings.get('jsonCode.language'), languages) === 'ru' ? ['nls/ru.js'] : [];
    await Promise.all([
      chrome.scripting.insertCSS({ target, files: ['workbench.css'] }),
      chrome.scripting.executeScript({ target, files: [...language, 'workbench.js'], injectImmediately: true }),
    ]);
  }

  async expose(target) {
    await chrome.scripting.executeScript({
      target,
      world: 'MAIN',
      args: [SOURCE_ID],
      func: (id) => {
        let value;
        Object.defineProperty(window, 'json', {
          configurable: true,
          get: () => (value ??= JSON.parse(document.getElementById(id).textContent)),
        });
        console.log('%c{ }%c json', 'color:#79b8ff;font-weight:bold', 'color:inherit');
      },
    });
  }

  async force(tabId) {
    try {
      return await chrome.tabs.sendMessage(tabId, { type: 'detector.force' });
    } catch {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['detector.js'] });
      return chrome.tabs.sendMessage(tabId, { type: 'detector.force' });
    }
  }

  async worker() {
    const response = await fetch(chrome.runtime.getURL('editor.worker.js'));
    return response.text();
  }

  async fetch(url) {
    if (!/^https?:/i.test(url)) throw new Error('unsupported-url');
    const response = await fetch(url, { credentials: 'include', cache: 'no-store' });
    const text = await response.text();
    return { text, status: response.status, contentType: response.headers.get('content-type') ?? '' };
  }
}
