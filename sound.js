// Sound is selected by default, but stays idle until a spin or an explicit unmute.
function gameSound(controls){
  const Context=window.AudioContext||window.webkitAudioContext;
  const buffers=new Map(),effects=new Set(),tails=new Set();
  const path=name=>'./assets/'+name+'.mp3';
  const beatSeconds=60/108,lead=.045;
  let enabled=true,started=false,away=false,writing=false,held=false,scene='clouds';
  let ctx,bed,track,room,restoreTimer,request=0;
  let showClock=null,mediaPlaying=false,mediaBeatOffset=0;
  const audible=()=>enabled&&started&&!away&&!held&&!document.hidden;

  // The show can run silently while a WebView unlocks or the track decodes.
  function showOffset(){
    const beat=showClock?.();
    if(!Number.isFinite(beat))return null;
    return beat>0?lead+beat*beatSeconds:0;
  }
  function nightBeat(){
    if(scene!=='stars'||!audible())return null;
    if(track){
      if(track.name!=='stars'||ctx.state!=='running'||ctx.currentTime<track.start)return null;
      return (ctx.currentTime-track.start-lead)/beatSeconds;
    }
    if(!mediaPlaying||room.dataset.track!=='stars'||room.paused||room.seeking||room.readyState<2)return null;
    return (room.currentTime-lead)/beatSeconds+mediaBeatOffset;
  }
  function stopTrack(){
    track.source.stop();
    track=null;
  }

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
    if(loop){
      mediaPlaying=false;
      mediaBeatOffset=0;
      let triedSeek=false,nearEnd=false;
      // Some native players rewind a looping MP3 but leave it paused at
      // zero. WebKit can deliver pause either side of the seeked event.
      function resumeLoop(){
        if(!nearEnd||!player.paused||player.seeking||player.currentTime>=1)return;
        nearEnd=false;
        if(audible()&&!track&&player.dataset.track===scene)player.play()?.catch(()=>{});
      }
      player.ontimeupdate=()=>{
        if(player.currentTime>=1)nearEnd=player.duration-player.currentTime<1.5;
        if(player.paused)resumeLoop();
      };
      player.onpause=player.onseeked=resumeLoop;
      player.onwaiting=()=>{mediaPlaying=false};
      player.onplaying=()=>{
        if(!audible()||track||player.dataset.track!==scene)return;
        // The 64th beat is just past the loop point. Seek within the file.
        const logical=showOffset();
        const offset=logical!==null&&player.duration>0?logical%player.duration:logical;
        if(offset!==null&&Math.abs(player.currentTime-offset)>.1){
          // A WebView or server without range support can clamp a seek to
          // zero and fire "playing" again. Never seek in a loop. Align the
          // closest audible beat if this player must start at the beginning.
          const ranges=player.seekable;
          if(!triedSeek&&offset<player.duration-.1&&ranges.length&&ranges.start(0)<=offset&&offset<=ranges.end(0)){
            triedSeek=true;
            try{player.currentTime=offset}catch{}
          }
          mediaBeatOffset=Math.round((offset-player.currentTime)/beatSeconds);
        }else mediaBeatOffset=0;
        mediaPlaying=true;
      };
    }else{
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
  function fadeTrack(duration){
    const now=ctx.currentTime,old=track.source;
    fade(track.gain,0,now,duration/5);
    tails.add(old);
    old.onended=()=>tails.delete(old);
    old.stop(now+duration);
    track=null;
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
      if(track)stopTrack();
      playMedia(name,writing ? .48 : .83,true);
      return;
    }
    room?.pause();
    // The premiere follows its own clock. Other changes wait for an eighth note.
    const now=ctx.currentTime,step=beatSeconds/2,offset=showOffset()??0;
    const start=track&&!showClock?track.start+Math.ceil((now-track.start)/step)*step:now;
    const crossfade=!!track;
    if(track)fadeTrack(.95);
    const source=ctx.createBufferSource(),channel=ctx.createGain();
    source.buffer=buffer;
    source.loop=true;
    channel.gain.value=0;
    channel.gain.setTargetAtTime(1,start,crossfade ? .14 : .08);
    source.connect(channel);
    channel.connect(bed);
    source.start(start,offset%buffer.duration);
    track={name,source,gain:channel.gain,start:start-offset};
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
  function clearEffects(){
    for(const effect of effects){
      if(effect.stop)effect.stop();else effect.pause();
    }
    effects.clear();
    for(const old of tails)old.stop();
    tails.clear();
  }
  function sync(){
    if(!audible()){
      request++;
      clearEffects();
      // A slow scene change may still be waiting for the next MP3.
      if(track&&(track.name!==scene||showOffset()!==null))stopTrack();
      room?.pause();
      ctx?.suspend().then(wake).catch(()=>{});
      return;
    }
    wake();
    mix();
    score();
    if(ctx){load('turn');load('bloom')}
  }
  function activate(){
    started=true;
    if(!ctx&&Context&&window.fetch){
      try{
        ctx=new Context();
        bed=ctx.createGain();
        bed.connect(ctx.destination);
        // Audio interruptions can end without a visibilitychange in WebViews.
        ctx.onstatechange=()=>{
          if(ctx.state!=='running'||!audible()||track?.name!=='stars')return;
          const offset=showOffset();
          if(offset===null||Math.abs(ctx.currentTime-track.start-offset)<.1)return;
          stopTrack();
          score();
        };
      }catch{ctx=null;bed=null}
    }
    sync();
  }
  function toggle(){
    enabled=!enabled;
    for(const control of controls){
      control.setAttribute('aria-pressed',String(enabled));
      control.title=(enabled?'关闭':'打开')+'音乐和音效';
      control.setAttribute('aria-label',control.title);
    }
    if(enabled)activate();
    else sync();
  }
  for(const control of controls)control.onclick=toggle;
  window.addEventListener('pagehide',()=>{away=true;sync()});
  window.addEventListener('pageshow',()=>{
    // Let the restored screen resume its clock first.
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
    night(on,premiere=false,getBeat){
      scene=on?'stars':'clouds';
      showClock=on&&premiere?(getBeat||(()=>null)):null;
      if(showClock){
        clearEffects();
        if(track?.name==='stars')fadeTrack(.09);
        if(room?.dataset.track==='stars'){room.pause();room.currentTime=0}
      }
      sync();
    },
    nightBeat,
    composing(on,freezeShow=false){
      writing=on;
      if(held===freezeShow){mix();return}
      held=freezeShow;
      sync();
    },
    turn(){
      if(!enabled||away||document.hidden)return;
      if(!started)activate();
      mix(true);
      cue('turn',1.25);
    },
    bloom(level){cue('bloom',level*(.9+Math.random()*.18))}
  };
}
