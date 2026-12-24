import { Char, isDigit, isHexDigit, isSpace, isWordPart } from '../../json/CharCode.js';
import { TokenName } from '../../theme/JsonScopes.js';

const Phase = Object.freeze({ Key: 0, Colon: 1, Value: 2, Comma: 3 });
const MAX_DEPTH = 30;
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const LITERALS = new Map([
  ['true', TokenName.true],
  ['false', TokenName.false],
  ['null', TokenName.null],
]);

class Frame {
  constructor(parent, isObject) {
    this.parent = parent;
    this.isObject = isObject;
    this.depth = parent ? parent.depth + 1 : -1;
    this.objects = (parent?.objects ?? 0) + (isObject ? 1 : 0);
    const suffix = `.b${Math.min(Math.max(this.depth, 0), MAX_DEPTH - 1)}`;
    this.keyToken = TokenName.key(Math.max(0, this.objects - 1)) + suffix;
    this.keyQuoteToken = TokenName.keyQuote(Math.max(0, this.objects - 1)) + suffix;
    this.inner = [null, null];
  }

  open(isObject) {
    return (this.inner[isObject ? 1 : 0] ??= new Frame(this, isObject));
  }
}

const ROOT = new Frame(null, false);

class TokenizerState {
  constructor(frame, phase, inComment) {
    this.frame = frame;
    this.phase = phase;
    this.inComment = inComment;
  }

  clone() {
    return this;
  }

  equals(other) {
    return other instanceof TokenizerState && other.frame === this.frame && other.phase === this.phase && other.inComment === this.inComment;
  }
}

const INITIAL = new TokenizerState(ROOT, Phase.Value, false);

export class JsonTokenizer {
  getInitialState() {
    return INITIAL;
  }

  tokenize(line, state) {
    const tokens = [];
    let { frame, phase, inComment } = state;
    let position = 0;
    const push = (startIndex, scopes) => tokens.push({ startIndex, scopes });

    while (position < line.length) {
      const start = position;
      const code = line.charCodeAt(position);
      if (inComment) {
        const end = line.indexOf('*/', position);
        inComment = end === -1;
        position = end === -1 ? line.length : end + 2;
        push(start, TokenName.comment);
        continue;
      }
      if (isSpace(code)) {
        while (position < line.length && isSpace(line.charCodeAt(position))) position++;
        push(start, '');
        continue;
      }
      switch (code) {
        case Char.OpenBrace:
        case Char.OpenBracket: {
          const isObject = code === Char.OpenBrace;
          push(start, isObject ? TokenName.brace : TokenName.bracket);
          frame = frame.open(isObject);
          phase = isObject ? Phase.Key : Phase.Value;
          position++;
          break;
        }
        case Char.CloseBrace:
        case Char.CloseBracket:
          push(start, code === Char.CloseBrace ? TokenName.brace : TokenName.bracket);
          frame = frame.parent ?? ROOT;
          phase = Phase.Comma;
          position++;
          break;
        case Char.Comma:
          push(start, TokenName.comma);
          phase = frame.isObject ? Phase.Key : Phase.Value;
          position++;
          break;
        case Char.Colon:
          push(start, TokenName.colon);
          phase = Phase.Value;
          position++;
          break;
        case Char.DoubleQuote:
        case Char.SingleQuote: {
          const isKey = frame.isObject && phase === Phase.Key;
          position = this.readString(line, start, code, push, isKey ? frame.keyToken : TokenName.string, isKey ? frame.keyQuoteToken : TokenName.stringQuote);
          phase = isKey ? Phase.Colon : Phase.Comma;
          break;
        }
        case Char.Slash:
          if (line.charCodeAt(position + 1) === Char.Slash) {
            push(start, TokenName.comment);
            position = line.length;
          } else if (line.charCodeAt(position + 1) === Char.Asterisk) {
            const end = line.indexOf('*/', position + 2);
            inComment = end === -1;
            push(start, TokenName.comment);
            position = end === -1 ? line.length : end + 2;
          } else {
            push(start, TokenName.invalid);
            position++;
          }
          break;
        default: {
          position = this.readWord(line, start);
          const isKey = frame.isObject && phase === Phase.Key;
          push(start, isKey ? TokenName.bareKey : JsonTokenizer.classify(line.slice(start, position)));
          phase = isKey ? Phase.Colon : Phase.Comma;
        }
      }
    }
    return { tokens, endState: new TokenizerState(frame, phase, inComment) };
  }

  readString(line, start, quote, push, textToken, quoteToken) {
    let position = start + 1;
    let textStart = position;
    push(start, quoteToken);
    while (position < line.length) {
      const code = line.charCodeAt(position);
      if (code === quote) {
        if (position > textStart) push(textStart, textToken);
        push(position, quoteToken);
        return position + 1;
      }
      if (code !== Char.Backslash) {
        position++;
        continue;
      }
      if (position > textStart) push(textStart, textToken);
      const length = JsonTokenizer.escapeLength(line, position);
      push(position, length > 0 ? TokenName.escape : TokenName.invalid);
      position += Math.abs(length);
      textStart = position;
    }
    if (position > textStart) push(textStart, textToken);
    return line.length;
  }

  static escapeLength(line, position) {
    const next = line.charCodeAt(position + 1);
    if (next !== Char.LowerU) return '"\\/bfnrt'.includes(line[position + 1] ?? ' ') ? 2 : -2;
    for (let index = 2; index < 6; index++) if (!isHexDigit(line.charCodeAt(position + index))) return -index;
    return 6;
  }

  readWord(line, start) {
    let position = start;
    while (position < line.length) {
      const code = line.charCodeAt(position);
      if (!isWordPart(code) && code !== Char.Minus && code !== Char.Plus && code !== Char.Dot) break;
      position++;
    }
    return Math.max(position, start + 1);
  }

  static classify(word) {
    const literal = LITERALS.get(word);
    if (literal) return literal;
    const code = word.charCodeAt(0);
    return (isDigit(code) || code === Char.Minus) && NUMBER.test(word) ? TokenName.number : TokenName.invalid;
  }
}
