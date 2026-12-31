// Runs the real capsules.js sceneClock and toyEngine against a virtual
// requestAnimationFrame/performance.now clock. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../capsules.js', import.meta.url), 'utf8');

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeContext(canvas) {
  const c = { canvas, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1 };
  for (const name of ['save', 'restore', 'setTransform', 'translate', 'rotate', 'scale',
    'clearRect', 'fillRect', 'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo',
    'bezierCurveTo', 'quadraticCurveTo', 'arc', 'ellipse', 'clip', 'fill', 'stroke',
    'drawImage', 'rect', 'fillText', 'strokeText']) {
    c[name] = () => {};
  }
  const gradient = () => ({ addColorStop() {} });
  c.createLinearGradient = gradient;
  c.createRadialGradient = gradient;
  return c;
}

function makeCanvas(width = 360, height = 360) {
  const cv = { width: 0, height: 0, clientWidth: width, clientHeight: height, style: {} };
  let ctx;
  cv.getContext = () => ctx || (ctx = makeContext(cv));
  return cv;
}

function makeStyle() {
  const props = {};
  return {
    get transform() { return props.transform || ''; },
    set transform(value) { props.transform = String(value); },
    removeProperty(name) { delete props[name]; },
  };
}

function makeClassList() {
  const names = new Set();
  return {
    add(...list) { list.forEach(name => names.add(name)); },
    remove(...list) { list.forEach(name => names.delete(name)); },
    contains(name) { return names.has(name); },
  };
}

function makeVirtualTime() {
  let now = 0;
  let nextId = 1;
  const frames = new Map();
  const timers = new Map();
  function pick(target) {
    let best = null;
    for (const [id, event] of frames) {
      if (event.at <= target && (!best || event.at < best.at)) {
        best = { id, at: event.at, cb: event.cb, kind: 'frame' };
      }
    }
    for (const [id, event] of timers) {
      if (event.at <= target && (!best || event.at < best.at)) {
        best = { id, at: event.at, cb: event.cb, args: event.args, kind: 'timer' };
      }
    }
    return best;
  }
  const api = {
    now: () => now,
    requestAnimationFrame(cb) {
      const id = nextId++;
      frames.set(id, { at: now + 16, cb });
      return id;
    },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(cb, delay = 0, ...args) {
      const id = nextId++;
      timers.set(id, { at: now + Math.max(0, Number(delay) || 0), cb, args });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      const target = now + ms;
      for (;;) {
        const event = pick(target);
        if (!event) break;
        if (event.kind === 'frame') frames.delete(event.id);
        else timers.delete(event.id);
        now = event.at;
        if (event.kind === 'frame') event.cb(now);
        else event.cb(...event.args);
      }
      if (now < target) now = target;
    },
    pending() { return frames.size + timers.size; },
  };
  return api;
}

function setup(seed = 202706) {
  const virtual = makeVirtualTime();
  const math = Object.create(Math);
  math.random = seeded(seed);
  const document = {
    hidden: false,
    createElement(tag) {
      assert.equal(tag, 'canvas');
      return makeCanvas(144, 144);
    },
  };
  const context = {
    console, Math: math, Date,
    performance: { now: virtual.now },
    document,
    devicePixelRatio: 2,
    setTimeout: virtual.setTimeout,
    clearTimeout: virtual.clearTimeout,
    requestAnimationFrame: virtual.requestAnimationFrame,
    cancelAnimationFrame: virtual.cancelAnimationFrame,
  };
  vm.createContext(context);
  context.window = context;
  context.globalThis = context;
  context.window.addEventListener = () => {};
  vm.runInContext(source + '\nthis.__capsules={sceneClock,toyEngine};', context);
  const crank = { style: makeStyle() };
  const machine = {
    style: makeStyle(),
    classList: makeClassList(),
    parentElement: { getBoundingClientRect: () => ({ left: 12, top: 34, width: 320, height: 460 }) },
    querySelector(selector) { return selector === '.crank' ? crank : null; },
  };
  const tank = makeCanvas(300, 190);
  const canvas = makeCanvas(360, 360);
  const engine = context.__capsules.toyEngine(machine, tank, canvas);
  const env = { engine, machine, crank, tank, canvas, virtual, clears: [] };
  const fx = canvas.getContext('2d');
  const clear = fx.clearRect;
  fx.clearRect = (...args) => {
    env.clears.push(virtual.now());
    return clear(...args);
  };
  return env;
}

