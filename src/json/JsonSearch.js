export class JsonSearch {
  constructor(tree) {
    this.tree = tree;
  }

  static expression({ query, isRegex = false, matchCase = false, wholeWord = false }) {
    if (!query) return null;
    let source = isRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
    try {
      return new RegExp(source, `gu${matchCase ? '' : 'i'}`);
    } catch {
      return null;
    }
  }

  find(options) {
    const expression = JsonSearch.expression(options);
    if (!expression) return { matches: [], isLimited: false, isInvalid: Boolean(options.query) };
    const { inKeys = true, inValues = true, limit = 10000 } = options;
    const { tree } = this;
    const matches = [];
    for (let match = expression.exec(tree.text); match; match = expression.exec(tree.text)) {
      if (match[0] === '') {
        expression.lastIndex++;
        continue;
      }
      const start = match.index;
      const end = start + match[0].length;
      const id = tree.lastStartingBefore(start);
      if (id < 0) continue;
      const inKey = tree.hasKey(id) && end <= tree.keyEnd[id];
      const inValue = !inKey && !tree.isContainer(id) && start >= tree.start[id] && end <= tree.end[id];
      if (!(inKey && inKeys) && !(inValue && inValues)) continue;
      if (matches.length === limit) return { matches, isLimited: true, isInvalid: false };
      matches.push({ id, start, end, inKey });
    }
    return { matches, isLimited: false, isInvalid: false };
  }
}
