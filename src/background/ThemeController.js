import { ThemeImporter } from '../theme/ThemeImporter.js';
import { Controller } from './Controller.js';

const CATALOG = 'https://open-vsx.org/api';
const PAGE_SIZE = 30;
const MAX_DOWNLOAD = 60e6;

export class ThemeController extends Controller {
  get routes() {
    return {
      'themes.list': () => this.read('themes/index.json'),
      'themes.get': ({ id }) => this.read(`themes/${encodeURIComponent(id)}.json`),
      'catalog.search': ({ query, offset }) => this.search(query, offset),
      'catalog.install': ({ url }) => this.download(url),
    };
  }

  async read(path) {
    const response = await fetch(chrome.runtime.getURL(path));
    return response.json();
  }

  async search(query, offset = 0) {
    const parameters = new URLSearchParams({ category: 'Themes', size: PAGE_SIZE, offset, sortBy: query ? 'relevance' : 'downloadCount', sortOrder: 'desc' });
    if (query) parameters.set('query', query);
    const response = await fetch(`${CATALOG}/-/search?${parameters}`);
    if (!response.ok) throw new Error(`catalog ${response.status}`);
    const { extensions = [], totalSize = 0 } = await response.json();
    return { total: totalSize, items: extensions.filter((item) => item.files?.download).map(ThemeController.describe) };
  }

  static describe(item) {
    return {
      id: `${item.namespace}.${item.name}`,
      title: item.displayName ?? item.name,
      author: item.namespace,
      description: item.description ?? '',
      downloads: item.downloadCount ?? 0,
      icon: item.files.icon ?? null,
      download: item.files.download,
      page: `https://open-vsx.org/extension/${item.namespace}/${item.name}`,
    };
  }

  async download(url) {
    if (new URL(url).origin !== new URL(CATALOG).origin) throw new Error('unsupported-url');
    const response = await fetch(url);
    if (!response.ok) throw new Error(`catalog ${response.status}`);
    if (Number(response.headers.get('content-length') ?? 0) > MAX_DOWNLOAD) throw new Error('too-large');
    return new ThemeImporter().fromExtension(await response.arrayBuffer());
  }
}
