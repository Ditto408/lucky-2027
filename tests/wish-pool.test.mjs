import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../worker/moderation.js';
import '../wish-pool.js';

// A reproducible stream for the tests only. The live pool uses Math.random.
function seeded(seed = 70) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const wishes = n => Array.from({ length: n }, (_, i) => '好事' + i);
const take = (pool, n, auto = false) => Array.from({ length: n }, () => pool.next(auto));

test('50 messages each appear once a round, including after feed refreshes', () => {
  const pool = createWishPool(seeded()), list = wishes(50);
  pool.set(list);
  const orders = new Set(), recent = [];
  for (let round = 0; round < 100; round++) {
    const drawn = [];
    for (let i = 0; i < list.length; i++) {
      if (!(i % 7)) pool.set([...list].reverse());
      const text = pool.next(true, recent.slice(-3));
      assert.ok(!recent.includes(text));
      drawn.push(text);
      recent.push(text);
      if (recent.length > 5) recent.shift();
    }
    assert.deepEqual(new Set(drawn), new Set(list));
    orders.add(drawn.join('|'));
  }
  assert.equal(orders.size, 100);
});

test('a new batch gets an early slot without starving older wishes', () => {
  const pool = createWishPool(seeded()), base = wishes(24);
  pool.set(base);
  const shown = take(pool, 4);
  const fresh = ['新一', '新二', '新三', '新四'];
  pool.set([...fresh, ...base]);
  const next = take(pool, 10);
  assert.deepEqual(next.map(s => fresh.includes(s)), [true,false,false,true,false,false,true,false,false,true]);
  assert.deepEqual(new Set([...shown, ...next, ...take(pool, 14)]), new Set([...base, ...fresh]));
});

test('new arrivals before every draw do not restart or starve the original batch', () => {
  const pool = createWishPool(seeded()), base = wishes(20), list = [...base];
  pool.set(list);
  const shown = [];
  for (let i = 0; i < 30; i++) {
    list.unshift('新愿' + i);
    pool.set(list);
    shown.push(pool.next(true));
  }
  assert.equal(new Set(shown).size, 30);
  assert.ok(base.every(text => shown.includes(text)));
});

test('canonical keys merge whitespace, punctuation and width but preserve distinct emoji', () => {
  const pool = createWishPool(seeded());
  pool.set(['Ａ 好！', 'a好', 'A好。', '🐑', '🐏', '我 的！', '我的'], ['我的']);
  assert.deepEqual(new Set(take(pool, 3)), new Set(['Ａ 好！', '🐑', '🐏']));
  assert.equal(pool.next(false, ['A好', '🐑️', '🐏']), '');
  assert.equal(pool.next(false, ['Ａ 好', '🐑']), '🐏');
});

test('unchanged keys keep rotation, change spelling and drop removed wishes', () => {
  const pool = createWishPool(() => 0.999);
  pool.set(['春', '夏', '秋', '冬']);
  assert.equal(pool.next(), '春');
  pool.set(['秋！', '冬', '春']);
  assert.deepEqual(take(pool, 2), ['秋！', '冬']);
});

test('empty, invalid, singleton, and fully visible pools are safe', () => {
  const pool = createWishPool(seeded());
  assert.equal(pool.next(), '');
  pool.set([null, undefined, 1, '', '  ', '福']);
  assert.equal(pool.next(), '福');
  assert.equal(pool.next(true, ['福。']), '');
  assert.equal(pool.next(), '福');
  pool.set([]);
  assert.equal(pool.next(), '');
  pool.set(['开心', '吉祥']);
  const first = pool.next(), second = pool.next();
  assert.equal(pool.next(true, [first]), '');
  assert.equal(pool.next(true), first);
  assert.equal(pool.next(true), second);
});

test('a featured wish cannot immediately echo, and taps never replay personal wishes', () => {
  const pool = createWishPool(() => 0);
  pool.set(wishes(8), ['我的']);
  pool.featured('好事0');
  assert.ok(!take(pool, 7).includes('好事0'));
  assert.ok(!take(pool, 50).includes('我的'));
  pool.featured('我的！');
  assert.ok(!take(pool, 8, true).includes('我的'));
  assert.equal(pool.next(true), '我的');
  assert.ok(!take(pool, 8, true).includes('我的'));
  assert.notEqual(pool.next(true, ['我 的']), '我的');
});

test('personal encores are rare, evenly rotated and spaced apart over 50000 draws', () => {
  const pool = createWishPool(seeded());
  const counts = new Map(['个人甲', '个人乙', '个人丙'].map(text => [text, 0]));
  pool.set(wishes(20), [...counts.keys()]);
  let last = -1, total = 0;
  for (let i = 0; i < 50000; i++) {
    const text = pool.next(true);
    if (!counts.has(text)) continue;
    assert.ok(i - last >= 9);
    counts.set(text, counts.get(text) + 1);
    last = i;
    total++;
  }
  assert.ok(total >= 1500 && total <= 2100, 'personal encores: ' + total);
  assert.ok(Math.max(...counts.values()) - Math.min(...counts.values()) <= 1);
});
