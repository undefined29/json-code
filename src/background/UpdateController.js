import { version as WORKER_VERSION } from '../../package.json';
import { StoreKey } from '../shared/Store.js';
import { FolderStore } from '../update/FolderStore.js';
import { ReleaseFeed } from '../update/ReleaseFeed.js';
import { UpdateError, UpdateProblem } from '../update/UpdateError.js';
import { UpdatePackage } from '../update/UpdatePackage.js';
import { Version } from '../update/Version.js';
import { Controller } from './Controller.js';

const ALARM = 'update';
const RETRY = 'update-retry';
const LOCK = 'json-code-update';
const STATE_LOCK = 'json-code-update-state';
const FIRST_CHECK_MINUTES = 1;
const PERIOD_MINUTES = 360;
const RETRY_MINUTES = 10;
const KEEP_ALIVE = 20000;
const LEAVE_TIMEOUT = 5000;
const SETTLE_TIME = 400;
const NEUTRAL_PAGE = 'chrome://newtab/';
const PAGE = 'editor.html#update';
const BADGE_COLOR = '#0078d4';

const sleep = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

export class UpdateController extends Controller {
  constructor(service) {
    super(service);
    this.manifest = chrome.runtime.getManifest();
    this.feed = new ReleaseFeed(this.manifest.homepage_url);
    this.folders = new FolderStore();
  }

  get routes() {
    return {
      'update.state': () => this.describe(),
      'update.check': () => this.check(),
      'update.apply': ({ isForced }, sender) => this.run(() => this.apply({ isForced, tabId: sender.tab?.id })),
      'update.revisit': ({ isAnswered }, sender) => this.revisit(sender.tab.id, isAnswered),
      'update.open': () => this.open(),
      'update.seen': (changes) => this.markSeen(changes),
      'update.forget': () => this.forget(),
    };
  }

  install() {
    chrome.runtime.onInstalled.addListener(() => this.schedule());
    chrome.runtime.onStartup.addListener(() => this.schedule());
    chrome.alarms.onAlarm.addListener(({ name }) => [ALARM, RETRY].includes(name) && this.check({ isScheduled: true }));
    this.prepare();
  }

  async prepare() {
    if (await this.isManaged()) return;
    const state = await this.read();
    if (WORKER_VERSION !== this.version && state.restarted !== this.version) {
      await this.remember({ restarted: this.version });
      chrome.runtime.reload();
      return;
    }
    if (!(await chrome.alarms.get(ALARM))) await this.schedule();
    if (state.current === this.version) await this.refreshBadge(state);
    else await this.adopt(state);
  }

  async adopt({ current, release, installed, isOffered, reopens }) {
    const isUpdated = Boolean(current) && Version.isNewer(this.version, current);
    const isOutdated = Boolean(release) && !Version.isNewer(release.version, this.version);
    await this.remember({
      current: this.version,
      release: isOutdated ? null : release,
      installed: isUpdated ? { version: this.version, isSeen: false } : installed,
      isOffered: true,
      reopens: false,
      error: null,
    });
    if (reopens || (!isOffered && !(await this.folders.read()))) await this.open();
  }

  get version() {
    return this.manifest.version;
  }

  async read() {
    const { [StoreKey.Update]: state = {} } = await chrome.storage.local.get(StoreKey.Update);
    return state;
  }

  async remember(changes) {
    await navigator.locks.request(STATE_LOCK, async () => {
      const state = { ...(await this.read()), ...changes };
      await chrome.storage.local.set({ [StoreKey.Update]: state });
      await this.refreshBadge(state);
    });
  }

  async refreshBadge({ release }) {
    await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
    await chrome.action.setBadgeText({ text: release && Version.isNewer(release.version, this.version) ? '1' : '' });
  }

  async isManaged() {
    const { installType } = await chrome.management.getSelf();
    return installType !== 'development';
  }

  async isAutomatic() {
    return (await this.service.settings()).get('jsonCode.autoUpdate');
  }

  async schedule() {
    if (await this.isManaged()) return;
    await chrome.alarms.create(ALARM, { delayInMinutes: FIRST_CHECK_MINUTES, periodInMinutes: PERIOD_MINUTES });
  }

  async describe() {
    const folder = await this.folders.read();
    return {
      ...(await this.read()),
      version: this.version,
      project: this.manifest.homepage_url,
      isManaged: await this.isManaged(),
      folder: folder && { name: folder.name, permission: await folder.permission() },
    };
  }

