function startLuckyGame(spriteImg,getArt,audio){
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
  // Draws belong to this visit only. Retire both old saves without touching wishes.
  const found=new Set();
  let bag=[], unlockedParty=false,premierePending=false;
  try{
    localStorage.removeItem('lucky-sheep-2027.collection.v1');
    localStorage.removeItem('lucky-cat-2027.collection.v1');
  }catch{}
  const myBlessKey='lucky-sheep-2027.my-blessings.v1';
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
  try{const arr=JSON.parse(localStorage.getItem(myBlessKey)||'[]');if(Array.isArray(arr))myBlessings=arr.filter(s=>typeof s==='string'&&s.trim())}catch{}
  try{const arr=JSON.parse(localStorage.getItem(pendingBlessKey)||'[]');if(Array.isArray(arr))pendingBlessings=arr.filter(s=>typeof s==='string'&&s.trim()).slice(0,10)}catch{}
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
  const sky=fireworkSky($('sky'),$('night-sky'),{
    nightBeat:()=>sound?.nightBeat(),bloom:level=>sound?.bloom(level)
  });
  const nightClouds=new Image();
  // History stores only which screen is open. A fresh document never
  // inherits a collection or an unlocked screen from a previous visit.
  const visit=performance.timeOrigin||Date.now();

  spriteImg.decode?.().catch(()=>{});

  function haptic(pattern){
    if(!document.hidden&&navigator.vibrate)try{navigator.vibrate(pattern)}catch{}
  }
  function savePendingBlessings(){
    try{localStorage.setItem(pendingBlessKey,JSON.stringify(pendingBlessings))}catch{}
  }
  const policy=globalThis.blessingPolicy;
  const reasons={
    contact_not_allowed:'可能包含联系方式，仅自己可见',
    link_not_allowed:'含有链接，仅自己可见',
    numeric_only:'这串数字像账号，仅自己可见',
    spam_repeat:'重复内容较多，仅自己可见',
    ad_or_spam:'可能包含推广信息，仅自己可见',
    meaningless:'试试加上文字或表情，仅自己可见'
  };
  function publishNotice(text){
    if(!policy)return '暂时无法公开，仅自己可见';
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
    // A successful post also comes back in the public feed. Count it only once.
    const mine=new Set([...myBlessings,...pendingBlessings].map(s=>shortFortune(s.trim())));
    const shared=[...new Set(sharedBlessings.map(s=>shortFortune(s.trim())))].filter(s=>!mine.has(s));
    if(shared.length<6)shared.push(...defaultBlessings.filter(s=>!mine.has(s)));
    sky.setBlessings(shared,[...mine]);
  }
  const feedCacheKey='lucky-sheep-2027.public-blessings.v2';
  const feedTTL=60000;
  let refreshedAt=0,feedTimer,feedRevision=0;
  // Older tabs can still write the old cache. Use it only on first upgrade,
  // and revalidate immediately even if its timestamp was recent.
  function restoreFeed(){
    try{
      const saved=localStorage.getItem(feedCacheKey);
      const cached=JSON.parse(saved??localStorage.getItem('lucky-sheep-2027.gh-blessings.v1'));
      if(!Array.isArray(cached?.items))return;
      sharedBlessings=publicItems(cached.items);
      if(saved&&cached.ts>0&&cached.ts<=Date.now())refreshedAt=cached.ts;
    }catch{}
  }
  function storeFeed(){
    try{localStorage.setItem(feedCacheKey,JSON.stringify({ts:refreshedAt,items:sharedBlessings}))}catch{}
    syncBlessingPool();
  }
  async function loadPublicFeed(force=false){
    if(!policy||!BLESSING_API||feedLoading)return;
    if(!force&&refreshedAt&&Date.now()-refreshedAt<feedTTL)return;
    feedLoading=true;
    const revision=feedRevision;
    try{
      const {res,data}=await fetchJsonWithTimeout(BLESSING_API,{cache:'no-store'});
      if(!res.ok||!Array.isArray(data?.items)||data.error||data.items.some(s=>typeof s!=='string'))return;
      // An earlier GET can finish after the POST confirming a new wish.
      if(revision!==feedRevision)return;
      sharedBlessings=publicItems(data.items);
      refreshedAt=Date.now();
      storeFeed();
    }catch{
      // Keep the last good feed until the Worker responds again.
    }finally{
      feedLoading=false;
    }
  }
  function refreshWhileVisible(){
    clearTimeout(feedTimer);
    if(party.hidden||document.hidden)return;
    loadPublicFeed();
    feedTimer=setTimeout(refreshWhileVisible,feedTTL);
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
    const bytes=new Uint8Array(16);
    try{globalThis.crypto.getRandomValues(bytes)}
    catch{
      // Compatibility for old embedded browsers. This ID grants no access.
      for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
    }
    localClientId=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
    try{localStorage.setItem(clientKey,localClientId)}catch{}
    return localClientId;
  }
  async function postBlessingOnce(text){
    return fetchJsonWithTimeout(BLESSING_API,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text,clientId:getClientId()})
    });
  }
  const postGap=6250; // Allow for the Worker's six-second limit per browser.
  let retryTimer,retryCount=0,nextPostAt=0;
  function reportDelivery(text,message){
    if(lastSubmit.text!==text)return;
    lastSubmit.result=message;
    if(lastSubmit.revision===messageRevision&&!party.hidden){
      $('sent').textContent=message;
    }
  }
  function scheduleFlush(wait){
    retryTimer=setTimeout(()=>{
      retryTimer=null;
      flushPendingBlessings();
    },wait);
  }
  function retryLater(text,res){
    if(++retryCount>4){
      reportDelivery(text,'已在本机绽放，下次进入时重试');
      return;
    }
    const after=res?.headers.get('Retry-After')||'';
    const delay=/^\d+$/.test(after)?Number(after)*1000:Date.parse(after)-Date.now();
    const backoff=3000*2**(retryCount-1);
    reportDelivery(text,'已在本机绽放，稍后自动重试发布');
    scheduleFlush(Math.max(backoff,res?.status===429?postGap:0,Math.min(delay||0,3600000)));
  }
  // A single queue owns both the first request and any retries. Do not
  // mark a local animation or a duplicate as a newly published wish.
  async function flushPendingBlessings(){
    if(!policy||!BLESSING_API||flushingPending||retryTimer||navigator.onLine===false)return;
    flushingPending=true;
    if(retryCount>4)retryCount=0;
    try{
      while(pendingBlessings.length){
        const text=pendingBlessings[0];
        let message=publishNotice(text);
        if(!message){
          const remaining=nextPostAt-Date.now();
          if(remaining>0){scheduleFlush(remaining);break}
          try{
            const {res,data}=await postBlessingOnce(text);
            if(res.status>=500||[408,409,429].includes(res.status)||(res.ok&&data?.ok!==true)){
              retryLater(text,res);
              break;
            }
            if(res.ok&&data?.ok===true){
              nextPostAt=Date.now()+postGap;
              if(data.deduplicated){
                message='已有相同祝福，不重复发布';
              }else{
                message='🎆 祝福已升空，正在飞向大家的夜空';
                feedRevision++;
                sharedBlessings=publicItems([text,...sharedBlessings]);
                storeFeed();
              }
              if(lastSubmit.text===text){
                lastSubmit.published=true;
                lastSubmit.onPublish?.();
              }
            }else if(res.status===422||data?.moderated){
              message=reasons[data?.reason]||'这条祝福仅自己可见';
            }else{
              message='已在本机绽放，未确认公开';
            }
          }catch{
            retryLater(text);
            break;
          }
        }
        pendingBlessings.shift();
        savePendingBlessings();
        retryCount=0;
        reportDelivery(text,message);
      }
    }finally{
      flushingPending=false;
    }
  }
  restoreFeed();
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
  function draw(){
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
    item.onclick=()=>prize(id,false);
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
  function update(){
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
  function close(){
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
    try{history.pushState({fireworks:visit},'')}catch{}
    showParty();
  }
  function playSky(premiere){
    sky.startSky(premiere,urlParams.get('show')==='classic');
    sound?.night(true,premiere,sky.showBeat);
    if(!premiere)sound?.bloom(.82);
  }
  function showParty(){
    if(!posterModal.hidden)closePoster();
    flushPendingBlessings();
    engine.stop();
    resetActionButtons();
    disarmReset();
    if(sheet.hidden&&party.hidden)focusBefore=skyLink;
    sheet.hidden=true;album.hidden=true;result.hidden=true;
    $('sent').textContent='';
    $('status').textContent='';
    setComposing(false);
    stage.setAttribute('inert','');
    // The night scene is opaque. Don't composite the blurred machine behind
    // every firework frame on mobile WebViews.
    stage.hidden=true;
    themeColor.content='#0d1240';
    party.hidden=false;
    refreshWhileVisible();
    const premiere=premierePending;
    premierePending=false;
    party.scrollTop=0;
    playSky(premiere);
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
    closeParty();
    // Keep the in-page arrow usable even if an embedded browser blocks history.
    try{if(history.state?.fireworks===visit)history.back()}catch{}
  }
  function closeParty(){
    if(!posterModal.hidden)closePoster();
    printVersion++;
    messageRevision++;
    clearTimeout(feedTimer);
    sky.stopSky();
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
    printVersion++;
    personalLine='';
    delete lastSubmit.onPublish;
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
  function book(e){engine.stop();resetActionButtons();$('status').textContent='';show(album,e.currentTarget)}
  function prize(id,fresh,complete=false,origin){
    currentId=id;
    resetActionButtons();
    const [name,kind,title,lines]=cards[id];
    result.classList.toggle('secret',id===5);
    result.dataset.prize=String(id);
    position($('cat'),id);
    $('edition').textContent=name+' · '+kind+(id===5?'':'签');
    $('prize').textContent=title;
    $('verse').textContent=lines;
    $('prev-card').hidden=$('next-card').hidden=fresh||found.size<2;
    const finale=complete||(!fresh&&found.size===6);
    $('again').textContent=finale?'放烟花':'再扭一次';
    $('again').onclick=finale?openParty:()=>{close();spin()};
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
    // 无论是否通过线上审核，发祝福本人始终立刻在本地屏幕与本地池可见
    myBlessings=[text,...myBlessings.filter(s=>s!==text)].slice(0,20);
    try{localStorage.setItem(myBlessKey,JSON.stringify(myBlessings))}catch{}
    syncBlessingPool();
    haptic(15);
    sound?.bloom(.88);
    blessInput.value='';
    setComposing(false);
    $('party-again').focus({preventScroll:true});
    sky.burstBlessing(text);

    // Local playback is immediate. A late reply must not overwrite the next wish.
    const revision=++messageRevision;
    function report(message){
      if(revision===messageRevision&&!party.hidden)$('sent').textContent=message;
    }
    const notice=publishNotice(text);
    // Only a public wish submitted during this visit can go on a keepsake.
    if(notice||!BLESSING_API){
      lastSubmit={text:'',ts:0};
      report(notice||'已在本机绽放，未公开');return;
    }
    const now=Date.now();
    const duplicate=pendingBlessings.includes(text);
    if(!duplicate&&now-refreshedAt<feedTTL&&sharedBlessings.some(s=>policy.wishKey(s)===policy.wishKey(text))){
      lastSubmit={text,ts:now,revision,published:true};
      report('已有相同祝福，不重复发布');
      return;
    }
    if(!duplicate&&lastSubmit.text===text&&now-lastSubmit.ts<3000){
      report(lastSubmit.result||'已再次绽放，不重复发布');
      return;
    }
    if(!duplicate){
      if(pendingBlessings.length>=10){
        report('等待发布的祝福较多，这条仅自己可见');
        return;
      }
      pendingBlessings.push(text);
      savePendingBlessings();
    }
    lastSubmit={text,ts:now,revision};
    if(navigator.onLine===false)report('已在本机绽放，联网后自动发布');
    else if(duplicate||retryTimer||flushingPending||now<nextPostAt)report('已在本机绽放，正在排队发布');
    else report('祝福已绽放，正在发布…');
    flushPendingBlessings();
  }

  function finishSpin(){
    rolling=false;
    stage.classList.remove('spinning');
    button.disabled=machine.disabled=collection.disabled=lineup.disabled=skyLink.disabled=false;
    button.removeAttribute('aria-busy');
    machine.removeAttribute('aria-busy');
  }
  function spin(e){
    if(rolling||!sheet.hidden||!party.hidden)return;
    const origin=e?.currentTarget||button;
    rolling=true;
    stage.classList.add('spinning');
    const id=draw();
    button.disabled=machine.disabled=collection.disabled=lineup.disabled=skyLink.disabled=true;
    button.setAttribute('aria-busy','true');
    machine.setAttribute('aria-busy','true');
    $('cta').textContent='转运中';
    haptic(18);
    sound?.turn();
    // Give the night score the full six draws to load, even on slow links.
    sound?.prepareNight();
    engine.spin(id,()=>{$('cta').textContent='出货啦';haptic([12,30,20])},()=>{
      const complete=found.size===5&&!found.has(id);
      found.add(id);last=id;
      if(complete)premierePending=true;
      if(found.size===6)unlockedParty=true;
      update();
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
    premierePending=false;
    found.clear();bag=[];last=undefined;currentId=null;
    update();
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
    else{close();spin()}
  };

  const hint=$('bless-hint'),publicHint=hint.textContent;
  function updateInput(){
    const text=cleanWish(),{count,limit,problem}=wishLimit(text);
    const notice=problem||(text&&publishNotice(text));
    $('remaining').textContent=count+'/'+limit;
    $('bless-send').disabled=!text||!!problem;
    blessInput.setAttribute('aria-invalid',String(!!problem));
    blessForm.classList.toggle('local-only',!!notice);
    $('bless-send').textContent=notice&&!problem?'自己看':'发射';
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
    if(!view||blessForm.hidden||view.scale!==1){
      party.style.removeProperty('height');
      party.style.removeProperty('top');
      return;
    }
    party.style.height=view.height+'px';
    party.style.top=view.offsetTop+'px';
  }
  function setComposing(active){
    blessForm.hidden=!active;
    sound?.composing(active);
    $('party-again').hidden=active;
    party.classList.toggle('composing',active);
    if(active){
      printVersion++;
      $('sent').textContent='';
      updateInput();
      // Keep focus in the tap handler so iOS opens the keyboard.
      blessInput.focus({preventScroll:true});
    }else blessInput.blur();
    fitKeyboard();
  }
  window.visualViewport?.addEventListener('resize',fitKeyboard);
  window.visualViewport?.addEventListener('scroll',fitKeyboard);
  $('party-again').onclick=()=>{haptic(12);sky.skipShow();setComposing(true)};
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
  $('night-sky').onclick=e=>{
    haptic(10);
    sound?.bloom(.68);
    if(e.detail===0&&!e.clientX&&!e.clientY)sky.burstSky();
    else{
      const rect=$('sky').getBoundingClientRect();
      sky.burstAt(e.clientX-rect.left,e.clientY-rect.top);
    }
  };
  $('poster-close')?.addEventListener('click',closePoster);
  posterModal?.addEventListener('click',e=>{if(e.target===posterModal)closePoster()});
  sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('.close'))close()});
  document.addEventListener('keydown',e=>{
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
      else close();
      return;
    }
    if(!result.hidden&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))browse(e.key==='ArrowLeft'?-1:1);
    if(e.key!=='Tab')return;
    const all=[...activePanel.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),a[href]')].filter(el=>el.offsetParent!==null);
    if(!all.length)return;
    const a=all[0],z=all[all.length-1];
    if(e.shiftKey && document.activeElement===a){e.preventDefault();z.focus()}
    else if(!e.shiftKey && document.activeElement===z){e.preventDefault();a.focus()}
  });
  document.addEventListener('visibilitychange',refreshWhileVisible);
  window.addEventListener('online',()=>{flushPendingBlessings();if(!party.hidden)loadPublicFeed(true)});
  // Same-document navigation and cache restores keep this round in memory.
  window.addEventListener('popstate',event=>{
    if(event.state?.fireworks===visit&&unlockedParty){
      if(party.hidden&&!rolling)showParty();
    }else if(!party.hidden)closeParty();
  });
  update();
  flushPendingBlessings();
}
