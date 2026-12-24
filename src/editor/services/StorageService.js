import { InMemoryStorageService, WillSaveStateReason } from 'monaco-editor/platform/storage/common/storage.js';
import { debounce } from '../../shared/dom.js';
import { StoreKey } from '../../shared/Store.js';

const SCOPES = [-1, 0, 1];
const MACHINE_TARGET = 1;

export class StorageService extends InMemoryStorageService {
  constructor(database, saved) {
    super();
    this.database = database;
    for (const [scope, values] of Object.entries(saved ?? {})) {
      for (const [key, value] of Object.entries(values)) this.store(key, value, Number(scope), MACHINE_TARGET);
    }
    this.save = debounce(() => this.persist(), 400);
    for (const scope of SCOPES) this._register(this.onDidChangeValue(scope, undefined, this._store)(() => this.save()));
  }

  remember() {
    this.flush(WillSaveStateReason.SHUTDOWN);
  }

  persist() {
    this.database.write(StoreKey.Editor, Object.fromEntries(SCOPES.map((scope) => [scope, this.snapshot(scope)])));
  }

  snapshot(scope) {
    return Object.fromEntries(Object.keys(this.getKeyTargets(scope)).map((key) => [key, this.get(key, scope)]));
  }
}
