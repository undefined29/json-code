export class Emitter {
  constructor() {
    this.listeners = new Set();
    this.event = (listener) => {
      this.listeners.add(listener);
      return { dispose: () => this.listeners.delete(listener) };
    };
  }

  fire(payload) {
    for (const listener of [...this.listeners]) listener(payload);
  }

  dispose() {
    this.listeners.clear();
  }
}
