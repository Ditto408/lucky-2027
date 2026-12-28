// Runs the real sky/festival modules in a tiny DOM stub and steps the shared
// clock through the new free-play, personal-blessing and encore flows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');

function makeStyle() {
  const data = {};
  return new Proxy(data, {
    get(t, p) {
      if (p === 'setProperty') return (k, v) => { t[k] = String(v); };
      if (p === 'removeProperty') return k => { delete t[k]; };
      if (p === 'getPropertyValue') return k => t[k] || '';
      return t[p] ?? '';
    },
    set(t, p, v) { t[p] = v; return true; },
  });
}

function makeClassList(set) {
  return {
    add(...names) { names.forEach(n => n && set.add(n)); },
    remove(...names) { names.forEach(n => set.delete(n)); },
    contains(name) { return set.has(name); },
    toggle(name, force) {
      const on = force === undefined ? !set.has(name) : !!force;
      if (on) set.add(name); else set.delete(name);
      return on;
    },
  };
}

const ctxMethods = ['save', 'restore', 'clearRect', 'fillRect', 'strokeRect', 'beginPath',
  'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse',
  'rect', 'fill', 'stroke', 'clip', 'translate', 'rotate', 'scale', 'setTransform',
  'drawImage', 'fillText', 'strokeText'];

function makeContext(canvas) {
  const gradient = { addColorStop() {} };
  const c = {
    canvas, globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '',
    strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', font: '',
    textAlign: 'left', textBaseline: 'alphabetic',
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    measureText: () => ({ width: 10 }),
  };
  for (const name of ctxMethods) c[name] = () => {};
  return c;
}

function makeCanvas() {
  const cv = { width: 0, height: 0, style: makeStyle(), addEventListener() {} };
  let ctx;
  cv.getContext = () => ctx || (ctx = makeContext(cv));
  return cv;
}

function makeElement(tag = 'div', opts = {}) {
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(), style: makeStyle(), children: [], hidden: false,
    textContent: '', isConnected: true, offsetWidth: 44, offsetHeight: 44,
    offsetLeft: 0, offsetTop: 0, offsetParent: null, parentElement: null,
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    setAttribute(k, v) { this[k] = v; },
    removeAttribute(k) { delete this[k]; },
    addEventListener() {},
    append(...nodes) {
      for (const n of nodes) { n.parentElement = this; this.children.push(n); }
    },
    remove() {
      this.isConnected = false;
      if (this.parentElement) {
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
      }
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: this.offsetWidth, height: this.offsetHeight,
        right: this.offsetWidth, bottom: this.offsetHeight };
    },
    get childElementCount() { return this.children.length; },
    get firstChild() { return this.children[0]; },
    get lastChild() { return this.children[this.children.length - 1]; },
  };
  el.classList = makeClassList(classes);
  Object.assign(el, opts);
  return el;
}

function setup(seed = 202706) {
  let now = 1000;
  const clocks = [];
  const document = {
    hidden: false, addEventListener() {},
    createElement(tag) {
      if (tag === 'canvas') return makeCanvas();
      return makeElement(tag);
    },
  };
  const ctx = {
    console, Math: Object.create(Math), Date, performance: { now: () => now },
    document, devicePixelRatio: 2,
    addEventListener() {}, removeEventListener() {},
    setTimeout, clearTimeout,
    blessingPolicy: { splitGraphemes: t => Array.from(t), fits: () => true },
    sceneClock() {
      let fn = null;
      const clk = { stop() { fn = null; }, start(f) { fn = f; }, step(n) { fn?.(n, n); } };
      clocks.push(clk); return clk;
    },
  };
  vm.createContext(ctx);
  ctx.window = ctx;
  ctx.globalThis = ctx;
  let s = seed;
  ctx.__rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const run = code => vm.runInContext(code, ctx);
  run('Math.random = __rand;');
  run(read('wish-pool.js'));
  run(read('festival.js'));
  // Probe closure state only in the test VM. No production query flags or extra controls.
  run(read('sky.js').replace('function showBeat(){',`
    globalThis.inspectNight=()=>({play,encounters,chapter,freePlan,companion,
      personal,reply,buildFreeCycle,origins,queueStory,beginInvitation,blooms,rockets,
      relay,wishes,wake,time,lightLoad,drawWake,resize,wishPool,
      flight:typeof flight==='undefined'?null:flight,curtain});
    function showBeat(){`));
  const canvas = makeCanvas();
  canvas.clientWidth = 390; canvas.clientHeight = 844;
  canvas.width = 390; canvas.height = 844;
  const field = makeElement('button', { offsetWidth: 362, offsetHeight: 570 });
  const listeners = new Map();
  field.addEventListener = (name, fn) => listeners.set(name,fn);
  field.fire = (name, x=0, y=0, detail=1, options={}) => {
    let stopped=false;
    listeners.get(name)?.({type:name,pointerId:1,button:0,isPrimary:true,clientX:x,clientY:y,detail,
      timeStamp:now,...options,stopImmediatePropagation(){stopped=true;},preventDefault(){}});
    return stopped;
  };
  field.getBoundingClientRect = () => ({ left: 14, top: 61, width: 362, height: 570, right: 376, bottom: 631 });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844 });
  const party = makeElement('div');
  const prompt={nodeType:3,nodeValue:'点夜空放烟花'};
  party.prompt=prompt;
  const hint = makeElement('span'); hint.textContent = ' · 点小羊接祝福';
  const bank = makeElement('div');
  const progress = makeElement('circle');
  const kitten = makeElement('canvas');
  kitten.cloneNode = () => makeElement('canvas');
  const sheep = Array.from({ length: 6 }, (_, i) => makeElement('button', {
    offsetWidth: 58, offsetHeight: 58, offsetLeft: 22 + i * 58, offsetTop: 420, offsetParent: party,
  }));
  sheep.forEach(el => { el.querySelector = sel => sel === '.kitten' ? kitten : null; });
  party.querySelector = sel => {
    if (sel === '.party-sub p') return {firstChild:prompt};
    if (sel === '.bank') return bank;
    if (sel === '.party-sub span') return hint;
    if (sel === '#show-progress') return progress;
    return null;
  };
  party.querySelectorAll = sel => sel === '.mascot' ? sheep : [];
  field.parentElement = party;
  ctx.__dom = { canvas, field, party, sheep, hint, bank, progress };
  ctx.taps=[];
  ctx.__sky = ctx.fireworkSky(canvas, field, { nightBeat: () => null, bloom() {} },
    e=>ctx.taps.push([e.clientX,e.clientY]));
  ctx.__sky.setBlessings(['愿你有钱、有闲、有人惦记', '盼小城无恙，等烟火寻常', '2026 已过，2027 继续热爱'], []);
  const advance = n => { for (let i = 0; i < n; i++) { now += 1000 / 60; for (const c of clocks) c.step(now); } };
  const resetClock = () => { now = performanceNow(ctx); };
  return { ctx, clock: { advance, resetClock, get now() { return now; }, set now(v) { now = v; } } };
}