  async run(action) {
    const awake = setInterval(() => chrome.runtime.getPlatformInfo(), KEEP_ALIVE);
    try {
      return await navigator.locks.request(LOCK, { ifAvailable: true }, async (lock) => {
        if (!lock) throw new UpdateError(UpdateProblem.Busy);
        return action();
      });
    } catch (error) {
      const code = UpdateError.codeOf(error);
      if (code !== UpdateProblem.Busy) await this.remember({ error: code });
      if (code === UpdateProblem.Disk) console.error('[JSON Code]', error, error.cause);
      throw error instanceof UpdateError ? error : new UpdateError(code, error);
    } finally {
      clearInterval(awake);
    }
  }

  async check({ isScheduled = false } = {}) {
    if (isScheduled && !(await this.isAutomatic())) return this.describe();
    try {
      await this.run(async () => {
        const release = await this.feed.latest();
        const isNew = Version.isNewer(release.version, this.version);
        await this.remember({ checkedAt: Date.now(), error: null, release: isNew ? { ...release, notes: this.feed.notesOf(release.version) } : null });
        if (isNew && isScheduled) await this.applySilently();
      });
    } catch {
      if (!isScheduled) await this.remember({ checkedAt: Date.now() });
    }
    return this.describe();
  }

  async applySilently() {
    const folder = await this.folders.read();
    if (!folder || (await folder.permission()) !== 'granted') return;
    if ((await this.openPages()).length > 0) await chrome.alarms.create(RETRY, { delayInMinutes: RETRY_MINUTES });
    else await this.apply();
  }

  async apply({ isForced = false, tabId } = {}) {
    const { release } = await this.read();
    if (!release || !Version.isNewer(release.version, this.version)) throw new UpdateError(UpdateProblem.NoRelease);
    const pages = (await this.openPages()).filter((page) => page.tabId !== tabId);
    if (pages.length > 0 && !isForced) throw new UpdateError(UpdateProblem.Busy);
    if (release.minimumBrowser > UpdateController.browserVersion) throw new UpdateError(UpdateProblem.OldBrowser);
    const folder = await this.folders.read();
    if (!folder || (await folder.permission()) !== 'granted') throw new UpdateError(UpdateProblem.NoAccess);
    const update = await UpdatePackage.open(await this.feed.download(release), { version: release.version, name: this.manifest.name });
    await folder.install(update);
    await this.remember({ reopens: tabId !== undefined, error: null });
    setTimeout(() => chrome.runtime.reload(), 200);
  }

  static get browserVersion() {
    return Number(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0);
  }

  async openPages() {
    return chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  }

  async open() {
    const url = chrome.runtime.getURL(PAGE);
    const page = (await this.openPages()).find(({ documentUrl }) => documentUrl === url);
    if (!page) {
      await chrome.tabs.create({ url });
      return;
    }
    await chrome.tabs.update(page.tabId, { active: true });
    await chrome.windows.update(page.windowId, { focused: true });
  }

  async revisit(tabId, isAnswered = false) {
    await this.leave(tabId);
    const isTrusted = await this.keepsAccess();
    await this.remember({ isTrusted, wasRefused: isAnswered && !isTrusted });
    await chrome.tabs.update(tabId, { url: chrome.runtime.getURL(PAGE) });
  }

  async leave(tabId) {
    try {
      await chrome.tabs.update(tabId, { url: NEUTRAL_PAGE });
    } catch {
      await chrome.tabs.update(tabId, { url: this.manifest.homepage_url });
    }
  }

  async keepsAccess() {
    const deadline = Date.now() + LEAVE_TIMEOUT;
    while ((await this.openPages()).length > 0) {
      if (Date.now() > deadline) return false;
      await sleep(50);
    }
    await sleep(SETTLE_TIME);
    const folder = await this.folders.read();
    return (await folder.permission()) === 'granted';
  }

  async markSeen({ version, isInstalled }) {
    const { installed } = await this.read();
    await this.remember(isInstalled ? { installed: { ...installed, isSeen: true } } : { announced: version });
  }

  async forget() {
    await this.folders.clear();
    await this.remember({ isTrusted: false, wasRefused: false, error: null });
    return this.describe();
  }
}
