(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const GH_REPO='Ditto408/lucky-2027';
  const GH_LABEL='blessing';
  // 填入免登录持久化接口地址（如免费 Cloudflare Worker），游客无需登录 GitHub 即可直接写入
  const BLESSING_API='https://lucky-2027-blessing.481916424.workers.dev/';
  const cards=[
    ['暴富咩','财运','钱包吃撑了','愿你今年数钱数到手酸，\n花钱不用再做阅读理解。'],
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
    '2027 喜气洋洋，暴富暴美','羊年行大运，好事连连来','三阳开泰，万事顺遂','洋洋得意，烦恼全清零',
    '财运滚滚来，开心每一天','睡个好觉，醒来就有好消息','吉羊送福，平安喜乐','所愿皆成，前程似锦',
    '好运常伴，健康无忧','2027 稳稳幸福，天天开心'
  ];
  const key='lucky-sheep-2027.collection.v1', legacyKey='lucky-cat-2027.collection.v1';
  const myBlessKey='lucky-sheep-2027.my-blessings.v1', ghCacheKey='lucky-sheep-2027.gh-blessings.v1';
  const pendingBlessKey='lucky-sheep-2027.pending-blessings.v1';
  const urlParams=new URLSearchParams(location.search);
  const forceReset=urlParams.has('reset')||urlParams.has('fresh');
  if(forceReset){
    try{localStorage.removeItem(key);localStorage.removeItem(legacyKey)}catch{}
    try{
      urlParams.delete('reset');urlParams.delete('fresh');
      const qs=urlParams.toString();
      history.replaceState(null,'',location.pathname+(qs?'?'+qs:'')+location.hash);
    }catch{}
  }
  let saved={};
  try {saved=JSON.parse(localStorage.getItem(key)||localStorage.getItem(legacyKey)||'{}')||{}}catch{}
  const valid=n=>Number.isInteger(n)&&n>=0&&n<6;
  let found=new Set(Array.isArray(saved.found)?saved.found.filter(valid):[]);
  let bag=Array.isArray(saved.bag)?[...new Set(saved.bag.filter(valid))]:[];
  let unlockedParty=Boolean(saved.unlockedParty||found.size>=6);
  // 若上一轮已集齐全部 6 只，再次打开页面时自动开启新一轮（0/6），保留“已解锁烟花”直达入口
  if(found.size>=6){
    found=new Set();bag=[];
    try{localStorage.setItem(key,JSON.stringify({found:[],bag:[],unlockedParty:true}))}catch{}
  }
  let myBlessings=[], pendingBlessings=[];
  try{const arr=JSON.parse(localStorage.getItem(myBlessKey)||'[]');if(Array.isArray(arr))myBlessings=arr.filter(s=>typeof s==='string'&&s.trim())}catch{}
  try{const arr=JSON.parse(localStorage.getItem(pendingBlessKey)||'[]');if(Array.isArray(arr))pendingBlessings=arr.filter(s=>typeof s==='string'&&s.trim()).slice(0,10)}catch{}
  let ghBlessings=[], ghLoaded=false, ghLoading=false, flushingPending=false, lastSubmit={text:'',ts:0};

  let music=false, rolling=false, last, focusBefore, timer, copyTimer, saveTimer, resetTimer, burstTimer, currentId=null, pendingParty=false, resetArmed=false;
  const stage=$('stage'),machine=$('machine'),button=$('spin'),sound=$('music');
  const album=$('album'),sheet=$('overlay'),result=$('result'),collection=$('collection');
  const copyBtn=$('copy'),saveBtn=$('save'),resetBtn=$('reset-album');
  const party=$('party'),partySheep=$('party-sheep'),blessForm=$('bless-form'),blessInput=$('bless-input');
  const posterModal=$('poster-modal'),posterImg=$('poster-img');
  const engine=toyEngine(machine,$('tank'),$('effects'),$('sky'));

  // Preload and decode sprite sheet ahead of the first draw and poster export.
  const spriteImg=new Image();
  spriteImg.src='./assets/cats.webp';
  spriteImg.decode?.().catch(()=>{});

  function haptic(pattern){
    if(!document.hidden&&navigator.vibrate)try{navigator.vibrate(pattern)}catch{}
  }
  // 4-channel fireworks audio pool so rapid sky clicks & blessing launches overlap cleanly.
  const boomPool=Array.from({length:4},()=>new Audio('./assets/bloom.mp3'));
  boomPool.forEach(a=>{a.preload='none';a.playsInline=true});
  let boomIdx=0;
  function playBoom(volume=.72){
    if(!music||document.hidden)return;
    const track=boomPool[boomIdx++%boomPool.length];
    try{
      track.volume=Math.min(1,volume*(.86+Math.random()*.24));
      if(track.readyState>0)track.currentTime=0;
      track.play()?.catch(()=>{});
    }catch{}
  }

  function savePendingBlessings(){
    try{localStorage.setItem(pendingBlessKey,JSON.stringify(pendingBlessings))}catch{}
  }
  const zhDigitMap={零:'0',〇:'0',一:'1',二:'2',三:'3',四:'4',五:'5',六:'6',七:'7',八:'8',九:'9',壹:'1',贰:'2',貳:'2',叁:'3',參:'3',肆:'4',伍:'5',陆:'6',陸:'6',柒:'7',捌:'8',玖:'9'};
  const modRules={
    zalgo:/[\u0300-\u036F\u0483-\u0489\u1AB0-\u1AFF\u1DC0-\u1DFF]{3,}/,
    xss:/<\s*\/?\s*[a-z]|javascript:|data:|vbscript:|on\w+\s*=|!\[[^\]]*\]\(/i,
    url:/(?:https?:\/\/|www\.|t\.me\/|bit\.ly\/|[a-z0-9-]+(?:\.|\[\.\]|\(\.\)|点)(?:com|cn|net|org|io|me|cc|tv|xyz|top|vip|app|dev|site|shop|icu|link|gg)(?:$|[^a-z]))/i,
    contact:/(?<!\d)1[3-9]\d{9}(?!\d)|\d{9,}/,
    social:/(?:vx|wx|v信|威信|微芯|扣扣|qq|抖音号|抖音號|小红书号|小紅書號|快手号|快手號)\s*[:：]?\s*[a-z0-9_-]{4,}/i,
    spam:/(?:加微|加v|微信号|微信號|vx号|v信|威信|微芯|wechat|加q|qq群|扣扣群|电报|電報|telegram|刷单|刷單|兼职日结|兼職日結|代刷|网贷|網貸|博彩|菠菜|赌博|賭博|六合彩|时时彩|時時彩|办证|辦證|开发票|開發票|裸聊|约炮|約炮|外围|外圍|招嫖|色情|黄网|黃網|毛片|成人网|成人網|私服|开房|開房)/i,
    abuseZh:/(?:操你|草泥马|草泥馬|肏|傻逼|傻屄|煞笔|煞筆|沙比|妈逼|媽逼|尼玛|尼瑪|你妈死|你媽死|全家死|死全家|去死|狗娘|贱人|賤人|婊子|脑残|腦殘|智障|畜生|王八蛋|杂种|雜種|废物|廢物|自杀|自殺|跳楼|跳樓)/,
    abuseEn:/(?:^|[^a-z])(fuck|f[*_@u]+ck|shit|sh[*_1!]+t|bitch|b[*_1!]+tch|asshole|dick|pussy|cunt|whore|slut|nigger|faggot|retard|kys|cnm|nmsl|tmd|rnmd|wcnm|sb)(?:$|[^a-z])/i,
    repeatChar:/(.)\1{7,}/u,
    repeatPair:/(..)\1{4,}/u,
    pureDigits:/^\d{6,}$/,
    meaningful:/[\p{L}\p{N}\p{Extended_Pictographic}]/u
  };
  function canPublishOnline(text){
    if(!text||modRules.zalgo.test(text))return false;
    const norm=text.normalize('NFKC').toLowerCase();
    const compact=norm.replace(/[^\p{Script=Han}a-z0-9]/gu,'');
    const digitCompact=norm.replace(/[\uFE0E\uFE0F\u20E3]/g,'').replace(/[零〇一二三四五六七八九壹贰貳叁參肆伍陆陸柒捌玖]/g,ch=>zhDigitMap[ch]||ch).replace(/[^\d]/g,'');
    if(!modRules.meaningful.test(norm)||modRules.repeatChar.test(norm)||modRules.repeatPair.test(compact)||modRules.pureDigits.test(compact))return false;
    if(modRules.xss.test(norm)||modRules.url.test(norm)||modRules.contact.test(digitCompact)||modRules.social.test(norm))return false;
    if(modRules.spam.test(compact)||modRules.abuseZh.test(compact)||modRules.abuseEn.test(norm))return false;
    return true;
  }
  async function fetchWithTimeout(url,init={},ms=8000){
    const ac=typeof AbortController!=='undefined'?new AbortController():null;
    const id=ac?setTimeout(()=>ac.abort(),ms):0;
    try{return await fetch(url,ac?{...init,signal:ac.signal}:init)}
    finally{if(id)clearTimeout(id)}
  }
  function syncBlessingPool(){
    const merged=[...new Set([...myBlessings,...ghBlessings])];
    engine.setBlessings(merged.length?merged:defaultBlessings);
  }
  async function fetchGitHubPublicBlessings(){
    const res=await fetchWithTimeout(`https://api.github.com/repos/${GH_REPO}/issues?state=open&per_page=50`,{
      headers:{Accept:'application/vnd.github+json'}
    },8000);
    if(!res.ok)return null;
    const data=await res.json();
    if(!Array.isArray(data))return null;
    return data
      .filter(item=>!item.pull_request&&typeof item.title==='string'&&(
        /^\[祝福\]/.test(item.title.trim())||
        (Array.isArray(item.labels)&&item.labels.some(l=>l&&l.name===GH_LABEL))
      ))
      .map(item=>item.title.trim().replace(/^\[祝福\]\s*/,'').replace(/\s+/g,' ').slice(0,24))
      .filter(s=>Boolean(s)&&canPublishOnline(s));
  }
  async function loadGitHubBlessings(force=false){
    try{
      const cached=JSON.parse(localStorage.getItem(ghCacheKey)||'null');
      if(!force&&cached&&Array.isArray(cached.items)&&Date.now()-cached.ts<180000){
        ghBlessings=cached.items.filter(s=>typeof s==='string'&&canPublishOnline(s));
        ghLoaded=true;syncBlessingPool();return;
      }
    }catch{}
    if((ghLoaded&&!force)||ghLoading)return;
    ghLoading=true;
    try{
      let items=null;
      if(BLESSING_API){
        try{
          const res=await fetchWithTimeout(BLESSING_API,{},8000);
          if(res.ok){
            const data=await res.json();
            if(Array.isArray(data?.items))items=data.items;
          }
        }catch{}
      }
      if(items===null){
        try{items=await fetchGitHubPublicBlessings()}catch{}
      }
      if(Array.isArray(items)){
        ghBlessings=items;
        ghLoaded=true;
        try{localStorage.setItem(ghCacheKey,JSON.stringify({ts:Date.now(),items:ghBlessings}))}catch{}
      }
      syncBlessingPool();
    }finally{
      ghLoading=false;
    }
  }
  async function postBlessingOnce(text){
    const res=await fetchWithTimeout(BLESSING_API,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text})
    },8000);
    return res;
  }
  async function flushPendingBlessings(){
    if(!BLESSING_API||flushingPending||!pendingBlessings.length||navigator.onLine===false)return;
    flushingPending=true;
    try{
      while(pendingBlessings.length){
        const text=pendingBlessings[0];
        if(!canPublishOnline(text)){pendingBlessings.shift();savePendingBlessings();continue;}
        try{
          const res=await postBlessingOnce(text);
          if(res.ok){
            pendingBlessings.shift();
            savePendingBlessings();
            ghBlessings=[text,...ghBlessings.filter(s=>s!==text)].slice(0,50);
            try{localStorage.setItem(ghCacheKey,JSON.stringify({ts:Date.now(),items:ghBlessings}))}catch{}
            syncBlessingPool();
          }else if(res.status>=400&&res.status<500&&res.status!==429){
            pendingBlessings.shift();
            savePendingBlessings();
          }else{
            break;
          }
        }catch{
          break;
        }
      }
    }finally{
      flushingPending=false;
    }
  }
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

  const audios=[$('tune'),$('turn'),$('boom'),...boomPool];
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
      if(bag[0]===last)[bag[0],bag[1]]=[bag[1],bag[0]];
    }
    return bag.shift();
  }
  function position(node,id){
    node.style.backgroundPosition=(id%3*50)+'% '+(id>2?100:0)+'%';
  }
  function buildPartySheep(){
    if(!partySheep||partySheep.childElementCount)return;
    cards.forEach(([name],id)=>{
      const wrap=document.createElement('div');
      wrap.className='party-sheep-item';
      const art=document.createElement('span');
      art.className='kitten';position(art,id);
      const label=document.createElement('span');
      label.className='party-name';label.textContent=name;
      wrap.append(art,label);
      partySheep.append(wrap);
    });
  }
  function resetActionButtons(){
    clearTimeout(copyTimer);clearTimeout(saveTimer);
    if(copyBtn){copyBtn.classList.remove('copied');copyBtn.textContent='复制祝福'}
    if(saveBtn){saveBtn.classList.remove('copied');saveBtn.textContent='保存签图';saveBtn.disabled=false}
  }
  function disarmReset(){
    clearTimeout(resetTimer);resetArmed=false;
    if(resetBtn){
      resetBtn.classList.remove('confirming');
      resetBtn.textContent=(found.size===0&&unlockedParty)?'直接去看烟花':'重新集齐';
    }
  }
  function update(){
    const n=found.size;
    $('count').textContent=n+'/6';
    $('progress').textContent='图鉴 '+n+'/6';
    $('cta').textContent=n?'再扭一次':'扭一下';
    $('caption').textContent=n===6?'全员到齐！去图鉴看满城烟花':'集齐 6 只好运咩，解锁满城烟花';
    $('tip').textContent=n===6?'全员到齐！点小羊重温祝福':'已集齐 '+n+' / 6  ·  每轮六只不重复';
    $('back').textContent=n===6?'放烟花':'继续扭';
    if(resetBtn){
      resetBtn.hidden=(n===0&&!unlockedParty);
      if(!resetArmed)resetBtn.textContent=(n===0&&unlockedParty)?'直接去看烟花':'重新集齐';
    }
    collection.setAttribute('aria-label','好运咩图鉴，已集齐'+n+'只');
    $('grid').replaceChildren();
    cards.forEach(([name],id)=>{
      const item=document.createElement('button'),got=found.has(id);
      item.className='slot';item.disabled=!got;
      const pod=document.createElement('span'),art=document.createElement('span');
      pod.className='pod';art.className='kitten';position(art,id);
      pod.append(art);
      item.append(pod,got?name:id===5?'隐藏款':'待解锁');
      if(got)item.onclick=()=>prize(id,false,false);
      $('grid').append(item);
    });
  }
  function play(track,volume,fromStart){
    if(!music||document.hidden)return;
    try{
      track.volume=volume;
      if(fromStart&&track.readyState>0)track.currentTime=0;
      const playing=track.play();
      playing?.catch(e=>{
        if(e.name==='AbortError'||!music||document.hidden||track!==$('tune'))return;
        toggle(false);flash('请再点一次开启声音');
      });
    }catch{}
  }
  function silence(){audios.forEach(a=>a.pause())}
  function toggle(next){
    music=next;
    sound.setAttribute('aria-pressed',String(music));sound.setAttribute('aria-label',music?'关闭声音':'打开声音');
    if(!music){silence();return}
    play($('tune'),.44,false);
    for(const a of audios.slice(1)){
      if(a.readyState===0){a.preload='auto';a.load()}
      if(!a._unlocked){
        a._unlocked=true;
        try{a.muted=true;a.play()?.then(()=>{a.pause();if(a.readyState>0)a.currentTime=0;a.muted=false}).catch(()=>{a.muted=false;a._unlocked=false})}catch{a.muted=false;a._unlocked=false}
      }
    }
  }
  sound.onclick=()=>toggle(!music);
  window.addEventListener('pagehide',silence);
  const resume=()=>{if(document.hidden)silence();else play($('tune'),.44,false)};
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
  function show(panel){
    if(sheet.hidden&&party.hidden)focusBefore=document.activeElement;
    stage.setAttribute('inert','');
    disarmReset();
    result.style.setProperty('--rx','0deg');
    result.style.setProperty('--ry','0deg');
    sheet.hidden=false;result.hidden=panel!==result;album.hidden=panel!==album;
    sheet.scrollTop=0;
    panel.querySelector('.close').focus({preventScroll:true});
  }
  function close(skipParty){
    if(posterModal&&!posterModal.hidden){posterModal.hidden=true;posterImg?.removeAttribute('src');sheet?.removeAttribute('inert')}
    engine.stop();
    resetActionButtons();
    disarmReset();
    $('status').textContent='';
    sheet.hidden=true;album.hidden=true;result.hidden=true;
    if(pendingParty&&!skipParty){
      pendingParty=false;
      openParty();
      return;
    }
    stage.removeAttribute('inert');
    if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
  }
  function openParty(){
    clearTimeout(burstTimer);
    if(posterModal&&!posterModal.hidden){posterModal.hidden=true;posterImg?.removeAttribute('src');sheet?.removeAttribute('inert')}
    buildPartySheep();
    loadGitHubBlessings();
    flushPendingBlessings();
    engine.stop();
    resetActionButtons();
    disarmReset();
    if(sheet.hidden&&party.hidden)focusBefore=document.activeElement;
    sheet.hidden=true;album.hidden=true;result.hidden=true;
    party.classList.remove('composing','typing');
    if(blessForm)blessForm.hidden=true;
    stage.setAttribute('inert','');
    party.hidden=false;
    party.scrollTop=0;
    playBoom(.82);
    engine.startSky();
    $('party-again')?.focus({preventScroll:true});
  }
  function closeParty(){
    clearTimeout(burstTimer);
    engine.stopSky();
    party.hidden=true;
    party.classList.remove('composing','typing');
    if(blessForm)blessForm.hidden=true;
    $('status').textContent='';
    stage.removeAttribute('inert');
    if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
  }
  function closePoster(){
    if(!posterModal)return;
    posterModal.hidden=true;
    if(posterImg)posterImg.removeAttribute('src');
    sheet?.removeAttribute('inert');
    saveBtn?.focus({preventScroll:true});
  }
  function fireworks(big,theme) {
    playBoom(big?.8:.68);engine.celebrate(big,theme);
  }
  function book(){pendingParty=false;engine.stop();$('status').textContent='';show(album)}
  function prize(id,fresh,complete){
    currentId=id;
    resetActionButtons();
    const [name,,title,lines]=cards[id];
    result.classList.toggle('secret',id===5);
    result.dataset.prize=String(id);
    position($('cat'),id);
    $('edition').textContent='2027 元旦快乐 · '+(id===5?'隐藏款 '+name:name);
    $('prize').textContent=title;
    $('verse').textContent=lines;
    const browse=!fresh && found.size>1;
    pendingParty=Boolean(fresh&&complete);
    if(pendingParty){
      $('again').textContent='看满城烟花';
      $('again').onclick=()=>{pendingParty=false;openParty()};
    }else{
      $('again').textContent=browse?'下一只':'再扭一次';
      $('again').onclick=browse?()=>{
        const items=[...found].sort((a,b)=>a-b);
        prize(items[(items.indexOf(id)+1)%items.length],false,false);
      }:()=>{close(true);spin()};
    }
    show(result);
    if(fresh){
      fireworks(complete||id===5,id);
      if(complete)flash('六只集齐，满城烟花送给你！');
    }
  }
  async function copyBlessing(){
    if(currentId===null)return;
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
      copyBtn.textContent='已复制 ✓';
      flash('祝福已复制，快去分享吧！');
      clearTimeout(copyTimer);
      copyTimer=setTimeout(()=>{copyBtn.classList.remove('copied');copyBtn.textContent='复制祝福'},1800);
    }else{
      flash('当前浏览器不支持自动复制，请长按文字复制');
    }
  }

  function roundRectPath(c,x,y,w,h,r){
    c.beginPath();
    c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
    c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
  }
  async function saveCardImage(){
    if(currentId===null||!saveBtn)return;
    saveBtn.disabled=true;saveBtn.textContent='生成中…';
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

      const sw=spriteImg.naturalWidth/3,sh=spriteImg.naturalHeight/2;
      const sx=(id%3)*sw,sy=(id>2?1:0)*sh;
      const drawSize=410;
      c.save();
      c.shadowColor='rgba(159,83,24,.28)';c.shadowBlur=18;c.shadowOffsetY=10;
      c.drawImage(spriteImg,sx,sy,sw,sh,W/2-drawSize/2,heroY-drawSize/2,drawSize,drawSize);
      c.restore();

      c.font='400 84px Lucky,"PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle=theme?theme.titleShadow:'#ffc34f';c.fillText(title,W/2,cy+654);
      c.fillStyle=secret?'#b21858':theme?theme.title:'#c8221c';c.fillText(title,W/2,cy+648);

      c.font='700 36px system-ui,"PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle=theme?theme.ink:'#791c14';
      lines.split('\n').forEach((line,idx)=>{
        c.fillText(line,W/2,cy+758+idx*60);
      });

      c.save();
      c.setLineDash([12,10]);c.lineWidth=3;c.strokeStyle=theme?theme.dash:'#eab25e';
      c.beginPath();c.moveTo(cx+44,cy+918);c.lineTo(cx+cw-44,cy+918);c.stroke();
      c.restore();

      c.font='700 28px system-ui,"PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle=theme?theme.foot:'#a83a24';
      c.fillText('2027 新年快乐 · 来扭一只属于你的好运咩',W/2,cy+996);

      const isMobileWechat=/MicroMessenger|iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      if(isMobileWechat&&posterModal&&posterImg){
        posterImg.src=cv.toDataURL('image/png');
        posterModal.hidden=false;
        sheet?.setAttribute('inert','');
        $('poster-close')?.focus({preventScroll:true});
        saveBtn.textContent='保存签图';
      }else{
        const blob=await new Promise(res=>cv.toBlob(res,'image/png'));
        if(!blob)throw new Error('toBlob failed');
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url;a.download=`2027好运签-${name}.png`;
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),4000);
        saveBtn.classList.add('copied');
        saveBtn.textContent='已保存 ✓';
        flash('好运签图片已保存，快去晒一晒吧！');
        clearTimeout(saveTimer);
        saveTimer=setTimeout(()=>{saveBtn.classList.remove('copied');saveBtn.textContent='保存签图'},2000);
      }
    }catch{
      flash(location.protocol==='file:'?'请通过本地服务或线上链接打开以保存签图':'保存签图失败，请截图保存');
      saveBtn.textContent='保存签图';
    }finally{
      saveBtn.disabled=false;
    }
  }

  async function submitBlessing(e){
    e?.preventDefault();
    if(!blessInput)return;
    const text=blessInput.value.replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g,' ').trim().replace(/\s+/g,' ').slice(0,20);
    if(!text){blessInput.focus();return}
    // 无论是否通过线上审核，发祝福本人始终立刻在本地屏幕与本地池可见
    myBlessings=[text,...myBlessings.filter(s=>s!==text)].slice(0,20);
    try{localStorage.setItem(myBlessKey,JSON.stringify(myBlessings))}catch{}
    syncBlessingPool();
    haptic(15);
    playBoom(.88);
    const isMobile=matchMedia('(max-width:520px)').matches;
    const keyboardOpen=isMobile&&(document.activeElement===blessInput||party?.classList.contains('typing'));
    blessInput.value='';
    clearTimeout(blurTimer);
    party?.classList.remove('typing');
    if(keyboardOpen){
      blessInput.blur();
      party.scrollTop=0;
      window.scrollTo(0,0);
      clearTimeout(burstTimer);
      burstTimer=setTimeout(()=>{
        if(!party.hidden){
          party.scrollTop=0;
          engine.burstBlessing(text);
        }
      },260);
    }else{
      engine.burstBlessing(text);
    }
    if(!canPublishOnline(text))return;
    const now=Date.now();
    if(lastSubmit.text===text&&now-lastSubmit.ts<3000)return;
    lastSubmit={text,ts:now};
    if(BLESSING_API){
      let ok=false, retryable=true;
      for(let attempt=0;attempt<2;attempt++){
        try{
          const res=await postBlessingOnce(text);
          if(res.ok){ok=true;break}
          if(res.status>=400&&res.status<500&&res.status!==429){retryable=false;break}
        }catch{}
        if(attempt===0)await new Promise(r=>setTimeout(r,900));
      }
      if(ok){
        ghBlessings=[text,...ghBlessings.filter(s=>s!==text)].slice(0,50);
        try{localStorage.setItem(ghCacheKey,JSON.stringify({ts:Date.now(),items:ghBlessings}))}catch{}
        syncBlessingPool();
      }else if(retryable&&!pendingBlessings.includes(text)){
        pendingBlessings=[...pendingBlessings,text].slice(-10);
        savePendingBlessings();
      }
    }
  }

  function spin(){
    if(rolling||!sheet.hidden||!party.hidden)return;
    rolling=true;
    stage.classList.add('spinning');
    const id=draw();
    button.disabled=machine.disabled=collection.disabled=true;
    button.setAttribute('aria-busy','true');
    machine.setAttribute('aria-busy','true');
    $('cta').textContent='转运中';
    haptic(18);
    play($('turn'),.86,true);
    engine.spin(id,()=>{$('cta').textContent='出货啦';haptic([12,30,20])},()=>{
      const complete=found.size===5&&!found.has(id);
      found.add(id);last=id;
      if(complete||found.size>=6)unlockedParty=true;
      try{localStorage.setItem(key,JSON.stringify({found:[...found],bag,unlockedParty}))}catch{}
      update();
      rolling=false;
      stage.classList.remove('spinning');
      button.disabled=machine.disabled=collection.disabled=false;
      button.removeAttribute('aria-busy');
      machine.removeAttribute('aria-busy');
      prize(id,true,complete);
    });
  }

  machine.onclick=button.onclick=spin;
  collection.onclick=$('mycats').onclick=book;
  if(copyBtn)copyBtn.onclick=copyBlessing;
  if(saveBtn)saveBtn.onclick=saveCardImage;
  if(resetBtn)resetBtn.onclick=()=>{
    if(found.size===0&&unlockedParty){
      openParty();
      return;
    }
    if(!resetArmed){
      resetArmed=true;
      resetBtn.classList.add('confirming');
      resetBtn.textContent='再点一次确认重置';
      clearTimeout(resetTimer);
      resetTimer=setTimeout(disarmReset,3000);
      return;
    }
    disarmReset();
    found=new Set();bag=[];last=undefined;
    try{localStorage.setItem(key,JSON.stringify({found:[],bag:[],unlockedParty}))}catch{}
    update();
    flash('图鉴已重置，重新开始集好运咩吧！');
  };
  $('back').onclick=()=>{
    if(found.size===6){openParty()}
    else{close(true);spin()}
  };
  $('party-again')?.addEventListener('click',()=>{
    if(!blessForm)return;
    if(blessForm.hidden){
      blessForm.hidden=false;
      party?.classList.add('composing');
      haptic(12);
      playBoom(.78);
      engine.burstSky();
      setTimeout(()=>{blessInput?.focus({preventScroll:true})},60);
    }else if(blessInput&&blessInput.value.trim()){
      submitBlessing();
    }else{
      haptic(12);
      playBoom(.78);
      engine.burstSky();
      blessInput?.focus({preventScroll:true});
    }
  });
  let blurTimer;
  blessInput?.addEventListener('focus',()=>{
    clearTimeout(blurTimer);
    party?.classList.add('composing','typing');
    setTimeout(()=>blessForm?.scrollIntoView({block:'end',behavior:'smooth'}),220);
  });
  blessInput?.addEventListener('blur',()=>{
    clearTimeout(blurTimer);
    blurTimer=setTimeout(()=>party?.classList.remove('typing'),140);
  });
  blessForm?.addEventListener('submit',submitBlessing);
  $('party-close')?.addEventListener('click',closeParty);
  party?.addEventListener('click',e=>{
    if(!e.target.closest('button,input,form,a')){
      haptic(10);
      playBoom(.68);
      engine.burstAt(e.clientX,e.clientY);
    }
  });
  $('poster-close')?.addEventListener('click',closePoster);
  posterModal?.addEventListener('click',e=>{if(e.target===posterModal)closePoster()});
  sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('.close'))close()});
  document.addEventListener('keydown',e=>{
    if(posterModal&&!posterModal.hidden){
      if(e.key==='Escape')closePoster();
      else if(e.key==='Tab'){e.preventDefault();$('poster-close')?.focus({preventScroll:true})}
      return;
    }
    const activePanel=!party.hidden?party:(!sheet.hidden?(result.hidden?album:result):null);
    if(!activePanel){
      if(e.code==='Space'&&e.target===document.body){e.preventDefault();spin()}
      return;
    }
    if(e.key==='Escape'){
      if(!party.hidden)closeParty();
      else close();
      return;
    }
    if(e.key!=='Tab')return;
    const all=[...activePanel.querySelectorAll('button:not(:disabled),input:not(:disabled),a[href]')].filter(el=>el.offsetParent!==null);
    if(!all.length)return;
    const a=all[0],z=all[all.length-1];
    if(e.shiftKey && document.activeElement===a){e.preventDefault();z.focus()}
    else if(!e.shiftKey && document.activeElement===z){e.preventDefault();a.focus()}
  });
  window.addEventListener('online',()=>{flushPendingBlessings();loadGitHubBlessings(true)});
  update();
  // Silently pre-fetch GitHub blessings in background so they're ready when #party opens.
  loadGitHubBlessings();
  flushPendingBlessings();
})();
