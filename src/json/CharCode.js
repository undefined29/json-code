export const Char = Object.freeze({
  Tab: 9,
  LineFeed: 10,
  CarriageReturn: 13,
  Space: 32,
  DoubleQuote: 34,
  SingleQuote: 39,
  Asterisk: 42,
  Plus: 43,
  Comma: 44,
  Minus: 45,
  Dot: 46,
  Slash: 47,
  Digit0: 48,
  Digit9: 57,
  Colon: 58,
  UpperE: 69,
  OpenBracket: 91,
  Backslash: 92,
  CloseBracket: 93,
  LowerE: 101,
  LowerU: 117,
  OpenBrace: 123,
  CloseBrace: 125,
  ByteOrderMark: 0xfeff,
});

export const isSpace = (code) =>
  code === Char.Space || code === Char.LineFeed || code === Char.CarriageReturn || code === Char.Tab || code === Char.ByteOrderMark || code === 0xa0;

export const isDigit = (code) => code >= Char.Digit0 && code <= Char.Digit9;

export const isWordPart = (code) =>
  isDigit(code) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 36 || (code > 127 && !isSpace(code));

export const isHexDigit = (code) => isDigit(code) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);
