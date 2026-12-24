export const MAX_LEVEL = 24;

const ROOT = 'source.json';
const OBJECT = 'meta.structure.dictionary.json';
const MEMBER = 'meta.structure.dictionary.value.json';
const ARRAY = 'meta.structure.array.json';
const KEY = ['string.json', 'support.type.property-name.json'];
const STRING = 'string.quoted.double.json';

const inObject = (level) => [ROOT, ...Array.from({ length: level }, () => [OBJECT, MEMBER]).flat(), OBJECT];
const inMember = [ROOT, OBJECT, MEMBER];

export class JsonScopes {
  static key(level) {
    return [...inObject(level), ...KEY];
  }

  static keyQuote(level) {
    return [...JsonScopes.key(level), 'punctuation.support.type.property-name.begin.json'];
  }

  static tokens = Object.freeze({
    string: [...inMember, STRING],
    stringQuote: [...inMember, STRING, 'punctuation.definition.string.begin.json'],
    escape: [...inMember, STRING, 'constant.character.escape.json'],
    number: [...inMember, 'constant.numeric.json'],
    literal: [...inMember, 'constant.language.json'],
    brace: [...inObject(0), 'punctuation.definition.dictionary.begin.json'],
    bracket: [...inMember, ARRAY, 'punctuation.definition.array.begin.json'],
    colon: [...inMember, 'punctuation.separator.dictionary.key-value.json'],
    comma: [...inMember, 'punctuation.separator.dictionary.pair.json'],
    comment: [ROOT, 'comment.line.double-slash.js'],
    invalid: [...inObject(0), 'invalid.illegal.expected-dictionary-separator.json'],
  });

  static names = Object.freeze([
    ...new Set([
      ...Object.values(JsonScopes.tokens).flat(),
      ...JsonScopes.keyQuote(1),
      'punctuation.definition.comment.json',
      'comment.block.json',
    ]),
  ]);
}

export const TokenName = Object.freeze({
  key: (level) => `string.key.l${Math.min(level, MAX_LEVEL - 1)}`,
  keyQuote: (level) => `string.keyquote.l${Math.min(level, MAX_LEVEL - 1)}`,
  bareKey: 'barekey',
  string: 'string.value',
  stringQuote: 'string.quote',
  escape: 'string.escape',
  number: 'number',
  true: 'literal.true',
  false: 'literal.false',
  null: 'literal.null',
  brace: 'delimiter.brace',
  bracket: 'delimiter.bracket',
  colon: 'delimiter.colon',
  comma: 'delimiter.comma',
  comment: 'comment',
  invalid: 'invalid',
});
