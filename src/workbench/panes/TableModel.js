import { JsonMinifier } from '../../json/JsonMinifier.js';
import { NodeType } from '../../json/NodeType.js';

const MAX_COLUMNS = 100;
const SCANNED_ROWS = 5000;
const MEASURED_ROWS = 120;
const CHARACTER_WIDTH = 7.6;
const LONGEST_CELL = 60;
const NESTED_LENGTH = 14;
const VALUE_LENGTH = 11;

export const ROW_COLUMN = Symbol('row');
export const VALUE_COLUMN = Symbol('value');

export class TableModel {
  constructor(tree, id) {
    this.tree = tree;
    this.id = id;
    this.all = tree.childList(id);
    this.rows = this.all;
    this.cells = new Map();
    this.sorting = null;
    this.query = '';
    this.columns = this.findColumns();
  }

  static isSuitable(tree, id) {
    return id >= 0 && tree.count[id] > 0;
  }

  findColumns() {
    const { tree } = this;
    const keys = new Set();
    let hasPrimitives = false;
    for (const row of this.all.slice(0, SCANNED_ROWS)) {
      if (tree.type[row] !== NodeType.Object) {
        hasPrimitives = true;
        continue;
      }
      for (const child of tree.children(row)) if (keys.size < MAX_COLUMNS) keys.add(tree.key(child));
    }
    const columns = [ROW_COLUMN, ...(hasPrimitives || keys.size === 0 ? [VALUE_COLUMN] : []), ...keys];
    return columns.map((key) => ({ key, width: this.measure(key) }));
  }

  measure(key) {
    let longest = typeof key === 'string' ? key.length + 3 : key === VALUE_COLUMN ? VALUE_LENGTH : 4;
    for (const row of this.all.slice(0, MEASURED_ROWS)) longest = Math.max(longest, this.lengthOf(row, key));
    return Math.round(Math.min(380, Math.max(64, longest * CHARACTER_WIDTH + 26)));
  }

  lengthOf(row, key) {
    const id = key === ROW_COLUMN ? -1 : this.cell(row, key);
    return id >= 0 && this.tree.count[id] > 0 ? NESTED_LENGTH : Math.min(LONGEST_CELL, this.text(row, key).length);
  }

  cell(row, key) {
    const { tree } = this;
    if (key === ROW_COLUMN) return row;
    if (key === VALUE_COLUMN) return tree.type[row] === NodeType.Object ? -1 : row;
    if (tree.type[row] !== NodeType.Object) return -1;
    if (!this.cells.has(row)) {
      if (this.cells.size > 2000) this.cells.clear();
      this.cells.set(row, new Map(tree.childList(row).map((child) => [tree.key(child), child])));
    }
    return this.cells.get(row).get(key) ?? -1;
  }

  text(row, key) {
    const { tree } = this;
    if (key === ROW_COLUMN) return tree.hasKey(row) ? tree.key(row) : String(tree.index[row]);
    const id = this.cell(row, key);
    if (id < 0) return '';
    if (tree.isContainer(id)) return new JsonMinifier().minify(tree.raw(id));
    return tree.type[id] === NodeType.String ? tree.value(id) : tree.raw(id);
  }

  value(row, key) {
    const { tree } = this;
    if (key === ROW_COLUMN) return tree.hasKey(row) ? tree.key(row) : tree.index[row];
    const id = this.cell(row, key);
    if (id < 0) return undefined;
    return tree.isContainer(id) ? tree.count[id] : tree.value(id);
  }

  sort(key) {
    const isSame = this.sorting?.key === key;
    if (isSame && this.sorting.direction === -1) this.sorting = null;
    else this.sorting = { key, direction: isSame ? -1 : 1 };
    this.refresh();
  }

  filter(query) {
    this.query = query.trim().toLowerCase();
    this.refresh();
  }

  refresh() {
    const { tree, sorting, query } = this;
    let rows = this.all;
    if (query) rows = rows.filter((row) => tree.text.slice(tree.outerStart(row), tree.end[row]).toLowerCase().includes(query));
    if (sorting) {
      const collator = new Intl.Collator(undefined, { numeric: true });
      rows = rows
        .map((row) => [this.value(row, sorting.key), row])
        .sort((left, right) => TableModel.compare(left[0], right[0], collator, sorting.direction))
        .map((pair) => pair[1]);
    }
    this.rows = rows;
  }

  static compare(left, right, collator, direction) {
    const isEmpty = (value) => value === undefined || value === null;
    if (isEmpty(left) || isEmpty(right)) return isEmpty(left) ? (isEmpty(right) ? 0 : 1) : -1;
    if (typeof left === 'number' && typeof right === 'number') return (left - right) * direction;
    return collator.compare(String(left), String(right)) * direction;
  }

  label(key, names) {
    if (key === ROW_COLUMN) return this.tree.type[this.id] === NodeType.Object ? names.key : '#';
    return key === VALUE_COLUMN ? names.value : key;
  }

  toText(names, separator, quote) {
    const line = (values) => values.map(quote).join(separator);
    const keys = this.columns.map((column) => column.key);
    return [line(keys.map((key) => this.label(key, names))), ...this.rows.map((row) => line(keys.map((key) => this.text(row, key))))].join('\n');
  }

  toTsv(names) {
    return this.toText(names, '\t', (value) => (/[\t\n\r]|^"/.test(value) ? `"${value.replace(/"/g, '""')}"` : value));
  }

  toCsv(names) {
    return this.toText(names, ',', (value) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value));
  }
}