// The stub's performance.now is our single virtual clock; resume() reads it.
function performanceNow(ctx) { return ctx.performance.now(); }

test('writing freezes the show; cancel, personal interlude and a trip to the machine preserve the exact beat',()=>{
  for(const [frames,classic] of [[316,true],[674,false],[1921,false],[2160,false]]){
    const {ctx,clock}=setup(345),sky=ctx.__sky,{party}=ctx.__dom;
    sky.startSky(true,classic);clock.advance(frames);
    const beat=sky.showBeat(),curtain=party.classList.contains('curtain');
    const shells=ctx.inspectNight().blooms.map(b=>b.type);
    sky.setWriting(true);clock.advance(240);assert.equal(sky.showBeat(),beat);
    sky.setWriting(false);clock.advance(1);assert.ok(Math.abs(sky.showBeat()-beat-.03)<.0001);
    const saved=sky.showBeat();
    sky.setWriting(true);sky.setWriting(false,true);sky.burstBlessing('平安喜乐');
    assert.ok(sky.hasBookmark());assert.equal(sky.showBeat(),null);
    clock.advance(440);assert.equal(ctx.inspectNight().personal,null);
    sky.burstBlessing('第二次');clock.advance(20);
    sky.stopSky(true);sky.startSky(false);assert.ok(sky.hasBookmark());
    sky.startSky(true,classic);
    assert.equal(sky.showBeat(),saved);assert.equal(sky.hasBookmark(),false);
    assert.equal(party.classList.contains('curtain'),curtain);
    if(shells.length>1)assert.ok(ctx.inspectNight().blooms.length);
    clock.advance(2);assert.ok(Math.abs(sky.showBeat()-saved)<.07);
    const leave=sky.showBeat();sky.stopSky(true);sky.startSky(true,classic);
    assert.equal(sky.showBeat(),leave);
    sky.skipShow();assert.equal(sky.hasBookmark(),false);
  }
});
test('a show pick hands the star to the matching sheep before a queued swipe directs the other four',()=>{
  const {ctx,clock}=setup(4),sky=ctx.__sky,{field,sheep,party}=ctx.__dom;
  sky.startSky(true);clock.advance(55);
  for(const id of [0,1])sky.cheer(id,'小羊','好运',sheep[id]);
  assert.ok(party.classList.contains('extended'));
  sky.setWriting(true);sky.setWriting(false,true);sky.burstBlessing('希望每天准时下班');
  const p=ctx.inspectNight().personal;
  assert.equal(p.receiver,1);assert.equal(p.lead,3);assert.match(party.prompt.nodeValue,/好眠/);
  clock.advance(36);field.fire('pointerdown',350,190);field.fire('pointermove',218,175);
  assert.ok(ctx.inspectNight().wake.length>=2);
  field.fire('pointerup',82,173);
  assert.equal(ctx.inspectNight().relay,null);assert.equal(p.rested,false);
  assert.deepEqual([...p.order],[3,5,4,2,0]);
  clock.advance(50);assert.match(party.prompt.nodeValue,/下班/);
  const high=new Set();
  for(let frame=0;frame<124;frame++){
    clock.advance(1);
    sheep.forEach((el,i)=>{if(Number(el.style.transform.match(/,(-?[\d.]+)px\)/)?.[1])<-16)high.add(i)});
  }
  assert.deepEqual([...high],[3,5,4,2,0]);
  assert.ok(sheep.every(el=>!el.style.transform));
  sky.burstBlessing('身体健康');assert.equal(ctx.inspectNight().personal.receiver,5);
});
test('calm tracking and a flick with a reversed final segment have distinct motion and cleanup',()=>{
  const {ctx,clock}=setup(31),sky=ctx.__sky,{field,sheep}=ctx.__dom;
  sky.startSky();clock.advance(10);
  field.fire('pointerdown',45,331);
  for(let i=1;i<=12;i++){clock.advance(5);field.fire('pointermove',45+i*12,331)}
  clock.advance(3);assert.ok(sheep.some(el=>el.style.transform));
  field.fire('pointerup',193,331);
  const slow=ctx.inspectNight().relay;
  assert.ok(slow.pace<.3);assert.equal(ctx.inspectNight().flight,null);
  clock.advance(135);
  field.fire('pointerdown',35,375);field.fire('pointermove',300,360);
  clock.advance(10);field.fire('pointermove',290,360);clock.advance(2);
  field.fire('pointerup',213,374);
  const {relay,flight}=ctx.inspectNight();
  assert.ok(relay.pace>.8);assert.equal(relay.lead,5);assert.ok(flight.tx<213);
  clock.advance(95);assert.equal(ctx.inspectNight().flight,null);
  assert.ok(sheep.every(el=>!el.style.transform));
});
test('only the first idle free sky demonstrates a sweep and the first touch dismisses it',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{field,party}=ctx.__dom;
  sky.startSky();clock.advance(186);
  assert.equal(ctx.inspectNight().play.active?.def.kind,'guide');
  assert.match(party.prompt.nodeValue,/划/);
  field.fire('pointerdown',38,321);
  assert.equal(ctx.inspectNight().play.active,null);
  assert.equal(party.prompt.nodeValue,'点夜空放烟花');
  field.fire('pointercancel');
  sky.stopSky();sky.startSky();clock.advance(186);
  assert.equal(ctx.inspectNight().play.active,null);
});

