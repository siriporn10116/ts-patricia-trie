const END = Symbol('end');

/**
 * A Patricia trie (radix tree) that stores string keys and associated values.
 *
 * Internal nodes represent shared prefixes; edges are labelled with the
 * remaining suffix after the shared prefix.  This compresses long chains of
 * single-child nodes that would appear in a plain trie, which matters when
 * the key set is sparse and keys share long prefixes.
 *
 * The trade-off: lookup and insertion are still O(k) in the key length, but
 * the constant factor is higher than a plain object because we walk edges
 * and compare substrings.  For dense, short keys a Map is faster; for sparse
 * keys with long shared prefixes this structure uses less memory and can be
 * faster to iterate in sorted order.
 *
 * Keys are strings.  The empty string is a valid key; it is stored at the
 * root.  Values may be any JavaScript value, including `undefined`.
 */
export class PatriciaTrie {
  constructor() {
    // `children` maps the first character of an edge label to the child node.
    // `label` is the full edge label from the parent to this node.
    // `value` is set only when a key terminates at this node; `hasValue`
    // distinguishes a stored `undefined` from an absent key.
    this.root = { label: '', children: new Map(), value: undefined, hasValue: false };
    this.size = 0;
  }

  /**
   * Insert or overwrite `key` with `value`.
   * Returns the trie itself so calls can be chained.
   */
  set(key, value) {
    if (typeof key !== 'string') {
      throw new TypeError('key must be a string');
    }
    let node = this.root;
    let rest = key;
    while (rest.length > 0) {
      const first = rest[0];
      const child = node.children.get(first);
      if (child === undefined) {
        // No edge starts with this character: attach a fresh leaf holding
        // the whole remainder of the key.
        const leaf = { label: rest, children: new Map(), value, hasValue: true };
        node.children.set(first, leaf);
        this.size += 1;
        return this;
      }
      const common = commonPrefixLength(rest, child.label);
      if (common === child.label.length) {
        // The whole edge label matches: descend.
        node = child;
        rest = rest.slice(common);
        continue;
      }
      // The edge label and the remainder diverge inside the edge.
      // Split the child into an intermediate node plus the old suffix.
      const split = {
        label: child.label.slice(0, common),
        children: new Map(),
        value: undefined,
        hasValue: false,
      };
      const oldSuffix = child.label.slice(common);
      child.label = oldSuffix;
      split.children.set(oldSuffix[0], child);
      node.children.set(first, split);
      if (common === rest.length) {
        // The new key ends exactly at the split point.
        split.value = value;
        split.hasValue = true;
        this.size += 1;
        return this;
      }
      // The new key continues past the split point: add a new leaf.
      const newSuffix = rest.slice(common);
      const leaf = { label: newSuffix, children: new Map(), value, hasValue: true };
      split.children.set(newSuffix[0], leaf);
      this.size += 1;
      return this;
    }
    // `rest` is empty: the key terminates at `node`.
    if (!node.hasValue) {
      this.size += 1;
    }
    node.value = value;
    node.hasValue = true;
    return this;
  }

  /**
   * Return the value stored for `key`, or `undefined` if the key is absent.
   * Use `has` if you need to distinguish a stored `undefined` from absence.
   */
  get(key) {
    const node = this._find(key);
    return node !== undefined && node.hasValue ? node.value : undefined;
  }

  /**
   * Return `true` if `key` is present, even when its value is `undefined`.
   */
  has(key) {
    const node = this._find(key);
    return node !== undefined && node.hasValue;
  }

