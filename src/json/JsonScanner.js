import { Char, isSpace } from './CharCode.js';

export const TokenType = Object.freeze({
  End: 0,
  Open: 1,
  Close: 2,
  Comma: 3,
  Colon: 4,
  String: 5,
  Word: 6,
  LineComment: 7,
  BlockComment: 8,
});

export class JsonScanner {
  constructor(text) {
    this.text = text;
    this.position = 0;
    this.start = 0;
    this.end = 0;
    this.type = TokenType.End;
    this.newLines = 0;
  }

  get value() {
    return this.text.slice(this.start, this.end);
  }

  next() {
    this.skipSpaces();
    this.start = this.position;
    this.type = this.read();
    this.end = this.position;
    return this.type;
  }

  skipSpaces() {
    const { text } = this;
    this.newLines = 0;
    for (;;) {
      const code = text.charCodeAt(this.position);
      if (!isSpace(code)) return;
      if (code === Char.LineFeed) this.newLines++;
      this.position++;
    }
  }

  read() {
    const { text } = this;
    if (this.position >= text.length) return TokenType.End;
    const code = text.charCodeAt(this.position++);
    switch (code) {
      case Char.OpenBrace:
      case Char.OpenBracket:
        return TokenType.Open;
      case Char.CloseBrace:
      case Char.CloseBracket:
        return TokenType.Close;
      case Char.Comma:
        return TokenType.Comma;
      case Char.Colon:
        return TokenType.Colon;
      case Char.DoubleQuote:
      case Char.SingleQuote:
        this.readString(code);
        return TokenType.String;
      case Char.Slash:
        return this.readComment();
      default:
        this.readWord();
        return TokenType.Word;
    }
  }

  readString(quote) {
    const { text } = this;
    for (;;) {
      const code = text.charCodeAt(this.position);
      if (this.position >= text.length || code === Char.LineFeed) return;
      this.position++;
      if (code === quote) return;
      if (code === Char.Backslash && this.position < text.length) this.position++;
    }
  }

  readComment() {
    const { text } = this;
    const next = text.charCodeAt(this.position);
    if (next === Char.Slash) {
      const end = text.indexOf('\n', this.position);
      this.position = end === -1 ? text.length : end;
      while (text.charCodeAt(this.position - 1) === Char.CarriageReturn) this.position--;
      return TokenType.LineComment;
    }
    if (next === Char.Asterisk) {
      const end = text.indexOf('*/', this.position + 1);
      this.position = end === -1 ? text.length : end + 2;
      return TokenType.BlockComment;
    }
    this.readWord();
    return TokenType.Word;
  }

  readWord() {
    const { text } = this;
    while (this.position < text.length) {
      const code = text.charCodeAt(this.position);
      if (
        isSpace(code) ||
        code === Char.Comma ||
        code === Char.Colon ||
        code === Char.OpenBrace ||
        code === Char.CloseBrace ||
        code === Char.OpenBracket ||
        code === Char.CloseBracket ||
        code === Char.DoubleQuote ||
        code === Char.Slash
      ) return;
      this.position++;
    }
  }
}