test('a first wish during the show leaves the idle demonstration available after the wish',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky;
  sky.startSky(true);clock.advance(10);
  sky.setWriting(true);sky.setWriting(false,true);sky.burstBlessing('心想事成');
  clock.advance(395);assert.equal(ctx.inspectNight().personal,null);
  assert.equal(ctx.inspectNight().play.active,null);
  clock.advance(160);assert.equal(ctx.inspectNight().play.active?.def.kind,'guide');
  clock.advance(106);assert.notEqual(ctx.inspectNight().play.active?.def.kind,'guide');
  assert.equal(ctx.__dom.party.prompt.nodeValue,'点夜空放烟花');
});
test('a sweep started during the pass and released on the catch keeps the named leader',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{field,sheep}=ctx.__dom;
  sky.startSky();sky.cheer(1,'好眠咩','好梦',sheep[1]);sky.burstBlessing('每天准时下班');
  clock.advance(59);field.fire('pointerdown',336,358);field.fire('pointermove',304,342);
  clock.advance(26);field.fire('pointerup',63,277);
  assert.equal(ctx.inspectNight().relay,null);
  assert.deepEqual([...ctx.inspectNight().personal.order],[3,5,4,2,0]);
  clock.advance(117);assert.ok(sheep.every(el=>!el.style.transform));
});
test('a slow drag through a handoff sets the order before release and never restarts the wave',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{field,sheep}=ctx.__dom;
  sky.startSky();sky.cheer(1,'好眠咩','好梦',sheep[1]);sky.burstBlessing('希望每天都准时下班');
  clock.advance(45);field.fire('pointerdown',341,400);
  const p=ctx.inspectNight().personal;
  for(let i=1;i<=18;i++){
    clock.advance(5);field.fire('pointermove',341-i*13,400);
    if(i===7){
      assert.deepEqual([...p.order],[3,5,4,2,0]);
      assert.ok(p.pace<.3);
    }
  }
  field.fire('pointerup',100,400);
  assert.equal(ctx.inspectNight().relay,null);
  assert.deepEqual([...p.order],[3,5,4,2,0]);
  clock.advance(70);assert.ok(sheep.every(el=>!el.style.transform));
});

test('closing a keyboard after a size change keeps airborne shells and rejects taps while frozen',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{canvas}=ctx.__dom;
  sky.startSky(true);clock.advance(80);sky.burstAt(102,150);
  const last=ctx.inspectNight().blooms.at(-1);
  sky.setWriting(true);canvas.clientWidth=350;sky.burstAt(110,234);
  assert.equal(ctx.inspectNight().blooms.at(-1),last);
  sky.setWriting(false);
  assert.equal(ctx.inspectNight().blooms.at(-1),last);
  assert.ok(Math.abs(last.x-102*350/390)<.01);
  clock.advance(1);assert.ok(Number.isFinite(sky.showBeat()));
});

