// Smoke-draws every free-play wish motif across its life in a stub 2D context.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../festival.js', import.meta.url), 'utf8');

function makeContext() {
  const calls = [];
  const bad = [];
  const scales = [];
  const methods = ['save', 'restore', 'translate', 'scale', 'fillRect', 'drawImage',
    'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'stroke', 'ellipse', 'arc', 'closePath'];
  const c = { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '', strokeStyle: '', lineWidth: 1 };
  for (const name of ['createLinearGradient', 'createRadialGradient']) {
    c[name] = () => ({ addColorStop() {} });
  }
  for (const name of methods) {
    c[name] = (...args) => {
      for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) bad.push(name);
      // The source-over shade() ellipse is intentional; motifs drawn in lighter mode stay round.
      if (name === 'scale' && c.globalCompositeOperation === 'lighter') scales.push(args);
      calls.push(name);
    };
  }
  return { c, calls, bad, scales };
}

test('all wish motifs draw finite frames for short and long phrases', () => {
  const c = makeContext();
  const { c: ctx, calls, bad, scales } = c;
  const party = {
    querySelector(sel) {
      return sel === '.bank' ? { style: { removeProperty() {} } } : { textContent: ' · 点小羊接祝福' };
    },
  };
  const sheep = Array.from({ length: 6 }, () => ({ style: { removeProperty() {} } }));
  const shows = [
    { type: 'brocade', colors: ['#ffce61', '#fff9d0', '#ff983e'] },
    { type: 'willow', colors: ['#b299ff', '#739cff', '#ffd2fb'] },
    { type: 'ring', colors: ['#48eadd', '#99ffed', '#ffce61'] },
    { type: 'split', colors: ['#76dfa8', '#fff9d0', '#a8eeff'] },
    { type: 'heart', colors: ['#ff7599', '#ffadbf', '#ff556f'] },
    { type: 'peony', colors: ['#ff4f39', '#ffce61', '#fff4aa'] },
    { type: 'bouquet', colors: ['#ffce61', '#fff9d0', '#ff9944'] },
  ];
  const lights = ['#fff2ad', '#eee0ff', '#b6fffa', '#d0ffd9', '#ffd4e8', '#ffe1ab'];
  function fakeCanvas() {
    const pen = new Proxy({}, {
      get(_, key) {
        if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
        return () => {};
      },
      set() { return true; },
    });
    return { width: 0, height: 0, getContext: () => pen };
  }
  const ctxGlobal = vm.createContext({
    Math, Number, Array, Object, window: {},
    document: { createElement: () => fakeCanvas() },
  });
  vm.runInContext(source + '\nthis.festivalActs=festivalActs;', ctxGlobal);
  const acts = ctxGlobal.festivalActs({
    c: ctx, glow: color => ({ color }), party, sheep, shows, lights,
  });
  const origins = Array.from({ length: 6 }, (_, i) => ({ x: 50 + i * 40, y: 200, size: 34 }));
  acts.layout(420, { x: 0, y: 0, width: 420, height: 300 }, origins, true);
  const boxes = [
    { width: 120, height: 40, frameW: 400, frameH: 292 },
    { width: 360, height: 92, frameW: 400, frameH: 292 },
  ];
  for (const box of boxes) {
    for (const lean of [false, true]) {
      for (let styleIndex = 0; styleIndex < 15; styleIndex++) {
        let drew = 0;
        for (let t = 0.04; t < 2.36; t += 0.14) {
          const before = calls.length;
          const item = {
            pattern: true, solo: false, fromSheep: false, styleIndex, node: { hidden: false },
            id: styleIndex % 6, x: 210, y: 150, radius: 96, life: 3.5, featured: false,
            width: box.width, height: box.height, frameW: box.frameW, frameH: box.frameH,
          };
          acts.wish(item, t, 10, lean);
          if (t > 0.5 && t < 2.1 && calls.length > before) drew++;
        }
        assert.ok(drew > 3, `style ${styleIndex} drew too few frames (${drew})`);
      }
    }
  }
  assert.deepEqual(bad, [], 'non-finite coordinates reached the canvas');
  let previous=-1;
  for(let i=0;i<100;i++){
    const length=i%3===0?9:32;
    const item={node:{hidden:false},pattern:true,x:210,y:150,width:300,height:56,length,radius:96};
    acts.wish(item,.6,0,false);
    assert.notEqual(item.styleIndex,previous);
    if(length>14)assert.notEqual(item.styleIndex,10,'dense peonies stay off long wishes');
    previous=item.styleIndex;
  }
  for (const args of scales) {
    assert.ok(args.length < 2 || Math.abs(args[0] - args[1]) < 1e-6,
      'wish motifs stay circular and never stretch horizontally');
  }
});
