import { FolderStore } from '../../update/FolderStore.js';
import { ExtensionFolder } from '../../update/ExtensionFolder.js';
import { UpdateProblem } from '../../update/UpdateError.js';
import { Messenger } from '../../shared/Messenger.js';
import { StoreKey } from '../../shared/Store.js';
import { h, icon } from '../../shared/dom.js';
import { I18n, t } from '../../shared/I18n.js';
import { logo } from '../widgets/Images.js';
import { InlineMarkdown } from '../widgets/InlineMarkdown.js';
import { Pane } from './Pane.js';

const PICKER = Object.freeze({ id: 'json-code-folder', mode: 'readwrite' });
const Area = Object.freeze({ Status: 'status', Folder: 'folder' });
const RESTART_TIMEOUT = 15000;
const NAVIGATION_TIMEOUT = 8000;

const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

export class UpdatePane extends Pane {
  constructor(workbench) {
    super(workbench, { id: 'update', title: t('update.title'), isClosable: false });
    this.folders = new FolderStore();
    this.markdown = new InlineMarkdown({});
    this.state = null;
    this.busy = '';
    this.problems = {};
  }

  renderIcon() {
    return logo();
  }

  create() {
    this.element.tabIndex = -1;
    this.body = h('div', { class: 'jc-update' });
    this.element.append(h('div', { class: 'jc-scroll jc-update-scroll' }, this.body));
    this.register(this.workbench.store.onDidChange(({ key }) => key === StoreKey.Update && !this.busy && this.refresh()));
    this.register(this.settings.onDidChange((change) => change.affects('jsonCode.autoUpdate') && this.render()));
    this.start();
  }

  async start() {
    await this.refresh();
    const { installed, checkedAt } = this.state;
    if (installed && !installed.isSeen) await Messenger.send('update.seen', { isInstalled: true });
    if (!checkedAt || Date.now() - checkedAt > 60000) await this.check();
  }

  async refresh() {
    this.state = await Messenger.send('update.state');
    this.render();
  }

  static explain(code) {
    const text = t(`update.problem.${code}`);
    return text.startsWith('update.problem.') ? t(`update.problem.${UpdateProblem.Disk}`) : text;
  }

  async perform(area, busy, action) {
    this.busy = busy;
    this.problems = {};
    this.render();
    try {
      await action();
    } catch (error) {
      if (error.name !== 'AbortError') this.problems = { [area]: error.message };
    } finally {
      this.busy = '';
      await this.refresh();
    }
  }

  check() {
    return this.perform(Area.Status, 'check', () => Messenger.send('update.check'));
  }

  apply(isForced = false) {
    return this.perform(Area.Status, 'apply', async () => {
      const folder = await this.folders.read();
      if (!folder) throw new Error(UpdateProblem.NoAccess);
      if ((await folder.requestPermission()) !== 'granted') throw new Error(UpdateProblem.NoAccess);
      await Messenger.send('update.apply', { isForced });
      await wait(RESTART_TIMEOUT);
    });
  }

  chooseFolder() {
    return this.perform(Area.Folder, 'folder', async () => {
      const folder = await ExtensionFolder.locate(await window.showDirectoryPicker(PICKER));
      if (!folder) throw new Error('wrongFolder');
      await this.folders.write(folder);
      await Messenger.send('update.revisit');
      await wait(NAVIGATION_TIMEOUT);
    });
  }

  allowAlways() {
    return this.perform(Area.Folder, 'folder', async () => {
      const folder = await this.folders.read();
      if ((await folder.requestPermission()) !== 'granted') throw new Error(UpdateProblem.NoAccess);
      await Messenger.send('update.revisit', { isAnswered: true });
      await wait(NAVIGATION_TIMEOUT);
    });
  }

