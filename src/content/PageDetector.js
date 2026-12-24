import { Messenger } from '../shared/Messenger.js';
import { SiteRules } from '../shared/SiteRules.js';
import { StoreKey } from '../shared/Store.js';
import { JsonSource } from './JsonSource.js';

const DEFAULT_RULES = { enabled: true, disabledSites: [], maxFileSize: 60 };
const COVER_TIMEOUT = 8000;

export class PageDetector {
  constructor(page) {
    this.page = page;
    this.cover = null;
    this.isMounted = false;
    this.isPromising = JsonSource.looksPromising(page.contentType, location.href);
  }

  start() {
    chrome.runtime.onMessage.addListener((message, _, respond) => this.receive(message, respond));
    if (this.isPromising) {
      this.showCover();
      this.isAllowed().then((isAllowed) => isAllowed && this.prepare());
    }
    if (this.page.readyState === 'loading') this.page.addEventListener('DOMContentLoaded', () => this.detect(), { once: true });
    else this.detect();
  }

  receive(message, respond) {
    if (message?.type === 'detector.state') respond({ isMounted: this.isMounted, hasText: Boolean(this.page.body?.textContent?.trim()) });
    if (message?.type === 'detector.force') this.force().then(respond);
    return message?.type === 'detector.force';
  }

  async showCover() {
    const style = this.page.createElement('style');
    style.textContent = 'body{visibility:hidden!important}body:not(:has(>.jc-workbench))>*{display:none!important}';
    this.cover = style;
    (this.page.head ?? this.page.documentElement)?.append(style);
    setTimeout(() => this.hideCover(), COVER_TIMEOUT);
    const stored = await chrome.storage.local.get(StoreKey.Cover);
    if (this.cover) style.textContent += `html{background:${stored[StoreKey.Cover] ?? '#24292e'}!important}`;
  }

  hideCover() {
    this.cover?.remove();
    this.cover = null;
  }

  async detect() {
    const text = this.readText();
    if (text === null) return this.hideCover();
    if (!(await this.isAllowed(text.length))) return this.hideCover();
    const source = new JsonSource({ contentType: this.page.contentType, url: location.href, text });
    const json = source.extract();
    if (json === null) return this.hideCover();
    await this.mount(source, json);
  }

  async isAllowed(length = 0) {
    const stored = await chrome.storage.local.get(StoreKey.PageRules);
    const { enabled, disabledSites, maxFileSize } = { ...DEFAULT_RULES, ...stored[StoreKey.PageRules] };
    return enabled && length <= maxFileSize * 1e6 && !new SiteRules(disabledSites).matches(location.href);
  }

  prepare() {
    return (this.preparation ??= Messenger.send('page.prepare', { languages: [chrome.i18n.getUILanguage(), ...navigator.languages] }));
  }

  readText() {
    const { body, contentType } = this.page;
    if (!body) return null;
    const pre = body.querySelector(':scope > pre');
    if (contentType !== 'text/html') return pre?.textContent ?? body.textContent;
    const elements = [...body.children].filter((element) => !['SCRIPT', 'STYLE'].includes(element.tagName));
    const isBare = elements.length === 0 || (elements.length === 1 && elements[0] === pre);
    if (!isBare) return null;
    const text = pre?.textContent ?? [...body.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.data).join('');
    return /^\s*[[{]/.test(text) ? text : null;
  }

  async force() {
    if (this.isMounted) return true;
    const { body, contentType } = this.page;
    const text = body?.querySelector(':scope > pre')?.textContent ?? body?.innerText ?? '';
    const source = new JsonSource({ contentType, url: location.href, text });
    await this.mount(source, source.extract() ?? text);
    return true;
  }

  async mount(source, text) {
    this.isMounted = true;
    try {
      await this.prepare();
      const { Workbench, PageHost } = globalThis.JsonCode;
      const { name, isLines, allowsComments } = source;
      await Workbench.launch(new PageHost({ text, name, isLines, allowsComments, url: location.href, reveal: () => this.hideCover() }));
    } catch (error) {
      this.restore(source.original, error);
    }
  }

  restore(text, error) {
    console.error('[JSON Code]', error);
    this.isMounted = false;
    this.preparation = null;
    if (this.page.querySelector('.jc-workbench')) {
      const pre = this.page.createElement('pre');
      pre.textContent = text;
      this.page.body.replaceChildren(pre);
    }
    this.hideCover();
  }
}
