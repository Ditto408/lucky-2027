// Node only. Read the shipped WOFF directly so a fallback face cannot hide gaps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
const read = file => readFileSync(new URL('../' + file, import.meta.url));
const html = read('index.html').toString(), css = read('style.css').toString();

function table(font, tag) {
  assert.equal(font.toString('ascii', 0, 4), 'wOFF');
  for (let i=0; i<font.readUInt16BE(12); i++) {
    const entry=44+20*i;
    if (font.toString('ascii', entry, entry+4)!==tag) continue;
    const start=font.readUInt32BE(entry+4), len=font.readUInt32BE(entry+8);
    const data=font.subarray(start,start+len);
    return len<font.readUInt32BE(entry+12) ? inflateSync(data) : data;
  }
  assert.fail('Missing font table '+tag);
}

// This compact display face uses a Unicode BMP cmap (OpenType format 4).
function glyphLookup(cmap) {
  const u16 = off => cmap.readUInt16BE(off);
  for (let i=0; i<u16(2); i++) {
    const s=cmap.readUInt32BE(8+i*8);
    if (u16(s)!==4) continue;
    const stride=u16(s+6);
    return ch => {
      const cp=ch.codePointAt(0);
      for (let j=0; j<stride; j+=2) {
        const end=s+14+j, first=u16(end+stride+2);
        if (cp>u16(end)) continue;
        if (cp<first) return 0;
        const delta=u16(end+2*stride+2), range=end+3*stride+2;
        const id=u16(range) ? u16(range+u16(range)+2*(cp-first)) : cp;
        return id ? (id+delta)&65535 : 0;
      }
      return 0;
    };
  }
  assert.fail('No BMP coverage');
}

test('the preloaded display font covers whole titles, sheep names and button states', () => {
  const asset=html.match(/href="\.\/(assets\/[^"]+\.woff(?:\?v=\d+)?)" as="font"/)[1];
  assert.ok(css.includes('url('+asset+')'));
  const font=read(asset.split('?')[0]), glyph=glyphLookup(table(font,'cmap'));
  const app=read('app.js').toString(), festival=read('festival.js').toString();
  const titles=Array.from(app.matchAll(/^\s*\['([^']+?)','([^']+?)','([^']+?)','愿你/gm),m=>m.slice(1).join(''));
  assert.equal(titles.length,6);
  const solos=festival.match(/const wishes=\[([^\]]+)\]/)[1].replace(/[',]/g,'');
  const labels=[
    '愿你闪闪发光','羊年大吉','2027 新年快乐','隐藏款','好运咩图鉴','签','六只好运咩，集齐啦！',
    '写祝福','祝福记录',
    '扭一下','再扭一次','再点开蛋','转运中','出货啦','开蛋啦','去扭蛋','继续扭','去放烟花',
    '0123456789/?·',...titles,solos
  ];
  assert.deepEqual([...new Set(labels.join(''))].filter(c=>!glyph(c)),[]);
  assert.equal(table(font,'OS/2').readUInt16BE(4),400);
});
test('font-dependent entry points share the same asset version and have no per-letter overrides',()=>{
  const refs=html.match(/style\.css\?v=\d+/g);
  assert.equal(refs.length,2);assert.equal(new Set(refs).size,1);
  assert.doesNotMatch(css,/\.final-wish[^{}]*:(first-child|nth-child)/);
  const name=css.match(/@font-face\s*\{\s*font-family:\s*([\w-]+)/)[1];
  for(const file of ['app.js','keepsake.js','sky.js'])assert.ok(read(file).toString().includes(name+','),file);
  // The one display face is regular. Synthetic bold closes the inner gaps in 愿.
  const styles=[...css.matchAll(/font:(\d+) [^;{}]*var\(--head\)/g)];
  assert.ok(styles.length>0);
  assert.ok(styles.every(m=>m[1]==='400'));
});