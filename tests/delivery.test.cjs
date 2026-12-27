// Run with node --test tests/delivery.test.cjs. All storage and network calls stay local.
'use strict';
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const repo=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(repo,file),'utf8').replace(/\r\n/g,'\n');
const app=read('app.js'),policy=read('worker/moderation.js');
const start=app.indexOf('  function savePendingBlessings(');
const end=app.indexOf('\n  syncBlessingPool();',app.indexOf('  async function flushPendingBlessings('));
assert.ok(start>=0&&end>start);
const script=new vm.Script(policy+'\n'+app.slice(start,end)+'\nthis.state=()=>({retryCount,flushingPending,ghLoading,feedRevision,refreshedAt})');
const now0=Date.parse('2027-01-01T00:00:00Z');
const tick=()=>new Promise(r=>setImmediate(r));
const ok=()=>Response.json({ok:true});
const stall=()=>({ok:true,status:200,json:()=>new Promise(()=>{})});
function harness(responses,queue=['新年好'],opts={}){
  let now=now0,inc=0;
  const calls=[],timers=new Map(),storage=new Map(),sent={textContent:''};
  const ctx=vm.createContext({
    Date:class extends Date {static now(){return now}},
    AbortController:opts.legacy?undefined:AbortController,
    navigator:{onLine:!opts.offline},pendingBlessings:[...queue],flushingPending:false,
    lastSubmit:{text:queue.at(-1),revision:1},messageRevision:1,party:{hidden:false},$:()=>sent,
    myBlessings:[],ghBlessings:[],ghLoading:false,pendingBlessKey:'pending',ghCacheKey:'cache',
    GH_REPO:'local/example',BLESSING_API:'worker',defaultBlessings:[],sky:{setBlessings(){}},
    localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)||null},
    setTimeout(fn,ms){timers.set(++inc,{fn,due:now+ms});return inc},
    clearTimeout:id=>timers.delete(id),
    async fetch(url,init={}){
      calls.push({url,init,at:now});
      assert.ok(responses.length,'unexpected request');
      const result=responses.shift();
      return typeof result==='function'?result():result;
    }
  });
  script.runInContext(ctx);
  const waits=()=>[...timers.values()].map(t=>t.due-now).sort((a,b)=>a-b);
  const advance=async ms=>{
    const finish=now+ms;
    while(timers.size){
      const [id,t]=[...timers.entries()].sort((a,b)=>a[1].due-b[1].due)[0];
      if(t.due>finish)break;
      now=t.due;timers.delete(id);t.fn();await tick();
    }
    now=finish;await tick();
  };
  return {ctx,calls,storage,sent,waits,advance,flush:ctx.flushPendingBlessings,load:ctx.loadGitHubBlessings};
}
test('html loads shared wish helpers before the app and scripts parse',()=>{
  const html=read('index.html');
  assert.match(html,/src="\.\/app\.js\?v=\d+"/);
  for(const file of ['wish-pool.js','worker/moderation.js']){
    assert.ok(html.includes(file)&&html.indexOf(file)<html.indexOf('app.js?'));
  }
  new vm.Script(app);
});
for(const legacy of [false,true])for(const phase of ['headers','body']){
  test('timeout '+phase+' legacy='+legacy,async()=>{
    const x=harness([phase==='headers'?()=>new Promise(()=>{}):stall,ok],undefined,{legacy});
    const running=x.flush();
    await tick();assert.deepEqual(x.waits(),[8000]);
    await x.advance(7999);assert.equal(x.ctx.state().flushingPending,true);
    await x.advance(1);await running;
    if(!legacy)assert.ok(x.calls[0].init.signal.aborted);
    assert.equal(x.ctx.state().flushingPending,false);
    assert.equal(x.ctx.pendingBlessings.length,1);
    assert.deepEqual(x.waits(),[3000]);
    await x.advance(3000);
    assert.equal(x.calls.length,2);assert.equal(x.ctx.pendingBlessings.length,0);
    assert.deepEqual(x.waits(),[]);
  });
}
for(const [label,response] of [
  ['truncated',new Response('{"ok":')],['missing',new Response(null,{status:204})],
  ['no ack',Response.json({})],['explicit false',Response.json({ok:false})],
  ['non-boolean',Response.json({ok:1})],['409',Response.json({},{status:409})],
  ['408',Response.json({},{status:408})],['network',()=>{throw new Error('offline')}]
]){
  test('keep ambiguous delivery queued: '+label,async()=>{
    const x=harness([response]);await x.flush();
    assert.equal(x.ctx.pendingBlessings.length,1);assert.equal(x.ctx.state().feedRevision,0);
    assert.doesNotMatch(x.sent.textContent,/已公开/);assert.deepEqual(x.waits(),[3000]);
  });
}
for(const [status,after,expected] of [
  [429,'48',48000],[429,'',6250],[503,'57',57000],[502,new Date(now0+59000).toUTCString(),59000],
  [500,'bogus',3000],[503,'99999999',3600000]
]){
  test('honor retry delay '+status+' '+after,async()=>{
    const x=harness([new Response('unavailable',{status,headers:{'Retry-After':after}}),ok]);
    await x.flush();assert.deepEqual(x.waits(),[expected]);
    await x.advance(expected-1);await x.flush();assert.equal(x.calls.length,1);
    await x.advance(1);assert.equal(x.calls.length,2);assert.equal(x.ctx.pendingBlessings.length,0);
  });
}
test('ack, rate spacing, queue persistence and duplicate do not overstate delivery',async()=>{
  const x=harness([ok,Response.json({ok:true,deduplicated:true})],['新年好','平安']);
  await Promise.all([x.flush(),x.flush()]);
  assert.equal(x.calls.length,1);assert.deepEqual(x.waits(),[6250]);
  assert.deepEqual(JSON.parse(x.storage.get('pending')),['平安']);assert.equal(x.sent.textContent,'');
  assert.equal(x.ctx.state().retryCount,0);
  await x.advance(6250);assert.equal(x.calls.length,2);assert.equal(x.ctx.pendingBlessings.length,0);
  assert.equal(x.ctx.state().feedRevision,1);assert.match(x.sent.textContent,/不重复发布/);
  assert.equal(x.ctx.ghBlessings.length,1);assert.deepEqual(x.waits(),[]);
});
test('a second submission just after success waits only residual interval',async()=>{
  const x=harness([ok,ok]);await x.flush();assert.match(x.sent.textContent,/已公开/);
  await x.advance(1450);x.ctx.pendingBlessings.push('快乐');await x.flush();
  assert.deepEqual(x.waits(),[4800]);await x.advance(4800);assert.equal(x.calls.length,2);
});
test('offline pause, moderation and resumption',async()=>{
  const x=harness([Response.json({moderated:true,reason:'link_not_allowed'},{status:422})],undefined,{offline:true});
  await x.flush();assert.equal(x.calls.length,0);assert.equal(x.ctx.pendingBlessings.length,1);
  x.ctx.navigator.onLine=true;await x.flush();assert.equal(x.calls.length,1);assert.equal(x.ctx.pendingBlessings.length,0);
  assert.match(x.sent.textContent,/仅自己可见/);assert.deepEqual(x.waits(),[]);
});
test('bounded backoff retains queue and retries at next entry',async()=>{
  const x=harness([...Array.from({length:5},()=>new Response(null,{status:503})),ok]);
  await x.flush();
  for(const delay of [3000,6000,12000,24000]){assert.deepEqual(x.waits(),[delay]);await x.advance(delay)}
  assert.deepEqual(x.waits(),[]);assert.equal(x.ctx.pendingBlessings.length,1);
  assert.match(x.sent.textContent,/下次进入时重试/);
  await x.flush();assert.equal(x.ctx.pendingBlessings.length,0);
});
test('hung GET falls back, cache suppresses repeat, invalid responses preserve old data',async()=>{
  const x=harness([stall,Response.json([{title:'[祝福] 平安'}]),new Response('{'),new Response('oops')],[]);
  const running=x.load();await tick();await x.advance(8000);await running;
  assert.equal(x.ctx.state().ghLoading,false);assert.equal(x.ctx.ghBlessings[0],'平安');
  assert.equal(x.calls.length,2);await x.load();assert.equal(x.calls.length,2);
  const old=x.storage.get('cache');await x.load(true);assert.equal(x.calls.length,4);
  assert.equal(x.storage.get('cache'),old);assert.equal(x.ctx.ghBlessings[0],'平安');assert.deepEqual(x.waits(),[]);
});
test('late GET cannot replace an acknowledged POST',async()=>{
  let finish;
  const x=harness([()=>new Promise(r=>{finish=r}),ok]);
  const running=x.load();await x.flush();finish(Response.json({items:['过期']}));await running;
  assert.equal(x.ctx.ghBlessings[0],'新年好');assert.deepEqual(x.waits(),[]);
});
