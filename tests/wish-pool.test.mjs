import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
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

const script = new vm.Script(fs.readFileSync(new URL('../wish-pool.js', import.meta.url), 'utf8'));
function tab() {
  const data = new Map();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
}
function reopen(sessionStorage, random = seeded()) {
  const ctx = { sessionStorage, blessingPolicy: globalThis.blessingPolicy };
  script.runInNewContext(ctx);
  return ctx.createWishPool(random);
}
function light(pool, automatic = true) {
  const text = pool.next(automatic, [], true);
  assert.ok(text);
  pool.light(text);
  return text;
}

test('one actual burst per reload covers the public feed once per round in the same tab', () => {
  const storage = tab(), list = wishes(29);
  const shown = [];
  for (let i = 0; i < 58; i++) {
    const pool = reopen(storage);
    pool.set(list);
    shown.push(light(pool, i % 2 === 0));
  }
  assert.deepEqual(new Set(shown.slice(0, 2)), new Set(list.slice(0, 2)));
  assert.deepEqual(new Set(shown.slice(0, 29)), new Set(list));
  assert.deepEqual(new Set(shown.slice(29)), new Set(list));
  assert.notEqual(shown[28], shown[29]);
  const other = reopen(tab());
  other.set(list);
  assert.deepEqual(new Set([light(other), light(other)]), new Set(list.slice(0, 2)));
});

test('new arrivals cannot starve older wishes even with a reload after every burst', () => {
  for (const random of [() => 0, () => .9999, seeded()]) {
    const storage = tab(), base = wishes(20), list = [...base], shown = [];
    for (let i = 0; i < 32; i++) {
      const pool = reopen(storage, random);
      list.unshift('新祝福' + i);
      pool.set(list);
      shown.push(light(pool));
      if (i % 3 === 0) assert.ok(list.slice(0, 2).includes(shown[i]));
    }
    assert.equal(new Set(shown).size, shown.length);
    assert.ok(base.every(text => shown.includes(text)));
  }
});

test('only public lights persist, not flights, defaults, featured messages or personal encores', () => {
  const storage = tab(), pool = reopen(storage, () => 0), list = wishes(24);
  pool.set(['默认文案'], [], 0);
  light(pool);
  pool.set(list, ['个人旧祝福']);
  pool.featured('个人临时祝福');
  pool.light('个人临时祝福');
  const flight = pool.next(true, [], true);
  pool.release(flight);
  assert.equal(storage.data.size, 0);
  assert.equal(light(pool), flight);
  for (let i = 0; i < 7; i++) light(pool);
  const saved = [...storage.data.values()];
  assert.equal(saved.length, 1);
  const marks = JSON.parse(saved[0]);
  assert.equal(marks.length, 8);
  assert.ok(marks.every(Number.isSafeInteger));
  assert.equal(light(pool), '个人旧祝福');
  assert.deepEqual([...storage.data.values()], saved);
});

test('closing during a launch leaves it eligible and an interrupted visit can return it', () => {
  const storage = tab(), list = wishes(12);
  const before = reopen(storage);
  before.set(list);
  const first = light(before);
  const pending = before.next(true, [first], true);
  const after = reopen(storage);
  after.set(list);
  assert.equal(light(after), pending);
  before.release(pending);
  assert.equal(light(before), pending);
  before.release(first);
  assert.equal(new Set([first, pending, ...take(before, 10)]).size, 12);
});

test('an acknowledged public submission remains eligible after reload, including with a cached feed', () => {
  const storage = tab(), base = wishes(20), text = '刚刚送出的新祝福';
  const before = reopen(storage);
  before.set(base);
  const seen = [light(before), light(before)];
  before.featured(text);
  before.set([text, ...base], [text]);
  const after = reopen(storage);
  after.set(base);
  after.set([text, ...base], [text]);
  const rest = Array.from({length:19}, () => light(after));
  assert.ok(rest.slice(0, 3).includes(text));
  assert.deepEqual(new Set([...seen, ...rest]), new Set([text, ...base]));
});

test('corrupt or unavailable session storage never blocks public playback', () => {
  const blocked = () => { throw Error('disabled'); };
  for (const store of [{getItem: blocked, setItem: blocked}, {getItem: () => '{', setItem: blocked}]) {
    const pool = reopen(store), list = wishes(8);
    pool.set(list);
    assert.deepEqual(new Set(list.map(() => light(pool))), new Set(list));
  }
});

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