function startSpin(env, index = 0) {
  const state = { events: [], drops: 0, dones: 0, start: env.virtual.now() };
  env.engine.spin(index, () => {
    state.drops++;
    state.events.push({ type: 'drop', at: env.virtual.now() });
  }, () => {
    state.dones++;
    state.events.push({ type: 'done', at: env.virtual.now() });
  });
  return state;
}

function advanceUntilDone(env, state, maxFrames = 300) {
  for (let i = 0; i < maxFrames && !state.dones; i++) env.virtual.advance(16);
}

test('without hurrySpin a full spin keeps the 1680ms timeline and callbacks', () => {
  const env = setup();
  const state = startSpin(env, 2);
  assert.ok(env.machine.classList.contains('spinning'));
  env.virtual.advance(1039);
  assert.equal(state.drops, 0, 'the capsule cannot drop before 1040ms');
  assert.equal(state.dones, 0);
  env.virtual.advance(1);
  assert.equal(state.drops, 1, 'egg-out fires at 1040ms');
  assert.equal(state.events[0].at, 1040);
  assert.equal(state.dones, 0);
  env.virtual.advance(639);
  assert.equal(state.dones, 0, 'spin still running before 1680ms');
  env.virtual.advance(1);
  assert.equal(state.dones, 1, 'spin completes at 1680ms');
  assert.equal(state.events[1].at, 1680);
  assert.deepEqual(state.events.map(event => event.type), ['drop', 'done']);
  assert.equal(env.machine.classList.contains('spinning'), false);
  assert.equal(env.machine.style.transform, '');
  assert.equal(env.crank.style.transform, '');
  assert.equal(env.virtual.pending(), 0);
  assert.equal(env.engine.hurrySpin(), false, 'hurry after completion is rejected');
});

test('hurrySpin smoothly accelerates through drop and shell opening', () => {
  const env = setup(7);
  const state = startSpin(env, 1);
  env.virtual.advance(400);
  assert.equal(state.drops, 0);
  const hurryAt = env.virtual.now();
  assert.equal(env.engine.hurrySpin(), true);
  env.virtual.advance(96);
  assert.equal(state.dones, 0, 'hurry must not jump straight to the final frame');
  advanceUntilDone(env, state);
  const [drop, done] = state.events;
  assert.equal(state.drops, 1);
  assert.equal(state.dones, 1);
  assert.equal(state.events.length, 2);
  assert.equal(drop.type, 'drop');
  assert.equal(done.type, 'done');
  assert.ok(drop.at > hurryAt, 'egg-out is still reached after hurrying early');
  assert.ok(done.at > drop.at, 'shell opening follows the drop');
  assert.ok(done.at < 1680, 'hurried spin finishes faster than the full spin');
  assert.ok(done.at - hurryAt >= 160, 'speed ramps smoothly rather than finishing instantly');
  assert.ok(done.at - hurryAt <= 500, 'hurry finishes quickly after the second tap');
  assert.ok(done.at - drop.at >= 48, 'shell opening keeps several rendered frames');
  const framesAfterHurry = new Set(env.clears.filter(at => at > hurryAt && at < drop.at)).size;
  const framesOpening = new Set(env.clears.filter(at => at >= drop.at && at <= done.at)).size;
  assert.ok(framesAfterHurry >= 2, 'egg-out is animated after hurrySpin');
  assert.ok(framesOpening >= 4, 'shell opening is animated after hurrySpin');
  assert.equal(env.machine.classList.contains('spinning'), false);
  assert.equal(env.virtual.pending(), 0);
  assert.equal(env.engine.hurrySpin(), false);
});

test('repeated hurrySpin calls return false and never stack or duplicate callbacks', () => {
  function run(extraCalls) {
    const env = setup(99);
    const state = startSpin(env, 2);
    env.virtual.advance(480);
    assert.equal(env.engine.hurrySpin(), true);
    if (extraCalls) {
      assert.equal(env.engine.hurrySpin(), false);
      env.virtual.advance(32);
      assert.equal(env.engine.hurrySpin(), false);
    }
    for (let i = 0; i < 300 && !state.dones; i++) {
      if (extraCalls && i % 2 === 0) assert.equal(env.engine.hurrySpin(), false);
      env.virtual.advance(16);
    }
    assert.equal(state.drops, 1);
    assert.equal(state.dones, 1);
    assert.equal(env.virtual.pending(), 0);
    return state.events;
  }
  const single = run(false);
  const repeated = run(true);
  assert.deepEqual(repeated, single, 'extra taps cannot change the hurried timeline');
  assert.deepEqual(repeated.map(event => event.type), ['drop', 'done']);
});