  /**
   * Remove `key` and return `true` if it was present.
   * Collapses the parent when a node is left with a single child and no value,
   * which keeps the trie compact after deletions.
   */
  delete(key) {
    if (typeof key !== 'string') {
      throw new TypeError('key must be a string');
    }
    const path = [];
    let node = this.root;
    let rest = key;
    while (rest.length > 0) {
      const child = node.children.get(rest[0]);
      if (child === undefined) {
        return false;
      }
      const common = commonPrefixLength(rest, child.label);
      if (common !== child.label.length) {
        return false;
      }
      path.push({ parent: node, child });
      node = child;
      rest = rest.slice(common);
    }
    if (!node.hasValue) {
      return false;
    }
    node.hasValue = false;
    node.value = undefined;
    this.size -= 1;
    // Walk back up, merging any node that has no value and exactly one child.
    for (let i = path.length - 1; i >= 0; i -= 1) {
      const { parent, child } = path[i];
      if (!child.hasValue && child.children.size === 1) {
        const [, grandchild] = child.children.entries().next().value;
        child.label = child.label + grandchild.label;
        child.children = grandchild.children;
        child.value = grandchild.value;
        child.hasValue = grandchild.hasValue;
      } else if (!child.hasValue && child.children.size === 0 && i > 0) {
        // A leaf that no longer holds a value can be pruned entirely.
        parent.children.delete(child.label[0]);
      }
    }
    return true;
  }

  /**
   * Return every stored key in lexicographic order.
   * The traversal is iterative so deep tries do not overflow the stack.
   */
  keys() {
    const out = [];
    this._walk((key) => out.push(key));
    return out;
  }

  /**
   * Return every stored value in the order of `keys()`.
   */
  values() {
    const out = [];
    this._walk((_key, value) => out.push(value));
    return out;
  }

  /**
   * Return every `[key, value]` pair in lexicographic key order.
   */
  entries() {
    const out = [];
    this._walk((key, value) => out.push([key, value]));
    return out;
  }

  /**
   * Iterate `[key, value]` pairs in lexicographic order.
   * A generator keeps the trie usable while iteration is in progress.
   */
  *[Symbol.iterator]() {
    yield* this._iterate();
  }

  /**
   * Remove every key.  The root object is kept so external references to it
   * remain valid, but its children are cleared.
   */
  clear() {
    this.root.children.clear();
    this.root.value = undefined;
    this.root.hasValue = false;
    this.size = 0;
  }

  /**
   * Internal lookup: walk edges matching `key` exactly and return the terminal
   * node, or `undefined` if the key is not represented in the trie at all.
   * The returned node may or may not carry a value; callers check `hasValue`.
   */
  _find(key) {
    if (typeof key !== 'string') {
      throw new TypeError('key must be a string');
    }
    let node = this.root;
    let rest = key;
    while (rest.length > 0) {
      const child = node.children.get(rest[0]);
      if (child === undefined) {
        return undefined;
      }
      const common = commonPrefixLength(rest, child.label);
      if (common !== child.label.length) {
        return undefined;
      }
      node = child;
      rest = rest.slice(common);
    }
    return node;
  }

  /**
   * Iterative in-order traversal.  Children are visited in sorted key order
   * because `children` is a Map keyed by the first character of each edge
   * label; we sort the entries first so the result is deterministic and
   * lexicographic regardless of insertion order.
   */
  _walk(visit) {
    const stack = [{ node: this.root, prefix: '' }];
    while (stack.length > 0) {
      const { node, prefix } = stack.pop();
      if (node.hasValue) {
        visit(prefix, node.value);
      }
      const entries = [...node.children.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const [ch, child] = entries[i];
        stack.push({ node: child, prefix: prefix + child.label });
      }
    }
  }

  /**
   * Generator form of `_walk`, used by `Symbol.iterator`.
   */
  *_iterate() {
    const stack = [{ node: this.root, prefix: '' }];
    while (stack.length > 0) {
      const { node, prefix } = stack.pop();
      if (node.hasValue) {
        yield [prefix, node.value];
      }
      const entries = [...node.children.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const [ch, child] = entries[i];
        stack.push({ node: child, prefix: prefix + child.label });
      }
    }
  }
}

/**
 * Length of the longest common prefix of two strings.
 * Kept as a free function so it can be inlined by the engine and tested
 * directly if needed.
 */
function commonPrefixLength(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) {
    i += 1;
  }
  return i;
}
