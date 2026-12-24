import { JsonScanner, TokenType } from './JsonScanner.js';

export class JsonMinifier {
  minify(text, { manyRoots = false } = {}) {
    const scanner = new JsonScanner(text);
    const out = [];
    let depth = 0;
    let previous = TokenType.End;
    for (let type = scanner.next(); type !== TokenType.End; type = scanner.next()) {
      if (type === TokenType.LineComment || type === TokenType.BlockComment) continue;
      if (type === TokenType.Close) depth--;
      const separates = previous !== TokenType.End && previous !== TokenType.Open && previous !== TokenType.Comma && previous !== TokenType.Colon;
      const startsValue = type === TokenType.Open || type === TokenType.String || type === TokenType.Word;
      if (startsValue && separates) out.push(depth === 0 && manyRoots ? '\n' : ' ');
      if (type === TokenType.Open) depth++;
      out.push(scanner.value);
      previous = type;
    }
    return out.join('');
  }
}
