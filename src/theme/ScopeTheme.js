const FONT_STYLES = ['italic', 'bold', 'underline', 'strikethrough'];
const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

const compareLists = (left, right) => {
  if (!left || !right) return left === right ? 0 : left ? 1 : -1;
  if (left.length !== right.length) return left.length - right.length;
  for (let index = 0; index < left.length; index++) {
    const order = compare(left[index], right[index]);
    if (order !== 0) return order;
  }
  return 0;
};

const matchesScope = (scope, pattern) => scope === pattern || (scope.startsWith(pattern) && scope[pattern.length] === '.');

class ScopeRule {
  constructor(depth, parents, fontStyle, foreground) {
    this.depth = depth;
    this.parents = parents ?? [];
    this.fontStyle = fontStyle;
    this.foreground = foreground;
  }

  clone() {
    return new ScopeRule(this.depth, this.parents, this.fontStyle, this.foreground);
  }

  overwrite(depth, fontStyle, foreground) {
    this.depth = Math.max(this.depth, depth);
    if (fontStyle !== null) this.fontStyle = fontStyle;
    if (foreground !== null) this.foreground = foreground;
  }
}

class ScopeNode {
  constructor(main, ruled = []) {
    this.main = main;
    this.ruled = ruled;
    this.children = new Map();
  }

  insert(depth, scope, parents, fontStyle, foreground) {
    if (scope === '') {
      this.insertHere(depth, parents, fontStyle, foreground);
      return;
    }
    const [head, ...tail] = scope.split('.');
    if (!this.children.has(head)) this.children.set(head, new ScopeNode(this.main.clone(), this.ruled.map((rule) => rule.clone())));
    this.children.get(head).insert(depth + 1, tail.join('.'), parents, fontStyle, foreground);
  }

  insertHere(depth, parents, fontStyle, foreground) {
    if (parents === null) {
      this.main.overwrite(depth, fontStyle, foreground);
      return;
    }
    const existing = this.ruled.find((rule) => compareLists(rule.parents, parents) === 0);
    if (existing) {
      existing.overwrite(depth, fontStyle, foreground);
      return;
    }
    this.ruled.push(new ScopeRule(depth, parents, fontStyle ?? this.main.fontStyle, foreground ?? this.main.foreground));
  }

  match(scope) {
    if (scope !== '') {
      const [head, ...tail] = scope.split('.');
      if (this.children.has(head)) return this.children.get(head).match(tail.join('.'));
    }
    return [...this.ruled, this.main].sort(ScopeNode.bySpecificity);
  }

  static bySpecificity(left, right) {
    if (left.depth !== right.depth) return right.depth - left.depth;
    const leftParents = left.parents.filter((scope) => scope !== '>');
    const rightParents = right.parents.filter((scope) => scope !== '>');
    for (let index = 0; index < Math.min(leftParents.length, rightParents.length); index++) {
      const difference = rightParents[index].length - leftParents[index].length;
      if (difference !== 0) return difference;
    }
    return right.parents.length - left.parents.length;
  }
}

export class ScopeTheme {
  constructor(tokenColors, defaults = {}) {
    this.defaults = { foreground: defaults.foreground ?? null, fontStyle: '' };
    this.root = new ScopeNode(new ScopeRule(0, null, null, null));
    this.cache = new Map();
    this.build(tokenColors ?? []);
  }

  build(tokenColors) {
    const rules = tokenColors.flatMap((entry, order) => ScopeTheme.parse(entry, order));
    rules.sort((left, right) => compare(left.scope, right.scope) || compareLists(left.parents, right.parents) || left.order - right.order);
    for (const rule of rules) {
      if (rule.scope === '') {
        if (rule.fontStyle !== null) this.defaults.fontStyle = rule.fontStyle;
        if (rule.foreground !== null) this.defaults.foreground = rule.foreground;
      } else {
        this.root.insert(0, rule.scope, rule.parents, rule.fontStyle, rule.foreground);
      }
    }
  }

  static parse(entry, order = 0) {
    if (!entry?.settings) return [];
    const { fontStyle, foreground } = entry.settings;
    return ScopeTheme.selectors(entry.scope).map((selector) => {
      const segments = selector.trim().split(' ');
      const scope = segments.pop();
      return {
        scope,
        parents: segments.length > 0 ? segments.reverse() : null,
        order,
        fontStyle: typeof fontStyle === 'string' ? FONT_STYLES.filter((style) => fontStyle.split(' ').includes(style)).join(' ') : null,
        foreground: typeof foreground === 'string' && HEX.test(foreground) ? foreground : null,
      };
    });
  }

  static selectors(scope) {
    if (typeof scope === 'string') return scope.replace(/^,+|,+$/g, '').split(',');
    return Array.isArray(scope) ? scope.filter((item) => typeof item === 'string') : [''];
  }

  static isRelevant(selector, scopes) {
    const last = selector.trim().split(' ').pop();
    return last === '' || scopes.some((scope) => matchesScope(scope, last));
  }

  style(stack) {
    let { foreground, fontStyle } = this.defaults;
    for (let index = 0; index < stack.length; index++) {
      const rule = this.find(stack, index);
      if (!rule) continue;
      if (rule.fontStyle !== null) fontStyle = rule.fontStyle;
      if (rule.foreground !== null) foreground = rule.foreground;
    }
    return { foreground, fontStyle };
  }

  find(stack, index) {
    const scope = stack[index];
    if (!this.cache.has(scope)) this.cache.set(scope, this.root.match(scope));
    return this.cache.get(scope).find((rule) => this.matchesParents(stack, index - 1, rule.parents));
  }

  matchesParents(stack, position, parents) {
    for (let index = 0; index < parents.length; index++) {
      let pattern = parents[index];
      const isDirect = pattern === '>';
      if (isDirect) {
        if (index === parents.length - 1) return false;
        pattern = parents[++index];
      }
      while (position >= 0 && !matchesScope(stack[position], pattern)) {
        if (isDirect) return false;
        position--;
      }
      if (position < 0) return false;
      position--;
    }
    return true;
  }
}
