import { ExtensionFolder } from './ExtensionFolder.js';

const DATABASE = 'json-code-update';
const TABLE = 'handles';
const KEY = 'folder';

const settle = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export class FolderStore {
  static async open() {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
    return settle(request);
  }

  async access(mode, action) {
    const database = await FolderStore.open();
    try {
      return await settle(action(database.transaction(TABLE, mode).objectStore(TABLE)));
    } finally {
      database.close();
    }
  }

  async read() {
    const saved = await this.access('readonly', (table) => table.get(KEY));
    return saved ? new ExtensionFolder(saved.handle, saved.subfolder) : null;
  }

  async write({ handle, subfolder }) {
    await this.access('readwrite', (table) => table.put({ handle, subfolder }, KEY));
  }

  async clear() {
    await this.access('readwrite', (table) => table.delete(KEY));
  }
}
