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
const script=new vm.Script(policy+'\n'+app.slice(start,end)+'\nthis.state=()=>({retryCount,flushingPending,feedLoading,feedRevision,refreshedAt})');
const feedKey='lucky-sheep-2027.public-blessings.v2',legacyKey='lucky-sheep-2027.gh-blessings.v1';
const clientKey='lucky-sheep-2027.blessing-client.v1';
const now0=Date.parse('2027-01-01T00:00:00Z');
const tick=()=>new Promise(r=>setImmediate(r));
const ok=()=>Response.json({ok:true});
const stall=()=>({ok:true,status:200,json:()=>new Promise(()=>{})});
function harness(responses,queue=['新年好'],opts={}){
  let now=now0,inc=0;
  const calls=[],timers=new Map(),storage=opts.storage||new Map(),sent={textContent:''};
  const blocked=()=>{throw new Error('storage disabled')};
  const ctx=vm.createContext({
    Date:class extends Date {static now(){return now}},
    AbortController:opts.legacy?undefined:AbortController,
    navigator:{onLine:!opts.offline},pendingBlessings:[...queue],flushingPending:false,
    lastSubmit:{text:queue.at(-1),revision:1},messageRevision:1,party:{hidden:false},$:()=>sent,
    myBlessings:[],sharedBlessings:[],feedLoading:false,pendingBlessKey:'pending',
    BLESSING_API:'worker',defaultBlessings:[],sky:{setBlessings(){}},
    crypto:opts.legacy?undefined:require('node:crypto').webcrypto,
    localStorage:opts.blocked?{setItem:blocked,getItem:blocked}:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)||null},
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
  return {ctx,calls,storage,sent,waits,advance,flush:ctx.flushPendingBlessings,load:ctx.loadPublicFeed};
}
test('html loads shared wish helpers before the app and scripts parse',()=>{
  const html=read('index.html');
  assert.match(html,/script\('\.\/app\.js\?v=\d+','startLuckyGame'\)/);
  for(const file of ['wish-pool.js','worker/moderation.js']){
    assert.ok(html.includes(file)&&html.indexOf(file)<html.indexOf('app.js?'));
  }
  new vm.Script(app);
  new vm.Script(read('keepsake.js'));
  assert.match(html,/连续扭6次，解锁专属烟花秀/);
});
test('a late confirmation can offer the current wish without printing a different queued one',async()=>{
  const x=harness([ok,ok],['排在前面的祝福','最新祝福']);
  let notified=0;
  x.ctx.lastSubmit.onPublish=()=>{notified++};
  await x.flush();
  assert.equal(notified,0);
  assert.ok(!x.ctx.lastSubmit.published);
  await x.advance(6250);
  assert.equal(notified,1);
  assert.equal(x.ctx.lastSubmit.published,true);
});
test('moderation and unconfirmed delivery never offer text for the keepsake',async()=>{
  for(const response of [Response.json({ok:false}),Response.json({moderated:true},{status:422})]){
    const x=harness([response]);
    await x.flush();
    assert.ok(!x.ctx.lastSubmit.published);
    assert.doesNotMatch(x.sent.textContent,/祝福已升空/);
  }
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
    assert.doesNotMatch(x.sent.textContent,/已公开|飞向大家/);assert.deepEqual(x.waits(),[3000]);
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
  assert.equal(x.ctx.sharedBlessings.length,1);assert.deepEqual(x.waits(),[]);
});
test('a second submission just after success waits only residual interval',async()=>{
  const x=harness([ok,ok]);await x.flush();assert.match(x.sent.textContent,/祝福已升空，正在飞向大家的夜空/);
  assert.equal(x.ctx.lastSubmit.published,true);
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
test('a cached Worker feed survives timeout and invalid responses without reading GitHub',async()=>{
  const x=harness([Response.json({items:['平安']}),stall,new Response('{'),Response.json({items:[null]}),
    Response.json({items:[],error:'busy'}),Response.json({items:[]},{status:503})],[]);
  await x.load();await x.load();assert.equal(x.calls.length,1);
  const old=x.storage.get(feedKey);
  const running=x.load(true);await tick();await x.advance(8000);await running;
  assert.equal(x.ctx.state().feedLoading,false);assert.equal(x.ctx.sharedBlessings[0],'平安');
  for(let n=0;n<4;n++)await x.load(true);
  assert.deepEqual(x.calls.map(c=>c.url),Array(6).fill('worker'));
  assert.equal(x.storage.get(feedKey),old);assert.equal(x.ctx.sharedBlessings[0],'平安');assert.deepEqual(x.waits(),[]);
  assert.equal(x.storage.has(clientKey),false);
});
test('upgrade displays the old feed until D1 replies, then ignores legacy cache writes',async()=>{
  const storage=new Map([[legacyKey,JSON.stringify({ts:now0,items:['去年平安']})]]);
  const x=harness([Response.json({items:['新年好']})],[],{storage});
  assert.equal(x.ctx.sharedBlessings[0],'去年平安');
  await x.load();
  assert.equal(x.calls.length,1);assert.equal(x.ctx.sharedBlessings[0],'新年好');
  storage.set(legacyKey,JSON.stringify({ts:now0,items:['旧页面']}));
  const next=harness([],[],{storage});await next.load();
  assert.equal(next.calls.length,0);assert.equal(next.ctx.sharedBlessings[0],'新年好');
});
test('a confirmed queued wish survives reload before the first feed refresh',async()=>{
  const x=harness([ok]);await x.flush();
  const next=harness([new Response('busy',{status:503})],[],{storage:x.storage});await next.load();
  assert.equal(next.ctx.sharedBlessings[0],'新年好');assert.equal(next.calls.length,1);
});
test('client identifier is stable per browser, separate between browsers and sent only on POST',async()=>{
  const storage=new Map([[clientKey,'bad id']]);
  const a=harness([ok],undefined,{storage}),b=harness([ok],undefined,{storage});
  const other=harness([ok]);
  await a.flush();await b.flush();await other.flush();
  const body=JSON.parse(a.calls[0].init.body);
  assert.match(body.clientId,/^[0-9a-f]{32}$/);
  assert.deepEqual(body,{text:'新年好',clientId:storage.get(clientKey)});
  assert.equal(JSON.parse(b.calls[0].init.body).clientId,body.clientId);
  assert.notEqual(JSON.parse(other.calls[0].init.body).clientId,body.clientId);
});
for(const legacy of [false,true])test('blocked storage preserves client ID across retries, legacy='+legacy,async()=>{
  const x=harness([new Response('slow',{status:429}),ok],undefined,{blocked:true,legacy});
  await x.flush();await x.advance(6250);
  const ids=x.calls.map(c=>JSON.parse(c.init.body).clientId);
  assert.equal(ids.length,2);assert.match(ids[0],/^[0-9a-f]{32}$/);assert.equal(ids[0],ids[1]);
  assert.equal(x.storage.size,0);assert.equal(x.ctx.pendingBlessings.length,0);
});
test('late GET cannot replace an acknowledged POST',async()=>{
  let finish;
  const x=harness([()=>new Promise(r=>{finish=r}),ok]);
  const running=x.load();await x.flush();finish(Response.json({items:['过期']}));await running;
  assert.equal(x.ctx.sharedBlessings[0],'新年好');assert.deepEqual(x.waits(),[]);
});
