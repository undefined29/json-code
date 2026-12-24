import { WebWorkerServer } from 'monaco-editor/base/common/worker/webWorker.js';
import { EditorWorker } from 'monaco-editor/editor/common/services/editorWebWorker.js';

const READY = 'json-code-worker-ready';
const START_TIMEOUT = 4000;

class LocalWorker {
  constructor() {
    this.onmessage = null;
    this.server = new WebWorkerServer((message) => setTimeout(() => this.onmessage?.({ data: message })), () => new EditorWorker(null));
  }

  postMessage(message) {
    setTimeout(() => this.server.onmessage(message));
  }

  addEventListener() {}

  removeEventListener() {}

  terminate() {}
}

export class WorkerFactory {
  constructor(loadScript) {
    this.loadScript = loadScript;
  }

  async create() {
    if (self.origin === 'null') return new LocalWorker();
    try {
      return await this.start(await this.loadScript());
    } catch {
      return new LocalWorker();
    }
  }

  start(script) {
    const url = URL.createObjectURL(new Blob([`postMessage('${READY}');\n${script}`], { type: 'text/javascript' }));
    const worker = new Worker(url);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), START_TIMEOUT);
      const finish = (action) => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        worker.onmessage = null;
        worker.onerror = null;
        action();
      };
      worker.onmessage = ({ data }) => data === READY && finish(() => resolve(worker));
      worker.onerror = (event) => {
        event.preventDefault?.();
        finish(() => reject(new Error('blocked')));
      };
    });
  }
}
