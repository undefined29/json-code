import { JsonPath } from '../json/JsonPath.js';

const MAX_LENGTH = 90;

export class JsonPathLabel {
  constructor(tree, id, format) {
    this.path = new JsonPath(tree.path(id)).toString(format);
  }

  toString() {
    return this.path.length > MAX_LENGTH ? `…${this.path.slice(-MAX_LENGTH)}` : this.path;
  }
}
