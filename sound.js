// One mix for both screens. Create the audio context only inside the speaker tap.
function gameSound(controls){
  const Context=window.AudioContext||window.webkitAudioContext;
  const buffers=new Map(),effects=new Set(),tails=new Set();
  const path=name=>'./assets/'+name+'.mp3';
  let enabled=false,away=false,writing=false,scene='clouds';
  let ctx,bed,track,room,restoreTimer,request=0;
  const audible=()=>enabled&&!away&&!document.hidden;

  function load(name){
    if(!buffers.has(name)){
      const ready=fetch(path(name)).then(r=>{
        if(!r.ok)throw Error('Audio unavailable');
        return r.arrayBuffer();
      }).then(data=>new Promise((resolve,reject)=>ctx.decodeAudioData(data,resolve,reject)))
        .catch(()=>{buffers.delete(name);return null});
      buffers.set(name,ready);
    }
    return buffers.get(name);
  }

  // Keep a plain media path for WebViews without Web Audio or MP3 decoding.
  function playMedia(name,level,loop){
    if(loop&&!room)room=new Audio();
    const player=loop?room:new Audio();
    if(player.dataset.track!==name){
      player.dataset.track=name;
      player.src=path(name);
    }
    player.loop=loop;
    player.playsInline=true;
    player.volume=Math.min(1,level);
    if(!loop){
      effects.add(player);
      player.onended=player.onerror=()=>effects.delete(player);
    }
    player.play()?.catch(()=>effects.delete(player));
  }

  function fade(param,level,at,time){
    const value=param.value;
    param.cancelScheduledValues(at);
    param.setValueAtTime(value,at);
    param.setTargetAtTime(level,at,time);
  }
  function mix(duck=false){
    const level=writing ? .48 : .83;
    if(room){
      clearTimeout(restoreTimer);
      room.volume=duck ? .45 : level;
      if(duck)restoreTimer=setTimeout(()=>{room.volume=level},720);
    }
    if(!bed)return;
    const now=ctx.currentTime;
    fade(bed.gain,duck ? .45 : level,now,duck ? .035 : .18);
    if(duck)bed.gain.setTargetAtTime(level,now+.62,.22);
  }

  async function score(){
    const id=++request,name=scene;
    if(!audible())return;
    if(track?.name===name)return;
    const buffer=ctx?await load(name):null;
    if(id!==request||!audible())return;
    if(!buffer){
      if(track){track.source.stop();track=null}
      playMedia(name,writing ? .48 : .83,true);
      return;
    }
    room?.pause();
    // Both arrangements share 108 bpm. Enter on the next eighth note.
    const now=ctx.currentTime,step=30/108;
    const start=track?track.start+Math.ceil((now-track.start)/step)*step:now;
    if(track){
      fade(track.gain,0,now,.18);
      const old=track.source;
      tails.add(old);
      old.onended=()=>tails.delete(old);
      old.stop(now+.95);
    }
    const source=ctx.createBufferSource(),channel=ctx.createGain();
    source.buffer=buffer;
    source.loop=true;
    channel.gain.value=0;
    channel.gain.setTargetAtTime(1,start,track ? .14 : .08);
    source.connect(channel);
    channel.connect(bed);
    source.start(start);
    track={name,source,gain:channel.gain,start};
  }

  async function cue(name,level){
    if(!audible())return;
    // Don't replay an old click if the network was slow or the page went away.
    const id=request,at=performance.now();
    const buffer=ctx?await load(name):null;
    if(id!==request||!audible()||performance.now()-at>300)return;
    if(effects.size>=4)return;
    if(!buffer){playMedia(name,level,false);return}
    const source=ctx.createBufferSource(),channel=ctx.createGain();
    source.buffer=buffer;
    channel.gain.value=level;
    source.connect(channel);
    channel.connect(ctx.destination);
    effects.add(source);
    source.onended=()=>effects.delete(source);
    source.start();
  }
  function wake(){
    if(audible()&&ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
  }
  function sync(){
    if(!audible()){
      request++;
      for(const effect of effects){
        if(effect.stop)effect.stop();else effect.pause();
      }
      effects.clear();
      for(const old of tails)old.stop();
      tails.clear();
      // A slow scene change may still be waiting for the next MP3.
      if(track&&track.name!==scene){track.source.stop();track=null}
      room?.pause();
      ctx?.suspend().then(wake).catch(()=>{});
      return;
    }
    wake();
    mix();
    score();
    if(ctx){load('turn');load('bloom')}
  }
  function toggle(){
    enabled=!enabled;
    if(enabled&&!ctx&&Context&&window.fetch){
      try{
        ctx=new Context();
        bed=ctx.createGain();
        bed.connect(ctx.destination);
      }catch{ctx=null;bed=null}
    }
    for(const control of controls){
      control.setAttribute('aria-pressed',String(enabled));
      control.title=(enabled?'关闭':'打开')+'音乐和音效';
      control.setAttribute('aria-label',control.title);
    }
    sync();
  }
  for(const control of controls)control.onclick=toggle;
  window.addEventListener('pagehide',()=>{away=true;sync()});
  window.addEventListener('pageshow',()=>{
    // Let a cached page reset to the day scene before resuming its audio.
    if(away)setTimeout(()=>{away=false;sync()},0);
  });
  document.addEventListener('visibilitychange',sync);
  // A WebView may still require a gesture after an interruption.
  document.addEventListener('click',event=>{
    if(!audible()||controls.some(button=>button.contains(event.target)))return;
    wake();
    if(!track&&room?.paused&&room.dataset.track===scene)room.play()?.catch(()=>{});
  },true);
  return {
    prepareNight(){if(audible()&&ctx)load('stars')},
    night(on){scene=on?'stars':'clouds';sync()},
    composing(on){writing=on;mix()},
    turn(){if(audible()){mix(true);cue('turn',1.25)}},
    bloom(level){cue('bloom',level*(.9+Math.random()*.18))}
  };
}