test('a sweep suppresses only its own click, including across sky restarts',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{field}=ctx.__dom;
  sky.startSky();clock.advance(90);
  field.fire('pointerdown',35,155);field.fire('pointerup',315,220);
  sky.stopSky();sky.startSky();clock.advance(3);
  assert.equal(field.fire('click',45,140),false);
});
test('touch taps after a flick work without native click, ignore its duplicate and leave pinch alone',()=>{
  const {ctx,clock}=setup(),{field}=ctx.__dom;
  const touch=(type,x=140,options={})=>field.fire(type,x,145,0,{pointerType:'touch',...options});
  ctx.__sky.startSky();clock.advance(30);
  touch('pointerdown',300);touch('pointerup',35);
  touch('pointerdown');clock.advance(3);touch('pointerup');
  assert.deepEqual(ctx.taps,[[140,145]]);
  assert.equal(field.fire('click',140,145,1),true);
  assert.equal(field.fire('click',0,0,0),false);
  touch('pointerdown');touch('pointerdown',215,{isPrimary:false,pointerId:2});touch('pointerup');
  touch('pointerdown');touch('pointercancel');touch('pointerup');
  touch('pointerdown');clock.advance(58);touch('pointerup');
  assert.equal(ctx.taps.length,1);
  field.fire('pointerdown',93,190);field.fire('pointerup',93,190);
  assert.equal(field.fire('click',93,190),false);
});
test('sweep dismisses the idle invitation and lands outside ordinary wish text',()=>{
  const {ctx,clock}=setup(),{field}=ctx.__dom;
  ctx.__sky.startSky();clock.advance(90);
  const {wishes,beginInvitation,play}=ctx.inspectNight(),item=wishes.find(w=>w.born!=null);
  assert.ok(item);
  beginInvitation();
  const y=item.y-(item.lift||0);
  field.fire('pointerdown',20,75);field.fire('pointermove',150,120);
  assert.ok(!play.active);
  field.fire('pointerup',item.x,y);
  const {relay}=ctx.inspectNight();
  assert.ok(Math.abs(relay.y-y)>=item.height/2+30||Math.abs(relay.x-item.x)>=item.width/2+30);
});
test('temporary composition and preview pause preserve an unfinished wave',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{party,sheep}=ctx.__dom;
  sky.startSky();sky.burstBlessing('愿你梦想成真');clock.advance(30);
  party.classList.add('composing');clock.advance(12);party.classList.remove('composing');
  assert.equal(ctx.inspectNight().personal.rested,false);
  sky.setPaused(true);const before=ctx.inspectNight().time;
  clock.advance(300);assert.equal(ctx.inspectNight().time,before);
  sky.setPaused(false);clock.advance(62);
  assert.ok(sheep.some(s=>s.style.transform));
});
test('free sky sheds load only after sustained slow frames and recovers gradually',()=>{
  const {ctx,clock}=setup();ctx.__sky.startSky();
  const slow=()=>{clock.now+=31;clock.advance(1)};
  slow();assert.equal(ctx.inspectNight().lightLoad,false);
  for(let i=0;i<25;i++)slow();
  assert.equal(ctx.inspectNight().lightLoad,true);
  clock.advance(10);assert.equal(ctx.inspectNight().lightLoad,true);
  clock.advance(200);assert.equal(ctx.inspectNight().lightLoad,false);
});
test('sustained slow phone dragging sheds decoration before idle or the full score would',()=>{
  const {ctx,clock}=setup(),{field}=ctx.__dom;
  const slow=()=>{clock.now+=12;clock.advance(1)};
  ctx.__sky.startSky();
  for(let i=0;i<15;i++)slow();
  assert.equal(ctx.inspectNight().lightLoad,false);
  field.fire('pointerdown',25,300);
  for(let i=1;i<=15;i++){field.fire('pointermove',25+18*i,300);slow()}
  assert.equal(ctx.inspectNight().lightLoad,true);
  assert.ok(ctx.inspectNight().wake.length>0);
  field.fire('pointerup',300,300);
  ctx.__sky.startSky(true);
  for(let i=0;i<18;i++)slow();
  assert.equal(ctx.inspectNight().lightLoad,false);
});

test('wake samples are finite, respect lifted words and stay bounded on long drags',()=>{
  const {ctx,clock}=setup(),{field,canvas}=ctx.__dom;
  ctx.__sky.startSky();clock.advance(90);
  const {wishes,wake,drawWake}=ctx.inspectNight();
  const item=wishes.find(w=>w.born!=null),y=item.y-(item.lift||0);
  const pen=canvas.getContext('2d'),samples=[];
  pen.drawImage=(_,x,y,w,h)=>samples.push([x+w/2,y+h/2]);
  field.fire('pointerdown',20,y);
  for(let i=0;i<32;i++)field.fire('pointermove',24+i*11,y);
  drawWake();
  assert.equal(wake.length,18);
  assert.ok(samples.length>0&&samples.length<=104);
  for(const [x,sy] of samples){
    assert.ok(Number.isFinite(x)&&Number.isFinite(sy));
    assert.ok(Math.abs(x-item.x)>=item.width/2+12||Math.abs(sy-y)>=item.height/2+12);
  }
});
test('a phone sweep reuses the illuminated tips and caps dense tail painting',()=>{
  const {ctx,clock}=setup(),{field,canvas}=ctx.__dom;
  ctx.__sky.startSky();clock.advance(2);
  const pen=canvas.getContext('2d');
  let stamps=0,rects=0;
  pen.drawImage=()=>stamps++;pen.fillRect=()=>rects++;
  field.fire('pointerdown',17,246);
  for(let i=1;i<=18;i++)field.fire('pointermove',17+19*i,246+10*(i%2));
  ctx.inspectNight().drawWake();
  assert.ok(stamps>20&&stamps<=68);
  assert.equal(rects,0,'each tail particle uses a pre-rendered halo with its own white core');
});

test('unmatched greetings rotate through all six and a hidden lineup can rejoin the wave',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{sheep}=ctx.__dom;
  sky.startSky();
  const seen=new Set();
  for(let i=0;i<6;i++){sky.burstBlessing('岁岁常欢愉');seen.add(ctx.inspectNight().personal.lead)}
  assert.equal(seen.size,6);
  for(const el of sheep)el.offsetWidth=0;
  ctx.inspectNight().resize();clock.advance(60);
  assert.ok(sheep.every(el=>!el.style.transform));
  for(const el of sheep)el.offsetWidth=58;
  ctx.inspectNight().resize();clock.advance(43);
  assert.ok(sheep.some(el=>el.style.transform));
});
test('private text leaves neither a history key nor a stale accessible sky label',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{field}=ctx.__dom;
  const seen=[],text='这一句只看一次';
  ctx.inspectNight().wishPool.featured=s=>seen.push(s);
  sky.startSky();sky.burstBlessing(text,true);clock.advance(110);
  assert.ok(field['aria-label'].includes(text));
  clock.advance(270);
  assert.deepEqual(seen,[]);
  assert.ok(!field['aria-label'].includes(text));
  assert.ok(ctx.inspectNight().wishes.every(w=>w.text!==text));
  sky.burstBlessing('山河无恙');
  assert.deepEqual(seen,['山河无恙']);
});

