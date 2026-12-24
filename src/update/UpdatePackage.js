import { ZipReader } from '../shared/ZipReader.js';
import { UpdateError, UpdateProblem } from './UpdateError.js';

export const MANIFEST = 'manifest.json';

const REQUIRED = [MANIFEST, 'background.js', 'detector.js', 'workbench.js', 'workbench.css', 'editor.html'];

export class UpdatePackage {
  constructor(files) {
    this.files = files;
    this.manifest = JSON.parse(new TextDecoder().decode(files.get(MANIFEST)));
  }

  static async open(buffer, { version, name }) {
    try {
      const zip = new ZipReader(buffer);
      const manifest = zip.names.find((path) => /^(?:[^/]+\/)?manifest\.json$/.test(path));
      const root = manifest.slice(0, -MANIFEST.length);
      const files = new Map();
      for (const path of zip.names) {
        const target = path.slice(root.length);
        if (!path.startsWith(root) || !UpdatePackage.isSafe(target)) throw new Error(`unsafe ${path}`);
        files.set(target, await zip.bytes(path));
      }
      const update = new UpdatePackage(files);
      update.verify({ version, name });
      return update;
    } catch (error) {
      throw new UpdateError(UpdateProblem.Damaged, error);
    }
  }

  static isSafe(path) {
    return path.split('/').every((part) => /^[\p{L}\p{N}_@+~][\p{L}\p{N}\s._@+~()-]*$/u.test(part));
  }

  verify({ version, name }) {
    const missing = REQUIRED.filter((file) => !this.files.has(file));
    if (missing.length > 0) throw new Error(`missing ${missing}`);
    const { manifest } = this;
    if (manifest.manifest_version !== 3 || manifest.name !== name || manifest.version !== version) throw new Error('wrong-manifest');
  }
}
