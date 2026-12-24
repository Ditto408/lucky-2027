(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const cards=[
    ['暴富喵','财运','钱包吃撑了','愿你今年数钱数到手酸，\n花钱不用再做阅读理解。'],
    ['好眠喵','好梦','被窝批准了','愿你闹钟响前自然醒，\n醒来发现今天还放假。'],
    ['锦鲤喵','手气','好运插队了','愿你抢票不用候补，\n喜欢的事，次次都有下文。'],
    ['下班喵','自由','到点就溜了','愿你烦恼已读不回，\n快乐准时下班来接你。'],
    ['贴贴喵','人缘','爱有回音了','愿你发的每一句“在吗”，\n都能等到一句“楼下见”。'],
    ['醒狮喵','隐藏款','好事全包了','愿你有钱、有闲、有人惦记，\n偶尔躺平，照样闪闪发光！']
  ];
  const key='lucky-cat-2027.collection.v1';
  let saved={};
  try {saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
  const valid=n=>Number.isInteger(n)&&n>=0&&n<6;
  let found=new Set(Array.isArray(saved.found)?saved.found.filter(valid):[]);
  let bag=Array.isArray(saved.bag)?[...new Set(saved.bag.filter(valid))]:[];
  let music=false, rolling=false, last, focusBefore, timer;
  const stage=$('stage'),machine=$('machine'),button=$('spin'),sound=$('music');
  const album=$('album'),sheet=$('overlay'),result=$('result'),collection=$('collection');
  const engine=toyEngine(machine,$('tank'),$('effects'));
  const audios=[$('tune'),$('turn'),$('boom')];
  function flash(text){
    clearTimeout(timer);$('status').textContent=text;
    timer=setTimeout(()=>{$('status').textContent=''},2300);
  }
  function draw(){
    if(!bag.length) {
      // Without replacement. The secret can appear before the sixth draw.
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
  function update(){
    const n=found.size;
    $('count').textContent=n+'/6';
    $('progress').textContent='图鉴 '+n+'/6';
    $('cta').textContent=n?'再扭一次':'扭一下';
    $('caption').textContent=n===6?'全员到齐！去图鉴看烟花':'集齐 6 只好运猫，解锁新年烟花';
    $('tip').textContent=n===6?'全员到齐！点小猫重温祝福':'已集齐 '+n+' / 6  ·  每轮六只不重复';
    $('back').textContent=n===6?'放烟花':'继续扭';
    collection.setAttribute('aria-label','好运猫图鉴，已集齐'+n+'只');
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
      if(fromStart)track.currentTime=0;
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
    for(const a of audios.slice(1)){if(a.readyState===0){a.preload='auto';a.load()}}
  }
  sound.onclick=()=>toggle(!music);
  window.addEventListener('pagehide',silence);
  const resume=()=>{if(document.hidden)silence();else play($('tune'),.44,false)};
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
  function show(panel){
    if(sheet.hidden)focusBefore=document.activeElement;
    stage.setAttribute('inert','');
    sheet.hidden=false;result.hidden=panel!==result;album.hidden=panel!==album;
    sheet.scrollTop=0;
    panel.querySelector('.close').focus({preventScroll:true});
  }
  function close(){
    engine.stop();
    $('status').textContent='';
    sheet.hidden=true;album.hidden=true;result.hidden=true;
    stage.removeAttribute('inert');
    if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
  }
  function fireworks(big) {
    play($('boom'),.7,true);engine.celebrate(big);
  }
  function book(){engine.stop();$('status').textContent='';show(album)}
  function prize(id,fresh,complete){
    const [name,,title,lines]=cards[id];
    result.classList.toggle('secret',id===5);
    position($('cat'),id);
    $('edition').textContent='2027 元旦快乐 · '+(id===5?'隐藏款 '+name:name);
    $('prize').textContent=title;
    $('verse').textContent=lines;
    const browse=!fresh && found.size>1;
    $('again').textContent=browse?'下一只':'再扭一次';
    $('again').onclick=browse?()=>{
      const items=[...found].sort();
      prize(items[(items.indexOf(id)+1)%items.length],false,false);
    }:()=>{close();spin()};
    show(result);
    if(fresh){
      fireworks(complete||id===5);
      if(complete)flash('六只集齐，满城烟花送给你！');
    }
  }
  function spin(){
    if(rolling||!sheet.hidden)return;
    rolling=true;
    const id=draw();
    button.disabled=machine.disabled=collection.disabled=true;
    $('cta').textContent='转运中';
    play($('turn'),.86,true);
    engine.spin(id,()=>{$('cta').textContent='出货啦'},()=>{
      const complete=found.size===5&&!found.has(id);
      found.add(id);last=id;
      try{localStorage.setItem(key,JSON.stringify({found:[...found],bag}))}catch{}
      update();
      rolling=false;
      button.disabled=machine.disabled=collection.disabled=false;
      prize(id,true,complete);
    });
  }
  machine.onclick=button.onclick=spin;
  collection.onclick=$('mycats').onclick=book;
  $('back').onclick=()=>{
    close();
    if(found.size===6)fireworks(true);
    else spin();
  };
  sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('.close'))close()});
  document.addEventListener('keydown',e=>{
    if(sheet.hidden)return;
    if(e.key==='Escape'){close();return}
    if(e.key!=='Tab')return;
    const all=[...(result.hidden?album:result).querySelectorAll('button:not(:disabled)')];
    const a=all[0],z=all[all.length-1];
    if(e.shiftKey && document.activeElement===a){e.preventDefault();z.focus()}
    else if(!e.shiftKey && document.activeElement===z){e.preventDefault();a.focus()}
  });
  update();
})();
