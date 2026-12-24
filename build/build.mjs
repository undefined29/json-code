import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ExtensionBuilder } from './ExtensionBuilder.mjs';
import { ReleasePackager } from './ReleasePackager.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builder = new ExtensionBuilder({ root, isWatching: process.argv.includes('--watch') });

try {
  await builder.build();
  if (process.argv.includes('--zip')) await builder.zip();
  if (process.argv.includes('--release')) await new ReleasePackager(builder).pack();
} catch (error) {
  builder.log.fail(error);
  process.exitCode = 1;
}
