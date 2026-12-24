import { NodeType, isContainerType } from './NodeType.js';
import { JsonStrings } from './JsonStrings.js';

export class JsonTree {
  constructor(text) {
    this.text = text;
    this.size = 0;
    this.errors = [];
    this.hasComments = false;
    this.type = new Uint8Array(0);
    this.start = new Int32Array(0);
    this.end = new Int32Array(0);
    this.keyStart = new Int32Array(0);
    this.keyEnd = new Int32Array(0);
    this.parent = new Int32Array(0);
    this.skip = new Int32Array(0);
    this.count = new Int32Array(0);
    this.index = new Int32Array(0);
    this.reserve(Math.max(64, text.length >> 4));
  }

  reserve(capacity) {
    const copy = (source, Type) => {
      const target = new Type(capacity);
      target.set(source);
      return target;
    };
    this.type = copy(this.type, Uint8Array);
    this.start = copy(this.start, Int32Array);
    this.end = copy(this.end, Int32Array);
    this.keyStart = copy(this.keyStart, Int32Array);
    this.keyEnd = copy(this.keyEnd, Int32Array);
    this.parent = copy(this.parent, Int32Array);
    this.skip = copy(this.skip, Int32Array);
    this.count = copy(this.count, Int32Array);
    this.index = copy(this.index, Int32Array);
    this.capacity = capacity;
  }

  add(type, parent, start, end, keyStart, keyEnd, index) {
    if (this.size === this.capacity) this.reserve(this.capacity * 2);
    const id = this.size++;
    this.type[id] = type;
    this.parent[id] = parent;
    this.start[id] = start;
    this.end[id] = end;
    this.keyStart[id] = keyStart;
    this.keyEnd[id] = keyEnd;
    this.skip[id] = id + 1;
    this.count[id] = 0;
    this.index[id] = index;
    return id;
  }

  get isEmpty() {
    return this.size === 0;
  }

  isContainer(id) {
    return isContainerType(this.type[id]);
  }

  hasKey(id) {
    return this.keyStart[id] >= 0;
  }

  outerStart(id) {
    return this.keyStart[id] >= 0 ? this.keyStart[id] : this.start[id];
  }

  depth(id) {
    let depth = 0;
    for (let node = this.parent[id]; node >= 0; node = this.parent[node]) depth++;
    return depth;
  }

  *children(id) {
    const last = id < 0 ? this.size : this.skip[id];
    for (let child = id + 1; child < last; child = this.skip[child]) yield child;
  }

  childList(id) {
    const list = [];
    const last = id < 0 ? this.size : this.skip[id];
    for (let child = id + 1; child < last; child = this.skip[child]) list.push(child);
    return list;
  }

  childByKey(id, key) {
    let found = -1;
    for (const child of this.children(id)) if (this.key(child) === key) found = child;
    return found;
  }

  childByIndex(id, index) {
    for (const child of this.children(id)) if (this.index[child] === index) return child;
    return -1;
  }

  key(id) {
    return this.hasKey(id) ? JsonStrings.decode(this.text.slice(this.keyStart[id], this.keyEnd[id])) : null;
  }

  raw(id) {
    return this.text.slice(this.start[id], this.end[id]);
  }

  value(id) {
    switch (this.type[id]) {
      case NodeType.String:
        return JsonStrings.decode(this.raw(id));
      case NodeType.Number:
        return Number(this.raw(id));
      case NodeType.Boolean:
        return this.text.charCodeAt(this.start[id]) === 116;
      case NodeType.Null:
        return null;
      default:
        return this.raw(id);
    }
  }

  path(id) {
    const segments = [];
    for (let node = id; node >= 0; node = this.parent[node]) {
      if (this.hasKey(node)) segments.push(this.key(node));
      else if (this.parent[node] >= 0 || this.hasManyRoots) segments.push(this.index[node]);
    }
    return segments.reverse();
  }

  ancestors(id) {
    const list = [];
    for (let node = id; node >= 0; node = this.parent[node]) list.push(node);
    return list.reverse();
  }

  resolve(segments) {
    if (this.isEmpty) return -1;
    let node = this.hasManyRoots ? -1 : 0;
    for (const segment of segments) {
      if (node >= 0 && !this.isContainer(node)) return -1;
      node = typeof segment === 'number' && (node < 0 || this.type[node] === NodeType.Array)
        ? this.childByIndex(node, segment)
        : this.childByKey(node, String(segment));
      if (node < 0) return -1;
    }
    return node;
  }

  get hasManyRoots() {
    return this.size > 0 && this.skip[0] < this.size;
  }

  lastStartingBefore(offset) {
    let low = 0;
    let high = this.size - 1;
    let found = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (this.outerStart(middle) <= offset) {
        found = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    return found;
  }

  nodeAt(offset) {
    let node = this.lastStartingBefore(offset);
    while (node >= 0 && this.end[node] < offset) node = this.parent[node];
    return node;
  }

  locate(offset) {
    const target = this.skipIndentation(offset);
    const container = this.nodeAt(target);
    let candidate = this.lastStartingBefore(target);
    if (candidate === container) return container;
    while (candidate >= 0 && this.parent[candidate] !== container) candidate = this.parent[candidate];
    if (candidate < 0) return container;
    const tail = this.text.slice(this.end[candidate], target);
    return tail.length < 200 && !tail.includes('\n') && !/[\]}]/.test(tail) ? candidate : container;
  }

  skipIndentation(offset) {
    let left = offset - 1;
    while (left >= 0 && (this.text[left] === ' ' || this.text[left] === '\t')) left--;
    if (left >= 0 && this.text[left] !== '\n') return offset;
    let right = offset;
    while (this.text[right] === ' ' || this.text[right] === '\t') right++;
    return this.text[right] === undefined || this.text[right] === '\n' ? offset : right;
  }

  preview(id, limit = 80) {
    const type = this.type[id];
    if (type === NodeType.Object) return this.count[id] ? '{…}' : '{}';
    if (type === NodeType.Array) return this.count[id] ? '[…]' : '[]';
    const end = Math.min(this.end[id], this.start[id] + limit);
    const raw = JsonStrings.prettifyEscapes(this.text.slice(this.start[id], end));
    return end < this.end[id] ? `${raw}…` : raw;
  }
}
