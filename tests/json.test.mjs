import test from 'node:test';
import assert from 'node:assert/strict';
import { JsonParser } from '../src/json/JsonParser.js';
import { JsonFormatter } from '../src/json/JsonFormatter.js';
import { JsonMinifier } from '../src/json/JsonMinifier.js';
import { JsonWriter } from '../src/json/JsonWriter.js';
import { JsonStrings } from '../src/json/JsonStrings.js';
import { JsonPath } from '../src/json/JsonPath.js';
import { DuplicateKeyFinder } from '../src/json/DuplicateKeyFinder.js';
import { NodeType } from '../src/json/NodeType.js';

const toValue = (tree, id = 0) => {
  if (tree.type[id] === NodeType.Object) {
    const out = {};
    for (const child of tree.children(id)) Object.defineProperty(out, tree.key(child), { value: toValue(tree, child), enumerable: true, configurable: true, writable: true });
    return out;
  }
  if (tree.type[id] === NodeType.Array) return tree.childList(id).map((child) => toValue(tree, child));
  return tree.value(id);
};

class RandomJson {
  constructor(seed) {
    this.state = seed;
  }

  random() {
    this.state = (this.state * 1103515245 + 12345) & 0x7fffffff;
    return this.state / 0x7fffffff;
  }

  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  string() {
    return this.pick(['', 'a', 'мінімум_хв', 'x y', 'q"uote', 'back\\slash', 'new\nline', '🚆', '\u0007', 'https://a.b/c?d=1', '{[', ']}', '// no', '\u2028']);
  }

  value(depth) {
    const kind = this.random();
    if (depth > 5 || kind < 0.45) return this.pick([null, true, false, 0, -1, 1.5, 1e21, -2.5e-7, 123456789, this.string()]);
    const length = Math.floor(this.random() * 5);
    if (kind < 0.7) return Array.from({ length }, () => this.value(depth + 1));
    return Object.fromEntries(Array.from({ length }, (_, index) => [`${this.string()}${index}`, this.value(depth + 1)]));
  }
}

test('parser matches JSON.parse on random documents', () => {
  for (let seed = 1; seed < 1500; seed++) {
    const value = new RandomJson(seed).value(0);
    for (const text of [JSON.stringify(value), JSON.stringify(value, null, 2), JSON.stringify(value, null, '\t').replace(/\n/g, '\r\n')]) {
      const tree = JsonParser.parse(text);
      assert.deepEqual(tree.errors, []);
      assert.deepEqual(toValue(tree), value);
    }
  }
});

test('formatter matches JSON.stringify and keeps values', () => {
  const formatter = new JsonFormatter({ indent: '  ' });
  const minifier = new JsonMinifier();
  for (let seed = 1; seed < 1500; seed++) {
    const value = new RandomJson(seed).value(0);
    const compact = JSON.stringify(value);
    const pretty = JSON.stringify(value, null, 2);
    assert.equal(formatter.format(compact), pretty);
    assert.equal(formatter.format(pretty), pretty);
    assert.equal(minifier.minify(pretty), compact);
    const inline = new JsonFormatter({ compactArrays: 'primitives', compactLength: 60, decodeEscapes: true }).format(compact);
    assert.deepEqual(JSON.parse(inline), value);
  }
});

test('big numbers and number spelling survive formatting', () => {
  const text = '{"id":12345678901234567890,"price":1.10,"e":1E5,"neg":-0}';
  assert.equal(new JsonFormatter().format(text), '{\n  "id": 12345678901234567890,\n  "price": 1.10,\n  "e": 1E5,\n  "neg": -0\n}');
  assert.equal(new JsonWriter(JsonParser.parse(text), { sortKeys: true }).write(), '{"e":1E5,"id":12345678901234567890,"neg":-0,"price":1.10}');
});

test('compact arrays', () => {
  const formatter = new JsonFormatter({ compactArrays: 'numbers', compactLength: 20 });
  assert.equal(formatter.format('{"xy":[49.5,34.55],"s":["a"],"long":[1000000,2000000,3000000]}'),
    '{\n  "xy": [49.5, 34.55],\n  "s": [\n    "a"\n  ],\n  "long": [\n    1000000,\n    2000000,\n    3000000\n  ]\n}');
});

test('comments stay in place', () => {
  const source = '// top\n{\n  "a": 1, // one\n  /* block */ "b": [1,2],\n  // last\n  "c": 3 // tail\n  // end\n}\n';
  const out = new JsonFormatter().format(source);
  assert.equal(out, '// top\n{\n  "a": 1, // one\n  /* block */ "b": [\n    1,\n    2\n  ],\n  // last\n  "c": 3 // tail\n  // end\n}');
  assert.equal(new JsonFormatter().format(out), out);
  assert.equal(new JsonMinifier().minify(source), '{"a":1,"b":[1,2],"c":3}');
});

test('escapes are decoded only when it is safe', () => {
  assert.equal(JsonStrings.prettifyEscapes('"\\u043c\\u0456\\u043d https:\\/\\/a.b"'), '"мін https://a.b"');
  assert.equal(JsonStrings.prettifyEscapes('"\\u0022 \\u005c \\u000a \\u202e \\ud83d\\ude86 \\ud83d"'), '"\\u0022 \\u005c \\u000a \\u202e 🚆 \\ud83d"');
  assert.equal(JsonStrings.prettifyEscapes('"\\\\u0041"'), '"\\\\u0041"');
});