test('four night scenes use the six existing formations with finite, sorted cues and no adjacent repeats', () => {
  const { ctx } = setup(2107);
  ctx.__sky.startSky(false);
  let previous=-1;
  for(let round=0;round<6;round++){
    const seen=new Set();
    for(let i=0;i<4;i++){
      ctx.inspectNight().buildFreeCycle(10);
      const { chapter,freePlan }=ctx.inspectNight();
      assert.notEqual(chapter,previous);
      previous=chapter;seen.add(chapter);
      assert.ok(freePlan.length>=45 && freePlan.length<=70);
      let last=10;
      for(const cue of freePlan){
        assert.ok(cue.at>=last && cue.at<30 && cue.x>0 && cue.x<390 && cue.y>60 && cue.y<631);
        assert.ok(cue.r>0 && cue.id>=0 && cue.id<=8);
        last=cue.at;
      }
    }
    assert.equal(seen.size,4);
  }
});

test('an idle invitation is tappable, becomes a story and selects the next personal launch', () => {
  const {ctx,clock}=setup(209);
  const sky=ctx.__sky, state=ctx.inspectNight, dom=ctx.__dom;
  sky.startSky(false);clock.advance(870);
  const {def,target}=state().play.active;
  assert.equal(def.kind,'invite');
  assert.match(dom.party.prompt.nodeValue,/接好运$/);
  assert.ok(target.y>=61 && target.y<631 && target.x>=14 && target.x<376);
  sky.burstAt(target.x+18,target.y);
  assert.equal(dom.party.prompt.nodeValue,'点夜空放烟花');
  assert.equal(state().companion,def.lead);
  clock.advance(33);
  assert.equal(state().play.active.story,true);
  clock.advance(54);
  sky.burstBlessing('年年有余');
  assert.equal(state().personal.lead,def.lead);
  assert.equal(state().personal.order[0],def.lead);
  assert.equal(state().play.active,null);
  clock.advance(220);
  assert.ok(dom.sheep.every(el=>!el.style.transform));
});

test('all four hidden scenes yield to solos, wait for each solo and release after their bows', () => {
  const kinds=new Set();
  for(const id of [0,2,3,5]){
    const {ctx,clock}=setup(321+id);
    const sky=ctx.__sky,state=ctx.inspectNight,dom=ctx.__dom;
    sky.startSky(false);
    ctx.Math.random=()=>.05;
    sky.cheer(id,'小羊','恭喜发财',dom.sheep[id]);
    assert.ok(state().encounters.pending);
    clock.advance(222);
    assert.equal(state().play.active,null);
    clock.advance(120);
    const scene=state().play.active;
    assert.equal(scene.story,true);
    kinds.add(scene.def.kind);
    clock.advance(170);
    assert.ok(dom.sheep.every(el=>!el.style.transform && !el.style.transition));
    sky.cheer(id,'小羊','再见',dom.sheep[id]);
    assert.equal(state().encounters.pending,null);
  }
  assert.equal(kinds.size,4);
});

test('an unanswered invitation expires quietly and composing, hidden sheep and replay suppress it', () => {
  const {ctx,clock}=setup(162);
  const sky=ctx.__sky,state=ctx.inspectNight,dom=ctx.__dom;
  sky.startSky(false);
  clock.advance(1020);
  assert.equal(state().play.active,null);
  assert.equal(dom.party.prompt.nodeValue,'点夜空放烟花');
  assert.equal(state().companion,-1);
  state().beginInvitation();clock.advance(75);
  dom.party.classList.add('composing');clock.advance(2);
  assert.equal(dom.party.prompt.nodeValue,'点夜空放烟花');
  assert.equal(state().play.active,null);
  dom.party.classList.remove('composing');
  dom.sheep.forEach(el=>el.offsetWidth=0);
  sky.startSky(false);clock.advance(850);
  assert.equal(state().play.active,null);
  dom.sheep.forEach(el=>el.offsetWidth=58);
  sky.startSky(false);state().beginInvitation();clock.advance(95);
  sky.startSky(true);clock.advance(10);
  assert.equal(dom.party.prompt.nodeValue,'点夜空放烟花');
  assert.equal(state().play.active,null);
  assert.equal(state().encounters.pending,null);
  assert.equal(state().companion,-1);
});

test('the first sky tap lands on the nearest sheep, repeated taps cannot stack gestures', () => {
  for (let id = 0; id < 6; id++) {
    const { ctx, clock } = setup(500 + id);
    const { sheep } = ctx.__dom, sky = ctx.__sky;
    sky.startSky(false);
    sky.burstAt(51 + id * 58, 180);
    clock.advance(10);
    for (let j = 0; j < 12; j++) sky.burstAt(340 - j * 25, 211);
    clock.advance(27);
    assert.ok(sheep[id].style.transform.includes('scale(1.07'), 'catch at the apex');
    assert.equal(sheep.filter(el => el.style.transform).length, 1);
    clock.advance(70);
    assert.ok(sheep.every(el => !el.style.transform && !el.style.transition));
  }
});

test('a solo selects the next catcher and blessing launcher only until the personal wish', () => {
  const { ctx, clock } = setup(601);
  const { sheep } = ctx.__dom, sky = ctx.__sky;
  sky.startSky(false);
  sky.cheer(2, '锦鲤咩', '好运连连', sheep[2]);
  clock.advance(324);
  sky.burstAt(340, 180);
  clock.advance(14);
  assert.ok(sheep[2].style.transform && !sheep[5].style.transform);
  sky.burstBlessing('新岁平安');
  clock.advance(24);
  assert.match(sheep[2].style.transform, /,-10\./, 'the selected sheep leads the launch');
  clock.advance(363);
  sky.burstAt(340, 200);
  clock.advance(12);
  assert.ok(sheep[5].style.transform && !sheep[2].style.transform);
});

