import { Char, isDigit, isHexDigit, isSpace, isWordPart } from './CharCode.js';
import { JsonTree } from './JsonTree.js';
import { NodeType } from './NodeType.js';

const Phase = Object.freeze({ Start: 0, AfterComma: 1, AfterValue: 2 });
const MAX_ERRORS = 300;
const LITERALS = new Map([
  ['true', NodeType.Boolean],
  ['false', NodeType.Boolean],
  ['null', NodeType.Null],
]);

export class JsonParser {
  constructor(text, { allowComments = false, allowTrailingCommas = false, allowManyRoots = false } = {}) {
    this.text = text;
    this.allowComments = allowComments;
    this.allowTrailingCommas = allowTrailingCommas;
    this.allowManyRoots = allowManyRoots;
    this.position = 0;
    this.tree = new JsonTree(text);
    this.stack = [];
    this.phases = [];
    this.commaPosition = 0;
    this.previousEnd = 0;
  }

  static parse(text, options) {
    return new JsonParser(text, options).parse();
  }

  parse() {
    const { text, tree } = this;
    let roots = 0;
    for (;;) {
      this.skipTrivia();
      if (this.stack.length > 0) {
        if (this.position >= text.length) {
          this.closeUnfinished();
          break;
        }
        this.stepInside();
        continue;
      }
      if (this.position >= text.length) break;
      const code = text.charCodeAt(this.position);
      if (code === Char.Comma || code === Char.CloseBrace || code === Char.CloseBracket || code === Char.Colon) {
        this.fail('unexpectedCharacter', this.position, 1, { character: text[this.position] });
        this.position++;
        continue;
      }
      if (roots === 1 && !this.allowManyRoots) this.fail('extraContent', this.position, text.length - this.position);
      this.readValue(-1, -1, -1, roots);
      roots++;
    }
    if (tree.isEmpty) this.fail('empty', 0, text.length);
    return tree;
  }

  stepInside() {
    const { text, tree } = this;
    const top = this.stack.length - 1;
    const container = this.stack[top];
    const isObject = tree.type[container] === NodeType.Object;
    const code = text.charCodeAt(this.position);

    if (code === (isObject ? Char.CloseBrace : Char.CloseBracket)) {
      if (this.phases[top] === Phase.AfterComma && !this.allowTrailingCommas) this.fail('trailingComma', this.commaPosition, 1);
      this.position++;
      this.closeContainer(this.position);
      return;
    }
    if (code === Char.CloseBrace || code === Char.CloseBracket) {
      this.recoverFromWrongBracket(code);
      return;
    }
    if (code === Char.Comma) {
      if (this.phases[top] !== Phase.AfterValue) this.fail('extraComma', this.position, 1);
      this.phases[top] = Phase.AfterComma;
      this.commaPosition = this.position++;
      return;
    }
    if (this.phases[top] === Phase.AfterValue) this.fail('missingComma', this.previousEnd, 1);
    if (isObject) this.readMember(container);
    else this.readValue(container, -1, -1, tree.count[container]);
  }

  readMember(container) {
    const { text, tree } = this;
    const keyStart = this.position;
    const code = text.charCodeAt(keyStart);
    if (code === Char.DoubleQuote || code === Char.SingleQuote) {
      if (code === Char.SingleQuote) this.fail('singleQuotes', keyStart, 1);
      this.scanString(code);
    } else if (isWordPart(code) || code === Char.Minus) {
      this.scanWord();
      this.fail('unquotedKey', keyStart, this.position - keyStart);
    } else if (code === Char.Colon) {
      this.fail('missingKey', keyStart, 1);
    } else {
      this.fail('unexpectedCharacter', keyStart, 1, { character: text[keyStart] });
      this.position++;
      return;
    }
    const keyEnd = this.position;
    this.previousEnd = keyEnd;
    this.skipTrivia();
    if (text.charCodeAt(this.position) === Char.Colon) this.position++;
    else this.fail('missingColon', keyEnd, 1);
    this.skipTrivia();
    const next = text.charCodeAt(this.position);
    const index = tree.count[container];
    if (this.position >= text.length || next === Char.Comma || next === Char.CloseBrace || next === Char.CloseBracket) {
      this.fail('missingValue', keyEnd, 1);
      this.finishValue(tree.add(NodeType.Invalid, container, this.previousEnd, this.previousEnd, keyStart, keyEnd, index));
      return;
    }
    this.readValue(container, keyStart, keyEnd, index);
  }

  readValue(parent, keyStart, keyEnd, index) {
    const { text, tree } = this;
    const start = this.position;
    const code = text.charCodeAt(start);
    if (code === Char.OpenBrace || code === Char.OpenBracket) {
      this.position++;
      const type = code === Char.OpenBrace ? NodeType.Object : NodeType.Array;
      this.stack.push(tree.add(type, parent, start, start + 1, keyStart, keyEnd, index));
      this.phases.push(Phase.Start);
      return;
    }
    let type = NodeType.Invalid;
    if (code === Char.DoubleQuote || code === Char.SingleQuote) {
      if (code === Char.SingleQuote) this.fail('singleQuotes', start, 1);
      this.scanString(code);
      type = NodeType.String;
    } else if (isDigit(code) || code === Char.Minus || code === Char.Plus || code === Char.Dot) {
      type = this.scanNumber() ? NodeType.Number : NodeType.Invalid;
    } else if (isWordPart(code)) {
      const word = this.scanWord();
      type = LITERALS.get(word) ?? NodeType.Invalid;
      if (type === NodeType.Invalid) this.fail('unknownWord', start, word.length, { word: word.slice(0, 40) });
    } else {
      this.fail('unexpectedCharacter', start, 1, { character: text[start] });
      this.position++;
    }
    this.finishValue(tree.add(type, parent, start, this.position, keyStart, keyEnd, index));
  }