test('a first visit shows the latest two public wishes early without repeating them', () => {
  for (const random of [() => 0, () => .9999, seeded()]) {
    const list = wishes(29);
    for (const cached of [[], list.slice(2), list.slice(1)]) {
      const pool = createWishPool(random);
      pool.set(cached);
      pool.set(list);
      const drawn = take(pool, list.length, true);
      assert.deepEqual(new Set(drawn.slice(0, 2)), new Set(list.slice(0, 2)));
      assert.deepEqual(new Set(drawn), new Set(list));
    }
  }
});

test('a real feed replacing visible placeholders starts with the latest two', () => {
  const pool = createWishPool(() => 0), list = wishes(29);
  pool.set(['旧占位甲', '旧占位乙']);
  pool.next();
  pool.set(list);
  assert.deepEqual(new Set(take(pool, 2)), new Set(list.slice(0, 2)));
});

test('a new batch gets an early slot without starving older wishes', () => {
  const pool = createWishPool(seeded()), base = wishes(24);
  pool.set(base);
  const shown = take(pool, 4);
  const fresh = ['新一', '新二', '新三', '新四'];
  pool.set([...fresh, ...base]);
  const next = take(pool, 10);
  assert.deepEqual(next.map(s => fresh.includes(s)), [true,false,false,true,false,false,true,false,false,true]);
  assert.deepEqual(new Set([next[0], next[3]]), new Set(fresh.slice(0, 2)));
  assert.deepEqual(new Set([...shown, ...next, ...take(pool, 14)]), new Set([...base, ...fresh]));
});

for (const start of ['cold', 'cached', 'between rounds']) test('continuous arrivals leave slots for every original: ' + start, () => {
  for (const random of [() => 0, () => .9999, seeded()]) {
    const pool = createWishPool(random), base = wishes(20), list = [...base];
    if (start !== 'cold') pool.set(list);
    const prior = start === 'between rounds' ? take(pool, base.length) : [];
    const shown = [];
    for (let i = 0; i < 30; i++) {
      list.unshift('新祝福' + i);
      pool.set(list);
      shown.push(pool.next(true));
    }
    if (prior.length) assert.notEqual(shown[0], prior.at(-1));
    assert.equal(new Set(shown).size, 30);
    assert.equal(shown.filter(text => !base.includes(text)).length, 10);
    assert.ok(base.every(text => shown.includes(text)));
  }
});

test('canonical keys prefer the public text over local variants and preserve distinct emoji', () => {
  const pool = createWishPool(seeded());
  pool.set(['Ａ 好！', 'a好', 'A好。', '🐑', '🐏', '我 的！', '我的'], ['我的']);
  assert.deepEqual(new Set(take(pool, 4)), new Set(['Ａ 好！', '🐑', '🐏', '我 的！']));
  assert.equal(pool.next(false, ['A好', '🐑️', '🐏', '我的']), '');
  assert.equal(pool.next(false, ['Ａ 好', '🐑', '我的']), '🐏');
});

test('a post acknowledged just after its own fireworks cannot echo at the end of a round', () => {
  const pool = createWishPool(() => 0), others = wishes(12);
  pool.set(others);
  take(pool, others.length);
  pool.featured('一路生花');
  pool.set(['一路生花', ...others], ['一路生花']);
  const round = take(pool, others.length + 1, true);
  assert.notEqual(round[0], '一路生花');
  assert.deepEqual(new Set(round), new Set([...others, '一路生花']));
});

test('a delayed public copy cannot cause an immediate personal encore', () => {
  const pool = createWishPool(() => 0), base = wishes(24);
  pool.set(base);
  take(pool, 8, true);
  pool.featured('我的祝福');
  pool.set(base, ['我的祝福']);
  assert.ok(!take(pool, 8, true).includes('我的祝福'));
  assert.equal(pool.next(true), '我的祝福');
});

test('only older wishes outside the public feed are eligible for personal encores', () => {
  const pool = createWishPool(() => 0), list = wishes(12);
  pool.set(list, ['本机旧祝福', '好事1']);
  const round = take(pool, 13, true);
  assert.equal(round[8], '本机旧祝福');
  assert.deepEqual(new Set(round), new Set([...list, '本机旧祝福']));
  pool.set(['本机旧祝福', ...list], ['本机旧祝福', '好事1']);
  assert.deepEqual(new Set(take(pool, 13)), new Set([...list, '本机旧祝福']));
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
