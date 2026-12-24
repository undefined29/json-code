import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Logger } from './Logger.mjs';
import { ZipWriter } from './ZipWriter.mjs';

const ARCHIVE = 'json-code.zip';
const DESCRIPTION = 'update.json';
const NOTES = 'notes.md';

export class ReleasePackager {
  constructor({ root, output, log }) {
    this.root = root;
    this.source = output;
    this.target = path.join(root, 'release');
    this.log = log;
  }

  async pack() {
    const manifest = JSON.parse(await fs.readFile(path.join(this.source, 'manifest.json'), 'utf8'));
    const { version, minimum_chrome_version: browser } = manifest;
    const archive = new ZipWriter();
    await archive.addDirectory(this.source, 'json-code/');
    const content = archive.finish();
    const description = { version, file: ARCHIVE, sha256: createHash('sha256').update(content).digest('hex'), minimumBrowser: Number(browser) };
    await fs.rm(this.target, { recursive: true, force: true });
    await fs.mkdir(this.target);
    await fs.writeFile(path.join(this.target, ARCHIVE), content);
    await fs.writeFile(path.join(this.target, DESCRIPTION), `${JSON.stringify(description, null, 2)}\n`);
    await fs.writeFile(path.join(this.target, NOTES), await this.notes(version));
    this.log.step(`release/${ARCHIVE}`, Logger.size(content.length));
    this.log.step(`release/${DESCRIPTION}`, `версия ${version}`);
  }

  async notes(version) {
    const [changes, install] = await Promise.all(['CHANGELOG.md', 'build/install.md'].map((file) => fs.readFile(path.join(this.root, file), 'utf8')));
    const section = changes.split(/^## /m).find((part) => part.split(/\s/, 1)[0] === version);
    if (!section) throw new Error(`В CHANGELOG.md нет раздела «## ${version}»`);
    return `${section.slice(section.indexOf('\n')).trim()}\n\n${install}`;
  }
}
