import { h, icon } from '../shared/dom.js';
import { I18n, t } from '../shared/I18n.js';
import { Messenger } from '../shared/Messenger.js';
import { Settings } from '../shared/Settings.js';
import { SiteRules } from '../shared/SiteRules.js';
import { Store, StoreKey } from '../shared/Store.js';
import { Version } from '../update/Version.js';
import { logo } from '../workbench/widgets/Images.js';

const ICONS = 'codicon.ttf';

export class PopupPage {
  constructor(body) {
    this.body = body;
    this.store = new Store();
  }

  async start() {
    this.settings = await new Settings(this.store).load();
    I18n.use(this.settings.get('jsonCode.language'));
    document.fonts.add(await new FontFace('codicon', `url(${ICONS})`).load());
    [this.tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    this.site = SiteRules.nameOf(this.tab?.url ?? '');
    this.state = await this.detectorState();
    await this.applyTheme();
    this.render(await Messenger.send('themes.list'), await this.store.read(StoreKey.Themes, StoreKey.Update));
  }

  async applyTheme() {
    const stored = await this.store.read(StoreKey.ActiveTheme);
    const colors = stored[StoreKey.ActiveTheme]?.theme.colors ?? {};
    const pick = (...ids) => ids.map((id) => colors[id]).find(Boolean);
    const variables = {
      '--background': pick('sideBar.background', 'editor.background'),
      '--foreground': pick('sideBar.foreground', 'foreground', 'editor.foreground'),
      '--hover': pick('list.hoverBackground'),
      '--input': pick('input.background', 'dropdown.background'),
      '--accent': pick('button.background', 'focusBorder'),
      '--accent-text': pick('button.foreground'),
      '--muted': pick('descriptionForeground'),
    };
    for (const [name, value] of Object.entries(variables)) if (value) document.documentElement.style.setProperty(name, value);
  }

  async detectorState() {
    try {
      return await chrome.tabs.sendMessage(this.tab.id, { type: 'detector.state' });
    } catch {
      return null;
    }
  }

  get isSupported() {
    return /^(?:https?|file):/.test(this.tab?.url ?? '');
  }

  get isSiteEnabled() {
    return !new SiteRules(this.settings.get('jsonCode.disabledSites')).matches(this.tab.url);
  }

  render(builtin, stored) {
    const custom = Object.values(stored[StoreKey.Themes] ?? {});
    const labels = [...custom, ...builtin].map((theme) => theme.label);
    const current = this.settings.get('workbench.colorTheme');
    const { version } = chrome.runtime.getManifest();
    const { release } = stored[StoreKey.Update] ?? {};
    const isOutdated = release && Version.isNewer(release.version, version);
    const theme = h('select', { onchange: () => this.settings.set('workbench.colorTheme', theme.value) }, labels.map((label) => h('option', { value: label, selected: label === current }, label)));
    this.body.replaceChildren(
      h('header', {}, logo(), h('strong', {}, 'JSON Code'), h('span', { class: 'version' }, version)),
      ...(this.isSupported ? this.siteControls() : []),
      h('label', { class: 'row' }, h('span', {}, t('popup.theme')), theme),
      h('hr'),
      this.link('new-window', t('command.openEditor'), () => Messenger.send('editor.open')),
      this.link('cloud-download', isOutdated ? t('update.menu', { version: release.version }) : t('command.checkForUpdate'), () => Messenger.send('update.open')),
    );
  }

  siteControls() {
    const toggle = h('input', { type: 'checkbox', checked: this.isSiteEnabled, onchange: () => this.toggleSite(toggle.checked) });
    return [
      h('label', { class: 'row' }, h('span', {}, t('popup.enabledOn', { site: this.site })), toggle),
      !this.state?.isMounted && this.link('json', t('popup.force'), () => this.force()),
    ].filter(Boolean);
  }

  link(name, label, run) {
    return h('button', { type: 'button', class: 'link', onclick: async () => { await run(); window.close(); } }, icon(name), label);
  }

  async toggleSite(isEnabled) {
    const sites = this.settings.get('jsonCode.disabledSites');
    const next = isEnabled ? sites.filter((pattern) => !new SiteRules([pattern]).matches(this.tab.url)) : [...sites, this.site];
    await this.settings.set('jsonCode.disabledSites', next);
    if (this.state?.isMounted || isEnabled) await chrome.tabs.reload(this.tab.id);
  }

  async force() {
    await Messenger.send('page.force', { tabId: this.tab.id });
  }
}