test('an idle minute before sending cannot extend the personal scene by another minute', () => {
  const { ctx, clock } = setup(603);
  const { sheep } = ctx.__dom, sky = ctx.__sky;
  sky.startSky(false);
  clock.advance(3600);
  sky.burstBlessing('年年有余');
  clock.advance(395);
  sky.burstAt(51, 200);
  clock.advance(14);
  assert.ok(sheep[0].style.transform, 'the sky responds again as soon as the personal show ends');
});

test('composing, replay and leaving the page release the catcher without losing a sky tap', () => {
  const { ctx, clock } = setup(602);
  const { sheep, party } = ctx.__dom, sky = ctx.__sky;
  sky.startSky(false);
  sky.burstAt(51, 155);clock.advance(12);
  assert.ok(sheep[0].style.transform);
  party.classList.add('composing');clock.advance(2);
  assert.ok(sheep.every(el => !el.style.transform));
  party.classList.remove('composing');
  sky.cheer(4, '贴贴咩', '新春如意', sheep[4]);clock.advance(326);
  sky.burstAt(51, 200);clock.advance(12);
  assert.ok(sheep[4].style.transform);
  sky.startSky(true);
  assert.ok(sheep.every(el => !el.style.transition));
  sky.skipShow();sky.burstAt(51, 200);clock.advance(12);
  assert.ok(sheep[0].style.transform && !sheep[4].style.transform);
  sky.stopSky();
  assert.ok(sheep.every(el => !el.style.transform && !el.style.transition));
});

function wishNodes(dom) {
  return dom.field.children.filter(n => n.classList.contains('sky-wish'));
}
function skyWishText(el) {
  const sender = el.children.find(c => c.classList.contains('sky-sender'));
  const line = el.children.find(c => c.classList.contains('sky-text'));
  return { sender: sender?.textContent || '', text: line?.textContent || '', flare: el.style.getPropertyValue('--flare') };
}

test('the long show opens in a spiral with gold palms while the short score stays classic',()=>{
  for(const classic of [false,true]){
    const {ctx,clock}=setup(32);
    ctx.__sky.startSky(true,classic);
    clock.advance(9);
    const first=ctx.inspectNight().blooms;
    assert.equal(first.length,3);
    assert.equal(first.some(b=>b.type==='spiral'),!classic);
    clock.advance(69);
    assert.equal(ctx.inspectNight().blooms.filter(b=>b.type==='palm').length,classic?0:2);
  }
});

test('a personal wish gets a matching answer and a travelling jump with a real landing',()=>{
  const {ctx,clock}=setup(12), {sheep,party}=ctx.__dom;
  ctx.__sky.startSky(false);
  ctx.__sky.burstBlessing('希望每天都能准时下班');
  assert.equal(ctx.inspectNight().personal.lead,3);
  clock.advance(78);
  assert.match(party.prompt.nodeValue,/下班咩/);
  const high=new Set();
  for(let i=0;i<111;i++){
    clock.advance(1);
    sheep.forEach((el,id)=>{
      const dy=el.style.transform.match(/,(-?[\d.]+)px\)/);
      if(dy&&Number(dy[1])<-18)high.add(id);
    });
  }
  assert.equal(high.size,6);
  assert.ok(sheep.every(el=>!el.style.transform));
  clock.advance(200);
  assert.equal(party.prompt.nodeValue,'点夜空放烟花');
});

test('a tap after sending returns a star to the chosen sheep without interrupting or extending the message',()=>{
  const {ctx,clock}=setup(56), sky=ctx.__sky,{sheep,party}=ctx.__dom;
  sky.startSky(false);sky.burstBlessing('年年有余');clock.advance(200);
  const [wish]=wishNodes(ctx.__dom);
  sky.burstAt(338,162);clock.advance(20);
  assert.ok(sheep[5].style.transform);
  assert.ok(wish.isConnected&&Number(wish.style.opacity)>.9);
  clock.advance(165);
  assert.equal(ctx.inspectNight().personal,null);
  assert.equal(party.prompt.nodeValue,'点夜空放烟花');
  assert.ok(sheep.every(el=>!el.style.transform));
});

test('a sweep leads with the correct side, consumes only its own click and releases before replay',()=>{
  for(const reverse of [false,true]){
    const {ctx,clock}=setup(142),sky=ctx.__sky,{field,sheep,party}=ctx.__dom;
    sky.startSky(false);sky.burstBlessing('平安喜乐');clock.advance(198);
    const start=reverse?334:45,end=reverse?45:334;
    field.fire('pointerdown',start,288);
    field.fire('pointermove',200,211);
    field.fire('pointerup',end,166);
    assert.equal(field.fire('click',end,166),true);
    assert.equal(field.fire('click',0,0,0),false);
    clock.advance(12);
    assert.ok(sheep[reverse?5:0].style.transform);
    assert.ok(!sheep[reverse?0:5].style.transform);
    sky.startSky(true);
    assert.ok(sheep.every(el=>!el.style.transform));
    assert.equal(party.prompt.nodeValue,'点夜空放烟花');
    sky.skipShow();
    field.fire('pointerdown',start,288);field.fire('pointermove',200,211);
    field.fire('pointercancel');field.fire('pointerup',end,166);
    assert.equal(field.fire('click',end,166),false);
    clock.advance(20);
    assert.ok(sheep.every(el=>!el.style.transform));
    field.fire('pointerdown',start,288);field.fire('pointerup',start+2,290);
    assert.equal(field.fire('click',start+2,290),false);
  }
});

