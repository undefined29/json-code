import fs from 'node:fs/promises';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { ThemeCompiler } from '../src/theme/ThemeCompiler.js';
import { ThemeNormalizer } from '../src/theme/ThemeNormalizer.js';
import { Logger } from './Logger.mjs';
import { ThemeSource } from './ThemeSource.mjs';
import { ZipWriter } from './ZipWriter.mjs';

const SMALL_ENTRIES = ['background', 'detector', 'editor', 'popup'];
const UNUSED_COLORS = /^(?:terminal|gitDecoration|debug|testing|notebook|scm|chat|inlineChat|merge|charts|extension(?:Button|Badge|Icon)|welcomePage|walkThrough|peekView|panel(?!\.border)|banner|statusBar(?:Item\.(?:prominent|offline|compact|warning)|\.(?:debugging|noFolder))|editorGroup\.dropInto|sideBySide|outputView|profileBadge|ports|interactive|multiDiff|agent|simpleFind|editorSuggestWidgetStatus|inlineEdit|browser|gauge|markdownAlert|symbolIcon\.(?!object|array|string|number|boolean|null))/;

export class ExtensionBuilder {
  constructor({ root, isWatching = false }) {
    this.root = root;
    this.output = path.join(root, 'dist');
    this.monaco = path.join(root, 'node_modules/monaco-editor/esm/vs');
    this.isWatching = isWatching;
    this.log = new Logger('JSON Code');
  }

  get codicon() {
    return path.join(this.monaco, 'base/browser/ui/codicons/codicon/codicon.ttf');
  }

  get options() {
    return {
      absWorkingDir: this.root,
      bundle: true,
      minify: !this.isWatching,
      charset: 'utf8',
      format: 'iife',
      target: 'chrome120',
      legalComments: 'none',
      logLevel: 'warning',
      outdir: this.output,
      loader: { '.ttf': 'binary' },
      plugins: [this.monacoAssets()],
    };
  }

  monacoAssets() {
    return {
      name: 'monaco-assets',
      setup: (build) => {
        build.onResolve({ filter: /^monaco-editor-font\// }, () => ({ path: this.codicon }));
        build.onLoad({ filter: /codicon\.css$/ }, async ({ path: file }) => ({
          contents: (await fs.readFile(file, 'utf8')).replace(/@font-face\s*\{[^}]*\}/, ''),
          loader: 'css',
        }));
      },
    };
  }

  async build() {
    await fs.rm(this.output, { recursive: true, force: true });
    await fs.mkdir(path.join(this.output, 'themes'), { recursive: true });
    await this.bundle();
    await this.translate();
    await this.compileThemes();
    await this.copyStatic();
    this.log.done(`Готово: ${path.relative(process.cwd(), this.output) || 'dist'}`);
  }

  async bundle() {
    const entry = (name) => ({ in: `src/entries/${name}.js`, out: name });
    const jobs = [
      { ...this.options, entryPoints: SMALL_ENTRIES.map(entry) },
      { ...this.options, entryPoints: [entry('workbench')], inject: ['src/editor/shims.js'] },
      { ...this.options, entryPoints: [{ in: 'monaco-editor/editor/editor.worker.js', out: 'editor.worker' }] },
    ];
    for (const job of jobs) {
      if (this.isWatching) await (await esbuild.context(job)).watch();
      else await esbuild.build(job);
    }
    if (this.isWatching) return this.log.step('Слежу за изменениями', 'src/');
    for (const name of ['workbench.js', 'workbench.css', 'editor.worker.js', 'detector.js', 'background.js']) {
      const { size } = await fs.stat(path.join(this.output, name));
      this.log.step(name, Logger.size(size));
    }
    return undefined;
  }

  async translate() {
    const source = await fs.readFile(path.join(this.monaco, 'nls/lang/ru.js'), 'utf8');
    const { code } = await esbuild.transform(source, { minify: true, charset: 'utf8', legalComments: 'none' });
    await fs.mkdir(path.join(this.output, 'nls'), { recursive: true });
    await fs.writeFile(path.join(this.output, 'nls/ru.js'), code);
    this.log.step('nls/ru.js', Logger.size(Buffer.byteLength(code)));
  }

  async compileThemes() {
    const normalizer = new ThemeNormalizer({ isKnownColor: (id) => !UNUSED_COLORS.test(id) });
    const sources = await new ThemeSource(path.join(this.root, 'themes/vscode'), path.join(this.root, 'node_modules/tm-themes')).load();
    const index = [];
    for (const { id, label, type, raw } of sources) {
      const theme = normalizer.normalize(raw, { id, label, type, source: 'builtin' });
      index.push({ id, label, type: theme.type, source: theme.source, swatch: ThemeCompiler.swatch(theme) });
      await fs.writeFile(path.join(this.output, 'themes', `${id}.json`), JSON.stringify(theme));
    }
    index.sort((left, right) => left.label.localeCompare(right.label));
    await fs.writeFile(path.join(this.output, 'themes/index.json'), JSON.stringify(index));
    this.log.step('Темы', `${index.length} шт.`);
  }

  async copyStatic() {
    const { version } = JSON.parse(await fs.readFile(path.join(this.root, 'package.json'), 'utf8'));
    const manifest = JSON.parse(await fs.readFile(path.join(this.root, 'src/manifest.json'), 'utf8'));
    await fs.writeFile(path.join(this.output, 'manifest.json'), `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
    await fs.cp(path.join(this.root, 'src/pages'), this.output, { recursive: true });
    await fs.cp(path.join(this.root, 'src/_locales'), path.join(this.output, '_locales'), { recursive: true });
    await fs.cp(path.join(this.root, 'src/icons'), path.join(this.output, 'icons'), { recursive: true, filter: (file) => !file.endsWith('.svg') });
    await fs.copyFile(this.codicon, path.join(this.output, 'codicon.ttf'));
    await fs.copyFile(path.join(this.root, 'THIRD_PARTY_NOTICES.txt'), path.join(this.output, 'THIRD_PARTY_NOTICES.txt'));
    this.log.step('manifest.json', `версия ${version}`);
  }

  async zip() {
    const archive = new ZipWriter();
    await archive.addDirectory(this.output, '');
    const file = path.join(this.root, 'json-code-extension.zip');
    await fs.writeFile(file, archive.finish());
    this.log.step(path.basename(file), Logger.size((await fs.stat(file)).size));
  }
}
