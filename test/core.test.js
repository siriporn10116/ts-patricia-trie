import test from 'node:test';
import assert from 'node:assert/strict';
import { PatriciaTrie } from '../src/core.js';

test('empty trie', () => {
  const t = new PatriciaTrie();
  assert.equal(t.size, 0);
  assert.equal(t.get(''), undefined);
  assert.equal(t.has(''), false);
  assert.deepEqual(t.keys(), []);
  assert.deepEqual(t.entries(), []);
});

test('set and get simple keys', () => {
  const t = new PatriciaTrie();
  t.set('apple', 1);
  t.set('apricot', 2);
  t.set('banana', 3);
  assert.equal(t.get('apple'), 1);
  assert.equal(t.get('apricot'), 2);
  assert.equal(t.get('banana'), 3);
  assert.equal(t.get('app'), undefined);
  assert.equal(t.size, 3);
});

test('empty string is a valid key', () => {
  const t = new PatriciaTrie();
  t.set('', 'root');
  assert.equal(t.has(''), true);
  assert.equal(t.get(''), 'root');
  assert.equal(t.size, 1);
  t.set('a', 'leaf');
  assert.equal(t.get(''), 'root');
  assert.equal(t.get('a'), 'leaf');
  assert.equal(t.size, 2);
});

test('overwrite existing key does not change size', () => {
  const t = new PatriciaTrie();
  t.set('x', 1);
  t.set('x', 2);
  assert.equal(t.get('x'), 2);
  assert.equal(t.size, 1);
});

test('undefined value is distinguishable from absence', () => {
  const t = new PatriciaTrie();
  t.set('present', undefined);
  assert.equal(t.has('present'), true);
  assert.equal(t.get('present'), undefined);
  assert.equal(t.has('absent'), false);
});

test('split shared prefix', () => {
  const t = new PatriciaTrie();
  t.set('test', 1);
  t.set('team', 2);
  assert.equal(t.get('test'), 1);
  assert.equal(t.get('team'), 2);
  assert.equal(t.get('te'), undefined);
  assert.equal(t.size, 2);
});

test('key that is a prefix of another', () => {
  const t = new PatriciaTrie();
  t.set('car', 1);
  t.set('carpet', 2);
  assert.equal(t.get('car'), 1);
  assert.equal(t.get('carpet'), 2);
  assert.equal(t.has('carp'), false);
  assert.equal(t.size, 2);
});

test('keys are returned in lexicographic order', () => {
  const t = new PatriciaTrie();
  t.set('banana', 1);
  t.set('apple', 2);
  t.set('apricot', 3);
  t.set('', 4);
  assert.deepEqual(t.keys(), ['', 'apple', 'apricot', 'banana']);
  assert.deepEqual(t.values(), [4, 2, 3, 1]);
  assert.deepEqual(t.entries(), [
    ['', 4],
    ['apple', 2],
    ['apricot', 3],
    ['banana', 1],
  ]);
});

test('iterator yields entries in order', () => {
  const t = new PatriciaTrie();
  t.set('b', 2);
  t.set('a', 1);
  const out = [...t];
  assert.deepEqual(out, [
    ['a', 1],
    ['b', 2],
  ]);
});

test('delete leaf', () => {
  const t = new PatriciaTrie();
  t.set('apple', 1);
  t.set('apricot', 2);
  assert.equal(t.delete('apple'), true);
  assert.equal(t.has('apple'), false);
  assert.equal(t.get('apricot'), 2);
  assert.equal(t.size, 1);
});

test('delete missing key returns false', () => {
  const t = new PatriciaTrie();
  t.set('a', 1);
  assert.equal(t.delete('b'), false);
  assert.equal(t.delete(''), false);
  assert.equal(t.size, 1);
});

test('delete collapses single-child path', () => {
  const t = new PatriciaTrie();
  t.set('abc', 1);
  t.set('abd', 2);
  t.delete('abc');
  assert.equal(t.has('abc'), false);
  assert.equal(t.get('abd'), 2);
  assert.equal(t.size, 1);
  // The remaining path should be a single edge 'abd'.
  assert.equal(t.root.children.size, 1);
  const child = t.root.children.values().next().value;
  assert.equal(child.label, 'abd');
});

test('delete a key that is a prefix of another', () => {
  const t = new PatriciaTrie();
  t.set('car', 1);
  t.set('carpet', 2);
  assert.equal(t.delete('car'), true);
  assert.equal(t.has('car'), false);
  assert.equal(t.get('carpet'), 2);
  assert.equal(t.size, 1);
});

test('clear removes all keys', () => {
  const t = new PatriciaTrie();
  t.set('a', 1);
  t.set('b', 2);
  t.clear();
  assert.equal(t.size, 0);
  assert.deepEqual(t.keys(), []);
  assert.equal(t.has('a'), false);
  assert.equal(t.has('b'), false);
});

test('non-string key throws TypeError', () => {
  const t = new PatriciaTrie();
  assert.throws(() => t.set(1, 'x'), TypeError);
  assert.throws(() => t.get(1), TypeError);
  assert.throws(() => t.has(1), TypeError);
  assert.throws(() => t.delete(1), TypeError);
});

test('many keys remain consistent', () => {
  const t = new PatriciaTrie();
  const keys = ['alpha', 'alpine', 'alps', 'beta', 'bet', 'be'];
  keys.forEach((k, i) => t.set(k, i));
  assert.equal(t.size, keys.length);
  assert.deepEqual(t.keys(), ['alpha', 'alpine', 'alps', 'be', 'bet', 'beta']);
  keys.forEach((k, i) => assert.equal(t.get(k), i));
});
