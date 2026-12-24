export class Disposables {
  constructor() {
    this.items = [];
  }

  add(item) {
    this.items.push(item);
    return item;
  }

  listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    return this.add({ dispose: () => target.removeEventListener(type, handler, options) });
  }

  clear() {
    for (const item of this.items.splice(0).reverse()) {
      if (typeof item === 'function') item();
      else item.dispose();
    }
  }

  dispose() {
    this.clear();
  }
}

export class Disposable {
  constructor() {
    this.disposables = new Disposables();
  }

  register(item) {
    return this.disposables.add(item);
  }

  listen(target, type, handler, options) {
    return this.disposables.listen(target, type, handler, options);
  }

  dispose() {
    this.disposables.dispose();
  }
}