  render() {
    if (!this.state) return;
    const { version, isManaged, checkedAt } = this.state;
    const checked = checkedAt ? t('update.checkedAt', { time: new Intl.DateTimeFormat(I18n.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(checkedAt) }) : '';
    this.body.replaceChildren(
      h('h1', {}, t('update.title')),
      h('p', {}, [t('update.version', { version }), checked].filter(Boolean).join(' · ')),
      this.renderStatus(),
      isManaged ? this.renderManaged() : this.renderAutomatic(),
    );
  }

  card(className, ...content) {
    return h('section', { class: ['jc-card', className] }, ...content);
  }

  button(label, run, { isSecondary = false } = {}) {
    return h('button', { class: ['jc-button', isSecondary && 'secondary'], type: 'button', disabled: Boolean(this.busy), onclick: run }, label);
  }

  text(key, values) {
    return h('p', {}, this.markdown.render(t(key, values)));
  }

  renderStatus() {
    const { release, installed, error, version } = this.state;
    if (this.busy === 'check') return this.card('', h('div', { class: 'jc-card-row' }, icon('loading', 'codicon-modifier-spin'), h('strong', {}, t('update.checking'))));
    if (this.busy === 'apply') return this.card('', h('div', { class: 'jc-card-row' }, icon('loading', 'codicon-modifier-spin'), h('strong', {}, t('update.installing'))));
    const code = this.problems[Area.Status] ?? error;
    const problem = code ? UpdatePane.explain(code) : '';
    const notes = (url) => h('a', { href: url, target: '_blank', rel: 'noopener' }, t('update.notes'));
    if (release) {
      const isBlocked = code === UpdateProblem.Busy;
      return this.card(
        '',
        h('div', { class: 'jc-card-row' }, icon('cloud-download'), h('strong', {}, t('update.available', { version: release.version })), notes(release.notes)),
        problem ? h('p', { class: 'jc-card-problem' }, problem) : null,
        h('div', { class: 'jc-card-actions' }, this.state.folder ? this.button(t(isBlocked ? 'update.applyAnyway' : 'update.apply'), () => this.apply(isBlocked)) : null, this.button(t('update.download'), () => this.download(release), { isSecondary: Boolean(this.state.folder) })),
      );
    }
    const isFresh = installed?.version === version;
    return this.card(
      '',
      h('div', { class: 'jc-card-row' }, icon(problem ? 'warning' : 'pass'), h('strong', {}, problem || t(isFresh ? 'update.installed' : 'update.latest', { version }))),
      h('div', { class: 'jc-card-actions' }, this.button(t('update.check'), () => this.check(), { isSecondary: true })),
    );
  }

  download({ version, file }) {
    window.open(`${this.state.project}/releases/download/v${version}/${file}`, '_blank', 'noopener');
  }

  renderManaged() {
    return this.card('', h('div', { class: 'jc-card-row' }, icon('extensions'), h('strong', {}, t('update.managed'))));
  }

  renderAutomatic() {
    const { folder, isTrusted } = this.state;
    if (!window.showDirectoryPicker) return this.card('', h('h2', {}, t('update.automatic')), this.text('update.unsupported'));
    const isOn = this.settings.get('jsonCode.autoUpdate');
    const isReady = Boolean(folder && isTrusted);
    return this.card(
      '',
      h('h2', {}, t('update.automatic')),
      this.text(isReady ? (isOn ? 'update.ready' : 'update.off') : 'update.intro'),
      isReady ? null : h('ol', { class: 'jc-steps' }, this.renderFolderStep(folder), this.renderAccessStep(folder)),
      isReady || folder ? this.renderOptions(isOn, folder) : null,
    );
  }

  renderFolderProblem() {
    const code = this.problems[Area.Folder];
    return code ? h('p', { class: 'jc-card-problem' }, UpdatePane.explain(code)) : null;
  }

  renderFolderStep(folder) {
    return h(
      'li',
      { class: ['jc-step', folder && 'done'] },
      h('strong', {}, t('update.step.folder')),
      folder ? this.text('update.step.folder.done', { name: folder.name }) : this.text('update.step.folder.text'),
      folder ? null : this.renderFolderProblem(),
      folder ? null : this.button(t('update.step.folder.button'), () => this.chooseFolder()),
    );
  }

  renderAccessStep(folder) {
    const { wasRefused } = this.state;
    return h(
      'li',
      { class: ['jc-step', !folder && 'later'] },
      h('strong', {}, t('update.step.access')),
      this.text(wasRefused ? 'update.step.access.again' : 'update.step.access.text'),
      folder ? this.renderFolderProblem() : null,
      folder ? this.button(t('update.step.access.button'), () => this.allowAlways()) : null,
    );
  }

  renderOptions(isOn, folder) {
    const toggle = h('input', { type: 'checkbox', class: 'jc-checkbox', checked: isOn, onchange: () => this.settings.set('jsonCode.autoUpdate', toggle.checked) });
    return h(
      'div',
      { class: 'jc-card-options' },
      h('label', {}, toggle, h('span', {}, t('setting.jsonCode.autoUpdate.description'))),
      h('span', {}, t('update.folder', { name: folder.name }), ' ', h('button', { class: 'jc-link-button', type: 'button', onclick: () => Messenger.send('update.forget').then(() => this.refresh()) }, t('update.changeFolder'))),
    );
  }
}
