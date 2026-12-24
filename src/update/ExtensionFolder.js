import { MANIFEST } from './UpdatePackage.js';
import { UpdateError, UpdateProblem } from './UpdateError.js';

const ACCESS = Object.freeze({ mode: 'readwrite' });
const BUILD_FOLDER = 'dist';

export class ExtensionFolder {
  constructor(handle, subfolder = '') {
    this.handle = handle;
    this.subfolder = subfolder;
  }

  get name() {
    return this.subfolder ? `${this.handle.name}/${this.subfolder}` : this.handle.name;
  }

  static async locate(handle) {
    for (const subfolder of ['', BUILD_FOLDER]) {
      const folder = new ExtensionFolder(handle, subfolder);
      if (await folder.isOwn()) return folder;
    }
    return null;
  }

  async isOwn() {
    const manifest = await this.read(MANIFEST);
    if (!manifest || JSON.parse(new TextDecoder().decode(manifest)).name !== chrome.runtime.getManifest().name) return false;
    const probe = `folder-check-${crypto.randomUUID()}.txt`;
    await this.write(probe, new TextEncoder().encode(probe));
    try {
      const response = await fetch(chrome.runtime.getURL(probe), { cache: 'no-store' });
      return (await response.text()) === probe;
    } catch {
      return false;
    } finally {
      await this.remove(probe);
    }
  }

  async permission() {
    return this.handle.queryPermission(ACCESS);
  }

  async requestPermission() {
    return this.handle.requestPermission(ACCESS);
  }

  async parentOf(path, options) {
    const parts = [this.subfolder, ...path.split('/')].filter(Boolean);
    const name = parts.pop();
    let directory = this.handle;
    for (const part of parts) directory = await directory.getDirectoryHandle(part, options);
    return { directory, name };
  }

  async read(path) {
    try {
      const { directory, name } = await this.parentOf(path);
      const file = await (await directory.getFileHandle(name)).getFile();
      return new Uint8Array(await file.arrayBuffer());
    } catch (error) {
      if (error.name === 'NotFoundError') return null;
      throw error;
    }
  }

  async write(path, bytes) {
    const { directory, name } = await this.parentOf(path, { create: true });
    const stream = await (await directory.getFileHandle(name, { create: true })).createWritable();
    await stream.write(bytes);
    await stream.close();
  }

  async remove(path) {
    const { directory, name } = await this.parentOf(path);
    await directory.removeEntry(name);
  }

  async install({ files }) {
    const written = [];
    const paths = [...files.keys()].filter((path) => path !== MANIFEST);
    try {
      for (const path of [...paths, MANIFEST]) {
        const previous = await this.read(path);
        const next = files.get(path);
        if (previous && ExtensionFolder.isEqual(previous, next)) continue;
        await this.write(path, next);
        written.push([path, previous]);
      }
    } catch (error) {
      await this.restore(written);
      throw new UpdateError(UpdateProblem.Disk, error);
    }
  }

  async restore(written) {
    for (const [path, previous] of written.reverse()) {
      try {
        if (previous) await this.write(path, previous);
        else await this.remove(path);
      } catch (error) {
        console.error('[JSON Code]', path, error);
      }
    }
  }

  static isEqual(left, right) {
    return left.length === right.length && left.every((byte, index) => byte === right[index]);
  }
}
