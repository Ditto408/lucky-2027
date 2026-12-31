'use strict';
// Public wishes play once per shuffled round. Personal encores stay local.
globalThis.createWishPool = function createWishPool(random = Math.random) {
  const keyOf = globalThis.blessingPolicy?.wishKey || (text => text.trim());
  let publicWishes = new Map(), personal = new Map();
  let queue = [], encores = [], fresh = new Set();
  let untilFresh = 0, untilEncore = 8;
  const recent = [];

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

  function set(list = [], mine = []) {
    // Everyone gets the same public rotation, including the sender after reload.
    const updated = unique(list);
    personal = unique(mine, updated);
    encores = encores.filter(key => personal.has(key));
    const keys = [...updated.keys()];
    queue = queue.filter(key => updated.has(key));
    // A local burst can play before its POST is acknowledged. Count it as
    // already shown this round, even if the old queue just ran out.
    const added = keys.filter(key => !publicWishes.has(key) && !recent.includes(key));
    if (!recent.length) {
      // A cached list may have arrived before the first live response.
      queue = newestFirst(keys);
      // The opening pair has priority already. Pace later batches from
      // the first draw, even when a new batch comes before every draw.
      fresh = new Set(queue.slice(0, 1));
    } else if (added.length) {
      // A refresh exactly between rounds must refill the old rotation too.
      if (!queue.length) queue = shuffle(keys.filter(key => publicWishes.has(key) || recent.includes(key)));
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

  function next(automatic = false, visible = []) {
    const blocked = new Set(visible.map(keyOf));
    if (automatic && personal.size && !untilEncore && random() < .05) {
      if (!encores.length) encores = shuffle(personal.keys());
      const text = take(encores, personal, blocked);
      if (text) {
        untilEncore = 8;
        return text;
      }
    }
    if (!queue.length) queue = shuffle(publicWishes.keys());
    const text = take(queue, publicWishes, blocked);
    if (text && automatic && untilEncore) untilEncore--;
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

  return { set, next, featured };
};
