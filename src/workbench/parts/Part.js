import { Disposable } from '../../shared/Disposables.js';

export class Part extends Disposable {
  constructor(workbench, element) {
    super();
    this.workbench = workbench;
    this.element = element;
  }

  get settings() {
    return this.workbench.settings;
  }

  onSetting(prefixes, callback) {
    const keys = [prefixes].flat();
    callback();
    this.register(this.settings.onDidChange((change) => keys.some((key) => change.affects(key)) && callback()));
  }
}
