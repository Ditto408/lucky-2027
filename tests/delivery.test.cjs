// Run with node --test tests/delivery.test.cjs. All storage and network calls stay local.
'use strict';
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const repo=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(repo,file),'utf8').replace(/\r\n/g,'\n');
const app=read('app.js'),policy=read('worker/moderation.js');
const start=app.indexOf('  let policy=globalThis.blessingPolicy;');
const end=app.indexOf('\n  syncBlessingPool();',app.indexOf('  async function flushPendingBlessings('));
assert.ok(start>=0&&end>start);
const script=new vm.Script(policy+'\n'+app.slice(start,end)+'\nthis.state=()=>({flushingPending,feedLoading,feedRevision,refreshedAt})');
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
    navigator:{onLine:!opts.offline},pendingBlessings:[],flushingPending:false,
    lastSubmit:{text:queue.at(-1),revision:1},messageRevision:1,party:{hidden:false},$:()=>sent,
    myBlessings:[],sharedBlessings:[],feedLoading:false,pendingBlessKey:'pending',myBlessKey:'mine.v2',oldPersonalKey:'mine.v1',document:{hidden:false},
    BLESSING_API:'worker',defaultBlessings:[],sky:{setBlessings(){}},
    crypto:opts.legacy?undefined:require('node:crypto').webcrypto,
    localStorage:opts.blocked?{setItem:blocked,getItem:blocked}:{setItem:(k,v)=>opts.refuseJobs&&k.includes(".outbox.")?blocked():storage.set(k,v),getItem:k=>storage.get(k)||null,
      removeItem:opts.refuseRemoval?blocked:k=>storage.delete(k),key:i=>Array.from(storage.keys())[i],get length(){return storage.size}},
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
  for(const text of queue)ctx.lastSubmit.id=ctx.enqueueWish(text)?.id;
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
test('draws boot without any sky scripts and failed night assets can be retried in place',async()=>{
  const html=read('index.html'),boot=html.slice(html.indexOf('  (()=>{\n    const notice'),html.lastIndexOf('</script>'));
  const notice={querySelector:()=>({})},seen=[];
  class Image{complete=true;naturalWidth=50;getAttribute(){return ''}}
  let blocked=true,started=0,loadNight;
  const ctx=vm.createContext({Image,setTimeout,clearTimeout,document:{
    getElementById:()=>notice,querySelector:()=>new Image(),
    documentElement:{classList:{add(){}},style:{setProperty(){}}},
    createElement:()=>({remove(){}}),head:{append(el){
      if(el.href){el.sheet=true;el.onload();return}
      const name=el.src.split('?')[0];seen.push(name);
      if(blocked&&name==='./festival.js'){el.onerror();return}
      const globalName={'./app.js':'startLuckyGame','./capsules.js':'toyEngine','./sound.js':'gameSound',
        './worker/moderation.js':'blessingPolicy','./sky.js':'fireworkSky','./festival.js':'festivalActs',
        './wish-pool.js':'createWishPool'}[name];
      ctx[globalName]=name==='./app.js'?(_a,_b,_c,getNight)=>{started++;loadNight=getNight}:true;
      el.onload();
    }}
  }});
  ctx.window=ctx;
  vm.runInContext(boot,ctx);await tick();
  assert.equal(started,1);assert.equal(seen.includes('./sky.js'),false);
  await assert.rejects(loadNight(),/festival/);
  blocked=false;await loadNight();
  assert.equal(ctx.festivalActs,true);assert.equal(started,1);
  assert.equal(seen.filter(s=>s==='./sky.js').length,1);
});
test('a slow mobile download finishes once and moderation never blocks the first draw',async()=>{
  const html=read('index.html'),boot=html.slice(html.indexOf('  (()=>{\n    const notice'),html.lastIndexOf('</script>'));
  const reload={hidden:true},message={},notice={hidden:true,querySelector:s=>s==='button'?reload:message};
  const timers=new Map(),requests=[];
  let moderation,started=0,sprite,policyReady;
  class Image{
    constructor(){sprite=this}
    getAttribute(){return ''}
    set src(url){requests.push(url)}
  }
  const ctx=vm.createContext({Image,document:{
    getElementById:()=>notice,querySelector:()=>({complete:true,naturalWidth:50,getAttribute:()=>'ready.webp'}),
    documentElement:{classList:{add(){}},style:{setProperty(){}}},
    createElement:()=>({remove(){}}),head:{append(el){
      if(el.href)el.sheet=true;
      else if(el.src.includes('moderation')){moderation=el;return}
      else if(el.src.includes('app.js'))ctx.startLuckyGame=(_img,_art,_audio,_night,ready)=>{started++;policyReady=ready};
      else if(el.src.includes('sound'))ctx.gameSound=true;
      else ctx.toyEngine=true;
      el.onload();
    }}
  },setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout:fn=>timers.delete(fn)});
  ctx.window=ctx;
  vm.runInContext(boot,ctx);
  for(const [fn,ms] of [...timers])if(ms<=16000){fn();await tick()}
  assert.equal(started,0);assert.equal(reload.hidden,false);
  assert.deepEqual(requests,['./assets/cats.webp']);
  sprite.naturalWidth=50;sprite.onload();await tick();
  assert.equal(started,1);assert.equal(notice.hidden,true);
  ctx.blessingPolicy={};moderation.onload();
  assert.equal(await policyReady,ctx.blessingPolicy);assert.equal(started,1);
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
  ['contradictory error',Response.json({ok:true,error:'busy'})],
  ['contradictory moderation',Response.json({ok:true,moderated:true})],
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
  assert.deepEqual(Array.from(harness([],[],{storage:x.storage}).ctx.pendingBlessings,j=>j.text),['平安']);
  assert.equal(x.sent.textContent,'');
  assert.equal(x.ctx.pendingBlessings[0].attempts,0);
  await x.advance(6250);assert.equal(x.calls.length,2);assert.equal(x.ctx.pendingBlessings.length,0);
  assert.equal(x.ctx.state().feedRevision,1);assert.match(x.sent.textContent,/不重复发布/);
  assert.equal(x.ctx.sharedBlessings.length,1);assert.deepEqual(x.waits(),[]);
});
test('a second submission just after success waits only residual interval',async()=>{
  const x=harness([ok,ok]);await x.flush();assert.match(x.sent.textContent,/祝福已升空，正在飞向大家的夜空/);
  assert.equal(x.ctx.lastSubmit.published,true);
  await x.advance(1450);x.ctx.enqueueWish('快乐');await x.flush();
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
  await x.ctx.resumePending();assert.equal(x.ctx.pendingBlessings.length,0);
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
test('after reload the sender and a visitor draw each public wish once per round',async()=>{
  const mine=['春暖花开，秋来丰收','愿前方的路，处处有星光'];
  const others=Array.from({length:27},(_,i)=>'新年好事第'+(i+1)+'件');
  const sent=harness([Response.json({items:others}),ok,ok],mine);
  await sent.load();await sent.flush();await sent.advance(6250);
  const items=[mine[1],mine[0],...others];
  const visitor=new Map([[feedKey,sent.storage.get(feedKey)]]);
  const rounds=[];
  for(const storage of [sent.storage,visitor]){
    const page=harness([Response.json({items})],[],{storage});
    assert.deepEqual([...page.ctx.myBlessings],storage===sent.storage?items.slice(0,2):[]);
    vm.runInContext(read('wish-pool.js'),page.ctx);
    const pool=page.ctx.createWishPool(()=>.5);
    page.ctx.sky.setBlessings=pool.set;
    page.ctx.syncBlessingPool();
    const draw=automatic=>items.map(()=>pool.next(automatic));
    const cached=draw(true);
    assert.equal(await page.load(true),true);
    const refreshed=draw(false);
    for(const round of [cached,refreshed])assert.deepEqual(new Set(round),new Set(items));
    rounds.push([cached,refreshed]);
  }
  assert.deepEqual(rounds[0],rounds[1]);
});
test('client identifier is stable per browser, separate between browsers and sent only on POST',async()=>{
  const storage=new Map([[clientKey,'bad id']]);
  const a=harness([ok],undefined,{storage}),b=harness([ok],['另一个窗口'],{storage});
  const other=harness([ok]);
  await a.flush();await b.flush();await other.flush();
  const body=JSON.parse(a.calls[0].init.body);
  assert.match(body.clientId,/^[0-9a-f]{32}$/);
  assert.match(body.submissionId,/^[0-9a-f]{32}$/);
  assert.deepEqual(body,{text:'新年好',clientId:storage.get(clientKey),submissionId:body.submissionId});
  assert.equal(JSON.parse(b.calls[0].init.body).clientId,body.clientId);
  assert.notEqual(JSON.parse(b.calls[0].init.body).submissionId,body.submissionId);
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
test('a waiting or exhausted wish never blocks a later eligible wish',async()=>{
  const fail=()=>new Response(null,{status:503});
  const x=harness([fail,ok,fail,fail,fail,fail,ok],['第一条','第二条']);
  await x.flush();
  assert.equal(x.calls.length,2);assert.equal(x.ctx.myBlessings[0],'第二条');
  await x.advance(6250+6000+12000+24000);
  assert.equal(x.ctx.pendingBlessings[0].attempts,5);
  x.ctx.enqueueWish('第三条');await x.flush();
  assert.equal(x.ctx.myBlessings[0],'第三条');
  assert.equal(x.ctx.pendingBlessings.length,1);
});
test('only confirmed public text survives in the automatic personal pool',async()=>{
  const storage=new Map([['lucky-sheep-2027.my-blessings.v1','["联系我 13800138000"]']]);
  const x=harness([new Response(null,{status:422}),ok],['别收录我','幸福安康'],{storage});
  assert.ok(!x.ctx.enqueueWish('联系我 13800138000'));
  assert.equal(x.ctx.myBlessings.length,0);
  await x.flush();
  assert.deepEqual(Array.from(harness([],[],{storage}).ctx.myBlessings),['幸福安康']);
});
test('independent records survive concurrent tabs, legacy upgrade, cancellation and reload',async()=>{
  const storage=new Map([['pending','["第一条","联系我 13800138000"]']]);
  const a=harness([],[],{storage}),b=harness([],[],{storage});
  assert.equal(storage.has('pending'),false);
  assert.equal(a.ctx.pendingBlessings.length,1);
  const two=a.ctx.enqueueWish('第二条'),three=b.ctx.enqueueWish('第三条');
  const c=harness([ok],[],{storage});
  assert.equal(c.ctx.pendingBlessings.length,3);
  c.ctx.cancelPending(two.id);
  await c.flush();
  const d=harness([ok],[],{storage});
  assert.deepEqual(Array.from(d.ctx.pendingBlessings,j=>j.id),[three.id]);
  await d.flush();assert.equal(JSON.parse(d.calls[0].init.body).submissionId,three.id);
  await a.flush();assert.equal(a.calls.length,0);
});
test('retries reuse their submission ID across reload and a blocked store makes no durability promise',async()=>{
  const fail=()=>new Response(null,{status:503});
  const a=harness([fail]);await a.flush();
  const b=harness([ok],[],{storage:a.storage});await b.flush();
  assert.equal(JSON.parse(a.calls[0].init.body).submissionId,JSON.parse(b.calls[0].init.body).submissionId);
  const x=harness([fail,fail,fail,fail,fail],undefined,{blocked:true});await x.flush();
  await x.advance(45000);assert.doesNotMatch(x.sent.textContent,/下次进入/);
  assert.match(x.sent.textContent,/本页/);
});
test('a stale edge response is refreshed sooner than a fresh feed',async()=>{
  const x=harness([Response.json({items:['旧祝福']},{headers:{'X-Cache':'STALE'}}),Response.json({items:['最新祝福']})],[]);
  await x.load();await x.advance(15000);await x.load();
  assert.equal(x.ctx.sharedBlessings[0],'最新祝福');
});
test('explicit private mode and filtered text play once, bypass storage, queue, poster and replay',async()=>{
  for(const [text,privateMode] of [['愿你常欢喜',true],['联系我 13800138000',false]]){
    const x=harness([],[]),plays=[],elements={'private-wish':{checked:privateMode},'party-again':{focus(){}},sent:x.sent,'retry-wish':{}};
    Object.assign(x.ctx,{blessInput:{value:text},$:id=>elements[id],haptic(){},sound:null,setComposing(){},
      sky:{burstBlessing:s=>plays.push(s)}});
    vm.runInContext(app.slice(app.indexOf('  function cleanWish('),app.indexOf('  function finishSpin(')),x.ctx);
    x.ctx.submitBlessing();
    assert.deepEqual(plays,[text]);assert.equal(x.ctx.blessInput.value,'');
    assert.equal(x.ctx.pendingBlessings.length,0);assert.equal(x.ctx.myBlessings.length,0);
    assert.equal(x.storage.size,0);assert.equal(x.calls.length,0);
    assert.equal(elements['retry-wish'].hidden,true);assert.equal(x.ctx.lastSubmit.text,'');
  }
});
function draftForm(a,text){
  const plays=[],elements={'private-wish':{checked:false},'party-again':{focus(){}},sent:a.sent,'retry-wish':{}};
  Object.assign(a.ctx,{blessInput:{value:text,focus(){}},$:id=>elements[id],haptic(){},sound:null,setComposing(){},
    blessForm:{hidden:false},hint:{},updateInput(){},sky:{burstBlessing:s=>plays.push(s),setBlessings(){}}});
  vm.runInContext(app.slice(app.indexOf('  function cleanWish('),app.indexOf('  function finishSpin(')),a.ctx);
  return {plays,elements};
}
test('a full queue keeps the public draft for resubmission without local-only playback',async()=>{
  const a=harness([],Array.from({length:10},(_,i)=>'新年快乐第'+i+'天'),{offline:true});
  const text='愿你天天有好事',{plays}=draftForm(a,text);
  a.ctx.submitBlessing();
  assert.equal(a.ctx.blessInput.value,text);assert.match(a.ctx.hint.textContent,/已满/);
  assert.deepEqual(plays,[]);assert.equal(a.ctx.pendingBlessings.length,10);
  a.ctx.cancelPending(a.ctx.pendingBlessings[0].id);
  a.ctx.submitBlessing();await tick();
  assert.equal(a.ctx.pendingBlessings.at(-1).text,text);assert.deepEqual(plays,[text]);
});
test('recovering a missing public policy preserves the draft and waits for explicit submission',async()=>{
  const a=harness([Response.json({items:['新的一年']}),ok],[]);
  const text='愿你处处遇见美好',{plays}=draftForm(a,text);
  const real=a.ctx.blessingPolicy;
  vm.runInContext('policy=globalThis.blessingPolicy=undefined',a.ctx);
  let finish,loads=0;
  a.ctx.loadPolicy=()=>{loads++;return new Promise(r=>finish=r)};
  a.ctx.submitBlessing();a.ctx.submitBlessing();assert.equal(loads,1);
  finish(null);await tick();
  assert.equal(a.calls.length,0);assert.equal(a.storage.size,0);
  assert.equal(a.ctx.blessInput.value,text);assert.deepEqual(plays,[]);
  await a.advance(15000);assert.equal(loads,2);finish(real);await tick();
  assert.equal(a.calls.length,1);assert.equal(a.ctx.sharedBlessings[0],'新的一年');
  assert.equal(a.ctx.blessInput.value,text);assert.deepEqual(plays,[]);
  a.ctx.submitBlessing();await tick();assert.deepEqual(plays,[text]);
  assert.equal(a.calls[1].init.method,'POST');assert.equal(a.ctx.lastSubmit.published,true);
});
test('an explicit server delay survives reconnect, ordinary backoff resumes immediately',async()=>{
  const x=harness([new Response(null,{status:503}),ok]);await x.flush();
  await x.ctx.resumePending();assert.equal(x.calls.length,2);
  const y=harness([new Response(null,{status:503,headers:{'Retry-After':'45'}}),ok]);
  await y.flush();await y.ctx.resumePending();assert.deepEqual(y.waits(),[45000]);
});

const jobKey='lucky-sheep-2027.outbox.v2.';
const busy=(status=503,after='')=>new Response(null,{status,headers:{'Retry-After':after}});
test('clear history alone, stop all alone, or clear both preserve unrelated data',async()=>{
  for(const action of ['history','stop','all']){
    const storage=new Map([['mine.v2','["已发表"]'],['mine.v1','["旧版"]'],[clientKey,'e'.repeat(32)],['other','keep']]);
    const a=harness([ok],['还没发表'],{storage,offline:true});
    const result=a.ctx.manageRecords(action);
    assert.ok(result.ok);assert.equal(result.remaining,action==='history'?1:0);
    assert.equal(storage.get(clientKey),'e'.repeat(32));assert.equal(storage.get('other'),'keep');
    const b=harness([ok],[],{storage});
    assert.equal(b.ctx.myBlessings.length,action==='stop'?1:0);
    assert.equal(storage.has('mine.v1'),action==='stop');
    await b.flush();assert.equal(b.calls.length,action==='history'?1:0);
    if(action==='history')assert.deepEqual(JSON.parse(storage.get('mine.v2')),['还没发表']);
  }
});
test('late success and failure cannot undo cancellation, even with a new job and an old timer',async()=>{
  for(const result of [ok,()=>busy(429,'45')]){
    let finish;
    const a=harness([()=>new Promise(resolve=>finish=resolve),ok],['旧任务']);
    const sending=a.flush();await tick();
    const b=harness([],[],{storage:a.storage});
    assert.ok(b.ctx.manageRecords('all').ok);
    const next=b.ctx.enqueueWish('新任务');
    finish(result());await sending;await a.advance(60000);
    assert.equal(a.calls.filter(c=>JSON.parse(c.init.body).text==='旧任务').length,1);
    assert.ok(!a.ctx.lastSubmit.published);
    assert.ok(!a.ctx.myBlessings.includes('旧任务'));
    assert.ok(!a.storage.has('mine.v2')||!JSON.parse(a.storage.get('mine.v2')).includes('旧任务'));
    assert.ok(a.storage.has(jobKey+next.id)||a.ctx.myBlessings.includes('新任务'));
    assert.match(a.sent.textContent,/停止|清除/);
  }
});
test('cancelled retry never restarts after offline, storage events or refresh',async()=>{
  const a=harness([()=>busy()],['晚安']);await a.flush();
  const b=harness([],[],{storage:a.storage});b.ctx.manageRecords('all');
  await a.advance(60000);await a.ctx.resumePending();
  const reloaded=harness([],[],{storage:a.storage});await reloaded.flush();
  assert.equal(a.calls.length,1);assert.equal(reloaded.calls.length,0);
  assert.equal(a.ctx.pendingBlessings.length,0);
});
test('failed legacy migration and blocked writes never claim durable cleanup',()=>{
  const a=harness([],['新愿望'],{blocked:true});
  assert.equal(a.ctx.manageRecords('all').ok,false);assert.equal(a.ctx.pendingBlessings.length,0);
  const b=harness([],[],{storage:new Map([['pending','["未迁移"]']])});
  b.storage.set('pending','["未迁移"]');b.ctx.localStorage.removeItem=()=>{throw Error('denied')};
  assert.equal(b.ctx.manageRecords('all').ok,false);
  assert.equal(b.ctx.pendingBlessings.length,0);
});
for(const [kind,response,pattern,published] of [
  ['public',ok,/飞向大家/,true],['dedup',()=>Response.json({ok:true,deduplicated:true}),/不重复发布/,true],
  ['replay',()=>Response.json({ok:true,replayed:true}),/没有重复发布/,true],
  ['rejected',()=>Response.json({moderated:true,reason:'link_not_allowed'},{status:422}),/仅自己可见/,false],
  ['failed',()=>new Response(null,{status:400}),/未确认公开/,false],
  ['stop',null,/停止/,false]
])test('two pages synchronize the matching result once: '+kind,async()=>{
  const a=harness([()=>busy()],['跨页心愿']);await a.flush();
  const id=a.ctx.lastSubmit.id;let offered=0;a.ctx.lastSubmit.onPublish=()=>offered++;
  const b=harness(response?[response]:[],[],{storage:a.storage});
  if(response)await b.flush();else b.ctx.cancelPending(id);
  a.ctx.syncDelivery();a.ctx.syncDelivery();await a.advance(7000);
  assert.equal(a.calls.length,1);assert.equal(b.calls.length,response?1:0);
  assert.match(a.sent.textContent,pattern);assert.equal(a.ctx.pendingBlessings.length,0);
  assert.equal(!!a.ctx.lastSubmit.published,published);assert.equal(offered,Number(published));
  assert.equal(a.ctx.myBlessings.length,Number(published));
  for(const [k,v] of a.storage)if(![feedKey,'mine.v2'].includes(k))assert.ok(!v.includes('跨页心愿'));
  b.ctx.manageRecords('all');a.ctx.syncDelivery();
  assert.ok(!a.ctx.lastSubmit.published);assert.equal(a.ctx.myBlessings.length,0);
});
test('unrelated receipt and missing key never confirm last submit, even for identical text',async()=>{
  const a=harness([],['同样的字']);const missing=a.ctx.lastSubmit.id;a.storage.delete(jobKey+missing);
  const b=harness([ok],['同样的字'],{storage:a.storage});await b.flush();
  a.ctx.syncDelivery();assert.ok(!a.ctx.lastSubmit.published);
  assert.doesNotMatch(a.sent.textContent,/飞向大家/);
});
test('previous id never overwrites newer submission or private mode',async()=>{
  for(const current of [{text:'',ts:0},{id:'d'.repeat(32),text:'新提交',revision:2}]){
    const a=harness([],['旧提交']),b=harness([ok],[],{storage:a.storage});
    a.ctx.lastSubmit=current;a.sent.textContent='当前消息';await b.flush();a.ctx.syncDelivery();
    assert.equal(a.sent.textContent,'当前消息');assert.ok(!current.published);
  }
});
test('a previously restored job cannot race the first sender even before a storage event',async()=>{
  let finish;const a=harness([()=>new Promise(r=>finish=r)],['一路有光']);
  const b=harness([ok],[],{storage:a.storage});const request=a.flush();await tick();await b.flush();
  assert.equal(b.calls.length,0);
  finish(ok());await request;await b.advance(9000);
  assert.equal(b.calls.length,0);assert.equal(b.ctx.pendingBlessings.length,0);
});
test('two pending responses for the same id converge without a second history entry',async()=>{
  let finish;const a=harness([()=>new Promise(r=>finish=r)],['一路有光']);
  // Simulate a storage failure so concurrent responses are still possible.
  const write=a.ctx.localStorage.setItem;
  a.ctx.localStorage.setItem=(key,value)=>{
    if(key.startsWith(waitKey))throw Error('quota');
    write(key,value);
  };
  const b=harness([ok],[],{storage:a.storage});const request=a.flush();await tick();await b.flush();
  assert.equal(b.calls.length,1);
  finish(busy());await request;
  assert.equal(a.ctx.pendingBlessings.length,0);assert.equal(a.ctx.lastSubmit.published,true);
  assert.deepEqual([...a.ctx.myBlessings],['一路有光']);assert.deepEqual(a.waits(),[]);
});
test('429 deadline survives refresh, manual and reconnect attempts, with stable submission id',async()=>{
  const a=harness([()=>busy(429,'45')]);await a.flush();
  const b=harness([ok],[],{storage:a.storage});await b.advance(15000);await b.ctx.resumePending();
  assert.deepEqual(b.waits(),[30000]);assert.equal(b.calls.length,0);
  await b.advance(29000);await b.ctx.resumePending();assert.equal(b.calls.length,0);
  await b.advance(1000);assert.equal(b.calls[0].at,now0+45000);
  assert.equal(JSON.parse(b.calls[0].init.body).submissionId,JSON.parse(a.calls[0].init.body).submissionId);
});
test('429 constrains the same client even after cancellation, but a 503 delays only that id',async()=>{
  const a=harness([()=>busy(429,'45')]);await a.flush();
  const b=harness([ok],[],{storage:a.storage});b.ctx.manageRecords('stop');b.ctx.enqueueWish('另一条');
  await b.flush();assert.equal(b.calls.length,0);await b.advance(45000);assert.equal(b.calls.length,1);
  const c=harness([()=>busy(503,new Date(now0+45000).toUTCString())]);await c.flush();
  const d=harness([ok,ok],['另一条'],{storage:c.storage});await d.flush();
  assert.equal(JSON.parse(d.calls[0].init.body).text,'另一条');await d.advance(45000);
  assert.equal(JSON.parse(d.calls[1].init.body).text,'新年好');
});
test('pending in an existing tab observes a remote deadline before sending',async()=>{
  const a=harness([()=>busy(503,'45')]),b=harness([ok],[],{storage:a.storage});
  await a.flush();await b.flush();assert.equal(b.calls.length,0);assert.deepEqual(b.waits(),[45000]);
  await b.advance(45000);assert.equal(b.calls.length,1);
});
for(const state of ['closed','cancelled','delivered'])test('a visible tab backs up the sender timer: '+state,async()=>{
  const storage=new Map();
  const a=harness([state==='delivered'?ok:()=>busy(503,'6')],[],{storage});
  const b=harness([ok],[],{storage});
  let notify;
  b.ctx.collectionKey='collection';
  b.ctx.window={addEventListener(type,fn){if(type==='storage')notify=key=>fn({key})}};
  vm.runInContext(app.slice(app.indexOf("  window.addEventListener('storage',"),app.indexOf("  window.addEventListener('popstate',")),b.ctx);
  const job=a.ctx.enqueueWish('一路平安');
  notify(jobKey+job.id);
  assert.equal(b.calls.length,0);
  await a.flush();assert.ok(a.calls[0].init.keepalive);
  notify(state==='delivered'?jobKey+job.id:'lucky-sheep-2027.wait.v1.'+job.id);
  if(state==='cancelled'){a.ctx.cancelPending(job.id);notify(jobKey+job.id)}
  await b.advance(5999);assert.equal(b.calls.length,0);
  await b.advance(1001);
  if(state==='closed')assert.deepEqual(JSON.parse(b.calls[0].init.body),JSON.parse(a.calls[0].init.body));
  await b.advance(60000);
  assert.equal(b.calls.length,state==='closed'?1:0);
  assert.equal(b.ctx.pendingBlessings.length,0);
});
test('visible feed schedules from response and uses residual TTL without overlapping or rearming after leave',async()=>{
  const fresh=()=>Response.json({items:['平安']});let release;
  const x=harness([()=>new Promise(r=>release=r),fresh,fresh],[]);
  x.ctx.refreshWhileVisible();await x.advance(250);release(fresh());await tick();
  await x.advance(12750);x.ctx.refreshWhileVisible();x.ctx.refreshWhileVisible();
  await x.advance(2249);assert.equal(x.calls.length,1);await x.advance(1);assert.equal(x.calls.length,2);
  x.ctx.document.hidden=true;x.ctx.refreshWhileVisible();await x.advance(125000);
  assert.equal(x.calls.length,2);
  x.ctx.document.hidden=false;x.ctx.refreshWhileVisible();await tick();assert.equal(x.calls.length,3);
  let late;const y=harness([()=>new Promise(r=>late=r)],[]);
  y.ctx.refreshWhileVisible();y.ctx.refreshWhileVisible(true);y.ctx.party.hidden=true;
  late(fresh());await tick();await y.advance(125000);assert.equal(y.calls.length,1);assert.deepEqual(y.waits(),[]);
});
test('a stale feed and a failed refresh retain the last good text and back off',async()=>{
  const a=harness([Response.json({items:['保留我']},{headers:{'X-Cache':'STALE'}}),()=>busy(),()=>busy(),()=>Response.json({items:['新祝福']})],[]);
  a.ctx.refreshWhileVisible();await tick();await a.advance(11999);assert.equal(a.calls.length,1);
  await a.advance(1);assert.equal(a.calls.length,2);assert.equal(a.ctx.sharedBlessings[0],'保留我');
  await a.advance(4999);assert.equal(a.calls.length,2);
  await a.advance(1);assert.equal(a.calls.length,3);
  await a.advance(9999);assert.equal(a.calls.length,3);assert.equal(a.ctx.sharedBlessings[0],'保留我');
  await a.advance(1);assert.equal(a.ctx.sharedBlessings[0],'新祝福');
  assert.deepEqual(a.waits(),[15000]);
});

test('a first public read failure honors Retry-After, even across a reconnect',async()=>{
  const a=harness([()=>busy(503,'9'),()=>Response.json({items:['重逢']})],[]);
  await a.ctx.refreshWhileVisible(true);await a.advance(1000);await a.ctx.refreshWhileVisible(true);
  await a.advance(7999);assert.equal(a.calls.length,1);
  await a.advance(1);assert.equal(a.calls.length,2);assert.equal(a.ctx.sharedBlessings[0],'重逢');
});

test('server deadline wins over stale storage notices and does not leak to unrelated jobs',async()=>{
  const a=harness([()=>busy(503,'45'),ok]);await a.flush();
  const job=a.ctx.pendingBlessings[0],key=[...a.storage.keys()].find(k=>k.includes('.wait.'));
  assert.deepEqual(JSON.parse(a.storage.get(key)),{serverUntil:now0+45000});
  await a.advance(15000);a.storage.set(key,JSON.stringify({serverUntil:now0+17000}));
  a.ctx.syncDelivery();a.ctx.retryJob(job);await a.flush();
  await a.advance(29000);assert.equal(a.calls.length,1);
  await a.advance(1000);assert.equal(a.calls.length,2);assert.ok(!a.storage.has(key));
  assert.equal(a.calls[1].at-now0,45000);
});
test('deadline fallback for invalid or expired dates, bounded seconds and storage refusal',async()=>{
  for(const [after,ms] of [['-123',3000],['invalid',3000],[new Date(now0-1000).toUTCString(),3000],['3601',3600000]]){
    const a=harness([()=>busy(503,after)]);await a.flush();assert.deepEqual(a.waits(),[ms]);
  }
  const b=harness([()=>busy(429,'45'),ok],undefined,{blocked:true});await b.flush();
  await b.advance(15000);await b.ctx.resumePending();assert.deepEqual(b.waits(),[30000]);
  await b.advance(30000);assert.equal(b.calls.length,2);
});
test('a stopped job cannot be restored from a failed deletion when the status cache ages out',async()=>{
  const a=harness([],['不再公开']);
  const remove=a.ctx.localStorage.removeItem;
  a.ctx.localStorage.removeItem=k=>{if(k.startsWith(jobKey))throw Error('no delete');remove(k)};
  assert.equal(a.ctx.manageRecords('stop').ok,false);
  await a.advance(86400001);a.ctx.syncDelivery();assert.equal(a.ctx.pendingBlessings.length,0);
});
test('history clear revokes a displayed confirmation even when the reset marker cannot be written',async()=>{
  const a=harness([ok]);await a.flush();assert.ok(a.ctx.lastSubmit.published);
  const b=harness([],[],{storage:a.storage});b.ctx.localStorage.setItem=()=>{throw Error('quota')};
  assert.equal(b.ctx.manageRecords('history').ok,false);a.ctx.syncDelivery();
  assert.ok(!a.ctx.lastSubmit.published);assert.deepEqual([...a.ctx.myBlessings],[]);
});
test('retrying a fresh public duplicate still requires a receipt for this submission',async()=>{
  const a=harness([()=>busy()],[]);
  const x=a.ctx,plays=[],els={'private-wish':{checked:false},'party-again':{focus(){}},sent:a.sent,'retry-wish':{}};
  Object.assign(x,{blessInput:{value:'同文在公共列表'},$:id=>els[id],haptic(){},sound:null,setComposing(){},
    sky:{burstBlessing:s=>plays.push(s),setBlessings(){}},sharedBlessings:['同文在公共列表']});
  vm.runInContext('refreshedAt=Date.now();\n'+app.slice(app.indexOf('  function cleanWish('),app.indexOf('  function finishSpin(')),x);
  x.submitBlessing();await tick();assert.equal(plays.length,1);assert.equal(a.calls.length,1);
  assert.ok(!x.lastSubmit.published);assert.equal(x.myBlessings.length,0);
});

test('stopping in another tab also disarms a legacy job whose migration could not be saved',async()=>{
  const storage=new Map([['pending','["旧格式心愿"]']]);
  const a=harness([ok],[],{storage,refuseJobs:true});
  assert.equal(a.ctx.pendingBlessings[0].saved,false);
  const b=harness([],[],{storage});
  assert.ok(b.ctx.manageRecords('all').ok);
  await a.ctx.resumePending();assert.equal(a.calls.length,0);assert.equal(a.ctx.pendingBlessings.length,0);
});
test('a failed legacy deletion cannot cause a second migration of a stopped wish',async()=>{
  const storage=new Map([['pending','["旧待发"]']]);
  const a=harness([],[],{storage,refuseRemoval:true});
  assert.equal(a.ctx.manageRecords('stop').ok,false);
  const b=harness([ok],[],{storage});await b.flush();
  assert.equal(b.calls.length,0);assert.equal(b.ctx.pendingBlessings.length,0);
});
test('lock service unavailable falls back to the same guarded id and deadline',async()=>{
  const a=harness([ok]);const id=a.ctx.lastSubmit.id;
  a.ctx.navigator.locks={request:async()=>{throw Error('denied')}};
  await a.flush();assert.equal(a.calls.length,1);assert.ok(a.ctx.lastSubmit.published);
  assert.equal(JSON.parse(a.calls[0].init.body).submissionId,id);
});

test('reconnect during a failing GET refreshes once after the failed request settles',async()=>{
  let finish;
  const a=harness([()=>new Promise(r=>finish=r),()=>Response.json({items:['重连成功']})],[]);
  const first=a.ctx.refreshWhileVisible();
  const joined=a.ctx.refreshWhileVisible(true),again=a.ctx.refreshWhileVisible(true);
  assert.equal(a.calls.length,1);finish(busy());await Promise.all([first,joined,again]);
  assert.equal(a.calls.length,2);assert.equal(a.ctx.sharedBlessings[0],'重连成功');
  assert.deepEqual(a.waits(),[15000]);
});

// Receiver is open before the first POST. Forward only storage changes, never
// a focus, reload or reconnect that would itself restart delivery.
function watchDelivery(page){
  let notify;
  page.ctx.collectionKey='collection';
  page.ctx.window={addEventListener(type,fn){if(type==='storage')notify=key=>fn({key})}};
  vm.runInContext(app.slice(app.indexOf("  window.addEventListener('storage',"),app.indexOf("  window.addEventListener('popstate',")),page.ctx);
  return notify;
}
const waitKey='lucky-sheep-2027.wait.v1.';
for(const state of ['sending','backoff']){
  test('a sleeping tab honors takeover of an unsent second wish during '+state,async()=>{
    const storage=new Map(),a=harness([ok,ok],[],{storage});
    let release;
    const b=harness([state==='sending'?()=>new Promise(r=>release=r):()=>busy()],[],{storage});
    const notify=watchDelivery(b);
    a.ctx.enqueueWish('第一句');const second=a.ctx.enqueueWish('第二句');
    await a.flush();notify(jobKey+second.id);
    await b.advance(8500);
    assert.equal(b.calls.length,1);
    // Wake the sender before its queued storage events have run.
    a.ctx.Date.now=()=>now0+8501;
    await a.flush();assert.equal(a.calls.length,1);
    if(release){release(ok());await tick()}
  });
}
test('an eligible backup never resends a different paused wish',async()=>{
  const storage=new Map(),fail=()=>busy();
  const a=harness([fail,fail,fail,fail,fail,()=>busy(503,'6')],[],{storage});
  const b=harness([ok,ok],[],{storage}),notify=watchDelivery(b);
  const paused=a.ctx.enqueueWish('暂时停下');await a.flush();await a.advance(45000);
  assert.equal(paused.attempts,5);
  await b.advance(45000);notify(waitKey+paused.id);
  const live=a.ctx.enqueueWish('请送达');await a.flush();notify(waitKey+live.id);
  await b.advance(60000);
  assert.deepEqual(b.calls.map(c=>JSON.parse(c.init.body).submissionId),[live.id]);
  assert.equal(b.ctx.pendingBlessings[0].id,paused.id);
});
test('without Web Locks a slow retry remains owned until its response or timeout',async()=>{
  const storage=new Map();let resolve;
  const a=harness([()=>busy(),()=>new Promise(r=>resolve=r)],[],{storage});
  const b=harness([ok],[],{storage}),notify=watchDelivery(b);
  const job=a.ctx.enqueueWish('愿你事事顺意');
  await a.flush();notify(waitKey+job.id);
  await a.advance(3000);await b.advance(3000);
  assert.equal(a.calls.length,2);
  // Even before the next storage event, check the latest state before sending.
  await b.advance(4000);assert.equal(b.calls.length,0);
  resolve(ok());await tick();notify(jobKey+job.id);
  await b.advance(30000);assert.equal(b.calls.length,0);
});
test('a second tab submitting its own wish respects the first tab’s exponential backoff',async()=>{
  const storage=new Map();
  const a=harness([()=>busy(),()=>busy()],[],{storage});
  const b=harness([ok,ok],[],{storage}),notify=watchDelivery(b);
  const remote=a.ctx.enqueueWish('旧心愿');
  await a.flush();await a.advance(3000);await b.advance(3000);notify(waitKey+remote.id);
  const local=b.ctx.enqueueWish('新心愿');await b.flush();
  assert.equal(JSON.parse(b.calls[0].init.body).submissionId,local.id);
  await b.advance(8000);
  assert.equal(b.calls.length,2);
  assert.equal(JSON.parse(b.calls[1].init.body).submissionId,remote.id);
  assert.ok(b.calls[1].at>=now0+9000);
});
test('automatic handoff shares one five-attempt budget across senders',async()=>{
  const storage=new Map(),fail=()=>busy();
  const a=harness([fail,fail,fail],[],{storage}),b=harness(Array(6).fill(fail),[],{storage});
  const notify=watchDelivery(b),job=a.ctx.enqueueWish('雨过天晴');
  await a.flush();await a.advance(9000);await b.advance(9000);notify(waitKey+job.id);
  await b.advance(120000);
  assert.equal(a.calls.length,3);
  assert.equal(b.calls.length,2);
  assert.ok(b.calls[0].at>=now0+21000);
  assert.ok(b.calls[1].at>=b.calls[0].at+24000);
  assert.equal(b.ctx.pendingBlessings[0].nextAt,Infinity);
});
test('a suspended sender waking during backup cannot race or shorten the new backoff',async()=>{
  const storage=new Map();let finish;
  const a=harness([()=>busy(),ok],[],{storage});
  const b=harness([()=>new Promise(r=>finish=r)],[],{storage}),notify=watchDelivery(b);
  const job=a.ctx.enqueueWish('春日安好');await a.flush();notify(waitKey+job.id);
  await b.advance(3500);assert.equal(b.calls.length,1);
  // The old tab wakes before queued storage events run.
  await a.advance(4000);assert.equal(a.calls.length,1);
  const c=harness([ok],[],{storage});await c.advance(4000);await c.flush();
  assert.equal(c.calls.length,0);
  finish(busy());await tick();notify(waitKey+job.id);
  await a.advance(5000);assert.equal(a.calls.length,1);
  await a.advance(3000);assert.equal(a.calls.length,2);
  assert.equal(JSON.parse(a.calls[1].init.body).submissionId,job.id);
});
test('a remote 429 gates every job even if the limited job is cancelled',async()=>{
  const storage=new Map(),a=harness([()=>busy(429,'12')],[],{storage});
  const b=harness([ok],[],{storage}),notify=watchDelivery(b);
  const blocked=a.ctx.enqueueWish('先等等');await a.flush();notify(waitKey+blocked.id);
  a.ctx.cancelPending(blocked.id);notify(jobKey+blocked.id);
  const mine=b.ctx.enqueueWish('下一条');await b.flush();
  await b.advance(11999);assert.equal(b.calls.length,0);
  await b.advance(1);assert.equal(b.calls.length,1);
  assert.equal(JSON.parse(b.calls[0].init.body).submissionId,mine.id);
});
test('a failed wait update cannot turn our own in-flight marker into endless retries',async()=>{
  const a=harness(Array(20).fill(()=>busy()));
  const write=a.ctx.localStorage.setItem;
  a.ctx.localStorage.setItem=(key,value)=>{
    if(key.startsWith(waitKey)&&!JSON.parse(value).sendingUntil)throw Error('quota');
    write(key,value);
  };
  await a.flush();await a.advance(90000);
  assert.equal(a.calls.length,5);
  assert.equal(a.ctx.pendingBlessings[0].nextAt,Infinity);
});
test('a backup coming online does not cancel the active sender’s ordinary delay',async()=>{
  const storage=new Map(),a=harness([()=>busy()],[],{storage}),b=harness([ok],[],{storage});
  const notify=watchDelivery(b),job=a.ctx.enqueueWish('重逢');
  await a.flush();notify(waitKey+job.id);
  await b.ctx.resumePending();await b.advance(2999);
  assert.equal(b.calls.length,0);await b.advance(1001);
  assert.equal(b.calls.length,1);
  assert.equal(JSON.parse(b.calls[0].init.body).submissionId,job.id);
});

const feedReply=(wish='星光满天',cache='MISS')=>Response.json({items:[wish]},{headers:{'X-Cache':cache}});
test('an overlapping publication preserves the feed Retry-After for other tabs too',async()=>{
  let release;
  const storage=new Map(),a=harness([()=>new Promise(r=>release=r),ok,()=>feedReply()],[],{storage});
  const read=a.ctx.refreshWhileVisible('enter');
  a.ctx.enqueueWish('送你漫天星辰');await a.flush();
  release(busy(503,'23'));await read;
  assert.equal(a.ctx.sharedBlessings[0],'送你漫天星辰');
  const peer=harness([()=>feedReply()],[],{storage});
  await peer.ctx.refreshWhileVisible(true);await peer.advance(22999);
  assert.equal(peer.calls.length,0);
  await a.advance(22999);assert.equal(a.calls.length,2);
  await a.advance(1);assert.equal(a.calls.length,3);
});
test('sky re-entry reuses a recent feed but checks again after five seconds',async()=>{
  const a=harness([()=>feedReply(),()=>feedReply('刚来的祝福')],[]);
  await a.ctx.refreshWhileVisible('enter');
  a.ctx.party.hidden=true;a.ctx.stopFeed();await a.advance(5000);
  a.ctx.party.hidden=false;await a.ctx.refreshWhileVisible('enter');
  assert.equal(a.calls.length,1);assert.deepEqual(a.waits(),[10000]);
  a.ctx.party.hidden=true;a.ctx.stopFeed();await a.advance(1);
  a.ctx.party.hidden=false;await a.ctx.refreshWhileVisible('enter');
  assert.equal(a.calls.length,2);assert.equal(a.ctx.sharedBlessings[0],'刚来的祝福');
  assert.deepEqual(a.waits(),[15000]);
});
test('returning to the sky does not reset the public feed failure deadline',async()=>{
  const a=harness([()=>busy(),()=>busy(),()=>feedReply()],[]);
  await a.ctx.refreshWhileVisible('enter');
  for(let i=0;i<4;i++){
    a.ctx.document.hidden=true;await a.ctx.refreshWhileVisible();await a.advance(1000);
    a.ctx.document.hidden=false;await a.ctx.refreshWhileVisible('enter');
  }
  assert.equal(a.calls.length,1);await a.advance(1000);assert.equal(a.calls.length,2);
  a.ctx.party.hidden=true;a.ctx.stopFeed();await a.advance(7000);
  a.ctx.party.hidden=false;await a.ctx.refreshWhileVisible('enter');
  await a.advance(2999);assert.equal(a.calls.length,2);await a.advance(1);
  assert.deepEqual(a.calls.map(c=>c.at-now0),[0,5000,15000]);
  assert.equal(a.ctx.sharedBlessings[0],'星光满天');
});
test('offline public reads pause until reconnect, including previously scheduled polls',async()=>{
  const a=harness([()=>feedReply(),()=>feedReply('重连平安')],[],{offline:true});
  await a.ctx.refreshWhileVisible('enter');await a.advance(120000);
  assert.equal(a.calls.length,0);
  a.ctx.navigator.onLine=true;await a.ctx.refreshWhileVisible(true);
  assert.equal(a.calls.length,1);
  a.ctx.navigator.onLine=false;await a.advance(120000);
  assert.equal(a.calls.length,1);
  a.ctx.navigator.onLine=true;await a.ctx.refreshWhileVisible(true);
  assert.equal(a.calls.length,2);assert.equal(a.ctx.sharedBlessings[0],'重连平安');
});
test('reconnect can bypass ordinary feed backoff but re-entry respects a server deadline',async()=>{
  const a=harness([()=>busy(),()=>busy(503,'18'),()=>feedReply()],[]);
  await a.ctx.refreshWhileVisible('enter');await a.advance(1000);
  await a.ctx.refreshWhileVisible(true);assert.equal(a.calls.length,2);
  await a.advance(6000);await a.ctx.refreshWhileVisible('enter');
  await a.advance(11999);assert.equal(a.calls.length,2);
  await a.advance(1);assert.equal(a.calls.length,3);
});

// No storage events here: each queued reader has to re-check the snapshot
// after acquiring the lock, even if no notification has reached it yet.
test('three visible windows share one public read per interval through Web Locks',async()=>{
  const storage=new Map(),tails=new Map();
  const locks={request(name,...args){
    const next=Promise.resolve(tails.get(name)).then(()=>args.at(-1)({name,mode:'exclusive'}));
    tails.set(name,next);return next;
  }};
  const pages=Array.from({length:3},()=>{
    const a=harness(Array(5).fill(()=>feedReply()),[],{storage});
    a.ctx.navigator.locks=locks;return a;
  });
  await Promise.all(pages.map(p=>p.ctx.refreshWhileVisible('enter')));
  assert.equal(pages.flatMap(p=>p.calls).length,1);
  for(const p of pages)assert.equal(p.ctx.sharedBlessings[0],'星光满天');
  for(let i=1;i<=3;i++)await Promise.all(pages.map(p=>p.advance(15000)));
  assert.deepEqual(pages.flatMap(p=>p.calls.map(c=>c.at-now0)).sort((a,b)=>a-b),[0,15000,30000,45000]);
});
test('denied locks and unavailable storage still allow a visible window to refresh',async()=>{
  const a=harness([()=>feedReply(),()=>feedReply('繁花似锦')],[],{blocked:true});
  a.ctx.navigator.locks={request:async()=>{throw Error('denied')}};
  await a.ctx.refreshWhileVisible('enter');await a.advance(15000);
  assert.equal(a.calls.length,2);assert.equal(a.ctx.sharedBlessings[0],'繁花似锦');
});
test('a slow unlocked GET cannot overwrite a newer snapshot from a second window',async()=>{
  const storage=new Map();let release;
  const a=harness([()=>new Promise(r=>release=r)],[],{storage});
  const b=harness([()=>feedReply('新来的祝福')],[],{storage});
  const running=a.ctx.refreshWhileVisible('enter');await tick();
  await b.advance(1000);await b.ctx.refreshWhileVisible('enter');
  const newer=storage.get(feedKey);
  await a.advance(2000);release(feedReply('旧的祝福'));await running;
  assert.equal(storage.get(feedKey),newer);
  assert.equal(a.ctx.sharedBlessings[0],'新来的祝福');
});
test('a public cache storage event updates the other sky without writing back or fetching',async()=>{
  const storage=new Map(),a=harness([()=>feedReply()],[],{storage}),b=harness([],[],{storage});
  const notify=watchDelivery(b);let shown,writes=0;
  b.ctx.sky.setBlessings=items=>{shown=items[0]};
  const write=b.ctx.localStorage.setItem;
  b.ctx.localStorage.setItem=(key,value)=>{if(key===feedKey)writes++;write(key,value)};
  await a.ctx.refreshWhileVisible('enter');notify(feedKey);await tick();
  assert.equal(shown,'星光满天');assert.equal(b.ctx.sharedBlessings[0],shown);
  assert.equal(writes,0);assert.equal(b.calls.length,0);
});
test('STALE cannot displace a known fresh public reply while the next poll recovers',async()=>{
  const a=harness([()=>feedReply(),()=>feedReply('过期的天空','STALE'),()=>feedReply('新年安康')],[]);
  await a.ctx.refreshWhileVisible();await a.advance(15000);
  assert.equal(a.calls.length,2);assert.equal(a.ctx.sharedBlessings[0],'星光满天');
  assert.deepEqual(JSON.parse(a.storage.get(feedKey)).items,['星光满天']);
  await a.advance(15000);assert.equal(a.ctx.sharedBlessings[0],'新年安康');
});
test('overlapping visibility and restored-page events coalesce, and offline stops polling',async()=>{
  const a=harness(Array(3).fill(()=>feedReply()),[]),events={};
  a.ctx.document.addEventListener=(name,fn)=>events[name]=fn;
  a.ctx.window={addEventListener:(name,fn)=>events[name]=fn};
  vm.runInContext(app.slice(app.indexOf("  document.addEventListener('visibilitychange',"),
    app.indexOf("  window.addEventListener('storage',")),a.ctx);
  await a.ctx.refreshWhileVisible('enter');
  a.ctx.document.hidden=true;events.visibilitychange();await a.advance(7000);
  a.ctx.document.hidden=false;events.visibilitychange();events.pageshow({persisted:true});await tick();
  assert.deepEqual(a.calls.map(c=>c.at-now0),[0,7000]);assert.deepEqual(a.waits(),[15000]);
  a.ctx.navigator.onLine=false;events.offline();assert.deepEqual(a.waits(),[]);await a.advance(60000);
  a.ctx.navigator.onLine=true;events.online();await tick();
  assert.deepEqual(a.calls.map(c=>c.at-now0),[0,7000,67000]);
});
test('an older cache notification does not suppress a newer unlocked GET still in flight',async()=>{
  const storage=new Map();let first,second;
  const a=harness([()=>new Promise(r=>first=r)],[],{storage});
  const b=harness([()=>new Promise(r=>second=r)],[],{storage}),notify=watchDelivery(b);
  const earlier=a.ctx.refreshWhileVisible('enter');
  await Promise.all([a.advance(1000),b.advance(1000)]);
  const later=b.ctx.refreshWhileVisible('enter');
  await Promise.all([a.advance(1000),b.advance(1000)]);
  first(feedReply('先前的心愿'));await earlier;notify(feedKey);await tick();
  second(feedReply('后来居上'));await later;
  assert.equal(b.ctx.sharedBlessings[0],'后来居上');
  assert.deepEqual(JSON.parse(storage.get(feedKey)).items,['后来居上']);
});
test('a peer publication keeps the latest feed and does not extend the GET deadline',async()=>{
  const storage=new Map(),a=harness([()=>feedReply()],[],{storage}),b=harness([ok],[],{storage});
  const notify=watchDelivery(a);
  await a.ctx.refreshWhileVisible('enter');await Promise.all([a.advance(2000),b.advance(2000)]);
  // The sender missed the first storage event and has no local copy of that GET.
  b.ctx.enqueueWish('新年安康');await b.flush();notify(feedKey);await tick();
  assert.deepEqual([...a.ctx.sharedBlessings],['新年安康','星光满天']);
  assert.equal(a.calls.length,1);assert.deepEqual(a.waits(),[13000]);
});
