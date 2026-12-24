const missing = (name) => Object.assign(new Error(name), { name: 'NotFoundError' });

class FakeFile {
  constructor(directory, name) {
    this.directory = directory;
    this.name = name;
    this.bytes = new Uint8Array();
  }

  async getFile() {
    return new Blob([this.bytes]);
  }

  async createWritable() {
    const { directory, name } = this;
    directory.journal.push(directory.path + name);
    if (directory.failsAt === directory.path + name) throw new Error('disk is full');
    return {
      write: async (bytes) => {
        this.bytes = new Uint8Array(bytes);
      },
      close: async () => {},
    };
  }
}

export class FakeDirectory {
  constructor(files = {}, { path = '', journal = [] } = {}) {
    this.path = path;
    this.journal = journal;
    this.failsAt = null;
    this.entries = new Map();
    for (const [name, text] of Object.entries(files)) this.place(name.split('/'), text);
  }

  place(parts, text) {
    const [name, ...rest] = parts;
    if (rest.length > 0) {
      if (!this.entries.has(name)) this.entries.set(name, this.child(name));
      this.entries.get(name).place(rest, text);
      return;
    }
    const file = new FakeFile(this, name);
    file.bytes = new TextEncoder().encode(text);
    this.entries.set(name, file);
  }

  child(name) {
    return new FakeDirectory({}, { path: `${this.path}${name}/`, journal: this.journal });
  }

  async getDirectoryHandle(name, { create = false } = {}) {
    if (!this.entries.has(name)) {
      if (!create) throw missing(name);
      this.entries.set(name, this.child(name));
    }
    return this.entries.get(name);
  }

  async getFileHandle(name, { create = false } = {}) {
    if (!this.entries.has(name)) {
      if (!create) throw missing(name);
      this.entries.set(name, new FakeFile(this, name));
    }
    return this.entries.get(name);
  }

  async removeEntry(name) {
    if (!this.entries.delete(name)) throw missing(name);
  }

  get contents() {
    const files = {};
    for (const [name, entry] of this.entries) {
      if (entry instanceof FakeDirectory) for (const [path, text] of Object.entries(entry.contents)) files[`${name}/${path}`] = text;
      else files[name] = new TextDecoder().decode(entry.bytes);
    }
    return files;
  }
}
