import { UpdateError, UpdateProblem } from './UpdateError.js';
import { Version } from './Version.js';

const DESCRIPTION = 'update.json';
const MAX_SIZE = 60e6;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

export class ReleaseFeed {
  constructor(project) {
    this.project = project.replace(/\/+$/, '');
    const { protocol, hostname } = new URL(this.project);
    if (protocol !== 'https:' && !LOCAL_HOSTS.has(hostname)) throw new Error('insecure-project');
  }

  notesOf(version) {
    return `${this.project}/releases/tag/v${version}`;
  }

  async latest() {
    const response = await ReleaseFeed.request(`${this.project}/releases/latest/download/${DESCRIPTION}`);
    let release;
    try {
      release = await response.json();
    } catch (error) {
      throw new UpdateError(UpdateProblem.Damaged, error);
    }
    const { version, file, sha256, minimumBrowser = 0 } = release ?? {};
    const isValid = Version.isValid(version) && /^[\w.-]+\.zip$/.test(file) && /^[\da-f]{64}$/.test(sha256) && Number.isInteger(minimumBrowser);
    if (!isValid) throw new UpdateError(UpdateProblem.Damaged);
    return { version, file, sha256, minimumBrowser };
  }

  async download({ version, file, sha256 }) {
    const response = await ReleaseFeed.request(`${this.project}/releases/download/v${version}/${file}`);
    if (Number(response.headers.get('content-length') ?? 0) > MAX_SIZE) throw new UpdateError(UpdateProblem.Damaged);
    let buffer;
    try {
      buffer = await response.arrayBuffer();
    } catch (error) {
      throw new UpdateError(UpdateProblem.Offline, error);
    }
    if ((await ReleaseFeed.digest(buffer)) !== sha256) throw new UpdateError(UpdateProblem.Damaged);
    return buffer;
  }

  static async digest(buffer) {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  static async request(url) {
    let response;
    try {
      response = await fetch(url, { cache: 'no-store', credentials: 'omit' });
    } catch (error) {
      throw new UpdateError(UpdateProblem.Offline, error);
    }
    if (response.status === 404) throw new UpdateError(UpdateProblem.NoRelease);
    if (!response.ok) throw new UpdateError(UpdateProblem.Offline);
    return response;
  }
}
