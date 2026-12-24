import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ru } from '../src/locales/ru.js';
import { en } from '../src/locales/en.js';
import { OWN_SETTINGS } from '../src/shared/SettingsSchema.js';

const sources = async (directory) => {
  const entries = await fs.readdir(directory, { recursive: true, withFileTypes: true });
  return Promise.all(entries.filter((entry) => entry.isFile() && entry.name.endsWith('.js')).map((entry) => fs.readFile(path.join(entry.parentPath, entry.name), 'utf8')));
};

test('both locales have the same keys and placeholders', () => {
  assert.deepEqual(Object.keys(ru).sort(), Object.keys(en).sort());
  const slots = (message) => [...new Set((typeof message === 'object' ? message.other : message).match(/\{\w+\}/g) ?? [])].sort();
  for (const key of Object.keys(en)) assert.deepEqual(slots(ru[key]), slots(en[key]), key);
});

test('every key used in the code is translated', async () => {
  const text = (await sources('src')).join('\n');
  const used = new Set();
  for (const [call] of text.matchAll(/\bt\((?:[^()]|\([^()]*\))*\)/g)) for (const [, key] of call.matchAll(/'([a-z]+\.[\w.]+)'/gi)) used.add(key);
  for (const [, key] of text.matchAll(/define\('[^']+', '([^']+)'/g)) used.add(`command.${key}`);
  for (const [, key] of text.matchAll(/'((?:error|themes|search|colors|settings)\.[\w.]+)'/g)) used.add(key);
  for (const [, code] of text.matchAll(/this\.fail\((?:[^,']*\? )?'(\w+)'/g)) used.add(`error.${code}`);
  const isOther = (key) => /^(?:settings\.(?:json|headerForeground|modifiedItemIndicator|rowHoverBackground)|themes\.(?:list|get)|workbench\.|jsonCode\.)/.test(key);
  const missing = [...used].filter((key) => !(key in en) && !isOther(key));
  assert.deepEqual(missing, []);
});

test('every own setting has a title', () => {
  for (const { key, enum: options } of OWN_SETTINGS) {
    assert.ok(en[`setting.${key}`], key);
    for (const option of options ?? []) assert.ok(en[`setting.${key}.${option}`], `${key}.${option}`);
  }
});
