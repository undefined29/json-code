import { Disposable } from '../shared/Disposables.js';
import { Messenger } from '../shared/Messenger.js';
import { StoreKey } from '../shared/Store.js';
import { t } from '../shared/I18n.js';
import { Version } from '../update/Version.js';

export class UpdateNotifier extends Disposable {
  constructor(workbench, state) {
    super();
    this.workbench = workbench;
    this.version = chrome.runtime.getManifest().version;
    this.release = null;
    this.isOrphan = false;
    this.register(workbench.store.onDidChange(({ key, value }) => key === StoreKey.Update && this.refresh(value)));
    this.listen(document, 'visibilitychange', () => this.checkConnection());
    this.listen(window, 'focus', () => this.checkConnection());
    this.refresh(state);
  }

  get isVisible() {
    return document.visibilityState === 'visible';
  }

  get label() {
    return this.release ? t('update.menu', { version: this.release.version }) : t('command.checkForUpdate');
  }

  refresh({ release, installed, announced, isTrusted } = {}) {
    this.release = release && Version.isNewer(release.version, this.version) ? release : null;
    this.workbench.activityBar.setBadge(this.release ? '1' : '');
    if (!this.isVisible || this.workbench.editorArea.find('update')) return;
    if (installed && !installed.isSeen && installed.version === this.version) this.announceInstalled(installed);
    else if (this.release && announced !== this.release.version && !(isTrusted && this.workbench.settings.get('jsonCode.autoUpdate'))) this.announceRelease();
  }

  announceInstalled({ version }) {
    Messenger.send('update.seen', { isInstalled: true });
    const notes = `${chrome.runtime.getManifest().homepage_url}/releases/tag/v${version}`;
    const actions = [{ label: t('update.notes'), isSecondary: true, run: () => window.open(notes, '_blank', 'noopener') }];
    this.workbench.messages.toast(t('update.toast.installed', { version }), 'info', actions, { isSticky: false });
  }

  announceRelease() {
    const { version } = this.release;
    Messenger.send('update.seen', { version });
    this.workbench.messages.toast(t('update.toast.available', { version }), 'info', [{ label: t('update.open'), run: () => this.open() }]);
  }

  open() {
    return Messenger.send('update.open');
  }

  checkConnection() {
    if (!this.isVisible || this.isOrphan || globalThis.chrome?.runtime?.id) return;
    this.isOrphan = true;
    this.workbench.activityBar.setBadge('');
    this.workbench.messages.toast(t('update.toast.orphan'), 'info', [{ label: t('settings.reload'), run: () => location.reload() }]);
  }
}