test('hurrySpin after the drop accelerates only opening without another drop', () => {
  const env = setup(3);
  const state = startSpin(env, 5);
  env.virtual.advance(1100);
  assert.equal(state.drops, 1);
  assert.equal(state.dones, 0);
  const dropAt = state.events[0].at;
  const hurryAt = env.virtual.now();
  assert.equal(env.engine.hurrySpin(), true);
  assert.equal(env.engine.hurrySpin(), false);
  advanceUntilDone(env, state);
  assert.equal(state.drops, 1, 'hurry after drop must not fire onDrop again');
  assert.equal(state.dones, 1);
  assert.equal(state.events.length, 2);
  assert.equal(state.events[0].at, dropAt);
  const doneAt = state.events[1].at;
  assert.ok(doneAt > hurryAt, 'closing frames still run after late hurry');
  assert.ok(doneAt - hurryAt >= 48, 'late hurry does not snap to done in one frame');
  assert.ok(doneAt < 1680, 'late hurry still finishes before the full timeline');
  const openingFrames = new Set(env.clears.filter(at => at >= dropAt && at <= doneAt)).size;
  assert.ok(openingFrames >= 5, 'opening keyframe is still painted after a late hurry');
});

test('hurrySpin is rejected when idle, celebrating, or stopped', () => {
  const env = setup(11);
  assert.equal(env.engine.hurrySpin(), false, 'idle engine rejects hurry');
  env.engine.celebrate(false);
  env.virtual.advance(200);
  assert.equal(env.engine.hurrySpin(), false, 'celebration rejects hurry');
  env.virtual.advance(1840);
  assert.ok(env.virtual.pending() > 0, 'celebration keeps its normal duration');
  assert.equal(env.engine.hurrySpin(), false);
  env.virtual.advance(16);
  assert.ok(env.virtual.pending() > 0, 'celebration is not finished early by hurry attempts');
  env.virtual.advance(16);
  assert.equal(env.virtual.pending(), 0, 'celebration ends on its own schedule');
  assert.equal(env.engine.hurrySpin(), false, 'idle after celebration rejects hurry');
});

test('stop clears hurried or celebrating work and a new spin can hurry again', () => {
  const env = setup(21);
  const first = startSpin(env, 3);
  env.virtual.advance(320);
  assert.equal(env.engine.hurrySpin(), true);
  assert.equal(env.engine.hurrySpin(), false);
  env.virtual.advance(32);
  env.engine.stop();
  assert.equal(env.machine.classList.contains('spinning'), false);
  assert.equal(env.machine.style.transform, '');
  assert.equal(env.crank.style.transform, '');
  assert.equal(env.virtual.pending(), 0, 'stop cancels the sceneClock frame and timer');
  assert.equal(env.engine.hurrySpin(), false, 'stopped spin rejects hurry');
  env.virtual.advance(2500);
  assert.equal(first.drops, 0);
  assert.equal(first.dones, 0);

  const second = startSpin(env, 0);
  env.virtual.advance(400);
  assert.equal(env.engine.hurrySpin(), true, 'a fresh spin gets one new hurry');
  assert.equal(env.engine.hurrySpin(), false);
  advanceUntilDone(env, second);
  assert.equal(second.drops, 1);
  assert.equal(second.dones, 1);

  env.engine.celebrate(true);
  env.virtual.advance(150);
  assert.equal(env.engine.hurrySpin(), false, 'celebrating rejects hurry');
  env.engine.stop();
  assert.equal(env.virtual.pending(), 0, 'stop also clears celebration work');
  assert.equal(env.engine.hurrySpin(), false);
  env.virtual.advance(4200);
  assert.equal(second.drops, 1);
  assert.equal(second.dones, 1);
});

