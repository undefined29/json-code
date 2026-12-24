export class Provider {
  constructor({ trees, settings }) {
    this.trees = trees;
    this.settings = settings;
  }

  register() {
    throw new Error('not implemented');
  }
}
