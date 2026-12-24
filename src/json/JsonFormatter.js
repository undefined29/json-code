import { Char, isDigit } from './CharCode.js';
import { JsonScanner, TokenType } from './JsonScanner.js';
import { JsonStrings } from './JsonStrings.js';

export const CompactArrays = Object.freeze({ Off: 'off', Numbers: 'numbers', Primitives: 'primitives' });

export class JsonFormatter {
  constructor({ indent = '  ', compactArrays = CompactArrays.Off, compactLength = 80, decodeEscapes = false } = {}) {
    this.indent = indent;
    this.compactArrays = compactArrays;
    this.compactLength = compactLength;
    this.decodeEscapes = decodeEscapes;
    this.breaks = ['\n'];
  }

  lineBreak(depth) {
    while (this.breaks.length <= depth) this.breaks.push(this.breaks[this.breaks.length - 1] + this.indent);
    return this.breaks[depth];
  }

  format(text) {
    const scanner = new JsonScanner(text);
    const out = [];
    let depth = 0;
    let atLineStart = true;
    let previous = TokenType.End;
    const breakLine = () => {
      if (out.length > 0) out.push(this.lineBreak(depth));
      atLineStart = true;
    };
    const write = (value) => {
      out.push(value);
      atLineStart = false;
    };

    for (let type = scanner.next(); type !== TokenType.End; type = scanner.next()) {
      const startsValue = type === TokenType.Open || type === TokenType.String || type === TokenType.Word;
      const followsValue = previous === TokenType.Close || previous === TokenType.String || previous === TokenType.Word;
      if (startsValue && followsValue && !atLineStart) breakLine();

      switch (type) {
        case TokenType.Open: {
          const inline = this.readInline(scanner);
          if (inline !== null) {
            write(inline);
            previous = TokenType.Close;
            continue;
          }
          write(scanner.value);
          depth++;
          breakLine();
          break;
        }
        case TokenType.Close:
          depth = Math.max(0, depth - 1);
          if (atLineStart && out.length > 1) out.pop();
          breakLine();
          write(scanner.value);
          break;
        case TokenType.Comma:
          write(',');
          this.keepTrailingComment(scanner, out);
          breakLine();
          break;
        case TokenType.Colon:
          write(': ');
          break;
        case TokenType.LineComment:
          this.separateComment(scanner, out, atLineStart, breakLine);
          write(scanner.value);
          breakLine();
          break;
        case TokenType.BlockComment:
          if (previous !== TokenType.Colon) this.separateComment(scanner, out, atLineStart, breakLine);
          write(scanner.value);
          if (this.endsLine(scanner)) breakLine();
          else out.push(' ');
          break;
        case TokenType.String:
          write(this.decodeEscapes ? JsonStrings.prettifyEscapes(scanner.value) : scanner.value);
          break;
        default:
          write(scanner.value);
      }
      previous = type;
    }
    if (atLineStart && out.length > 1) out.pop();
    return out.join('');
  }

  separateComment(scanner, out, atLineStart, breakLine) {
    if (atLineStart) return;
    if (scanner.newLines > 0) breakLine();
    else out.push(' ');
  }

  endsLine(scanner) {
    const code = scanner.text.charCodeAt(scanner.position);
    return code === Char.LineFeed || code === Char.CarriageReturn;
  }

  keepTrailingComment(scanner, out) {
    const { text } = scanner;
    let position = scanner.position;
    while (text.charCodeAt(position) === Char.Space || text.charCodeAt(position) === Char.Tab) position++;
    if (text.charCodeAt(position) !== Char.Slash || text.charCodeAt(position + 1) !== Char.Slash) return;
    scanner.next();
    out.push(' ', scanner.value);
  }

  readInline(scanner) {
    const { text } = scanner;
    const open = text[scanner.start];
    const close = open === '{' ? '}' : ']';
    const start = scanner.position;
    const probe = new JsonScanner(text);
    probe.position = start;
    let type = probe.next();
    if (type === TokenType.Close && probe.value === close) {
      scanner.position = probe.position;
      return open + close;
    }
    if (open === '{' || this.compactArrays === CompactArrays.Off) return null;

    const parts = [];
    let length = 2;
    for (;;) {
      if (!this.fitsInline(type, probe)) return null;
      const value = type === TokenType.String && this.decodeEscapes ? JsonStrings.prettifyEscapes(probe.value) : probe.value;
      length += value.length + 2;
      if (length > this.compactLength) return null;
      parts.push(value);
      type = probe.next();
      if (type === TokenType.Close && probe.value === close) break;
      if (type !== TokenType.Comma) return null;
      type = probe.next();
    }
    scanner.position = probe.position;
    return `[${parts.join(', ')}]`;
  }

  fitsInline(type, probe) {
    if (type === TokenType.Word) {
      if (this.compactArrays === CompactArrays.Primitives) return true;
      const code = probe.text.charCodeAt(probe.start);
      return isDigit(code) || code === Char.Minus;
    }
    return type === TokenType.String && this.compactArrays === CompactArrays.Primitives;
  }
}
