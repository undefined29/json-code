import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { ZipWriter } from '../build/ZipWriter.mjs';
import { ExtensionFolder } from '../src/update/ExtensionFolder.js';
import { ReleaseFeed } from '../src/update/ReleaseFeed.js';
import { UpdatePackage } from '../src/update/UpdatePackage.js';
import { Version } from '../src/update/Version.js';
import { FakeDirectory } from './fixtures/FakeDirectory.mjs';

const PROJECT = 'https://github.com/owner/project';
const NAME = 'JSON Code';

const manifestOf = (version, changes = {}) => JSON.stringify({ manifest_version: 3, name: NAME, version, ...changes });

const filesOf = (version, changes = {}) => ({
  'background.js': `background ${version}`,
  'detector.js': 'detector',
  'workbench.js': `workbench ${version}`,
  'workbench.css': 'styles',
  'editor.html': 'page',
  'themes/dark.json': '{}',
  'manifest.json': manifestOf(version),
  ...changes,
});

const pack = (files, root = 'json-code/') => {
  const archive = new ZipWriter();
  for (const [name, text] of Object.entries(files)) archive.add(`${root}${name}`, Buffer.from(text));
  return archive.finish();
};

const open = (files, root) => UpdatePackage.open(pack(files, root), { version: '1.2.0', name: NAME });

const withFetch = async (responses, action) => {
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(url);
    const response = responses[url.replace(PROJECT, '')];
    if (response instanceof Error) throw response;
    return response ? new Response(response) : new Response('', { status: 404 });
  };
  try {
    return { result: await action(), requests };
  } finally {
    globalThis.fetch = original;
  }
};

test('versions are compared as numbers', () => {
  assert.ok(Version.isNewer('1.10.0', '1.9.9'));
  assert.ok(Version.isNewer('2', '1.99.99'));
  assert.ok(!Version.isNewer('1.1', '1.1.0'));
  assert.ok(!Version.isNewer('1.0.9', '1.1.0'));
  assert.ok(Version.isValid('1.2.3'));
  for (const text of ['', '1.', 'v1.2', '1.2.3.4.5', '1.2-beta', null]) assert.ok(!Version.isValid(text));
});

test('release is read from GitHub and the archive has the same version', async () => {
  const content = pack(filesOf('1.2.0'));
  const release = { version: '1.2.0', file: 'json-code.zip', sha256: createHash('sha256').update(content).digest('hex'), minimumBrowser: 120 };
  const feed = new ReleaseFeed(`${PROJECT}/`);
  const responses = { '/releases/latest/download/update.json': JSON.stringify(release), '/releases/download/v1.2.0/json-code.zip': content };
  const { result, requests } = await withFetch(responses, async () => feed.download(await feed.latest()));
  assert.equal(result.byteLength, content.length);
  assert.deepEqual(requests, [`${PROJECT}/releases/latest/download/update.json`, `${PROJECT}/releases/download/v1.2.0/json-code.zip`]);
});

test('replaced archives and wrong descriptions are refused', async () => {
  const feed = new ReleaseFeed(PROJECT);
  const release = { version: '1.2.0', file: 'json-code.zip', sha256: 'a'.repeat(64), minimumBrowser: 120 };
  await assert.rejects(withFetch({ '/releases/download/v1.2.0/json-code.zip': 'other bytes' }, () => feed.download(release)), { message: 'damaged' });
  for (const changes of [{ version: 'latest' }, { file: '../evil.zip' }, { sha256: 'abc' }, { minimumBrowser: '120' }]) {
    await assert.rejects(withFetch({ '/releases/latest/download/update.json': JSON.stringify({ ...release, ...changes }) }, () => feed.latest()), { message: 'damaged' });
  }
  await assert.rejects(withFetch({ '/releases/latest/download/update.json': 'not json' }, () => feed.latest()), { message: 'damaged' });
  await assert.rejects(withFetch({}, () => feed.latest()), { message: 'noRelease' });
  await assert.rejects(withFetch({ '/releases/latest/download/update.json': new TypeError('Failed to fetch') }, () => feed.latest()), { message: 'offline' });
  assert.throws(() => new ReleaseFeed('http://github.com/owner/project'));
});

test('package opens with and without a top folder', async () => {
  for (const root of ['json-code/', '']) {
    const { files, manifest } = await open(filesOf('1.2.0'), root);
    assert.equal(manifest.version, '1.2.0');
    assert.deepEqual([...files.keys()].sort(), Object.keys(filesOf('1.2.0')).sort());
  }
});

test('foreign, incomplete and unsafe packages are refused', async () => {
  const { 'background.js': removed, ...incomplete } = filesOf('1.2.0');
  const wrong = [
    incomplete,
    filesOf('1.3.0'),
    filesOf('1.2.0', { 'manifest.json': manifestOf('1.2.0', { name: 'Other' }) }),
    filesOf('1.2.0', { 'manifest.json': manifestOf('1.2.0', { manifest_version: 2 }) }),
    filesOf('1.2.0', { '../outside.js': 'x' }),
    filesOf('1.2.0', { 'a/../../outside.js': 'x' }),
    filesOf('1.2.0', { 'C:\\outside.js': 'x' }),
    filesOf('1.2.0', { '.hidden': 'x' }),
  ];
  for (const files of wrong) await assert.rejects(open(files), { message: 'damaged' });
  await assert.rejects(UpdatePackage.open(Buffer.from('not a zip'), { version: '1.2.0', name: NAME }), { message: 'damaged' });
});

test('only changed files are written, manifest.json comes last', async () => {
  const directory = new FakeDirectory({ ...filesOf('1.1.0'), 'notes.txt': 'mine' });
  await new ExtensionFolder(directory).install(await open(filesOf('1.2.0', { 'nls/new/file.js': 'new' })));
  assert.deepEqual(directory.contents, { ...filesOf('1.2.0', { 'nls/new/file.js': 'new' }), 'notes.txt': 'mine' });
  assert.deepEqual(directory.journal.slice(0, -1).sort(), ['background.js', 'nls/new/file.js', 'workbench.js']);
  assert.equal(directory.journal.at(-1), 'manifest.json');
});

test('previous files come back when writing fails', async () => {
  for (const failsAt of ['workbench.js', 'manifest.json']) {
    const directory = new FakeDirectory(filesOf('1.1.0'));
    directory.failsAt = failsAt;
    await assert.rejects(new ExtensionFolder(directory).install(await open(filesOf('1.2.0', { 'added.js': 'new' }))), { message: 'disk' });
    directory.failsAt = null;
    assert.deepEqual(directory.contents, filesOf('1.1.0'));
  }
});

test('dist folder inside a project works too', async () => {
  const project = new FakeDirectory(Object.fromEntries(Object.entries(filesOf('1.1.0')).map(([name, text]) => [`dist/${name}`, text])));
  const folder = new ExtensionFolder(project, 'dist');
  await folder.install(await open(filesOf('1.2.0')));
  assert.equal(JSON.parse(project.contents['dist/manifest.json']).version, '1.2.0');
});
