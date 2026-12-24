import { Messenger } from '../shared/Messenger.js';
import { Settings } from '../shared/Settings.js';
import { Store } from '../shared/Store.js';
import { EditorController } from './EditorController.js';
import { PageController } from './PageController.js';
import { ThemeController } from './ThemeController.js';
import { UpdateController } from './UpdateController.js';

export class BackgroundService {
  constructor() {
    this.store = new Store();
    this.controllers = [new PageController(this), new ThemeController(this), new EditorController(this), new UpdateController(this)];
  }

  start() {
    chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' });
    for (const controller of this.controllers) controller.install();
    Messenger.serve(Object.assign({}, ...this.controllers.map((controller) => controller.routes)));
  }

  async settings() {
    this.loading ??= new Settings(this.store).load();
    return this.loading;
  }
}
