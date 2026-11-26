# ts-patricia-trie

A Patricia trie (radix tree) for storing sparse sets of string keys with values, collapsing single-child paths so long shared prefixes cost one edge instead of many nodes.

## Usage

```js
import { PatriciaTrie } from './src/index.js';

const trie = new PatriciaTrie();
trie.set('apple', 1);
trie.set('apricot', 2);
trie.set('banana', 3);

trie.get('apple');    // 1
trie.has('app');      // false
trie.keys();          // ['apple', 'apricot', 'banana']
trie.entries();       // [['apple', 1], ['apricot', 2], ['banana', 3]]

trie.delete('apple'); // true
trie.size;            // 2

for (const [key, value] of trie) {
  // iterates in lexicographic key order
}
```

## Why this exists

A plain trie spends one node per character, so a set like `{"alpha", "alpine", "alps"}` wastes nodes on the common `alp` prefix. A Patricia trie stores each edge as a substring label and only branches where keys actually diverge. For sparse string sets with long shared prefixes this uses less memory and makes ordered traversal cheaper. The trade-off is that lookup compares substrings rather than single characters, so for dense, short keys a plain `Map` will be faster. Keys are strings; the empty string is a valid key and lives at the root. Values may be `undefined`, and `has` distinguishes that from an absent key.

## Edge case to know about

Deletion collapses a node that is left with exactly one child and no value, merging its label into the child. So after removing a key, the internal shape of the trie may change even though the remaining keys and values are unchanged. The public API (`get`, `has`, `keys`, `entries`, `size`) is stable across this compaction; only code that reaches into `trie.root` directly would notice. The `keys()`, `values()`, and `entries()` methods always return results in lexicographic key order, regardless of insertion order.