test('a quick reversal changes the leader without stacking another shell or leaving the old jump behind',()=>{
  const {ctx,clock}=setup(428),{field,sheep}=ctx.__dom;
  ctx.__sky.startSky(false);ctx.__sky.burstBlessing('愿你晚安好梦');clock.advance(196);
  field.fire('pointerdown',45,460);field.fire('pointerup',334,420);clock.advance(12);
  assert.ok(sheep[0].style.transform);
  const count=ctx.inspectNight().blooms.length;
  field.fire('pointerdown',334,420);field.fire('pointerup',45,460);clock.advance(11);
  assert.ok(sheep[5].style.transform);
  assert.ok(!sheep[0].style.transform);
  assert.ok(ctx.inspectNight().blooms.length<=count);
  clock.advance(111);
  assert.ok(sheep.every(el=>!el.style.transform));
});

test('a late sweep finishes after the message fades and a new wish releases it immediately',()=>{
  const {ctx,clock}=setup(90),sky=ctx.__sky,{field,sheep,party}=ctx.__dom;
  sky.startSky(false);sky.burstBlessing('天天开心');clock.advance(350);
  field.fire('pointerdown',40,295);field.fire('pointerup',342,210);
  clock.advance(43);
  assert.equal(ctx.inspectNight().personal,null);
  assert.ok(sheep[2].style.transform);
  sky.burstBlessing('考试上岸');
  assert.ok(sheep.every(el=>!el.style.transform));
  assert.match(party.prompt.nodeValue,/锦鲤咩/);
  clock.advance(75);
  sky.stopSky();
  assert.ok(!party.classList.contains('wishing'));
  assert.equal(party.prompt.nodeValue,'点夜空放烟花');
});

test('natural show end retains afterglow, bows, then resumes free play; skip stays immediate', () => {
  const { ctx, clock } = setup(7);
  const dom = ctx.__dom, sky = ctx.__sky;
  sky.startSky(true);
  let ticks = 0, sawCurtain = false;
  while (ticks < 2600) {
    clock.advance(1); ticks++;
    if (dom.party.classList.contains('curtain')) { sawCurtain = true; break; }
  }
  assert.ok(sawCurtain, 'natural end enters the curtain state');
  assert.ok(dom.party.classList.contains('premiere'), 'curtain still suppresses free controls');
  assert.equal(typeof sky.showBeat(), 'number');
  let curtainTicks = 1;
  while (curtainTicks < 300 && dom.party.classList.contains('curtain')) { clock.advance(1); curtainTicks++; }
  assert.ok(curtainTicks > 140 && curtainTicks < 180, `curtain lasts ~2.65s (${curtainTicks} ticks)`);
  assert.equal(dom.party.classList.contains('premiere'), false);
  assert.equal(dom.party.classList.contains('extended'), false);
  assert.equal(sky.showBeat(), null);
  const allSheepClear = () => dom.sheep.every(el => !el.style.transform && !el.style.transition);
  assert.ok(allSheepClear(), 'sheep transforms and inline transitions are cleared when free play begins');
  clock.advance(60);
  assert.ok(wishNodes(dom).length >= 1, 'a normal wish rises after the curtain');

  // Skip during encore ends immediately instead of waiting out the bows.
  sky.startSky(true); clock.advance(2140);
  assert.ok(dom.party.classList.contains('curtain'));
  const t0 = clock.now;
  assert.equal(sky.skipShow(), true);
  assert.equal(dom.party.classList.contains('curtain'), false);
  assert.equal(sky.showBeat(), null);
  assert.ok(wishNodes(dom).length >= 1);
  assert.ok(clock.now - t0 < 1);
});