test('errors are found and the tree survives', () => {
  const codes = (text, options) => JsonParser.parse(text, options).errors.map((error) => error.code);
  assert.deepEqual(codes('{"a":1,}'), ['trailingComma']);
  assert.deepEqual(codes('{"a":1,}', { allowTrailingCommas: true }), []);
  assert.deepEqual(codes('{"a":1 "b":2}'), ['missingComma']);
  assert.deepEqual(codes('{"a" 1}'), ['missingColon']);
  assert.deepEqual(codes('{"a":}'), ['missingValue']);
  assert.deepEqual(codes('{a:1}'), ['unquotedKey']);
  assert.deepEqual(codes("{'a':'b'}"), ['singleQuotes', 'singleQuotes']);
  assert.deepEqual(codes('[1,2'), ['unclosedArray']);
  assert.deepEqual(codes('{"a":[1,2}'), ['wrongBracket']);
  assert.deepEqual(codes('[01,1.,.5,0x1F,-]'), ['invalidNumber', 'invalidNumber', 'invalidNumber', 'invalidNumber', 'invalidNumber']);
  assert.deepEqual(codes('["a\\x"]'), ['invalidEscape']);
  assert.deepEqual(codes('["abc'), ['unclosedString', 'unclosedArray']);
  assert.deepEqual(codes('[NaN,None]'), ['unknownWord', 'unknownWord']);
  assert.deepEqual(codes('{} {}'), ['extraContent']);
  assert.deepEqual(codes('{"a":1}\n{"a":2}\n', { allowManyRoots: true }), []);
  assert.deepEqual(codes(''), ['empty']);
  assert.deepEqual(codes('// c\n{}'), ['comment']);
  assert.deepEqual(codes('// c\n{}', { allowComments: true }), []);
  assert.deepEqual(codes('[1,,2]'), ['extraComma']);
  assert.deepEqual(codes(']'), ['unexpectedCharacter', 'empty']);
});

test('parser never hangs or throws on damaged input', () => {
  const alphabet = ['{', '}', '[', ']', ',', ':', '"', "'", '\\', '/', '*', 'a', '1', '-', '.', 'e', ' ', '\n', 'true', '\u0000', '€'];
  const random = new RandomJson(77);
  for (let round = 0; round < 20000; round++) {
    const text = Array.from({ length: Math.floor(random.random() * 24) }, () => random.pick(alphabet)).join('');
    const tree = JsonParser.parse(text);
    new JsonFormatter({ compactArrays: 'primitives' }).format(text);
    new JsonMinifier().minify(text);
    if (!tree.isEmpty) JSON.parse(new JsonWriter(tree).write(0));
    for (let id = 0; id < tree.size; id++) {
      assert.ok(tree.end[id] >= tree.start[id]);
      assert.ok(tree.skip[id] > id && tree.skip[id] <= tree.size);
    }
  }
});

test('repair turns JS and Python literals into JSON', () => {
  assert.deepEqual(JSON.parse(JsonWriter.repair("{a: 'x', 'b': [True, None, .5, 0x10, 1_000,], c: undefined, 'q\"': \"y\"}")), { a: 'x', b: [true, null, 0.5, 16, 1000], c: null, 'q"': 'y' });
});

test('very deep nesting', () => {
  const text = '['.repeat(50000) + ']'.repeat(50000);
  const tree = JsonParser.parse(text);
  assert.equal(tree.size, 50000);
  assert.equal(new JsonWriter(tree).write(0), text);
});

test('locate finds the node on the line', () => {
  const text = '{\n  "a": 1,\n  "b": {\n    "c": [\n      true\n    ]\n  }\n}';
  const tree = JsonParser.parse(text);
  const pathAt = (needle, shift = 0) => tree.path(tree.locate(text.indexOf(needle) + shift)).join('.');
  assert.equal(pathAt('"a"'), 'a');
  assert.equal(pathAt('1,', 2), 'a');
  assert.equal(pathAt('  "b"'), 'b');
  assert.equal(pathAt('true'), 'b.c.0');
  assert.equal(pathAt(']'), 'b.c');
  assert.equal(pathAt('}', 0), 'b');
  assert.equal(tree.locate(text.length), 0);
});

test('paths', () => {
  const path = new JsonPath(['обороти', '6354', 'a-b', 0, 'x', "it's"]);
  assert.equal(path.toString('js'), 'обороти["6354"]["a-b"][0].x["it\'s"]');
  assert.equal(path.toString('jsonpath'), "$.обороти['6354']['a-b'][0].x['it\\'s']");
  assert.equal(path.toString('python'), '["обороти"]["6354"]["a-b"][0]["x"]["it\'s"]');
  assert.equal(path.toString('php'), "['обороти']['6354']['a-b'][0]['x']['it\\'s']");
  assert.equal(path.toString('jq'), '.["обороти"]["6354"]["a-b"][0].x["it\'s"]');
  assert.equal(path.toString('pointer'), "/обороти/6354/a-b/0/x/it's");
  assert.equal(new JsonPath([0, 'a']).toString('jq'), '.[0].a');
  assert.equal(new JsonPath([]).toString('jq'), '.');
  assert.equal(new JsonPath([]).toString('jsonpath'), '$');
  for (const format of ['js', 'jsonpath', 'python', 'jq']) assert.deepEqual(JsonPath.parse(path.toString(format)).segments, path.segments, format);
  assert.deepEqual(JsonPath.parse('/a~1b/0').segments, ['a/b', 0]);
  assert.equal(JsonPath.parse('a..b['), null);
  const tree = JsonParser.parse('{"обороти":{"6354":{"a-b":[{"x":{"it\'s":5}}]}}}');
  assert.equal(tree.raw(tree.resolve(path.segments)), '5');
  assert.equal(tree.resolve(JsonPath.parse('обороти.6354').segments) > 0, true);
});

test('duplicate keys', () => {
  const tree = JsonParser.parse('{"a":1,"b":{"x":1,"x":2},"a":3}');
  assert.deepEqual(new DuplicateKeyFinder(tree).find().map((item) => item.details.key), ['a', 'x']);
});
