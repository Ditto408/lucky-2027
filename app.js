function startLuckyGame(spriteImg,getArt,audio,getNight,moderation,loadPolicy){
  'use strict';
  const $=id=>document.getElementById(id);
  // The Worker owns both public reads and writes.
  const BLESSING_API='https://lucky-2027-blessing.481916424.workers.dev/';
  const cards=[
    ['暴富咩','财运','钱包吃撑了','愿你今年数钱数到手酸'],
    ['好眠咩','好梦','被窝批准了','愿你闹钟响前自然醒，\n醒来发现今天还放假。'],
    ['锦鲤咩','手气','好运插队了','愿你抢票不用候补，\n喜欢的事，次次都有下文。'],
    ['下班咩','自由','到点就溜了','愿你烦恼已读不回，\n快乐准时下班来接你。'],
    ['贴贴咩','人缘','爱有回音了','愿你发的每一句“在吗”，\n都能等到一句“楼下见”。'],
    ['醒狮咩','隐藏款','好事全包了','愿你有钱、有闲、有人惦记，\n偶尔躺平，照样闪闪发光！']
  ];
  const posterThemes=[
    null,
    {bg:['#8a7fe0','#5546b8','#251a52'],card:['#fbf7ff','#ebe1ff','#d5c2ff'],out:'#6a55c7',inner:'#c4b0f5',badge:'#6552c2',title:'#5537b8',titleShadow:'#dcd0ff',ray:'rgba(169,153,255,.5)',ink:'#3f3170',foot:'#4f3b9c',dash:'#b9a7f0'},
    {bg:['#5fd6c4','#128c82','#064944'],card:['#f2fffb','#cdf5eb','#9fe6d4'],out:'#0e8d83',inner:'#8fe3cf',badge:'#0e8d83',title:'#0b7168',titleShadow:'#bcffee',ray:'rgba(79,214,198,.5)',ink:'#0e4a45',foot:'#0c6a62',dash:'#86ddcb'},
    {bg:['#a8e36a','#5d9a27','#2a4a0f'],card:['#f5ffec','#dff7c2','#bfeb94'],out:'#5d9a27',inner:'#c1e68f',badge:'#5d9a27',title:'#3f7712',titleShadow:'#dcffb8',ray:'rgba(155,227,90,.5)',ink:'#2f5710',foot:'#4a7d1c',dash:'#b7e07f'},
    {bg:['#ff8fb7','#c13a75','#5c1234'],card:['#fff5fa','#ffdcea','#ffbcd6'],out:'#cc3d79',inner:'#ffb8d3',badge:'#cc3d79',title:'#b52260',titleShadow:'#ffd3e4',ray:'rgba(255,155,195,.5)',ink:'#6b1737',foot:'#9e2b5b',dash:'#f3a9c4'}
  ];
  const defaultBlessings=[
    '好事正在赶来的路上','羊年行大运，好事连连来','三阳开泰，万事顺遂','洋洋得意，烦恼全清零',
    '财运滚滚来，开心每一天','睡个好觉，醒来就有好消息','吉羊送福，平安喜乐','所愿皆成，前程似锦',
    '好运常伴，健康无忧','2027 稳稳幸福，天天开心'
  ];
  const collectionKey='lucky-sheep-2027.collection.v2';
  let collectionSnapshot;
  const found=new Set();
  let bag=[], unlockedParty=false,premierePending=false;
  const myBlessKey='lucky-sheep-2027.my-blessings.v2';
  const oldPersonalKey='lucky-sheep-2027.my-blessings.v1';
  const pendingBlessKey='lucky-sheep-2027.pending-blessings.v1';
  const urlParams=new URLSearchParams(location.search);
  if(urlParams.has('reset')||urlParams.has('fresh')){
    try{
      urlParams.delete('reset');urlParams.delete('fresh');
      const qs=urlParams.toString();
      history.replaceState(null,'',location.pathname+(qs?'?'+qs:'')+location.hash);
    }catch{}
  }
  let myBlessings=[], pendingBlessings=[];
  let sharedBlessings=[], feedLoading=false, flushingPending=false, lastSubmit={text:'',ts:0};

  let rolling=false, last, focusBefore, timer, copyTimer, saveTimer, resetTimer, currentId=null, resetArmed=false;
  let cardRevision=0, messageRevision=0;
  const stage=$('stage'),machine=$('machine'),button=$('spin');
  // Sound may arrive after the game is ready. Never block a draw on audio.
  let sound;
  const controls=[$('music'),$('party-music')];
  audio.then(setup=>{
    if(setup)sound=setup(controls);
  }).catch(()=>{}).then(()=>{
    if(!sound)for(const control of controls){
      control.disabled=true;
      control.setAttribute('aria-pressed','false');
      control.setAttribute('aria-label','音乐暂不可用');
      control.title='音乐暂不可用';
    }
  });
  const album=$('album'),sheet=$('overlay'),result=$('result'),collection=$('collection');
  const copyBtn=$('copy'),saveBtn=$('save'),resetBtn=$('reset-album');
  const copyLabel=copyBtn.querySelector('span'),saveLabel=saveBtn.querySelector('span');
  const lineup=$('lineup'),skyLink=$('sky-link');
  const party=$('party'),partySheep=$('party-sheep'),blessForm=$('bless-form'),blessInput=$('bless-input');
  const posterModal=$('poster-modal'),posterImg=$('poster-img');
  const themeColor=document.querySelector('meta[name="theme-color"]');
  const dayColor=themeColor.content;
  const engine=toyEngine(machine,$('tank'),$('effects'));
  let sky,opening=0;
  async function prepareSky(){
    if(sky)return;
    await getNight();
    if(sky)return;
    sky=fireworkSky($('sky'),$('night-sky'),{
      nightBeat:()=>sound?.nightBeat(),bloom:level=>sound?.bloom(level)
    },tapNight);
    syncBlessingPool();
  }
  const nightClouds=new Image();
  // Restore the collection separately. Open panels belong to this visit only.
  const visit=performance.timeOrigin||Date.now();

  spriteImg.decode?.().catch(()=>{});

  function haptic(pattern){
    if(!document.hidden&&navigator.vibrate)try{navigator.vibrate(pattern)}catch{}
  }
  let policy=globalThis.blessingPolicy;
  const reasons={
    contact_not_allowed:'可能包含联系方式，仅自己可见',
    link_not_allowed:'含有链接，仅自己可见',
    numeric_only:'这串数字像账号，仅自己可见',
    spam_repeat:'重复内容较多，仅自己可见',
    ad_or_spam:'可能包含推广信息，仅自己可见',
    meaningless:'试试加上文字或表情，仅自己可见'
  };
  function publishNotice(text){
    if(!policy)return '公开服务暂未就绪，请重试或勾选「只给自己看」';
    const result=policy.moderateBlessing(text);
    return result.ok?'':reasons[result.reason]||'这条祝福仅自己可见';
  }
  function publicItems(items){
    if(!policy)return [];
    const seen=new Set(),unique=[];
    for(const raw of items){
      const text=policy.cleanText(raw);
      if(!policy.fits(text)||publishNotice(text))continue;
      const key=policy.wishKey(text);
      if(seen.has(key))continue;
      seen.add(key);
      unique.push(text);
      if(unique.length===100)break;
    }
    return unique;
  }
  async function fetchJsonWithTimeout(url,init={}){
    const ac=typeof AbortController!=='undefined'?new AbortController():null;
    // Headers can arrive before the body stalls. Keep a deadline even in
    // WebViews where aborting a fetch is unsupported or unreliable.
    let timer;
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>{reject(new Error('timeout'));ac?.abort()},8000);
    });
    try{
      const request=fetch(url,ac?{...init,signal:ac.signal}:init).then(async res=>{
        const data=res.ok||res.status===422?await res.json().catch(()=>null):null;
        return {res,data};
      });
      return await Promise.race([request,timeout]);
    }finally{clearTimeout(timer)}
  }
  function syncBlessingPool(){
    // Collapse the earlier two-part fortune in local and public feeds.
    // Keep the original submissions and unrelated messages intact.
    const shortFortune=s=>/^愿你今年数钱数到手酸[，,\s]*花钱不用再?做阅读理解[呀啦啊！!。.\s]*$/.test(s)?cards[0][3]:s;
    // Keep the public feed intact. The pool deduplicates local history against it.
    const mine=new Set(myBlessings.map(s=>shortFortune(s.trim())));
    const shared=[...new Set(sharedBlessings.map(s=>shortFortune(s.trim())))];
    const publicCount=shared.length;
    if(publicCount<6)shared.push(...defaultBlessings.filter(s=>!mine.has(s)));
    sky?.setBlessings(shared,[...mine],publicCount);
  }
  const feedCacheKey='lucky-sheep-2027.public-blessings.v2';
  const feedLimitKey=feedCacheKey+'.retry';
  const feedTTL=15000,entryTTL=5000;
  let refreshedAt=0,sourceAt=0,seenCache,feedTimer,feedRevision=0;
  let feedFailures=0,feedRetryAt=0,backoffUntil=0;
  function setPublicItems(items){
    const next=publicItems(items);
    if(next.length===sharedBlessings.length&&next.every((s,i)=>s===sharedBlessings[i]))return;
    sharedBlessings=next;
    syncBlessingPool();
  }
  // Re-read the latest snapshot, never an older queued storage event.
  // sourceAt orders requests and confirmed POSTs. Only a full GET renews ts.
  function restoreFeed(initial=false,minimum=0){
    if(!policy)return false;
    try{
      const saved=localStorage.getItem(feedCacheKey);
      if(!initial&&(!saved||saved===seenCache))return false;
      const cached=JSON.parse(saved??localStorage.getItem('lucky-sheep-2027.gh-blessings.v1'));
      if(!Array.isArray(cached?.items)||cached.items.some(s=>typeof s!=='string'))return false;
      const now=Date.now(),valid=t=>Number.isFinite(t)&&t>0&&t<=now;
      const ts=saved&&valid(cached.ts)?cached.ts:0;
      const stamp=saved&&valid(cached.sourceAt)?cached.sourceAt:ts;
      if(!initial&&(!stamp||stamp<minimum||stamp<sourceAt&&sourceAt<=now))return false;
      seenCache=saved;
      if(ts>refreshedAt)feedFailures=backoffUntil=0;
      refreshedAt=ts;sourceAt=stamp;
      setPublicItems(cached.items);
      return true;
    }catch{return false}
  }
  function storeFeed(stamp){
    sourceAt=stamp;
    try{
      const raw=JSON.stringify({ts:refreshedAt,sourceAt,items:sharedBlessings});
      localStorage.setItem(feedCacheKey,raw);
      seenCache=raw;
    }catch{}
  }
  function retryDelay(res){
    const after=res?.headers.get('Retry-After')?.trim()||'';
    const delay=/^\d+$/.test(after)?Number(after)*1000:/^[a-z]{3},/i.test(after)?Date.parse(after)-Date.now():0;
    return Math.max(0,Math.min(delay||0,3600000));
  }
  function serverFeedDeadline(){
    try{feedRetryAt=Math.max(feedRetryAt,boundedUntil(Number(localStorage.getItem(feedLimitKey))))}catch{}
    return feedRetryAt;
  }
  function failFeed(){
    const now=Date.now();
    backoffUntil=now+Math.min(60000,5000*2**Math.min(feedFailures++,4));
    return false;
  }
  async function loadPublicFeed(mode=false){
    if(!policy||!BLESSING_API||feedLoading||navigator.onLine===false)return;
    const adopted=restoreFeed(),start=Date.now(),age=start-refreshedAt;
    if(serverFeedDeadline()>start)return;
    const fresh=mode==='enter'?age<=entryTTL:age<feedTTL;
    if((adopted||!mode||mode==='enter')&&refreshedAt&&age>=0&&fresh)return;
    feedLoading=true;
    const revision=feedRevision,previous=seenCache;
    try{
      const {res,data}=await fetchJsonWithTimeout(BLESSING_API,{cache:'no-store'});
      // An explicit deadline also applies to waiting tabs and survives a
      // simultaneous POST, even when we must discard this response's body.
      const delay=!res.ok&&retryDelay(res);
      if(delay){
        feedRetryAt=Math.max(serverFeedDeadline(),Date.now()+delay);
        try{localStorage.setItem(feedLimitKey,String(feedRetryAt))}catch{}
      }
      // A newer read or acknowledged publication supersedes this request
      // even when the browser has not yet delivered its storage event.
      restoreFeed(false,start);
      if(revision!==feedRevision||previous!==seenCache&&sourceAt>=start)return false;
      if(!res.ok||!Array.isArray(data?.items)||data.error||data.items.some(s=>typeof s!=='string')){
        return failFeed();
      }
      feedFailures=feedRetryAt=backoffUntil=0;
      if(res.headers.get('X-Cache')==='STALE'){
        // A stale edge copy is useful on a cold start only.
        if(!sharedBlessings.length&&!refreshedAt)setPublicItems(data.items);
        backoffUntil=Date.now()+12000;
        return true;
      }
      refreshedAt=Date.now();
      setPublicItems(data.items);
      storeFeed(start);return true;
    }catch{
      return revision===feedRevision?failFeed():false;
    }finally{
      feedLoading=false;
    }
  }
  let feedWatch=0,visibleRequest;
  function stopFeed(){
    feedWatch++;
    clearTimeout(feedTimer);feedTimer=null;
  }
  async function sharedRefresh(mode){
    if(!navigator.locks?.request)return loadPublicFeed(mode);
    const before=refreshedAt;
    let acquired=false;
    try{
      return await navigator.locks.request(feedCacheKey,()=>{
        acquired=true;
        if(party.hidden||document.hidden)return;
        // A peer may have refreshed the cache while this tab waited.
        return loadPublicFeed(refreshedAt>before?false:mode);
      });
    }catch(error){
      if(acquired)throw error;
      return loadPublicFeed(mode);
    }
  }
  async function refreshWhileVisible(mode=false){
    stopFeed();
    if(party.hidden||document.hidden||!BLESSING_API||navigator.onLine===false)return;
    if(!policy){ensurePolicy();return}
    const watch=feedWatch,joined=mode===true&&!!visibleRequest;
    const waitUntil=Math.max(feedRetryAt,mode===true?0:backoffUntil);
    if(!visibleRequest&&waitUntil>Date.now()){
      feedTimer=setTimeout(()=>refreshWhileVisible('retry'),waitUntil-Date.now());return;
    }
    if(!visibleRequest)visibleRequest=sharedRefresh(mode).finally(()=>{visibleRequest=null});
    const loaded=await visibleRequest;
    if(watch!==feedWatch||party.hidden||document.hidden||navigator.onLine===false)return;
    // A reconnect may coincide with the previous connection's failed GET.
    if(joined&&!loaded)return refreshWhileVisible(true);
    const retry=Math.max(feedRetryAt,backoffUntil)-Date.now();
    if(retry>0){
      feedTimer=setTimeout(()=>refreshWhileVisible('retry'),retry);return;
    }
    const remaining=refreshedAt+feedTTL-Date.now();
    feedTimer=setTimeout(refreshWhileVisible,remaining>0?Math.min(remaining,feedTTL):entryTTL);
  }
  // Generate this only when sending. The rate limit identifies a browser
  // independently of network address, without collecting device attributes.
  const clientKey='lucky-sheep-2027.blessing-client.v1';
  let localClientId='';
  function getClientId(){
    if(localClientId)return localClientId;
    try{
      const saved=localStorage.getItem(clientKey);
      if(/^[0-9a-f]{32}$/.test(saved))return localClientId=saved;
    }catch{}
    localClientId=randomId();
    try{localStorage.setItem(clientKey,localClientId)}catch{}
    return localClientId;
  }
  function randomId(){
    const bytes=new Uint8Array(16);
    try{globalThis.crypto.getRandomValues(bytes)}
    catch{
      // Compatibility for old embedded browsers. This ID grants no access.
      for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
    }
    return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  }
  // The payload is immutable. Deadlines and terminal receipts never recreate it.
  const jobPrefix='lucky-sheep-2027.outbox.v2.';
  const resultPrefix='lucky-sheep-2027.result.v1.',waitPrefix='lucky-sheep-2027.wait.v1.';
  const clearKey='lucky-sheep-2027.history-reset.v1',limitKey='lucky-sheep-2027.rate-until.v1';
  const postGap=6250,resultTTL=24*60*60*1000;
  let retryTimer,backupTimer,nextPostAt=0,inFlight=null,historyEpoch='',storageIssue=false;
  const localResults=new Map();
  function stored(key){
    try{return localStorage.getItem(key)}
    catch{storageIssue=true;return undefined}
  }
  function put(key,value){
    try{
      if(value===null)localStorage.removeItem(key);
      else localStorage.setItem(key,value);
      if(localStorage.getItem(key)===value)return true;
    }catch{}
    storageIssue=true;return false;
  }
  function parsed(key){
    try{return JSON.parse(stored(key))}catch{return null}
  }
  function readList(key){
    const items=parsed(key);
    return Array.isArray(items)?items.filter(s=>typeof s==='string'):[];
  }
  function storageKeys(){
    const keys=[];
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(key)keys.push(key);
      }
    }catch{storageIssue=true}
    return keys;
  }
  function receipt(id){
    const result=localResults.get(id)||parsed(resultPrefix+id);
    // If deletion failed, keep the stop/confirmation until its payload is gone.
    if(!result)return null;
    if(result.at>Date.now()-resultTTL||stored(jobPrefix+id))return result;
    localResults.delete(id);
    return null;
  }
  function recordResult(job,state,reason){
    const result={state,at:Date.now(),epoch:stored(clearKey)||''};
    if(state==='rejected'&&Object.prototype.hasOwnProperty.call(reasons,reason))result.reason=reason;
    localResults.set(job.id,result);
    if(job.saved)put(resultPrefix+job.id,JSON.stringify(result));
    return result;
  }
  function enqueueWish(text){
    if(!text||publishNotice(text)||!policy.fits(text))return;
    const existing=pendingBlessings.find(job=>job.text===text);
    if(existing)return existing;
    const id=randomId(),created=Date.now();
    const saved=put(jobPrefix+id,JSON.stringify({text,created}));
    const job={text,id,created,attempts:0,nextAt:0,serverUntil:0,saved,unstarted:true};
    pendingBlessings.push(job);
    return job;
  }
  function stillPending(job){
    if(job.cancelled||receipt(job.id))return false;
    if(job.saved)return !!stored(jobPrefix+job.id);
    // An unsaved migration still belongs to the old queue. Another tab may
    // have migrated or stopped it while this page could not write.
    return !job.legacy||publicItems(readList(pendingBlessKey)).includes(job.text);
  }
  function boundedUntil(value){
    return Number.isFinite(value)&&value>Date.now()?Math.min(value,Date.now()+3600000):0;
  }
  function syncWait(job){
    const wait=parsed(waitPrefix+job.id);
    const until=boundedUntil(wait?.serverUntil);
    job.serverUntil=Math.max(job.serverUntil||0,until);
    // A sleeping tab may resume its own timer before a storage event arrives.
    // For a locally queued but unsent job any saved wait came from a peer.
    if(job!==inFlight&&!job.waitUnsaved&&wait&&
       (job.unstarted||boundedUntil(wait.sendingUntil)||job.attempts&&wait.attempts>job.attempts))job.backup=true;
    if(!job.backup){job.nextAt=Math.max(job.nextAt,job.serverUntil);return}
    // A backup can wake for a different job or acquire the lock after the
    // owner has already retried. Recheck this job's own budget and deadline.
    job.attempts=wait?.paused?5:Number.isInteger(wait?.attempts)?
      Math.max(0,Math.min(5,wait.attempts)):wait?1:0;
    const at=wait?Math.max(boundedUntil(wait.retryAt),boundedUntil(wait.sendingUntil)):job.created+8000;
    job.nextAt=job.attempts>=5?Infinity:Math.max(at,job.serverUntil)+500;
  }
  function readOutbox(changedKey){
    pendingBlessings=pendingBlessings.filter(stillPending);
    const ids=new Set(pendingBlessings.map(job=>job.id));
    for(const key of storageKeys()){
      if(!key.startsWith(jobPrefix))continue;
      const id=key.slice(jobPrefix.length);
      if(ids.has(id)||!/^[0-9a-f]{32}$/.test(id)||receipt(id))continue;
      const {text,created,serverUntil}=parsed(key)||{};
      if(typeof text!=='string'||!Number.isFinite(created)||publishNotice(text)||!policy.fits(text))continue;
      const backup=!!changedKey||!!boundedUntil(parsed(waitPrefix+id)?.sendingUntil);
      pendingBlessings.push({text,id,created,attempts:0,nextAt:0,serverUntil:boundedUntil(serverUntil),saved:true,backup});
    }
    for(const job of pendingBlessings){
      if(job!==inFlight&&changedKey===waitPrefix+job.id)job.backup=true;
      syncWait(job);
    }
    nextPostAt=Math.max(nextPostAt,boundedUntil(Number(stored(limitKey))));
    pendingBlessings.sort((a,b)=>a.created-b.created);
    if(!pendingBlessings.length){clearTimeout(retryTimer);retryTimer=null}
  }
  function clearLegacyQueue(){
    // A restricted WebView can allow replacing an entry but refuse deletion.
    if(!put(pendingBlessKey,null)&&stored(pendingBlessKey))put(pendingBlessKey,'[]');
  }
  function restoreDelivery(){
    if(!policy)return;
    historyEpoch=stored(clearKey)||'';
    myBlessings=publicItems(readList(myBlessKey)).slice(0,20);
    for(const key of storageKeys()){
      if(key.startsWith(resultPrefix)&&!receipt(key.slice(resultPrefix.length))){
        if(!stored(jobPrefix+key.slice(resultPrefix.length)))put(key,null);
      }
      if(key.startsWith(waitPrefix)&&!stored(jobPrefix+key.slice(waitPrefix.length)))put(key,null);
    }
    readOutbox();
    const legacy=readList(pendingBlessKey);
    let migrated=true;
    for(const text of publicItems(legacy).slice(0,10)){
      const job=enqueueWish(text);
      if(job)job.legacy=true;
      if(!job?.saved)migrated=false;
    }
    if(legacy.length&&migrated)clearLegacyQueue();
  }
  function reportDelivery(job,message){
    if(lastSubmit.id!==job.id){
      if(lastSubmit.restored&&!party.hidden){
        $('sent').textContent=pendingBlessings.length?pendingBlessings.length+' 条待发布，可在写祝福中查看':message;
      }
      return;
    }
    lastSubmit.result=message;
    if(lastSubmit.revision===messageRevision&&!party.hidden&&!party.classList?.contains('composing'))$('sent').textContent=message;
  }
  function revokeSubmit(){
    const old=lastSubmit;
    lastSubmit={text:'',ts:0};
    old.onRevoke?.();
    if(!party.hidden&&(old.published||old.result&&$('sent').textContent===old.result))$('sent').textContent='';
  }
  const publishedStates=['published','deduplicated','replayed'];
  function applyResult(job,result){
    if(!result||job.id===lastSubmit.id&&lastSubmit.terminal)return;
    const {state,reason}=result;
    const published=publishedStates.includes(state);
    if(published&&result.epoch!==(stored(clearKey)||'')){
      if(lastSubmit.id===job.id)revokeSubmit();
      return;
    }
    if(lastSubmit.id===job.id){
      lastSubmit.terminal=state;
      if(published){
        lastSubmit.published=true;
        lastSubmit.onPublish?.();
      }
    }
    const messages={
      published:'🎆 祝福已升空，正在飞向大家的夜空',deduplicated:'已有相同祝福，不重复发布',
      replayed:'祝福已送达，没有重复发布',rejected:reasons[reason]||'这条祝福仅自己可见',
      stopped:'已停止重试，之前的请求可能已送达',failed:'已在本机绽放，未确认公开'
    };
    if(messages[state])reportDelivery(job,messages[state]);
  }
  function syncDelivery(changedKey){
    const epoch=stored(clearKey);
    const cleared=epoch!==undefined&&(epoch||'')!==historyEpoch;
    if(cleared)historyEpoch=epoch||'';
    const previous=pendingBlessings;
    readOutbox(changedKey);
    const mine=stored(myBlessKey);
    if(mine!==undefined&&!historyUnsaved)myBlessings=publicItems(readList(myBlessKey)).slice(0,20);
    // A quota error may prevent writing the marker but still allow deletion.
    if(cleared||mine===null&&lastSubmit.published&&!historyUnsaved){
      historyUnsaved=false;
      myBlessings=publicItems(readList(myBlessKey)).slice(0,20);
      if(lastSubmit.published)revokeSubmit();
    }
    const id=lastSubmit.id;
    if(id&&!lastSubmit.terminal){
      const result=receipt(id);
      if(result)applyResult(lastSubmit,result);
      else if(previous.some(j=>j.id===id)&&!pendingBlessings.some(j=>j.id===id)){
        reportDelivery(lastSubmit,'待发记录已移除，未确认公开');
      }
    }
    // Protect against a GET that started before another page's confirmation.
    for(const job of previous){
      if(pendingBlessings.includes(job))continue;
      const result=receipt(job.id);
      if(result&&publishedStates.includes(result.state)){
        if(job.backup||changedKey)nextPostAt=Math.max(nextPostAt,boundedUntil(result.at+postGap));
        feedRevision++;
        if(result.state!=='deduplicated')sharedBlessings=publicItems([job.text,...sharedBlessings]);
      }
    }
    syncBlessingPool();updateDelivery();
  }
  function removeJob(job){
    pendingBlessings=pendingBlessings.filter(entry=>entry!==job);
    if(job.saved){
      put(jobPrefix+job.id,null);
      if(stored(waitPrefix+job.id))put(waitPrefix+job.id,null);
    }
    if(job.legacy&&stored(pendingBlessKey)){
      const rest=readList(pendingBlessKey).filter(s=>s!==job.text);
      if(rest.length)put(pendingBlessKey,JSON.stringify(rest));else clearLegacyQueue();
    }
  }
  function cancelPending(id){
    const job=pendingBlessings.find(entry=>entry.id===id);
    if(!job)return;
    if(!stillPending(job)){syncDelivery();return}
    job.cancelled=true;
    const result=recordResult(job,'stopped');
    removeJob(job);
    applyResult(job,result);
    if(!pendingBlessings.length){clearTimeout(retryTimer);retryTimer=null}
    updateDelivery();
  }
  let historyUnsaved=false;
  function manageRecords(action){
    storageIssue=false;
    syncDelivery();
    if(action!=='history'){
      for(const job of [...pendingBlessings])cancelPending(job.id);
      // Also discard a legacy copy left behind by a partial migration.
      clearLegacyQueue();
      for(const key of storageKeys()){
        if(key.startsWith(jobPrefix)&&receipt(key.slice(jobPrefix.length)))put(key,null);
      }
    }
    if(action!=='stop'){
      historyEpoch=randomId();
      put(clearKey,historyEpoch);
      put(myBlessKey,null);put(oldPersonalKey,null);
      historyUnsaved=false;myBlessings=[];
      if(lastSubmit.published)revokeSubmit();
      syncBlessingPool();
    }
    updateDelivery();
    return {ok:!storageIssue,remaining:pendingBlessings.length};
  }
  function retryJob(job){
    syncWait(job);
    if(job.backup&&boundedUntil(parsed(waitPrefix+job.id)?.sendingUntil))return;
    job.unstarted=false;
    job.backup=false;
    job.attempts=0;
    job.nextAt=job.serverUntil||0;
  }
  function resumePending(){
    syncDelivery();
    for(const job of pendingBlessings)if(job!==inFlight&&!job.backup)retryJob(job);
    return flushPendingBlessings();
  }
  function retryLater(job,res){
    if(!stillPending(job)){syncDelivery();return}
    const deadline=Date.now()+retryDelay(res);
    syncWait(job);
    job.serverUntil=Math.max(job.serverUntil,deadline);
    if(res?.status===429){
      nextPostAt=Math.max(nextPostAt,boundedUntil(Number(stored(limitKey))),job.serverUntil,Date.now()+postGap);
      job.serverUntil=nextPostAt;
      if(!put(limitKey,String(nextPostAt)))job.waitUnsaved=true;
    }
    const backoff=3000*2**job.attempts;
    job.nextAt=Math.max(job.serverUntil,Date.now()+backoff);
    const wait={serverUntil:job.serverUntil};
    if(job.nextAt>job.serverUntil)wait.retryAt=job.nextAt;
    if(++job.attempts>4)wait.paused=true;
    if(job.attempts>1)wait.attempts=job.attempts;
    if(job.saved&&!put(waitPrefix+job.id,JSON.stringify(wait)))job.waitUnsaved=true;
    if(wait.paused){
      job.nextAt=Infinity;
      reportDelivery(job,job.saved?'已在本机绽放，下次进入时重试':'未能保存，可在本页重试');
      return;
    }
    reportDelivery(job,job.waitUnsaved?'等待时间仅在本页有效，请暂勿关闭':job.saved?'已在本机绽放，稍后自动重试发布':'仅在本页自动重试，请暂勿关闭');
  }
  function finishJob(job,state,reason){
    const result=recordResult(job,state,reason);
    if(publishedStates.includes(state)){
      const history=stored(myBlessKey);
      const existing=history===undefined||historyUnsaved?myBlessings:readList(myBlessKey);
      myBlessings=publicItems([job.text,...existing]).slice(0,20);
      historyUnsaved=!put(myBlessKey,JSON.stringify(myBlessings));
      if(state!=='deduplicated'){
        restoreFeed();
        feedRevision++;
        sharedBlessings=publicItems([job.text,...sharedBlessings]);
        storeFeed(Date.now());
      }
      syncBlessingPool();
    }
    removeJob(job);applyResult(job,result);
  }
  async function sendJob(job){
    if(!stillPending(job)){syncDelivery();return}
    syncWait(job);
    nextPostAt=Math.max(nextPostAt,boundedUntil(Number(stored(limitKey))));
    if(Math.max(job.nextAt,nextPostAt)>Date.now()||navigator.onLine===false)return;
    job.unstarted=false;
    job.backup=false;
    // Slow retries also need an in-flight window on browsers without Web Locks.
    if(job.saved)put(waitPrefix+job.id,JSON.stringify({sendingUntil:Date.now()+8000,attempts:job.attempts}));
    inFlight=job;updateDelivery();
    try{
      const {res,data}=await fetchJsonWithTimeout(BLESSING_API,{
        method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text:job.text,clientId:getClientId(),submissionId:job.id})
      });
      if(!stillPending(job)){syncDelivery();return}
      if(res.status>=500||[408,409,429].includes(res.status)||(res.ok&&(data?.ok!==true||data.error||data.moderated))){
        retryLater(job,res);return;
      }
      if(res.ok&&data?.ok===true){
        nextPostAt=Date.now()+postGap;
        finishJob(job,data.deduplicated?'deduplicated':data.replayed?'replayed':'published');
      }else finishJob(job,res.status===422||data?.moderated?'rejected':'failed',data?.reason);
    }catch{retryLater(job)}
    finally{inFlight=null}
  }
  function scheduleBackup(){
    clearTimeout(backupTimer);
    if(document.hidden||navigator.onLine===false||!policy)return;
    let due=Infinity;
    for(const job of pendingBlessings)if(job.backup)due=Math.min(due,Math.max(nextPostAt,job.nextAt));
    if(Number.isFinite(due))backupTimer=setTimeout(()=>{
      if(!document.hidden)flushPendingBlessings();
    },Math.max(0,due-Date.now()));
  }
  async function flushPendingBlessings(){
    if(flushingPending)return;
    clearTimeout(retryTimer);retryTimer=null;
    if(!policy||!BLESSING_API||navigator.onLine===false){updateDelivery();return}
    flushingPending=true;
    try{
      while(pendingBlessings.length&&navigator.onLine!==false){
        if(pendingBlessings.some(job=>!stillPending(job))){syncDelivery();continue}
        for(const job of pendingBlessings)syncWait(job);
        const job=pendingBlessings.reduce((a,b)=>a.nextAt<=b.nextAt?a:b);
        const wait=Math.max(job.nextAt,nextPostAt)-Date.now();
        if(wait>0){
          if(Number.isFinite(wait))retryTimer=setTimeout(flushPendingBlessings,wait);
          break;
        }
        // Each waiting tab rechecks the payload and deadline after acquiring the lock.
        if(job.saved&&navigator.locks?.request){
          let acquired=false;
          try{
            await navigator.locks.request(jobPrefix+job.id,()=>{acquired=true;return sendJob(job)});
          }catch(error){
            if(acquired)throw error;
            await sendJob(job);
          }
        }else await sendJob(job);
      }
    }finally{flushingPending=false;updateDelivery()}
  }
  let countdownTimer,recordAction,recordOrigin,returnScroll=0;
  // Embedded browsers without HTMLDialogElement use the same open attribute.
  function recordsOpen(){return $('record-dialog').hasAttribute('open')}
  function recordCounts(){
    const legacy=readList(oldPersonalKey).length;
    return {history:myBlessings.length+legacy,pending:pendingBlessings.length};
  }
  function deliveryState(job){
    if(job===inFlight)return '发布中';
    if(navigator.onLine===false)return '等待联网';
    if(job.attempts>=5)return '已暂停，可重试';
    const until=Math.max(job.serverUntil||0,nextPostAt);
    if(until>Date.now()){
      const server=job.serverUntil>Date.now()||boundedUntil(Number(stored(limitKey)))>Date.now();
      return (server?'按服务器要求等待 ':'排队中 ')+Math.ceil((until-Date.now())/1000)+' 秒';
    }
    if(job.attempts)return '稍后自动重试';
    return '排队中';
  }
  function refreshCountdown(){
    clearTimeout(countdownTimer);
    if(!recordsOpen()||document.hidden||recordAction)return;
    let running=false;
    for(const job of pendingBlessings){
      const row=$('outbox').querySelector('[data-job="'+job.id+'"]');
      if(!row)continue;
      const label=row.querySelector('small'),state=deliveryState(job);
      if(label.textContent!==state)label.textContent=state;
      if(state.endsWith('秒'))running=true;
    }
    if(running)countdownTimer=setTimeout(refreshCountdown,1000);
  }
  function updateDelivery(){
    const box=$('outbox');
    if(!box?.replaceChildren)return;
    const {history,pending}=recordCounts();
    box.hidden=!pending;
    $('retry-wish').hidden=!lastSubmit.published;
    $('forget-wishes').hidden=!history;
    $('stop-all').hidden=!pending;
    $('clear-all').hidden=!history||!pending;
    $('delivery-tools').hidden=!pending&&!history;
    $('outbox-count').textContent=pending?pending+' 条待发布 · ':'';
    $('record-summary').textContent=history||pending?'本机历史 '+history+' 条 · 待发布 '+pending+' 条':'暂无本机记录';
    if(!recordsOpen())return;
    const expanded=new Set([...box.querySelectorAll('details[open]')].map(el=>el.parentElement.dataset.job));
    const focused=document.activeElement,focusId=focused?.closest('[data-job]')?.dataset.job;
    const scroll=$('record-scroll').scrollTop;
    box.replaceChildren();
    for(const job of pendingBlessings){
      const row=document.createElement('div'),details=document.createElement('details');
      const summary=document.createElement('summary'),state=document.createElement('small');
      const text=document.createElement('span'),actions=document.createElement('div');
      row.dataset.job=job.id;state.textContent=deliveryState(job);
      text.textContent=job.text;summary.append(state,text);
      summary.dataset.control='expand';
      details.append(summary);details.open=expanded.has(job.id);
      function action(text,key,handler){
        const button=document.createElement('button');
        button.type='button';button.textContent=text;button.dataset.control=key;
        button.onclick=handler;actions.append(button);
      }
      if(job!==inFlight&&job.attempts&&navigator.onLine!==false)action('重试','retry',()=>{
        retryJob(job);flushPendingBlessings();updateDelivery();
      });
      action('停止重试','stop',()=>{
        storageIssue=false;cancelPending(job.id);
        $('record-note').textContent=storageIssue?'已在本页停止，无法确认本机存储已更新。':'已停止这条重试，已发送的请求可能已被接收。';
        flushPendingBlessings();
      });
      row.append(details,actions);box.append(row);
    }
    if(focusId){
      const target=box.querySelector('[data-job="'+focusId+'"] [data-control="'+focused.dataset.control+'"]');
      (target||$('record-close')).focus({preventScroll:true});
    }
    $('record-scroll').scrollTop=scroll;
    refreshCountdown();
  }

  // If the first download failed, entering the sky, reconnecting or tapping
  // retry can recover in place. Never auto-submit a draft on script load.
  let policyLoading=false;
  async function ensurePolicy(request){
    if(policy||policyLoading)return;
    policyLoading=true;
    const loaded=await (request||globalThis.blessingPolicy||loadPolicy?.());
    policyLoading=false;
    if(!loaded){
      if(!blessForm.hidden)updateInput();
      if(!party.hidden&&!document.hidden){
        stopFeed();
        feedTimer=setTimeout(refreshWhileVisible,15000);
      }
      return;
    }
    policy=loaded;
    restoreDelivery();
    restoreFeed(true);
    syncBlessingPool();
    if(!blessForm.hidden)updateInput();
    flushPendingBlessings();
    refreshWhileVisible('enter');
  }
  if(!policy&&moderation)ensurePolicy(moderation);
  restoreDelivery();
  restoreFeed(true);
  syncBlessingPool();

  const fineMotion=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches;
  if(fineMotion){
    let frame=0;
    stage.addEventListener('pointermove',e=>{
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        stage.style.setProperty('--mx',((e.clientX/innerWidth-.5)*2).toFixed(3));
        stage.style.setProperty('--my',((e.clientY/innerHeight-.5)*2).toFixed(3));
      });
    });
    let tiltFrame=0;
    sheet.addEventListener('pointermove',e=>{
      if(result.hidden||tiltFrame)return;
      tiltFrame=requestAnimationFrame(()=>{
        tiltFrame=0;
        const r=result.getBoundingClientRect();
        const nx=Math.max(-1,Math.min(1,((e.clientX-r.left)/Math.max(1,r.width)-.5)*2));
        const ny=Math.max(-1,Math.min(1,((e.clientY-r.top)/Math.max(1,r.height)-.5)*2));
        result.style.setProperty('--ry',(nx*5.5).toFixed(2)+'deg');
        result.style.setProperty('--rx',(-ny*4.5).toFixed(2)+'deg');
      });
    });
    sheet.addEventListener('pointerleave',()=>{
      result.style.setProperty('--rx','0deg');
      result.style.setProperty('--ry','0deg');
    });
  }

  function flash(text){
    clearTimeout(timer);$('status').textContent=text;
    timer=setTimeout(()=>{$('status').textContent=''},2400);
  }
  function restoreCollection(){
    const raw=stored(collectionKey);
    if(!raw||raw===collectionSnapshot)return false;
    let saved;
    try{saved=JSON.parse(raw)}catch{return false}
    const ids=saved?.ids;
    if(!Array.isArray(ids)||ids.length>cards.length||new Set(ids).size!==ids.length||
       !ids.every(id=>Number.isInteger(id)&&id>=0&&id<cards.length))return false;
    collectionSnapshot=raw;
    found.clear();bag=[];
    for(const id of ids)found.add(id);
    last=found.has(saved.last)?saved.last:ids[ids.length-1];
    unlockedParty=found.size===cards.length||saved.unlocked===true;
    premierePending=found.size===cards.length&&saved.premiere===true;
    return true;
  }
  function saveCollection(){
    // Resetting an album starts a new round but never relocks the fireworks.
    if(!found.size&&parsed(collectionKey)?.unlocked===true)unlockedParty=true;
    const raw=JSON.stringify({ids:[...found],last,unlocked:unlockedParty,premiere:premierePending});
    if(put(collectionKey,raw))collectionSnapshot=raw;
  }
  function draw(){
    restoreCollection();
    if(!bag.length) {
      bag=[0,1,2,3,4];
      for(let i=bag.length-1;i>0;i--){
        const swap=Math.floor(Math.random()*(i+1));
        [bag[i],bag[swap]]=[bag[swap],bag[i]];
      }
      const secret=Math.floor(6*(1-Math.random()**2));
      bag.splice(Math.min(5,secret),0,5);
      if(found.size<6)bag=bag.filter(id=>!found.has(id));
      if(bag[0]===last)[bag[0],bag[1]]=[bag[1],bag[0]];
    }
    return bag.shift();
  }
  // Source squares in the 1536 × 1024 sheet. The sleeping sheep's ear and
  // the lion's crown extend a few pixels past the nominal 512 px grid.
  const frames=[
    [0,0,500],[505,0,512],[1024,0,504],
    [0,512,512],[512,512,512],[1024,506,512]
  ];
  function position(node,id){
    const [x,y,side]=frames[id];
    node.style.backgroundSize=(153600/side)+'% '+(102400/side)+'%';
    node.style.backgroundPosition=(x*100/(1536-side))+'% '+(y*100/(1024-side))+'%';
  }
  function sheep(id){
    const art=document.createElement('span');
    art.className='kitten';
    art.setAttribute('aria-hidden','true');
    position(art,id);
    return art;
  }
  const sheepWishes=[cards[0][3],'愿你醒来就有好消息','喜欢的事，次次都有下文','快乐准时下班来接你','愿你的每一句话都有回应','愿你有钱、有闲、有人惦记'];
  // Reuse the same sprites in all three views. Keep the sixth design a surprise.
  cards.forEach(([,kind],id)=>{
    const token=document.createElement('span');
    token.className='token';
    token.setAttribute('aria-hidden','true');
    token.append(sheep(id));
    lineup.append(token);
    const mascot=document.createElement('button');
    mascot.type='button';
    mascot.className='mascot';
    mascot.setAttribute('aria-label',cards[id][0]+'送祝福');
    mascot.title=cards[id][0];
    mascot.append(sheep(id));
    mascot.onclick=()=>{
      haptic(12);sound?.bloom(.7);
      sky.cheer(id,cards[id][0],sheepWishes[id],mascot);
      // In the show the choreography owns this transform, including the portrait.
      if(party.classList.contains('extended'))return;
      mascot.classList.remove('cheering');
      void mascot.offsetWidth;
      mascot.classList.add('cheering');
    };
    mascot.addEventListener('animationend',()=>mascot.classList.remove('cheering'));
    partySheep.append(mascot);
    const item=document.createElement('button'),pod=document.createElement('span');
    item.className='slot';
    pod.className='pod';pod.append(sheep(id));
    item.append(pod,document.createTextNode(kind));
    item.onclick=()=>{pushScreen({panel:'detail',id});prize(id,false)};
    $('grid').append(item);
  });
  function resetActionButtons(){
    cardRevision++;
    clearTimeout(copyTimer);clearTimeout(saveTimer);
    copyBtn.classList.remove('copied');copyLabel.textContent='复制祝福';
    saveBtn.classList.remove('copied');saveLabel.textContent='保存签图';saveBtn.disabled=false;
  }
  function disarmReset(){
    clearTimeout(resetTimer);resetArmed=false;
    if(resetBtn){
      resetBtn.classList.remove('confirming');
      resetBtn.textContent=found.size===6?'再来一轮':'重置本轮';
    }
  }
  function update(persist=false){
    if(persist)saveCollection();
    const n=found.size;
    if(n>=5||unlockedParty){
      const src=matchMedia('(max-aspect-ratio:1/1)').matches?'assets/night-tall.webp':'assets/night-wide.webp';
      if(nightClouds.getAttribute('src')!==src)nightClouds.src=src;
    }
    $('count').textContent=n+'/6';
    $('progress').textContent='图鉴 '+n+'/6';
    $('cta').textContent=n?'再扭一次':'扭一下';
    $('tagline').textContent=n===0?'新年第一扭，哪只小羊来报喜？':
      n===6?'六只好运咩，六份祝福都到啦！':n===5?'还差最后一只，马上就集齐啦！':'下一只小羊，会带来什么好运？';
    $('caption').textContent=n?'再集 '+(6-n)+' 只，解锁漫天烟花':'连续扭6次，解锁专属烟花秀';
    $('caption').hidden=unlockedParty;
    skyLink.hidden=!unlockedParty;
    $('tip').textContent=n===6?'全员到齐！点小羊重温祝福':n?'已集齐 '+n+' / 6，点小羊查看好运签':'每轮六只不重复，集齐就能放烟花';
    $('back').textContent=n===6?'放烟花':n?'继续扭':'去扭蛋';
    resetBtn.hidden=!n;
    disarmReset();
    collection.setAttribute('aria-label','好运咩图鉴，已集齐'+n+'只');
    lineup.setAttribute('aria-label','查看图鉴，已收集 '+n+' / 6');
    cards.forEach(([name,kind],id)=>{
      const got=found.has(id),item=$('grid').children[id];
      lineup.children[id].classList.toggle('got',got);
      item.disabled=!got;
      item.lastChild.textContent=got?name:id===5?kind:kind+'签';
      item.setAttribute('aria-label',got?'查看'+name+'的祝福':kind+'，未收集');
    });
  }
  function show(panel,origin){
    if(sheet.hidden&&party.hidden)focusBefore=origin||document.activeElement;
    stage.setAttribute('inert','');
    disarmReset();
    result.style.setProperty('--rx','0deg');
    result.style.setProperty('--ry','0deg');
    sheet.hidden=false;result.hidden=panel!==result;album.hidden=panel!==album;
    sheet.scrollTop=0;
    panel.querySelector('.close').focus({preventScroll:true});
  }
  function pushScreen(state,replace=false){
    if(!replace&&state.layer&&ownScreen().layer===state.layer)return;
    try{history[replace?'replaceState':'pushState']({...state,visit},'')}catch{}
  }
  function ownScreen(){
    try{const state=history.state;return state?.visit===visit?state:{}}catch{return {}}
  }
  function dismissLayer(layer){
    if(ownScreen().layer===layer)try{history.back()}catch{}
  }
  function close(){
    opening++;
    if(!posterModal.hidden)closePoster();
    engine.stop();
    resetActionButtons();
    disarmReset();
    $('status').textContent='';
    sheet.hidden=true;album.hidden=true;result.hidden=true;
    stage.removeAttribute('inert');
    if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
  }
  function openParty(){
    if(!unlockedParty||!party.hidden)return;
    showParty(true);
  }
  function updateReplay(){
    const resume=sky.hasBookmark(),btn=$('party-replay');
    btn.classList.toggle('resume',resume);
    btn.setAttribute('aria-label',resume?'继续看秀':'再看一次烟花秀');
    $('replay-label').textContent=resume?'继续看秀':'再看一次';
  }
  function playSky(premiere){
    sky.startSky(premiere,urlParams.get('show')==='classic');
    updateReplay();
    sound?.night(true,premiere,sky.showBeat);
    if(!premiere)sound?.bloom(.82);
  }
  async function showParty(push=false){
    const current=++opening;
    if(!sky){
      flash('正在准备烟花…');
      try{await prepareSky()}catch{
        if(current===opening)flash('烟花没加载好，点放烟花重试');
        return;
      }
    }
    if(current!==opening||rolling)return;
    if(push)pushScreen({fireworks:visit},!!ownScreen().panel);
    if(!posterModal.hidden)closePoster();
    resumePending();
    engine.stop();
    resetActionButtons();
    disarmReset();
    if(sheet.hidden&&party.hidden)focusBefore=skyLink;
    sheet.hidden=true;album.hidden=true;result.hidden=true;
    lastSubmit.restored=!lastSubmit.text&&pendingBlessings.length>0;
    $('sent').textContent=pendingBlessings.length?pendingBlessings.length+' 条待发布，可在写祝福中查看':'';
    $('status').textContent='';
    setComposing(false);
    stage.setAttribute('inert','');
    // The night scene is opaque. Don't composite the blurred machine behind
    // every firework frame on mobile WebViews.
    stage.hidden=true;
    themeColor.content='#0d1240';
    party.hidden=false;
    refreshWhileVisible('enter');
    const premiere=premierePending;
    premierePending=false;
    party.scrollTop=0;
    playSky(premiere);
    if(premiere&&stored(collectionKey)===collectionSnapshot)saveCollection();
    $('party-again')?.focus({preventScroll:true});
  }
  $('party-replay').onclick=()=>{
    if(party.hidden||!blessForm.hidden||sky.showBeat()!==null)return;
    messageRevision++;
    $('sent').textContent='';
    $('night-sky').focus({preventScroll:true});
    haptic(12);
    playSky(true);
  };
  $('party-skip').onclick=()=>{
    if(party.hidden||!sky.skipShow())return;
    haptic(10);
    $('night-sky').focus({preventScroll:true});
  };
  function leaveParty(){
    if(!blessForm.hidden){$('cancel-bless').click();return}
    closeParty();
    // Keep the in-page arrow usable even if an embedded browser blocks history.
    try{if(history.state?.fireworks===visit)history.back()}catch{}
  }
  function closeParty(){
    if(!posterModal.hidden)closePoster();
    printVersion++;
    messageRevision++;
    stopFeed();
    // Re-enter a show directly if it was playing. A saved interlude remains
    // in free play until the visitor explicitly resumes it.
    premierePending=sky.showBeat()!==null;
    sky.stopSky(true);
    themeColor.content=dayColor;
    stage.hidden=false;
    party.hidden=true;
    sound?.night(false);
    setComposing(false);
    $('status').textContent='';
    stage.removeAttribute('inert');
    if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
  }
  function closePoster(){
    dismissLayer('poster');
    if(!party.hidden)sky.setPaused(false);
    printVersion++;
    personalLine='';
    delete lastSubmit.onPublish;delete lastSubmit.onRevoke;
    posterModal.hidden=true;
    posterImg.removeAttribute('src');
    $('download').removeAttribute('href');
    sheet.removeAttribute('inert');
    party.removeAttribute('inert');
    (party.hidden?saveBtn:$('memory')).focus({preventScroll:true});
  }
  function fireworks(big,theme) {
    sound?.bloom(big?.8:.68);engine.celebrate(big,theme);
  }
  function book(e){
    engine.stop();resetActionButtons();$('status').textContent='';
    const panel=ownScreen().panel;
    if(panel==='detail'){try{history.back()}catch{}}
    else if(panel!=='album')pushScreen({panel:'album'},panel==='fresh');
    show(album,e.currentTarget);
  }
  function leaveSheet(){
    const panel=ownScreen().panel;
    if(panel==='detail')show(album);
    else close();
    if(panel)try{history.back()}catch{}
  }
  function returnToDraw(){
    const panel=ownScreen().panel;
    // Consecutive fresh draws reuse a single entry. No outstanding back()
    // navigation can arrive after the accelerated result opens.
    if(panel&&panel!=='fresh')try{history.go(panel==='detail'?-2:-1)}catch{}
    close();spin();
  }
  function prize(id,fresh,complete=false,origin,restored=false){
    if(fresh)pushScreen({panel:'fresh',id},ownScreen().panel==='fresh');
    currentId=id;
    resetActionButtons();
    const [name,kind,title,lines]=cards[id];
    result.classList.toggle('secret',id===5);
    result.dataset.prize=String(id);
    position($('cat'),id);
    $('edition').textContent=name+' · '+kind+(id===5?'':'签');
    $('prize').textContent=title;
    $('verse').textContent=lines;
    $('prev-card').hidden=$('next-card').hidden=fresh||restored||found.size<2;
    const finale=complete||(!fresh&&found.size===6);
    $('again').textContent=finale?'放烟花':'再扭一次';
    $('again').onclick=finale?openParty:returnToDraw;
    if(result.hidden)show(result,origin);
    if(fresh){
      fireworks(complete||id===5,id);
      if(complete)flash('六只集齐，漫天烟花送给你！');
    }
  }
  function browse(step){
    const ids=[...found].sort((a,b)=>a-b);
    if(result.hidden||$('prev-card').hidden)return;
    prize(ids[(ids.indexOf(currentId)+ids.length+step)%ids.length],false);
    if(ownScreen().panel==='detail')pushScreen({panel:'detail',id:currentId},true);
  }
  $('prev-card').onclick=()=>browse(-1);
  $('next-card').onclick=()=>browse(1);
  let swipe;
  $('hero').addEventListener('pointerdown',e=>{
    swipe=null;
    if(!e.isPrimary||e.pointerType==='mouse'||$('prev-card').hidden||e.target.closest('button'))return;
    swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
    e.currentTarget.setPointerCapture(e.pointerId);
  });
  $('hero').addEventListener('pointercancel',()=>{swipe=null});
  $('hero').addEventListener('pointerup',e=>{
    if(swipe?.id!==e.pointerId)return;
    const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
    swipe=null;
    if(Math.abs(dx)>Math.max(44,Math.abs(dy)*1.5))browse(dx<0?1:-1);
  });

  async function copyBlessing(){
    if(currentId===null)return;
    const revision=cardRevision;
    const [name,,title,lines]=cards[currentId];
    const url=location.protocol.startsWith('http')?'\n'+location.origin+location.pathname:'';
    const text=`2027 新年好运签 · ${name}（${title}）\n${lines}\n来扭一只属于你的好运咩！${url}`;
    let ok=false;
    try{
      if(navigator.clipboard?.writeText){
        await navigator.clipboard.writeText(text);
        ok=true;
      }
    }catch{}
    if(revision!==cardRevision)return;
    if(!ok){
      try{
        const ta=document.createElement('textarea');
        ta.value=text;ta.setAttribute('readonly','');
        ta.style.cssText='position:fixed;opacity:0;pointer-events:none;left:-9999px';
        document.body.append(ta);ta.select();ta.setSelectionRange(0,text.length);
        ok=document.execCommand('copy');
        ta.remove();
      }catch{}
    }
    if(ok){
      copyBtn.classList.add('copied');
      copyLabel.textContent='已复制';
      flash('祝福已复制，快去分享吧！');
      clearTimeout(copyTimer);
      copyTimer=setTimeout(()=>{copyBtn.classList.remove('copied');copyLabel.textContent='复制祝福'},1800);
    }else{
      flash('当前浏览器不支持自动复制，请长按文字复制');
    }
  }

  function roundRectPath(c,x,y,w,h,r){
    c.beginPath();
    c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
    c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
  }
  // Fixed QR (version 3, error correction M) for https://ditto408.github.io/lucky-2027/
  // Store the modules locally, without encoding a visitor's URL or wish.
  const qrRows=[
    0x1fc7477f,0x1042ed41,0x175e455d,0x1756bd5d,0x17568f5d,0x1057e841,
    0x1fd5557f,0x00126400,0x17c43a7c,0x15118ff1,0x0e68e450,0x0509817a,
    0x067279ac,0x00b70f71,0x00c3391c,0x0a3070b2,0x00d30eac,0x1d29cf75,
    0x11ecf9b4,0x16a1a382,0x154e59f7,0x001b1d1f,0x1fc6335c,0x10594713,
    0x175809f4,0x175b518f,0x1757337e,0x1040c1da,0x1fd368b4,
  ];
  function drawInvite(c,x,y,step){
    const count=qrRows.length;
    c.save();
    c.fillStyle='#fff';
    roundRectPath(c,x,y,(count+8)*step,(count+8)*step,3*step);
    c.fill();
    c.fillStyle='#171335';
    qrRows.forEach((row,i)=>{
      for(let j=0;j<count;j++){
        if(row&(1<<(count-j-1)))c.fillRect(x+(4+j)*step,y+(4+i)*step,step,step);
      }
    });
    c.restore();
  }

  const touchSave=/MicroMessenger|iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||
    (navigator.maxTouchPoints>1&&/Macintosh/i.test(navigator.userAgent));
  const photo=$('memory'),prints=posterModal.querySelector('.prints'),tip=posterModal.querySelector('.poster-tip');
  const include=$('include-wish'),includeBox=include.querySelector('input'),download=$('download');
  let printVersion=0,art,personalLine='';
  function preview(src,label,group=false){
    const keepsake=!party.hidden;
    posterImg.src=src;
    posterImg.alt=label;
    posterModal.setAttribute('aria-label',label);
    posterModal.classList.toggle('keepsake',keepsake);
    posterModal.classList.toggle('group',group);
    prints.hidden=!keepsake;
    include.hidden=!keepsake||group||!personalLine;
    tip.hidden=!touchSave;
    download.hidden=touchSave;
    if(!touchSave){
      download.download=label+'.png';
      download.href=src;
      download.textContent=group?'保存合照':'保存纪念卡';
    }
    if(posterModal.hidden){
      pushScreen({...ownScreen(),layer:'poster'});
      if(keepsake)sky.setPaused(true);
      (keepsake?party:sheet).setAttribute('inert','');
      posterModal.hidden=false;
      posterModal.scrollTop=0;
      $('poster-close').focus({preventScroll:true});
    }
  }
  const groupButton=$('print-group');
  function showPrint(cv,group){
    preview(cv.toDataURL('image/png'),group?'2027 六羊合照':'2027 新年纪念卡',group);
    $('print-wish').setAttribute('aria-pressed',String(!group));
    groupButton.setAttribute('aria-pressed',String(group));
  }
  function showCard(){
    // Switching back to the card cancels any pending photo preview.
    if(groupButton.hasAttribute('aria-busy')){
      printVersion++;
      groupButton.removeAttribute('aria-busy');
      groupButton.textContent='六羊合照';
    }
    showPrint(art.render({sprites:spriteImg,frames,clouds:nightClouds,drawInvite,
      wish:includeBox.checked?personalLine:''}),false);
  }
  photo.onclick=async()=>{
    if(party.hidden||!blessForm.hidden||sky.showBeat()!==null||!posterModal.hidden)return;
    const version=++printVersion;
    photo.disabled=true;
    photo.querySelector('span').textContent='生成中…';
    try{
      art=await getArt();
      if(version!==printVersion||party.hidden||!blessForm.hidden||sky.showBeat()!==null)return;
      personalLine=lastSubmit.published?lastSubmit.text:'';
      // If confirmation arrives during preview, offer the option without
      // changing a picture that the visitor might already be saving.
      includeBox.checked=!!personalLine;
      lastSubmit.onRevoke=()=>{
        const printed=!!personalLine&&includeBox.checked;
        personalLine='';includeBox.checked=false;include.hidden=true;
        if(printed&&!posterModal.hidden&&!posterModal.classList.contains('group'))showCard();
      };
      if(!personalLine)lastSubmit.onPublish=()=>{
        personalLine=lastSubmit.text;
        include.hidden=posterModal.classList.contains('group');
      };
      showCard();
    }catch{
      if(version===printVersion)flash('纪念卡没准备好，请再试一次');
    }finally{
      photo.disabled=false;
      photo.querySelector('span').textContent='纪念卡';
    }
  };
  $('print-wish').onclick=showCard;
  includeBox.onchange=showCard;
  groupButton.onclick=async()=>{
    if(groupButton.hasAttribute('aria-busy')||posterModal.classList.contains('group'))return;
    const version=++printVersion;
    groupButton.setAttribute('aria-busy','true');
    groupButton.textContent='加载中…';
    try{
      const cv=await art.reunion(drawInvite);
      if(version===printVersion)showPrint(cv,true);
    }catch{
      if(version===printVersion)flash('合照没加载好，请再试一次');
    }finally{
      if(version===printVersion){
        groupButton.removeAttribute('aria-busy');
        groupButton.textContent='六羊合照';
      }
    }
  };

  async function saveCardImage(){
    if(currentId===null||!saveBtn)return;
    const revision=cardRevision;
    saveBtn.disabled=true;saveLabel.textContent='生成中…';
    try{
      if(document.fonts?.ready)await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2500))]);
      if(!spriteImg.complete||!spriteImg.naturalWidth){
        await new Promise((res,rej)=>{
          const done=ok=>{clearTimeout(t);ok?res():rej(new Error('sprite load failed'))};
          const t=setTimeout(()=>done(false),8000);
          spriteImg.addEventListener('load',()=>done(true),{once:true});
          spriteImg.addEventListener('error',()=>done(false),{once:true});
          if(spriteImg.complete&&!spriteImg.naturalWidth)spriteImg.src='./assets/cats.webp';
        });
      }
      if(revision!==cardRevision)return;
      const id=currentId,secret=id===5,theme=secret?null:posterThemes[id];
      const [name,,title,lines]=cards[id];
      const W=900,H=1260;
      const cv=document.createElement('canvas');
      cv.width=W;cv.height=H;
      const c=cv.getContext('2d');

      const bg=c.createRadialGradient(W/2,H*.36,80,W/2,H/2,H*.75);
      if(secret){
        bg.addColorStop(0,'#9c1b36');bg.addColorStop(.55,'#5e0c18');bg.addColorStop(1,'#2d0407');
      }else if(theme){
        bg.addColorStop(0,theme.bg[0]);bg.addColorStop(.58,theme.bg[1]);bg.addColorStop(1,theme.bg[2]);
      }else{
        bg.addColorStop(0,'#ff8a47');bg.addColorStop(.58,'#d4261c');bg.addColorStop(1,'#7d110c');
      }
      c.fillStyle=bg;c.fillRect(0,0,W,H);

      c.fillStyle='rgba(255,232,140,.28)';
      for(let i=0;i<24;i++){
        const px=(i*173+71)%W,py=(i*251+53)%H,pr=4+(i%4)*3;
        c.beginPath();c.arc(px,py,pr,0,Math.PI*2);c.fill();
      }

      const cx=74,cy=86,cw=W-148,ch=H-172;
      c.save();
      c.shadowColor=secret?'rgba(255,180,20,.55)':'rgba(90,14,8,.45)';
      c.shadowBlur=48;c.shadowOffsetY=18;
      const cardGrad=c.createLinearGradient(cx,cy,cx+cw,cy+ch);
      if(secret){
        cardGrad.addColorStop(0,'#fff6fe');cardGrad.addColorStop(.78,'#ffe5c4');cardGrad.addColorStop(1,'#ffcd78');
      }else if(theme){
        cardGrad.addColorStop(0,theme.card[0]);cardGrad.addColorStop(.78,theme.card[1]);cardGrad.addColorStop(1,theme.card[2]);
      }else{
        cardGrad.addColorStop(0,'#fffcdd');cardGrad.addColorStop(.78,'#fff2bd');cardGrad.addColorStop(1,'#ffdc84');
      }
      roundRectPath(c,cx,cy,cw,ch,48);
      c.fillStyle=cardGrad;c.fill();
      c.restore();

      roundRectPath(c,cx,cy,cw,ch,48);
      c.lineWidth=10;c.strokeStyle=secret?'#d94e25':theme?theme.out:'#d52014';c.stroke();
      roundRectPath(c,cx+12,cy+12,cw-24,ch-24,38);
      c.lineWidth=4;c.strokeStyle=theme?theme.inner:'#f9a647';c.stroke();
      c.fillStyle=secret?'#ffe066':'#fff7c8';
      [[cx+44,cy+44,12],[cx+cw-44,cy+44,12],[cx+44,cy+ch-44,10],[cx+cw-44,cy+ch-44,10]].forEach(([sx,sy,sr])=>{
        c.beginPath();c.moveTo(sx,sy-sr);c.quadraticCurveTo(sx,sy,sx+sr,sy);c.quadraticCurveTo(sx,sy,sx,sy+sr);c.quadraticCurveTo(sx,sy,sx-sr,sy);c.quadraticCurveTo(sx,sy,sx,sy-sr);c.fill();
      });

      const badgeText='2027 元旦快乐 · '+(secret?'隐藏款 '+name:name);
      c.font='700 30px system-ui,"PingFang SC","Microsoft YaHei",sans-serif';
      const bw=c.measureText(badgeText).width+76,bh=62,bx=(W-bw)/2,by=cy+56;
      roundRectPath(c,bx,by,bw,bh,31);
      c.fillStyle=secret?'#932963':theme?theme.badge:'#bc2616';c.fill();
      c.fillStyle='#fff5ca';c.textAlign='center';c.textBaseline='middle';
      c.fillText(badgeText,W/2,by+bh/2+1);

      const heroY=cy+370;
      c.save();c.translate(W/2,heroY);
      const rays=20;
      for(let i=0;i<rays;i++){
        c.beginPath();c.moveTo(0,0);
        const a0=i*Math.PI*2/rays,a1=a0+Math.PI/rays;
        c.arc(0,0,250,a0,a1);c.closePath();
        const rg=c.createRadialGradient(0,0,30,0,0,250);
        rg.addColorStop(0,secret?'rgba(255,176,34,.52)':theme?theme.ray:'rgba(255,191,54,.46)');
        rg.addColorStop(1,secret?'rgba(255,191,54,0)':theme?theme.ray.replace(/[\d.]+\)$/,'0)'):'rgba(255,191,54,0)');
        c.fillStyle=rg;c.fill();
      }
      c.restore();

      const [sx,sy,side]=frames[id];
      const drawSize=410;
      c.save();
      c.shadowColor='rgba(159,83,24,.28)';c.shadowBlur=18;c.shadowOffsetY=10;
      c.drawImage(spriteImg,sx,sy,side,side,W/2-drawSize/2,heroY-drawSize/2,drawSize,drawSize);
      c.restore();

      c.font='400 84px Lucky,"PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle=theme?theme.titleShadow:'#ffc34f';c.fillText(title,W/2,cy+654);
      c.fillStyle=secret?'#b21858':theme?theme.title:'#c8221c';c.fillText(title,W/2,cy+648);

      c.font='700 36px system-ui,"PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle=theme?theme.ink:'#791c14';
      const verses=lines.split('\n');
      verses.forEach((line,idx)=>{
        c.fillText(line,W/2,cy+788+(idx-(verses.length-1)/2)*60);
      });

      c.save();
      c.setLineDash([12,10]);c.lineWidth=3;c.strokeStyle=theme?theme.dash:'#eab25e';
      c.beginPath();c.moveTo(cx+44,cy+888);c.lineTo(cx+cw-44,cy+888);c.stroke();
      c.restore();

      c.font='400 38px Lucky,"PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle=theme?theme.foot:'#a83a24';
      c.textAlign='left';
      c.fillText('2027 新年快乐',cx+70,cy+960);
      c.font='700 28px system-ui,"PingFang SC","Microsoft YaHei",sans-serif';
      c.fillText('扫码扭一只属于你的好运咩',cx+70,cy+1013);
      drawInvite(c,cx+cw-213,cy+911,4);

      if(touchSave){
        preview(cv.toDataURL('image/png'),'2027 好运签 · '+name);
        saveLabel.textContent='保存签图';
      }else{
        const blob=await new Promise(res=>cv.toBlob(res,'image/png'));
        if(revision!==cardRevision)return;
        if(!blob)throw new Error('toBlob failed');
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url;a.download=`2027好运签-${name}.png`;
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),4000);
        saveBtn.classList.add('copied');
        saveLabel.textContent='已生成';
        flash('好运签已生成，请查看下载列表');
        clearTimeout(saveTimer);
        saveTimer=setTimeout(()=>{saveBtn.classList.remove('copied');saveLabel.textContent='保存签图'},2000);
      }
    }catch{
      if(revision!==cardRevision)return;
      flash(location.protocol==='file:'?'请通过本地服务或线上链接打开以保存签图':'保存签图失败，请截图保存');
      saveLabel.textContent='保存签图';
    }finally{
      if(revision===cardRevision)saveBtn.disabled=false;
    }
  }

  function cleanWish(){
    return policy?policy.cleanText(blessInput.value):blessInput.value.trim();
  }
  function wishLimit(text){
    const count=policy?policy.splitGraphemes(text).length:Array.from(text).length;
    const limit=policy?.MAX_WISH||40;
    const problem=count>limit?'请再精简 '+(count-limit)+' 个字':
      text.length>(policy?.MAX_UNITS||240)?'组合表情太多，请精简一点':'';
    return {count,limit,problem};
  }
  function submitBlessing(e){
    e?.preventDefault();
    if(!blessInput)return;
    const text=cleanWish();
    if(!text||wishLimit(text).problem){updateInput();blessInput.focus();return}
    const privateOnly=$('private-wish').checked;
    if(!privateOnly&&!policy){
      ensurePolicy();updateInput();blessInput.focus();return;
    }
    const notice=privateOnly?'仅本次播放，不保存、不公开':publishNotice(text);
    // Do not consume a public draft if there is nowhere to enqueue it.
    if(!notice&&BLESSING_API){
      readOutbox();
      if(pendingBlessings.length>=10&&!pendingBlessings.some(job=>job.text===text)){
        updateDelivery();
        hint.textContent='待发布已满，请稍后再发或先处理祝福记录';
        blessInput.focus();return;
      }
    }
    $('private-wish').checked=false;
    haptic(15);
    blessInput.value='';
    setComposing(false,true);
    sound?.bloom(.88);
    $('party-again').focus({preventScroll:true});
    sky.burstBlessing(text,!!notice);

    // Local playback is immediate. A late reply must not overwrite the next wish.
    const revision=++messageRevision;
    function report(message){
      if(revision===messageRevision&&!party.hidden)$('sent').textContent=message;
    }
    $('retry-wish').hidden=true;
    // Only a public wish submitted during this visit can go on a keepsake.
    if(notice||!BLESSING_API){
      lastSubmit={text:'',ts:0};
      report(notice||'已在本机绽放，未公开');return;
    }
    const now=Date.now();
    const duplicate=pendingBlessings.find(job=>job.text===text);
    if(!duplicate&&lastSubmit.published&&lastSubmit.text===text&&now-lastSubmit.ts<3000){
      updateDelivery();
      report(lastSubmit.result||'已再次绽放，不重复发布');
      return;
    }
    const job=duplicate||enqueueWish(text);
    if(!job){
      lastSubmit={text:'',ts:0};
      report('已在本机绽放，未公开');return;
    }
    lastSubmit={text,ts:now,revision,id:job.id};
    if(duplicate&&job.attempts>=5)retryJob(job);
    if(navigator.onLine===false)report(job.saved?'已在本机绽放，联网后自动发布':'仅本页等待联网，请暂勿关闭');
    else if(duplicate||retryTimer||flushingPending||now<nextPostAt)report('已在本机绽放，正在排队发布');
    else report('祝福已绽放，正在发布…');
    updateDelivery();
    flushPendingBlessings();
  }

  function finishSpin(){
    rolling=false;
    stage.classList.remove('spinning');
    button.disabled=machine.disabled=collection.disabled=lineup.disabled=skyLink.disabled=false;
    button.removeAttribute('aria-busy');
    machine.removeAttribute('aria-busy');
    machine.setAttribute('aria-label',machineLabel);
  }
  const machineLabel=machine.getAttribute('aria-label');
  function spin(e){
    if(!sheet.hidden||!party.hidden)return;
    if(rolling){
      if(!button.disabled&&engine.hurrySpin()){
        button.disabled=machine.disabled=true;
        $('tagline').textContent='小羊马上就出来啦';
        $('cta').textContent='开蛋啦';
        haptic(10);
      }
      return;
    }
    const origin=e?.currentTarget||button;
    rolling=true;
    stage.classList.add('spinning');
    const id=draw();
    const canHurry=found.size>=1&&found.size<=4;
    collection.disabled=lineup.disabled=skyLink.disabled=true;
    button.disabled=machine.disabled=!canHurry;
    button.setAttribute('aria-busy','true');
    machine.setAttribute('aria-busy','true');
    if(canHurry){
      $('tagline').textContent='再点一下，提前开蛋';
      machine.setAttribute('aria-label','再点一下，提前开蛋');
    }
    $('cta').textContent=canHurry?'再点开蛋':'转运中';
    haptic(18);
    sound?.turn();
    // Give the night score the full six draws to load, even on slow links.
    sound?.prepareNight();
    getNight().catch(()=>{});
    engine.spin(id,()=>{$('cta').textContent='出货啦';haptic([12,30,20])},()=>{
      // Another tab may have completed a draw while the capsule was moving.
      restoreCollection();
      const complete=found.size===5&&!found.has(id);
      found.add(id);last=id;
      if(complete)premierePending=true;
      if(found.size===6)unlockedParty=true;
      update(true);
      finishSpin();
      prize(id,true,complete,origin);
    });
  }

  machine.onclick=button.onclick=spin;
  collection.onclick=lineup.onclick=$('mycats').onclick=book;
  skyLink.onclick=openParty;
  copyBtn.onclick=copyBlessing;
  saveBtn.onclick=saveCardImage;
  function resetRound(){
    // The album is on the machine screen. Leave/re-entry saves the show,
    // but an explicit new collection must discard its beat and chosen sheep.
    sky?.stopSky();
    premierePending=false;
    found.clear();bag=[];last=undefined;currentId=null;
    update(true);
  }
  resetBtn.onclick=()=>{
    if(!resetArmed){
      resetArmed=true;
      resetBtn.classList.add('confirming');
      resetBtn.textContent='再点一次清空本轮';
      clearTimeout(resetTimer);
      resetTimer=setTimeout(disarmReset,3000);
      return;
    }
    resetRound();
    $('back').focus({preventScroll:true});
    flash(unlockedParty?'新一轮开始，烟花依然可看':'本轮已重置，重新出发吧！');
  };
  $('back').onclick=()=>{
    if(found.size===6)openParty();
    else returnToDraw();
  };

  const hint=$('bless-hint'),publicHint=hint.textContent;
  function updateInput(){
    const text=cleanWish(),{count,limit,problem}=wishLimit(text);
    const notice=problem||($('private-wish').checked?'仅本次播放，不保存、不公开':text&&publishNotice(text));
    $('remaining').textContent=count+'/'+limit;
    $('bless-send').disabled=!text||!!problem;
    blessInput.setAttribute('aria-invalid',String(!!problem));
    blessForm.classList.toggle('local-only',!!notice);
    $('bless-send').textContent=!policy&&!$('private-wish').checked?'重试':notice&&!problem?'自己看':'发射';
    if(hint.textContent!==(notice||publicHint))hint.textContent=notice||publicHint;
    fitWishInput();
  }
  function fitWishInput(){
    if(blessForm.hidden)return;
    blessInput.style.height='auto';
    const height=Math.max(44,blessInput.scrollHeight+1);
    blessInput.style.height=Math.min(144,height)+'px';
    blessForm.classList.toggle('multiline',height>46);
  }
  // Mobile browsers can shrink the visual viewport without changing 100dvh.
  function fitKeyboard(){
    const view=window.visualViewport;
    if(recordsOpen()){
      records.style.height=(view?.height||innerHeight)+'px';
      records.style.top=(view?.offsetTop||0)+'px';
    }
    if(!view||blessForm.hidden||view.scale!==1){
      party.style.removeProperty('height');
      party.style.removeProperty('top');
      return;
    }
    party.style.height=view.height+'px';
    party.style.top=view.offsetTop+'px';
  }
  function setComposing(active,sending=false){
    if(active&&blessForm.hidden&&!['compose','records','confirm'].includes(ownScreen().layer))pushScreen({...ownScreen(),layer:'compose'});
    if(!active&&!blessForm.hidden)dismissLayer('compose');
    blessForm.hidden=!active;
    $('party-close').setAttribute('aria-label',active?'收起祝福输入框':'回到扭蛋机');
    $('party-again').hidden=active;
    party.classList.toggle('composing',active);
    if(!active)fitKeyboard();
    const holding=sky.setWriting(active,sending);
    $('night-sky').disabled=holding;
    sound?.composing(active,holding);
    if(sending)updateReplay();
    if(active){
      printVersion++;
      $('sent').textContent='';
      $('record-note').textContent='';
      updateDelivery();updateInput();
      // Keep focus in the tap handler so iOS opens the keyboard.
      blessInput.focus({preventScroll:true});
      fitKeyboard();
    }else{
      blessInput.blur();
      if(!sending&&lastSubmit.result&&lastSubmit.revision===messageRevision&&!party.hidden)
        $('sent').textContent=lastSubmit.result;
    }
  }
  window.visualViewport?.addEventListener('resize',fitKeyboard);
  window.visualViewport?.addEventListener('scroll',fitKeyboard);
  $('private-wish').onchange=updateInput;
  let keepsakeHintShown=false;
  $('retry-wish').onclick=()=>{
    if(!lastSubmit.published||party.hidden||!blessForm.hidden||sky.showBeat()!==null)return;
    sky.burstBlessing(lastSubmit.text);
    $('sent').textContent=keepsakeHintShown?'重放刚才的祝福，没有重复发布':'祝福已重放，也可以做成纪念卡';
    keepsakeHintShown=true;
    haptic(12);
  };
  const records=$('record-dialog');
  function openRecords(){
    if(blessForm.hidden||recordsOpen())return;
    returnScroll=party.scrollTop;
    blessInput.blur();
    recordAction=null;
    $('record-confirm').hidden=true;$('record-list').hidden=false;
    $('record-close').textContent='收起';
    $('record-note').textContent='';
    if(!['records','confirm'].includes(ownScreen().layer))pushScreen({...ownScreen(),layer:'records'});
    if(records.showModal)records.showModal();
    else{records.setAttribute('open','');party.setAttribute('inert','')}
    fitKeyboard();syncDelivery();$('record-scroll').scrollTop=0;
    $('record-close').focus({preventScroll:true});
  }
  function closeRecords(navigate=true){
    if(!recordsOpen())return;
    clearTimeout(countdownTimer);recordAction=null;
    if(records.close)records.close();
    else{records.removeAttribute('open');party.removeAttribute('inert')}
    if(navigate){
      if(ownScreen().layer==='confirm'){try{history.go(-2)}catch{}}
      else dismissLayer('records');
    }
    party.scrollTop=returnScroll;
    ($('delivery-tools').hidden?$('cancel-bless'):$('delivery-tools')).focus({preventScroll:true});
  }
  function previousRecordView(navigate=true){
    if(!recordAction){closeRecords(navigate);return}
    recordAction=null;
    $('record-confirm').hidden=true;$('record-list').hidden=false;
    $('record-close').textContent='收起';
    if(navigate)dismissLayer('confirm');
    updateDelivery();
    (recordOrigin?.offsetParent?recordOrigin:$('record-close')).focus();
  }
  function confirmRecords(action,origin){
    syncDelivery();
    const {history,pending}=recordCounts();
    recordOrigin=origin;
    recordAction={action,history,pending,ids:pendingBlessings.map(j=>j.id).join(',')};
    const affected=action==='history'?'清除 '+history+' 条本机历史。'+(pending?pending+' 条待发祝福仍会继续发布。':''):
      action==='stop'?'停止 '+pending+' 条待发祝福的重试，保留 '+history+' 条本机历史。':
      '清除 '+history+' 条本机历史，停止 '+pending+' 条待发祝福的重试。';
    $('record-impact').textContent=affected+'已公开的祝福仍在公共夜空。已发送的请求可能已被接收，无法保证撤回。';
    $('record-note').textContent='';
    $('record-list').hidden=true;$('record-confirm').hidden=false;
    $('record-apply').textContent=action==='history'?'确认清除历史':action==='stop'?'确认停止重试':'确认全部清除';
    $('record-close').textContent='返回';
    $('record-scroll').scrollTop=0;
    clearTimeout(countdownTimer);
    pushScreen({...ownScreen(),layer:'confirm'});
    $('record-cancel').focus();
  }
  $('delivery-tools').onclick=openRecords;
  $('record-close').onclick=$('record-cancel').onclick=()=>previousRecordView();
  records.addEventListener('cancel',e=>{e.preventDefault();previousRecordView()});
  $('forget-wishes').onclick=e=>confirmRecords('history',e.currentTarget);
  $('stop-all').onclick=e=>confirmRecords('stop',e.currentTarget);
  $('clear-all').onclick=e=>confirmRecords('all',e.currentTarget);
  $('record-apply').onclick=()=>{
    if(!recordAction)return;
    const {action,history,ids}=recordAction;
    syncDelivery();
    if(history!==recordCounts().history||ids!==pendingBlessings.map(j=>j.id).join(',')){
      previousRecordView();
      $('record-note').textContent='记录已变化，请核对后再操作。';
      return;
    }
    const result=manageRecords(action);
    previousRecordView();
    $('record-note').textContent=!result.ok?'本机存储操作未全部完成。请检查浏览器存储权限后重试。':
      action==='stop'?'已停止全部重试，本机历史已保留。':
      action==='all'?'本机历史已清除，已停止全部重试。':
      '本机历史已清除。'+(result.remaining?result.remaining+' 条待发祝福仍会继续发布。':'');
    $('record-scroll').scrollTop=0;
    $('record-close').focus({preventScroll:true});
  };

  $('party-again').onclick=()=>{haptic(12);setComposing(true)};
  $('cancel-bless').onclick=()=>{
    setComposing(false);
    $('party-again').focus({preventScroll:true});
  };
  blessInput.addEventListener('input',updateInput);
  window.addEventListener('resize',fitWishInput);
  blessInput.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!e.shiftKey)submitBlessing(e);
  });
  blessForm.addEventListener('submit',submitBlessing);
  $('party-close').onclick=leaveParty;
  function tapNight(e){
    haptic(10);
    sound?.bloom(.68);
    if(e.detail===0&&!e.clientX&&!e.clientY)sky.burstSky();
    else{
      const rect=$('sky').getBoundingClientRect();
      sky.burstAt(e.clientX-rect.left,e.clientY-rect.top);
    }
  }
  $('night-sky').onclick=tapNight;
  $('poster-close')?.addEventListener('click',closePoster);
  posterModal?.addEventListener('click',e=>{if(e.target===posterModal)closePoster()});
  sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('.close'))leaveSheet()});
  document.addEventListener('keydown',e=>{
    if(recordsOpen()){
      if(e.key==='Escape'){e.preventDefault();previousRecordView()}
      else if(e.key==='Tab'){
        const keys=[...records.querySelectorAll('button,summary,[tabindex="0"]')].filter(n=>n.offsetParent!==null);
        const first=keys[0],last=keys[keys.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
        if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
      }
      return;
    }
    if(posterModal&&!posterModal.hidden){
      if(e.key==='Escape')closePoster();
      else if(e.key==='Tab'){
        const keys=[...posterModal.querySelectorAll('button,a[href],input')].filter(n=>n.offsetParent!==null);
        const first=keys[0],lastKey=keys[keys.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();lastKey.focus()}
        if(!e.shiftKey&&document.activeElement===lastKey){e.preventDefault();first.focus()}
      }
      return;
    }
    const activePanel=!party.hidden?party:(!sheet.hidden?(result.hidden?album:result):null);
    if(!activePanel){
      if(e.code==='Space'&&e.target===document.body){e.preventDefault();spin()}
      return;
    }
    if(e.isComposing)return;
    if(e.key==='Escape'){
      if(!blessForm.hidden)$('cancel-bless').click();
      else if(!party.hidden)leaveParty();
      else leaveSheet();
      return;
    }
    if(!result.hidden&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))browse(e.key==='ArrowLeft'?-1:1);
    if(e.key!=='Tab')return;
    const all=[...activePanel.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),a[href],summary')].filter(el=>el.offsetParent!==null);
    if(!all.length)return;
    const a=all[0],z=all[all.length-1];
    if(e.shiftKey && document.activeElement===a){e.preventDefault();z.focus()}
    else if(!e.shiftKey && document.activeElement===z){e.preventDefault();a.focus()}
  });
  document.addEventListener('visibilitychange',()=>{
    refreshWhileVisible('enter');
    if(!document.hidden){syncDelivery();flushPendingBlessings()}
    else clearTimeout(countdownTimer);
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted){syncDelivery();flushPendingBlessings();refreshWhileVisible('enter')}
  });
  window.addEventListener('online',()=>{resumePending();refreshWhileVisible(true)});
  window.addEventListener('offline',()=>{stopFeed();updateDelivery()});
  window.addEventListener('storage',event=>{
    if(event.key===feedCacheKey){
      if(restoreFeed()&&!visibleRequest&&!party.hidden&&!document.hidden)refreshWhileVisible();
      return;
    }
    if(event.key===collectionKey&&!rolling&&party.hidden&&sheet.hidden&&restoreCollection())update();
    if(event.key===null||[myBlessKey,oldPersonalKey,clearKey,limitKey,pendingBlessKey].includes(event.key)||
      [jobPrefix,resultPrefix,waitPrefix].some(prefix=>event.key?.startsWith(prefix))){
      syncDelivery(event.key);
      scheduleBackup();
    }
  });
  // Store screen names only. Never put text or generated pictures in history.
  window.addEventListener('popstate',()=>{
    opening++;
    const state=ownScreen();
    if(!posterModal.hidden&&state.layer!=='poster')closePoster();
    const managing=state.layer==='records'||state.layer==='confirm';
    if(recordsOpen()&&!managing)closeRecords(false);
    if(recordAction&&state.layer!=='confirm')previousRecordView(false);
    if(!blessForm.hidden&&state.layer!=='compose'&&!managing){
      setComposing(false);$('party-again').focus({preventScroll:true});
    }
    if(rolling)return;
    if(state.fireworks===visit&&unlockedParty){
      if(party.hidden)showParty();
      else if(managing){
        if(blessForm.hidden)setComposing(true);
        if(!recordsOpen())openRecords();
      }else if(state.layer==='compose'&&blessForm.hidden)setComposing(true);
      else if(state.layer==='poster'&&posterModal.hidden)photo.click();
      return;
    }
    if(!party.hidden)closeParty();
    if(state.panel==='album')show(album);
    else if(state.panel==='detail'&&found.has(state.id)){
      if(result.hidden)prize(state.id,false);
    }else if(state.panel==='fresh'&&found.has(state.id)){
      if(result.hidden||currentId!==state.id)prize(state.id,false,found.size===6,undefined,true);
    }else if(!sheet.hidden)close();
    // A forward traversal can reopen the preview without keeping an image
    // in history. Only rebuild an in-page preview, never start a download.
    if(touchSave&&state.layer==='poster'&&!result.hidden&&posterModal.hidden)saveCardImage();
  });
  restoreCollection();
  update();
  flushPendingBlessings();
}