test('personal blessing cycles three variants, releases interrupted sheep, and yields back to free play', () => {
  const { ctx, clock } = setup(11);
  const dom = ctx.__dom, sky = ctx.__sky;
  sky.startSky(false); clock.advance(90);
  const flared = [];
  for (let round = 0; round < 3; round++) {
    sky.burstBlessing(round === 1 ? '2027，愿你所行皆坦途，所愿皆成真' : '新年快乐，万事顺意');
    const nodes = wishNodes(dom);
    assert.equal(nodes.length, 1, 'personal show clears ordinary wishes');
    const w = skyWishText(nodes[0]);
    assert.equal(w.sender, '你的祝福');
    flared.push(w.flare);
    clock.advance(80); // ~1.33s: bloom + text reveal
    assert.ok(nodes[0].style.opacity !== '0', 'text is revealed while the burst is still open');
    clock.advance(60); // ~2.33s: center sheep begin celebrating
    assert.ok(dom.sheep.some(el => el.style.transform), 'sheep celebration has started');
    assert.ok(dom.sheep.some(el => el.style.transition === 'none'),
      'scripted sheep motion bypasses the CSS hop transition');
    clock.advance(50); // ~3.17s: the wave settles back into the blessing tableau
    assert.ok(dom.sheep.every(el => !el.style.transform && !el.style.transition),
      'sheep return home before the blessing fades');
    assert.ok(nodes[0].isConnected && nodes[0].style.opacity !== '0',
      'the blessing text (and its round motif) stays on screen after the sheep respond');
    clock.advance(200); // pass the end
    assert.ok(dom.sheep.every(el => !el.style.transform), 'all sheep stay clean after the personal show');
    clock.advance(420);
  }
  assert.equal(new Set(flared).size, 3, 'the three personal styles differ in palette');

  // A random sheep beat interrupted by a personal blessing eases home instead of snapping.
  sky.startSky(false); clock.advance(255); // first free interaction is active around 4.2s
  let active = null;
  for (let i = 0; i < 40 && !active; i++) {
    active = dom.sheep.findIndex(el => el.style.transform);
    if (active < 0) clock.advance(30);
  }
  assert.ok(active >= 0, 'a random sheep interaction starts');
  clock.advance(24); // let the gesture reach a clearly visible pose
  sky.burstBlessing('插播一条祝福');
  const transformAfterCut = dom.sheep[active].style.transform;
  assert.ok(transformAfterCut, 'the acting sheep remains in place for one eased recovery');
  const amount = s => (s.match(/[-\d.]+/g) || []).reduce((sum, n) => sum + Math.abs(+n), 0);
  clock.advance(2);
  const midway = dom.sheep[active].style.transform;
  assert.ok(midway && amount(midway) < amount(transformAfterCut), 'release is interpolated, not an instant reset');
  clock.advance(16);
  assert.ok(dom.sheep.every(el => !/rotate\(-?[1-9]/.test(el.style.transform)), 'release finishes before the next beat');
});

test('sheep-click solo still works, and clicking while a random beat is active releases other actors smoothly', () => {
  const { ctx, clock } = setup(23);
  const dom = ctx.__dom, sky = ctx.__sky;
  sky.startSky(false); clock.advance(255);
  // In a duet the first actor may still be at its origin awaiting its cue.
  // Interrupt a genuinely displaced actor rather than an identity transform.
  let active = -1;
  for (let i = 0; i < 90 && active < 0; i++) {
    clock.advance(1);
    active = dom.sheep.findIndex(el => {
      const match = /rotate\(([-.\d]+)deg\)/.exec(el.style.transform);
      return match && Math.abs(+match[1]) > 3;
    });
  }
  assert.ok(active >= 0);
  const click = (active + 1) % 6;
  const saved = dom.sheep[active].style.transform;
  sky.cheer(click, '测试羊', '愿你天天开心', dom.sheep[click]);
  const wish = wishNodes(dom)[0];
  assert.equal(skyWishText(wish).sender, '测试羊送你');
  assert.notEqual(active, click);
  assert.equal(dom.sheep[click].style.transform, '', 'clicked sheep hands transform to its CSS hop');
  assert.ok(saved && dom.sheep[active].style.transform, 'other active sheep still eases');
  clock.advance(18);
  assert.equal(dom.sheep[active].style.transform, '', 'other actor settled');
  clock.advance(235);
  assert.ok(dom.sheep.every(el => !el.style.transform), 'solo click leaves all sheep resting');
});

test('curtain and show survive interruption and full teardown without stale state', () => {
  const { ctx, clock } = setup(31);
  const dom = ctx.__dom, sky = ctx.__sky;
  sky.startSky(true); clock.advance(2140);
  assert.ok(dom.party.classList.contains('curtain'));
  sky.burstBlessing('谢幕中的祝福');
  clock.advance(1);
  assert.equal(dom.party.classList.contains('curtain'), false);
  assert.equal(dom.party.classList.contains('premiere'), false);
  assert.ok(wishNodes(dom).length >= 1);
  clock.advance(600);
  assert.ok(dom.sheep.every(el => !el.style.transform));

  sky.startSky(true); clock.advance(2140);
  assert.ok(dom.party.classList.contains('curtain'));
  sky.stopSky();
  assert.equal(sky.showBeat(), null);
  assert.equal(dom.party.classList.contains('curtain'), false);
  assert.equal(wishNodes(dom).length, 0);
  // A clean short show has no encore, and click-sheep still interrupts classic mode.
  sky.startSky(true, true); clock.advance(998);
  assert.equal(dom.party.classList.contains('curtain'), false);
  assert.equal(sky.showBeat(), null);
  sky.startSky(true, true);
  sky.cheer(2, '锦鲤咩', '好运连连', dom.sheep[2]);
  assert.equal(sky.showBeat(), null);
  clock.advance(80);
  assert.ok(wishNodes(dom).length >= 1);
});

test('confirmed round reset discards classic, extended and curtain bookmarks and the chosen catcher',()=>{
  const app=read('app.js');
  const reset=app.slice(app.indexOf('  function resetRound(){'),app.indexOf('  resetBtn.onclick='));
  for(const [frames,classic] of [[80,true],[335,false],[2145,false],[0,false]]){
    const {ctx,clock}=setup(82),sky=ctx.__sky;
    if(frames){
      sky.startSky(true,classic);clock.advance(frames);
      if(!classic)sky.cheer(1,'好眠咩','好梦',ctx.__dom.sheep[1]);
      sky.stopSky(true);assert.equal(sky.hasBookmark(),true);
    }
    Object.assign(ctx,{sky:frames?sky:undefined,found:new Set([0,1]),bag:[3],premierePending:true,
      currentId:1,last:1,update(){},unlockedParty:true,sound:null});
    vm.runInContext(reset+'\nresetRound();',ctx);
    assert.equal(ctx.unlockedParty,true);assert.equal(ctx.found.size,0);
    assert.equal(ctx.premierePending,false);assert.equal(sky.hasBookmark(),false);
    sky.startSky(true);clock.advance(1);assert.ok(sky.showBeat()<.1);
    assert.ok(ctx.__dom.party.classList.contains('extended'));
    sky.setWriting(true);sky.setWriting(false,true);sky.burstBlessing('准时下班');
    assert.equal(ctx.inspectNight().personal.receiver,3);
  }
});

test('the first genuine free-sky catch briefly reuses the hint and always releases it',()=>{
  const {ctx,clock}=setup(),sky=ctx.__sky,{field,party}=ctx.__dom;
  sky.startSky();clock.advance(8);
  const sweep=()=>{field.fire('pointerdown',41,315);field.fire('pointerup',268,320);clock.advance(36)};
  sweep();assert.match(party.prompt.nodeValue,/接到.*星/);
  sky.burstBlessing('团团圆圆');clock.advance(426);
  assert.equal(party.prompt.nodeValue,'点夜空放烟花');
  sweep();assert.equal(party.prompt.nodeValue,'点夜空放烟花');
});
