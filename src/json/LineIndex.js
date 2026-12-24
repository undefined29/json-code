export class LineIndex {
  constructor(text) {
    let count = 1;
    for (let position = text.indexOf('\n'); position !== -1; position = text.indexOf('\n', position + 1)) count++;
    this.starts = new Int32Array(count);
    let line = 1;
    for (let position = text.indexOf('\n'); position !== -1; position = text.indexOf('\n', position + 1)) this.starts[line++] = position + 1;
  }

  get count() {
    return this.starts.length;
  }

  lineAt(offset) {
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.starts[middle] <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  }

  startOf(line) {
    return this.starts[line - 1];
  }
}
