import { FilePicker } from '../widgets/FilePicker.js';

export class WorkbenchHost {
  get isPage() {
    return false;
  }

  get url() {
    return '';
  }

  prepare() {}

  reveal() {}

  async open() {}

  showEmpty() {}

  async save(document) {
    const name = /\.[a-z0-9]{1,12}$/i.test(document.name) ? document.name : `${document.name}.json`;
    FilePicker.save(document.text, name);
    return true;
  }
}