  finishValue(id) {
    const { tree } = this;
    const parent = tree.parent[id];
    this.previousEnd = tree.end[id];
    if (parent >= 0) {
      tree.count[parent]++;
      this.phases[this.phases.length - 1] = Phase.AfterValue;
    }
  }

  closeContainer(end) {
    const { tree } = this;
    const id = this.stack.pop();
    this.phases.pop();
    tree.end[id] = end;
    tree.skip[id] = tree.size;
    this.finishValue(id);
  }

  closeUnfinished() {
    const { tree, text } = this;
    const innermost = this.stack[this.stack.length - 1];
    this.fail(tree.type[innermost] === NodeType.Object ? 'unclosedObject' : 'unclosedArray', tree.start[innermost], 1);
    while (this.stack.length > 0) this.closeContainer(text.length);
  }

  recoverFromWrongBracket(code) {
    const { tree } = this;
    const wanted = code === Char.CloseBrace ? NodeType.Object : NodeType.Array;
    this.fail('wrongBracket', this.position, 1, { character: this.text[this.position] });
    if (!this.stack.some((id) => tree.type[id] === wanted)) {
      this.position++;
      return;
    }
    while (tree.type[this.stack[this.stack.length - 1]] !== wanted) this.closeContainer(this.position);
  }

  scanString(quote) {
    const { text } = this;
    const start = this.position;
    let position = start + 1;
    for (;;) {
      const code = text.charCodeAt(position);
      if (code === quote) {
        this.position = position + 1;
        return;
      }
      if (position >= text.length || code === Char.LineFeed || code === Char.CarriageReturn) {
        this.fail('unclosedString', start, position - start);
        this.position = position;
        return;
      }
      if (code === Char.Backslash) {
        position = this.scanEscape(position, quote);
        continue;
      }
      if (code < Char.Space) this.fail('controlCharacter', position, 1);
      position++;
    }
  }

  scanEscape(position, quote) {
    const { text } = this;
    const code = text.charCodeAt(position + 1);
    if (code === Char.LowerU) {
      for (let index = 2; index < 6; index++) {
        if (!isHexDigit(text.charCodeAt(position + index))) {
          this.fail('invalidEscape', position, index);
          return position + index;
        }
      }
      return position + 6;
    }
    if (code === Char.LineFeed || code === Char.CarriageReturn || position + 1 >= text.length) return position + 1;
    if (code !== quote && !'"\\/bfnrt'.includes(text[position + 1])) this.fail('invalidEscape', position, 2);
    return position + 2;
  }

  scanNumber() {
    const { text } = this;
    const start = this.position;
    let position = start;
    let valid = true;
    const digits = () => {
      const from = position;
      while (isDigit(text.charCodeAt(position))) position++;
      return position - from;
    };
    if (text.charCodeAt(position) === Char.Minus) position++;
    const leadingZero = text.charCodeAt(position) === Char.Digit0;
    const whole = digits();
    if (whole === 0 || (leadingZero && whole > 1)) valid = false;
    if (text.charCodeAt(position) === Char.Dot) {
      position++;
      if (digits() === 0) valid = false;
    }
    const exponent = text.charCodeAt(position);
    if (exponent === Char.LowerE || exponent === Char.UpperE) {
      position++;
      const sign = text.charCodeAt(position);
      if (sign === Char.Plus || sign === Char.Minus) position++;
      if (digits() === 0) valid = false;
    }
    while (isWordPart(text.charCodeAt(position)) || text.charCodeAt(position) === Char.Dot || (position === start && position < text.length)) {
      position++;
      valid = false;
    }
    this.position = position;
    if (!valid) this.fail('invalidNumber', start, position - start);
    return valid;
  }

  scanWord() {
    const { text } = this;
    const start = this.position;
    while (this.position < text.length && (isWordPart(text.charCodeAt(this.position)) || (this.position > start && text.charCodeAt(this.position) === Char.Minus))) this.position++;
    return text.slice(start, this.position);
  }

  skipTrivia() {
    const { text } = this;
    for (;;) {
      const code = text.charCodeAt(this.position);
      if (isSpace(code)) {
        this.position++;
        continue;
      }
      if (code !== Char.Slash) return;
      const next = text.charCodeAt(this.position + 1);
      if (next !== Char.Slash && next !== Char.Asterisk) return;
      this.skipComment(next === Char.Asterisk);
    }
  }

  skipComment(isBlock) {
    const { text } = this;
    const start = this.position;
    const end = isBlock ? text.indexOf('*/', start + 2) : text.indexOf('\n', start);
    this.position = end === -1 ? text.length : end + (isBlock ? 2 : 0);
    if (isBlock && end === -1) this.fail('unclosedComment', start, 2);
    else if (!this.allowComments && !this.tree.hasComments) this.fail('comment', start, this.position - start, {}, 'warning');
    this.tree.hasComments = true;
  }

  fail(code, offset, length, details = {}, severity = 'error') {
    if (this.tree.errors.length >= MAX_ERRORS) return;
    this.tree.errors.push({ code, offset, length: Math.max(1, length), details, severity });
  }
}