test('the first collection can only hurry draws two through five and always opens six separate cards', () => {
  const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const env = setup(), cards = [], cta = {}, label = '扭蛋机';
  const control = () => ({
    setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; },
    getAttribute(k) { return this[k]; }, 'aria-label': label
  });
  let drawn = 0;
  const game = {
    machine: Object.assign(env.machine, control()), button: control(), engine: env.engine,
    stage: { classList: makeClassList() }, party: { hidden: true }, sheet: { hidden: true },
    rolling: false, sound: null, found: new Set(), collection: {}, lineup: {}, skyLink: {},
    $: () => cta, draw: () => drawn++, restoreCollection() {}, update() {}, getNight: async () => {}, haptic() {},
    prize(id, fresh, complete) { cards.push({ id, fresh, complete }); game.sheet.hidden = false; }
  };
  vm.runInNewContext(app.slice(app.indexOf('  function finishSpin()'), app.indexOf('  collection.onclick=')), game);
  for (let n = 1; n <= 6; n++) {
    game.sheet.hidden = true;
    const start = env.virtual.now(), middle = n > 1 && n < 6;
    game.button.onclick();
    assert.equal(game.button.disabled, !middle);
    assert.equal(game.machine.disabled, !middle);
    if (middle) assert.equal(cta.textContent, '再点开蛋');
    env.virtual.advance(240);
    game.machine.onclick(); game.button.onclick();
    for (let i = 0; i < 130 && game.rolling; i++) env.virtual.advance(16);
    const elapsed = env.virtual.now() - start;
    assert.ok(middle ? elapsed < 850 : elapsed >= 1680);
    assert.equal(game.rolling, false);
    assert.equal(game.machine['aria-label'], label);
    game.button.onclick(); // Card still open.
    assert.equal(drawn, n);
    assert.equal(cards.length, n);
    assert.deepEqual(cards.at(-1), { id: n - 1, fresh: true, complete: n === 6 });
  }
  assert.equal(game.unlockedParty, true);
  assert.equal(game.premierePending, true);
});

function reopen(storage) {
  const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const game = {
    localStorage: storage, storageIssue: false, cards: Array(6), found: new Set(), bag: [],
    unlockedParty: false, premierePending: false, last: undefined
  };
  const section = (start, end) => app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));
  vm.runInNewContext([
    section('  const collectionKey=', '  const found='),
    section('  function stored(', '  function readList('),
    section('  function restoreCollection()', '  // Source squares'),
    'restoreCollection();'
  ].join('\n'), game);
  return game;
}

test('reload continues a partial album without repeats and keeps the unlock across new rounds', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const olderTab = reopen(storage);
  for (let n = 0; n < 6; n++) {
    const page = reopen(storage);
    assert.equal(page.found.size, n);
    assert.equal(page.unlockedParty, false);
    const id = page.draw();
    assert.ok(!page.found.has(id));
    page.found.add(id);
    page.last = id;
    page.premierePending = page.unlockedParty = n === 5;
    page.saveCollection();
  }
  const complete = reopen(storage);
  assert.equal(complete.found.size, 6);
  assert.ok(complete.unlockedParty && complete.premierePending);
  olderTab.draw();
  assert.equal(olderTab.found.size, 6);
  assert.equal(olderTab.unlockedParty, true);
  complete.premierePending = false;
  complete.saveCollection();
  assert.equal(reopen(storage).premierePending, false);
  complete.found.clear();
  complete.saveCollection();
  const next = reopen(storage);
  assert.equal(next.found.size, 0);
  assert.equal(next.unlockedParty, true);
  assert.equal(next.premierePending, false);
  olderTab.draw();
  assert.equal(olderTab.found.size, 0);
  assert.equal(olderTab.unlockedParty, true);
});

test('unavailable storage and malformed albums do not break draws or unlock fireworks', () => {
  for (const saved of ['{', 'null', '{"ids":[1,1]}', '{"ids":[0,1,2,3,4,6]}', '{"ids":[false]}']) {
    const page = reopen({ getItem: () => saved });
    assert.equal(page.found.size, 0);
    assert.equal(page.unlockedParty, false);
  }
  const blocked = () => { throw Error('storage blocked'); };
  const page = reopen({ getItem: blocked, setItem: blocked });
  page.found.add(page.draw());
  page.saveCollection();
  assert.equal(page.found.size, 1);
});
