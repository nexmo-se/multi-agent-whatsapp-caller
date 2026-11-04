export function createMemoryState() {
  const tables = new Map();
  const table = (name) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name);
  };

  return {
    async mapGetValue(name, key) {
      return table(name).get(key) ?? null;
    },
    async mapGetAll(name) {
      return Object.fromEntries(table(name));
    },
    async mapSet(name, values) {
      Object.entries(values).forEach(([key, value]) => table(name).set(key, value));
      return 'OK';
    },
    async mapDelete(name, keys) {
      keys.forEach((key) => table(name).delete(key));
      return '1';
    },
    async set(key, value) {
      table('__kv').set(key, value);
      return 'OK';
    }
  };
}
