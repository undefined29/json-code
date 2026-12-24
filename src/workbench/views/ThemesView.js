import { ThemeType } from '../../theme/ThemeNormalizer.js';
import { debounce, h, icon, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { Messenger } from '../../shared/Messenger.js';
import { ColorEditor } from './ColorEditor.js';
import { SideView } from './SideView.js';

const Tab = Object.freeze({ Installed: 'installed', Catalog: 'catalog', Colors: 'colors' });
const SECTIONS = [
  ['themes.own', (theme) => theme.source !== 'builtin'],
  ['themes.dark', (theme) => theme.source === 'builtin' && theme.type === ThemeType.Dark],
  ['themes.light', (theme) => theme.source === 'builtin' && theme.type === ThemeType.Light],
  ['themes.contrast', (theme) => theme.source === 'builtin' && theme.type.startsWith('hc')],
];

export class ThemesView extends SideView {
  constructor(workbench) {
    super(workbench, { id: 'themes', title: t('view.themes'), icon: 'symbol-color', command: 'workbench.view.themes' });
    this.themes = workbench.themes;
    this.tab = Tab.Installed;
    this.tabs = h('div', { class: 'jc-segments', role: 'tablist' });
    this.body = h('div', { class: 'jc-themes-body' });
    this.element.append(this.tabs, this.body);
    this.colors = this.register(new ColorEditor(workbench));
    this.register(this.themes.onDidChange(() => this.isShown && this.syncActive()));
    this.register(this.themes.onDidChangeList(() => this.isShown && this.tab === Tab.Installed && this.renderInstalled()));
  }

  get actions() {
    return [
      { icon: 'add', title: t('command.createTheme'), run: () => this.workbench.commands.run('jsonCode.createTheme') },
      { icon: 'cloud-upload', title: t('command.importTheme'), run: () => this.workbench.commands.run('jsonCode.importTheme') },
    ];
  }

  onShow() {
    super.onShow();
    this.open(this.tab);
  }

  open(tab) {
    this.tab = tab;
    this.tabs.replaceChildren(
      ...Object.values(Tab).map((id) => h('button', { class: ['jc-segment', id === tab && 'active'], type: 'button', role: 'tab', 'aria-selected': String(id === tab), onclick: () => this.open(id) }, t(`themes.tab.${id}`))),
    );
    if (tab === Tab.Installed) this.renderInstalled();
    else if (tab === Tab.Catalog) this.renderCatalog();
    else this.renderColors();
  }

  renderColors() {
    this.body.replaceChildren(this.colors.element);
    this.colors.refresh();
  }

  async renderInstalled() {
    const list = await this.themes.list();
    if (this.tab !== Tab.Installed) return;
    this.filter ??= h('input', { class: 'jc-input', type: 'search', placeholder: t('themes.filter'), oninput: debounce(() => this.renderInstalled(), 80) });
    const query = this.filter.value.trim().toLowerCase();
    const shown = list.filter((theme) => theme.label.toLowerCase().includes(query));
    const sections = SECTIONS.map(([title, accepts]) => [title, shown.filter(accepts)]).filter(([, themes]) => themes.length > 0);
    const isFocused = document.activeElement === this.filter;
    const scroll = this.scroller?.scrollTop ?? 0;
    this.scroller = h('div', { class: 'jc-scroll' }, sections.map(([title, themes]) => [h('h3', { class: 'jc-section-title' }, t(title)), themes.map((theme) => this.renderTheme(theme))]));
    this.body.replaceChildren(h('div', { class: 'jc-view-tools' }, this.filter), this.scroller);
    this.scroller.scrollTop = scroll;
    if (isFocused) this.filter.focus();
    this.syncActive();
  }

  renderTheme(theme) {
    const isCustom = theme.source !== 'builtin';
    return h(
      'div',
      { class: 'jc-theme', role: 'button', tabIndex: 0, dataset: { label: theme.label }, onclick: () => this.themes.choose(theme.label), onkeydown: (event) => event.key === 'Enter' && this.themes.choose(theme.label) },
      ThemesView.swatch(theme.swatch),
      h('span', { class: 'jc-theme-name' }, theme.label),
      isCustom
        ? h(
            'span',
            { class: 'jc-row-actions' },
            iconButton('edit', t('themes.edit'), (event) => this.edit(event, theme)),
            iconButton('trash', t('themes.remove'), (event) => this.remove(event, theme)),
          )
        : null,
      icon('check', 'jc-theme-check'),
    );
  }

  static swatch(colors) {
    const bar = (color, width) => h('i', { style: { background: color, width: `${width}px` } });
    return h(
      'span',
      { class: 'jc-swatch', style: { background: colors.background } },
      h('span', {}, bar(colors.bracket, 3)),
      h('span', {}, bar(colors.key, 11), bar(colors.string, 14)),
      h('span', {}, bar(colors.key, 7), bar(colors.number, 6), bar(colors.literal, 8)),
    );
  }

  syncActive() {
    for (const element of this.body.querySelectorAll('.jc-theme')) element.classList.toggle('active', element.dataset.label === this.themes.current.label);
    if (this.tab === Tab.Colors) this.colors.refresh();
  }

  async edit(event, theme) {
    event.stopPropagation();
    await this.themes.choose(theme.label);
    this.open(Tab.Colors);
  }

  async remove(event, theme) {
    event.stopPropagation();
    if (!window.confirm(t('themes.removeConfirm', { name: theme.label }))) return;
    await this.themes.remove(theme.id);
  }

  renderCatalog() {
    this.query ??= h('input', { class: 'jc-input', type: 'search', placeholder: t('themes.catalogSearch'), oninput: debounce(() => this.searchCatalog(), 350) });
    this.results ??= h('div', { class: 'jc-scroll' });
    this.body.replaceChildren(h('div', { class: 'jc-view-tools' }, this.query, h('p', { class: 'jc-note' }, t('themes.catalogNote'))), this.results);
    if (!this.results.hasChildNodes()) this.searchCatalog();
    this.query.focus();
  }

  async searchCatalog(offset = 0) {
    const query = this.query.value.trim();
    this.request = {};
    const { request } = this;
    if (offset === 0) this.results.replaceChildren(h('p', { class: 'jc-note' }, t('themes.loading')));
    try {
      const { items, total } = await Messenger.send('catalog.search', { query, offset });
      if (request !== this.request) return;
      this.showResults(items, offset, total);
    } catch {
      if (request === this.request) this.results.replaceChildren(h('p', { class: 'jc-note' }, t('themes.offline')), h('button', { class: 'jc-button', type: 'button', onclick: () => this.searchCatalog() }, t('themes.retry')));
    }
  }

  showResults(items, offset, total) {
    if (offset === 0) this.results.replaceChildren();
    this.results.querySelector('.jc-more')?.remove();
    this.results.append(...items.map((item) => this.renderExtension(item)));
    const shown = offset + items.length;
    if (total === 0) this.results.append(h('p', { class: 'jc-note' }, t('search.nothing')));
    else if (shown < total && items.length > 0) this.results.append(h('button', { class: 'jc-button jc-more', type: 'button', onclick: () => this.searchCatalog(shown) }, t('themes.more')));
  }

  renderExtension(item) {
    const button = h('button', { class: 'jc-button', type: 'button', onclick: () => this.install(item, button) }, t('themes.install'));
    return h(
      'div',
      { class: 'jc-extension' },
      item.icon ? h('img', { src: item.icon, alt: '', loading: 'lazy', width: 36, height: 36, onerror: (event) => event.target.replaceWith(icon('symbol-color', 'jc-extension-icon')) }) : icon('symbol-color', 'jc-extension-icon'),
      h(
        'div',
        { class: 'jc-extension-info' },
        h('a', { class: 'jc-extension-title', href: item.page, target: '_blank', rel: 'noopener noreferrer', title: item.title }, item.title),
        h('div', { class: 'jc-extension-text', title: item.description }, item.description),
        h('div', { class: 'jc-extension-meta' }, h('span', {}, item.author), h('span', {}, icon('cloud-download'), ` ${Intl.NumberFormat(undefined, { notation: 'compact' }).format(item.downloads)}`), button),
      ),
    );
  }

  async install(item, button) {
    button.disabled = true;
    button.textContent = t('themes.installing');
    try {
      const themes = await Messenger.send('catalog.install', { url: item.download });
      await this.workbench.installThemes(themes);
      button.textContent = t('themes.installed');
    } catch (error) {
      button.disabled = false;
      button.textContent = t('themes.install');
      this.workbench.messages.error(t(error.message === 'no-themes' ? 'themes.noJsonThemes' : 'themes.installFailed', { name: item.title }));
    }
  }

  focus() {
    if (this.tab === Tab.Installed) this.filter?.focus();
  }
}
