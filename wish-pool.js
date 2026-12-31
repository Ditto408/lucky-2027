'use strict';
// Public wishes play once per shuffled round. Personal encores stay local.
globalThis.createWishPool = function createWishPool(random = Math.random) {
  const keyOf = globalThis.blessingPolicy?.wishKey || (text => text.trim());
  let publicWishes = new Map(), personal = new Map();
  let queue = [], encores = [], fresh = new Set();
  let untilFresh = 0, untilEncore = 8;
  const recent = [];
  const roundKey = 'lucky-sheep-2027.public-round.v1';
  const lit = new Set(), flying = new Map();
  let publicMarks = new Map(), restart = false;
  // Store short numeric markers only for public captions that actually lit up.
  // A disabled or full session store must not prevent the in-memory rotation.
  try {
    const saved = JSON.parse(globalThis.sessionStorage.getItem(roundKey));
    if (Array.isArray(saved) && saved.length <= 100 && saved.every(Number.isSafeInteger)) {
      for (const value of saved) lit.add(value);
    }
  } catch {}

  function marker(key) {
    let value = 2166136261;
    for (let i = 0; i < key.length; i++) value = Math.imul(value ^ key.charCodeAt(i), 16777619);
    return key.length * 4294967296 + (value >>> 0);
  }

  function light(text) {
    const key = keyOf(text);
    if (flying.get(key) && untilEncore) untilEncore--;
    if (!flying.delete(key) || !publicMarks.has(key)) return;
    if (restart) { lit.clear(); restart = false; }
    lit.add(publicMarks.get(key));
    if (lit.size > 100) lit.delete(lit.values().next().value);
    try { globalThis.sessionStorage.setItem(roundKey, JSON.stringify([...lit])); } catch {}
  }

  function release(text) {
    const key = keyOf(text);
    if (!flying.delete(key)) return;
    const index = recent.lastIndexOf(key);
    if (index !== -1) recent.splice(index, 1);
    if (publicMarks.has(key) && !queue.includes(key)) queue.unshift(key);
  }

  function shuffle(keys) {
    const list = [...keys];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function newestFirst(keys) {
    return [...shuffle(keys.slice(0, 2)), ...shuffle(keys.slice(2))];
  }

  function unique(list, exclude) {
    const result = new Map();
    for (const value of list) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const key = keyOf(value);
      if (key && !exclude?.has(key) && !result.has(key)) result.set(key, value.trim());
    }
    return result;
  }

  function set(list = [], mine = [], publicCount = list.length) {
    // Everyone gets the same public rotation, including the sender after reload.
    const updated = unique(list);
    personal = unique(mine, updated);
    encores = encores.filter(key => personal.has(key));
    const keys = [...updated.keys()];
    const hadPublic = publicMarks.size > 0;
    publicMarks = new Map();
    for (const key of unique(list.slice(0, publicCount)).keys()) publicMarks.set(key, marker(key));
    queue = queue.filter(key => updated.has(key));
    // A local burst can play before its POST is acknowledged. Count it as
    // already shown this round, even if the old queue just ran out.
    const added = keys.filter(key => !publicWishes.has(key) && !recent.includes(key));
    if (!recent.length || (!hadPublic && publicMarks.size)) {
      // Reconcile against the live list even if a cached list or a few
      // built-in placeholders arrived first. Never restore text from storage.
      const seen = key => lit.has(publicMarks.get(key));
      const unread = keys.filter(key => !seen(key) && !recent.includes(key));
      const count = keys.filter(seen).length;
      restart = !!count && count === publicMarks.size;
      if (restart) {
        queue = shuffle(keys);
        const last = [...lit].pop();
        if (queue.length > 1 && publicMarks.get(queue[0]) === last) queue.push(queue.shift());
        fresh.clear();
      } else if (count) {
        // Pace arrivals even when someone refreshes after each caption.
        const head = keys.slice(0, 2).filter(key => unread.includes(key));
        fresh = new Set(head);
        untilFresh = count === 1 ? 0 : (3 - count % 3) % 3;
        const backlog = unread.filter(key => !fresh.has(key));
        // With constant arrivals, keep one slot for the oldest unread public
        // caption before shuffling the rest, even on very short visits.
        const oldest = head.length && untilFresh && backlog.filter(key => publicMarks.has(key)).pop();
        queue = [...shuffle(head), ...shuffle(backlog)];
        if (oldest) queue.unshift(...queue.splice(queue.indexOf(oldest), 1));
      } else {
        queue = newestFirst(unread);
        fresh = new Set(queue.slice(0, 1));
        untilFresh = 0;
      }
    } else if (added.length) {
      // A refresh exactly between rounds must refill the old rotation too.
      if (!queue.length && !flying.size) {
        restart = true;
        queue = shuffle(keys.filter(key => publicWishes.has(key) || recent.includes(key)));
      }
      // Only the newest batch gets priority. Unplayed older arrivals keep
      // their place even when the feed changes faster than the fireworks.
      fresh = new Set(queue.length ? added : []);
      queue.push(...newestFirst(added));
    }
    publicWishes = updated;
  }

  function remember(key) {
    recent.push(key);
    if (recent.length > 5) recent.shift();
  }

  function take(bag, source, visible) {
    const available = bag.filter(key => !visible.has(key));
    if (!available.length) return '';
    if (visible.size && source.size > 1 && available.length === 1 && available[0] === recent[recent.length - 1]) return '';
    // At a round boundary, avoid recent repeats without making tiny pools
    // cycle in a fixed order. Never duplicate a line still on the screen.
    const avoid = recent.slice(-Math.max(1, Math.floor(source.size / 3)));
    const choices = available.filter(key => !avoid.includes(key));
    const priority = source === publicWishes && choices.find(key => fresh.has(key) === (untilFresh === 0));
    const key = priority || choices[0] || avoid.find(key => available.includes(key));
    bag.splice(bag.indexOf(key), 1);
    remember(key);
    if (source === publicWishes) {
      untilFresh = fresh.delete(key) ? 2 : Math.max(0, untilFresh - 1);
    }
    return source.get(key);
  }

  function next(automatic = false, visible = [], reserve = false) {
    const blocked = new Set(visible.map(keyOf));
    if (automatic && personal.size && !untilEncore && random() < .05) {
      if (!encores.length) encores = shuffle(personal.keys());
      const text = take(encores, personal, blocked);
      if (text) {
        untilEncore = 8;
        return text;
      }
    }
    if (!queue.length) {
      if (flying.size) return '';
      restart = true;
      queue = shuffle(publicWishes.keys());
    }
    const text = take(queue, publicWishes, blocked);
    if (text) {
      const key = keyOf(text);
      if (reserve && publicMarks.has(key)) flying.set(key, automatic);
      else if (automatic && untilEncore) untilEncore--;
    }
    return text;
  }

  function featured(text) {
    const key = keyOf(text);
    remember(key);
    // A new submission can be featured before it reaches either list.
    untilEncore = 8;
    queue = queue.filter(k => k !== key);
    encores = encores.filter(k => k !== key);
    fresh.delete(key);
  }

  return { set, next, featured, light, release };
};
