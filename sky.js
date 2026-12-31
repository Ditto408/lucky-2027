// Fireworks above the clouds. Coordinates are CSS pixels, time is in seconds.
// The same show runs on touch screens, in embedded browsers and on desktop.
function fireworkSky(canvas,field,sound,onTouchTap){
  'use strict';
  const c=canvas.getContext('2d');
  // Keep the music-synced sky moving if the WebView stops issuing frames.
  // Allow a normal 30 Hz frame to arrive before waking the fallback.
  const clock=sceneClock(38);
  const rand=(a,b)=>a+Math.random()*(b-a);
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const unit=v=>clamp(v,0,1);
  const lerp=(a,b,t)=>a+(b-a)*t;
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  const easeInOut=v=>{const t=unit(v);return t*t*(3-2*t)};
  const bump=t=>t>0&&t<1?Math.sin(Math.PI*t):0;
  const riseFall=(u,a,b,c,d)=>easeInOut((u-a)/(b-a))*(1-easeInOut((u-c)/(d-c)));
  const tau=Math.PI*2;
  const seconds=60/108;
  const gold='#ffce61',ivory='#fff9d0',rose='#ff7599';
  const shows=[
    {type:'brocade',colors:[gold,ivory,'#ff983e']},
    {type:'willow',colors:['#b299ff','#739cff','#ffd2fb']},
    {type:'ring',colors:['#48eadd','#99ffed',gold]},
    {type:'split',colors:['#76dfa8',ivory,'#a8eeff']},
    {type:'heart',colors:[rose,'#ffadbf','#ff556f']},
    {type:'peony',colors:['#ff4f39',gold,'#fff4aa']},
    {type:'bouquet',colors:[gold,ivory,'#ff9944']},
    {type:'spiral',colors:['#ffd166','#8fe9ff','#c2a5ff']}, // 7 · 星河旋涡
    {type:'palm',colors:['#ffe08a','#ffb04a','#fff6d6']}     // 8 · 金棕榈
  ];
  const lights=['#fff2ad','#eee0ff','#b6fffa','#d0ffd9','#ffd4e8','#ffe1ab'];
  let active=false,w=0,h=0,small=false,portrait=false,horizon=0,scale=1;
  let time=0,last=0,lastStamp=0,nextWish=0,turn=0;
  const CURTAIN=2.65;
  let area;
  const wishes=[],rain=[];
  const wishPool=globalThis.createWishPool();
  let premiere=null,lightLoad=false,showDigits,showMessage;
  // Only the current document can own a suspended performance.
  let bookmark=null,showPick=-1;
  let stage,sheep,origins=[],freeSince=0,nightWillows,sheepShown=false;
  let curtain=null,personal=null,personalTurn=-1,guestTurn=0;
  let gesture=null,relay=null,flight=null,swallowedAt=-1;
  let guideSeen=false,guideAt=Infinity,caughtHintSeen=false;
  let paused=false,slowFree=0,fastFree=0;
  const wake=[];
  let freePlan=[],freeTemplate=-1,freePalette=-1,freeCycleEnd=0;
  const play={active:null,nextAt:5,lastLead:-1,lastKind:'',cool:new Map()};
  const encounters={pending:null,lastStory:'',storyAt:0,inviteAt:0,lastInvite:-1};
  // Only the free sky owns a companion. One gesture at a time, on the scene clock.
  let companion=-1,companionUntil=0,reply=null,catchAfter=0,firstCatch=true;
  const freePoses=Array.from({length:6},()=>({on:false}));
  const rockets=[],blooms=[],stars=[],meteors=[];
  const textures=new Map();

  // A finished bitmap can be sampled by thousands of particles without
  // asking a second canvas to flush its drawing commands for each spark.
  let stampPen;
  function paintStamp(pen,color){
    const halo=pen.createRadialGradient(32,32,0,32,32,32);
    halo.addColorStop(0,'#fffbe9');
    halo.addColorStop(.085,color);
    halo.addColorStop(.26,color+'78');
    halo.addColorStop(.56,color+'29');
    halo.addColorStop(1,color+'00');
    pen.fillStyle=halo;pen.fillRect(0,0,64,64);
  }
  function glow(color){
    let stamp=textures.get(color);
    if(stamp)return stamp;
    if(stampPen!==null&&typeof OffscreenCanvas==='function'){
      try{
        if(!stampPen)stampPen=new OffscreenCanvas(64,64).getContext('2d');
        if(stampPen){
          paintStamp(stampPen,color);
          stamp=stampPen.canvas.transferToImageBitmap();
        }
      }catch{stampPen=null}
    }
    if(!stamp){
      stamp=document.createElement('canvas');
      stamp.width=stamp.height=64;
      paintStamp(stamp.getContext('2d'),color);
    }
    textures.set(color,stamp);
    return stamp;
  }
  // Bloom heads combine the halo and white core in one cached sprite.
  const bloomHeads=new Map();
  function headStamp(color){
    let stamp=bloomHeads.get(color);
    if(stamp)return stamp;
    stamp=document.createElement('canvas');stamp.width=stamp.height=64;
    const pen=stamp.getContext('2d');
    pen.drawImage(glow(color),0,0,64,64);
    pen.fillStyle=ivory;
    const core=8;
    pen.fillRect(32-core/2,32-core/2,core,core);
    bloomHeads.set(color,stamp);
    return stamp;
  }

  // Small painted props for the free-night character beats. Built once on
  // first use so the idle sky pays no startup cost for them.
  const propSprites=new Map();
  function propArt(kind){
    let art=propSprites.get(kind);
    if(art)return art;
    art=document.createElement('canvas');art.width=art.height=128;
    const p=art.getContext('2d');p.translate(64,64);
    if(kind==='coin'){
      let g=p.createRadialGradient(-18,-20,4,0,0,48);
      g.addColorStop(0,'#fffbd0');g.addColorStop(.42,'#ffd44e');g.addColorStop(1,'#e98312');
      p.fillStyle=g;p.beginPath();p.arc(0,0,42,0,tau);p.fill();
      p.strokeStyle='#fff2a2';p.lineWidth=5;p.stroke();
      p.strokeStyle='#e99a19';p.lineWidth=3;p.beginPath();p.arc(0,0,31,0,tau);p.stroke();
      p.fillStyle='#b9650f';p.fillRect(-12,-12,24,24);
      p.strokeStyle='#fff0a0';p.lineWidth=4;p.strokeRect(-12,-12,24,24);
      p.fillStyle='#fff9d0';p.beginPath();p.ellipse(-17,-20,8,4,-.55,0,tau);p.fill();
    }else if(kind==='heart'){
      const g=p.createLinearGradient(-20,-30,18,36);
      g.addColorStop(0,'#ffe0e6');g.addColorStop(.42,'#ff7b9f');g.addColorStop(1,'#e42f68');
      p.fillStyle=g;p.beginPath();p.moveTo(0,42);
      p.bezierCurveTo(-72,-2,-36,-56,0,-22);p.bezierCurveTo(36,-56,72,-2,0,42);p.fill();
      p.strokeStyle='#ffd2dc';p.lineWidth=4;p.stroke();
      p.fillStyle='#fff4ee';p.beginPath();p.ellipse(-20,-18,10,5,-.6,0,tau);p.fill();
    }else if(kind==='moon'){
      const amber=p.createLinearGradient(-30,-40,24,42);
      amber.addColorStop(0,'#fffde8');amber.addColorStop(1,'#ffbf57');
      p.fillStyle=amber;p.beginPath();p.moveTo(-4,-46);
      p.bezierCurveTo(-68,-36,-42,68,26,37);
      p.quadraticCurveTo(38,31,43,14);
      p.bezierCurveTo(3,32,-28,-15,-4,-46);p.fill();
    }else if(kind==='packet'){
      const g=p.createLinearGradient(-30,-44,32,48);
      g.addColorStop(0,'#ff5746');g.addColorStop(.55,'#e52a28');g.addColorStop(1,'#b50f20');
      p.fillStyle=g;p.beginPath();
      p.moveTo(-24,-44);p.lineTo(24,-44);p.quadraticCurveTo(34,-44,34,-34);p.lineTo(34,34);
      p.quadraticCurveTo(34,44,24,44);p.lineTo(-24,44);p.quadraticCurveTo(-34,44,-34,34);
      p.lineTo(-34,-34);p.quadraticCurveTo(-34,-44,-24,-44);p.fill();
      p.strokeStyle='#ffd16f';p.lineWidth=4;p.stroke();
      p.strokeStyle='#ffdf8e';p.lineWidth=5;p.beginPath();p.moveTo(-31,-34);
      p.quadraticCurveTo(0,-2,31,-34);p.stroke();
      p.fillStyle='#ffd66f';p.beginPath();p.arc(0,-12,14,0,tau);p.fill();
      p.fillStyle='#c8241e';p.fillRect(-5,-17,10,10);p.fillRect(-2,-19,4,14);
      p.fillStyle='#fff5c2';p.globalAlpha=.55;p.fillRect(-24,20,48,4);p.fillRect(-18,30,36,4);
    }else if(kind==='koi'){
      const tail=p.createLinearGradient(-64,0,-20,0);
      tail.addColorStop(0,'#fff3c4aa');tail.addColorStop(1,'#ff9f2e');
      p.fillStyle=tail;p.beginPath();p.moveTo(-22,0);
      p.quadraticCurveTo(-48,-34,-64,-36);p.quadraticCurveTo(-50,-10,-42,0);
      p.quadraticCurveTo(-52,16,-64,34);p.quadraticCurveTo(-42,28,-22,0);p.fill();
      p.fillStyle='#ffc34a';p.beginPath();p.moveTo(-2,-22);p.quadraticCurveTo(6,-44,22,-34);p.quadraticCurveTo(16,-22,8,-18);p.fill();
      p.beginPath();p.moveTo(4,20);p.quadraticCurveTo(10,38,24,30);p.quadraticCurveTo(16,20,8,17);p.fill();
      const body=p.createLinearGradient(0,-30,0,30);
      body.addColorStop(0,'#fff5cc');body.addColorStop(.4,'#ffb13c');body.addColorStop(1,'#f0542e');
      p.fillStyle=body;p.beginPath();p.moveTo(56,2);
      p.bezierCurveTo(42,-30,2,-34,-26,-2);p.bezierCurveTo(2,30,38,28,56,2);p.fill();
      p.strokeStyle='#fff0b4';p.lineWidth=3;p.stroke();
      p.fillStyle='#fff8db';p.beginPath();p.ellipse(18,10,24,9,.12,0,tau);p.fill();
      p.fillStyle='#ffdf7f';p.beginPath();p.arc(34,-10,10,0,tau);p.fill();
      p.fillStyle='#7a2b1c';p.beginPath();p.arc(38,-12,3.6,0,tau);p.fill();
      p.strokeStyle='#fff5c8';p.lineWidth=3;p.beginPath();p.arc(27,-12,17,-1.1,.7);p.stroke();
      p.fillStyle='#ffffffb0';p.beginPath();p.ellipse(4,-13,15,4,-.3,0,tau);p.fill();
    }else{
      p.fillStyle='#fff7d6';p.strokeStyle='#ffe49a';p.lineWidth=5;
      p.font='900 54px Georgia,serif';p.textAlign='center';p.textBaseline='middle';
      p.strokeText('z',6,12);p.fillText('z',6,12);
      p.globalAlpha=.78;p.lineWidth=3;p.beginPath();p.arc(-30,-24,10,0,tau);p.stroke();
      p.beginPath();p.arc(-44,-44,6,0,tau);p.stroke();
    }
    propSprites.set(kind,art);
    return art;
  }
  function drawProp(kind,x,y,size,rot=0,alpha=1,flip=1){
    if(alpha<=0||size<=0)return;
    c.save();
    c.globalCompositeOperation='source-over';
    c.globalAlpha=unit(alpha);
    c.translate(x,y);c.rotate(rot);c.scale(flip,1);
    c.drawImage(propArt(kind),-size*.5,-size*.5,size,size);
    c.restore();
  }
  function freePose(i,dx,dy,rot,scale=1,z=2){
    if(!sheep?.[i])return;
    const home=origins[i],size=home?.size||44,pose=freePoses[i];
    pose.on=true;pose.release=null;
    // Scripted motion updates every frame; the CSS .2s hop transition would lag it.
    sheep[i].style.transition='none';
    sheep[i].style.transform='translate('+(dx*size).toFixed(1)+'px,'+(dy*size).toFixed(1)+
      'px) rotate('+rot.toFixed(2)+'deg) scale('+scale.toFixed(3)+')';
    sheep[i].style.zIndex=String(z);
  }
  function restPose(i){
    const pose=freePoses[i];
    if(!pose?.on||!sheep?.[i])return;
    pose.on=false;pose.release=null;
    sheep[i].style.removeProperty('transition');
    sheep[i].style.removeProperty('transform');
    sheep[i].style.removeProperty('z-index');
  }
  function restAllPoses(){for(let i=0;i<6;i++)restPose(i)}
  // Ease a mid-beat sheep back home when a click or personal blessing takes over.
  function easeToRest(i,now){
    const pose=freePoses[i],el=sheep?.[i];
    if(!pose?.on||!el)return;
    const m=/translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*rotate\(([-\d.]+)deg\)\s*scale\(([-\d.]+)\)/.exec(el.style.transform||'');
    if(!m||(Math.abs(+m[1])<.1&&Math.abs(+m[2])<.1&&Math.abs(+m[3])<.1&&Math.abs(+m[4]-1)<.001)){
      restPose(i);return;
    }
    pose.release={start:now,tx:+m[1],ty:+m[2],rot:+m[3],scale:+m[4]};
  }
  function updateReleases(now){
    for(let i=0;i<6;i++){
      const pose=freePoses[i],r=pose.release;
      if(!pose.on||!r||!sheep?.[i])continue;
      const k=unit((now-r.start)/.22);
      if(k>=1){restPose(i);continue}
      const e=1-easeInOut(k);
      sheep[i].style.transform='translate('+(r.tx*e).toFixed(1)+'px,'+(r.ty*e).toFixed(1)+
        'px) rotate('+(r.rot*e).toFixed(2)+'deg) scale('+(1+(r.scale-1)*e).toFixed(3)+')';
    }
  }

  function resetBackdrop(){
    stars.length=meteors.length=0;
    for(let i=0;i<(small?68:146);i++){
      stars.push({x:rand(0,w),y:rand(0,h*.62),r:rand(.45,1.58),t:rand(0,tau)});
    }
    for(let i=0;i<3;i++){
      meteors.push({start:time+.5+i*2.8,period:rand(7.5,11),x:rand(.22,.98),y:rand(.07,.36)});
    }
  }
  // Measure the space between the toolbar and the sheep. The soft keyboard,
  // a delivery receipt or a rotation can move either edge without a resize.
  function measureField(){
    const rect=field.getBoundingClientRect(),origin=canvas.getBoundingClientRect();
    const width=rect.width,height=rect.height;
    const across=width>=820&&height>=300;
    const fitsPair=height>=260||(width>=480&&height>=125);
    const count=across?3:fitsPair?2:1;
    const stacked=count===2&&height>=260&&width<height*1.65;
    area={width,height,x:rect.left-origin.left,y:rect.top-origin.top,count,stacked};
    // Measure the buttons at rest even during a jump or a rotation.
    const card=sheep[0]?.offsetParent?.getBoundingClientRect();
    sheepShown=sheep.some(el=>el.offsetWidth>0);
    if(!sheepShown)cancelReply();
    if(!sheepShown&&play.active){
      restoreInvitationHint();
      for(const i of play.active.def.actors)restPose(i);
      play.active=null;play.nextAt=time+2;
    }
    origins=sheep.map((el,i)=>{
      const size=el.offsetWidth;
      return size&&card?
        {x:card.left+el.offsetLeft+size/2-origin.left,y:card.top+el.offsetTop+size*.52-origin.top,size}:
        {x:w*(i+.5)/6,y:area.y+area.height,size:44};
    });
    stage?.layout(w,area,origins,small);
    premiere?.layout();
    for(const item of [...wishes]){
      if(item.slot>=count)removeWish(item);
      else position(item);
    }
    syncPersonalGeometry();
  }
  function resize(){
    if(!active||paused)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const changed=width!==w||height!==h;
    if(changed){
      clearSweep();
      cancelReply();
      if(premiere&&w&&h)scaleShells(blooms,rockets,width/w,height/h);
      else rockets.length=blooms.length=0;
      w=width;h=height;
      small=Math.min(w,h)<550;
      portrait=w<=h;
      horizon=h*(portrait ? 0.79 : 0.81);
      scale=Math.min(devicePixelRatio||1,small?1.55:2,Math.sqrt(2400000/(w*h)));
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
      c.setTransform(scale,0,0,scale,0,0);
      resetBackdrop();
    }
    measureField();
    if(changed&&!premiere&&!personal)opening();
  }
  window.addEventListener('resize',resize);
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);observer.observe(field);
  }

  function setBlessings(list,mine=[],publicCount=list.length){
    const valid=s=>typeof s==='string'&&s&&(globalThis.blessingPolicy?.fits(s)??true);
    const publicList=list.filter(valid);
    const count=list.slice(0,publicCount).filter(valid).length;
    wishPool.set(publicList.length?publicList:['好运满满','天天有惊喜','新的一年，一路生花'],mine.filter(valid),count);
  }
  function nextText(automatic=false){
    return wishPool.next(automatic,wishes.map(item=>item.text),true);
  }
  // Measure the shaped text once, so narrow letters and joined emoji don't
  // cost the same space as a whole row of Chinese characters. The estimate
  // also keeps the last line balanced on WebViews without text-wrap:balance.
  function fitWish(item,available,room){
    const {node,line,featured,length}=item;
    let maxWidth=available;
    // v75 typography: the smaller, lighter scale the user preferred.
    let size=clamp(Math.min(w,h)*(featured ? .065 : .052),18,featured?48:37);
    node.classList.remove('compact');
    if(length>12){
      if(!item.units){
        node.style.maxWidth='none';
        node.style.fontSize='20px';
        item.units=line.offsetWidth/20;
        if(line.childElementCount===2){
          item.phrase=Math.max(line.firstChild.offsetWidth,line.lastChild.offsetWidth)/20;
        }
      }
      const units=item.units||length;
      // Allow a modest reduction to avoid an extra row for a few letters.
      const lineLimit=available<400&&room>=120?16.5:22;
      const rows=Math.max(1,Math.ceil(units/lineLimit),Math.ceil(units*size*.8/maxWidth));
      const target=units/rows;
      // Taper by the actual ink width instead of shrinking abruptly at 25
      // characters. A line of narrow letters can keep a larger type size.
      size*=clamp(1-(units-12)*.0025,.9,1);
      // Keep both halves of paired Chinese wishes intact, even if uneven.
      const phrase=(item.phrase||0)+.3;
      size=Math.min(size,maxWidth/Math.max(phrase,target+(rows>1 ? .8 : .1)));
      // Leave room for word boundaries so a date or a single English word
      // doesn't spill onto a third line in an otherwise roomy field.
      const slack=rows>1&&/\s/.test(item.text)?Math.min(target*.32,4):1.5;
      maxWidth=Math.min(maxWidth,Math.ceil(size*Math.max(phrase,target+slack)));
    }else{
      size=Math.min(size,maxWidth/length/1.08);
    }
    node.style.maxWidth=maxWidth+'px';
    node.style.fontSize=Math.max(14,size)+'px';
    // Recheck real wrapping after orientation changes or the keyboard closes.
    // Keep the wish itself visible even if the sender label won't fit.
    if(node.offsetHeight<=room)return;
    node.style.maxWidth=available+'px';
    if(maxWidth<available&&node.offsetHeight<=room)return;
    node.classList.add('compact');
    if(node.offsetHeight<=room)return;
    // A tiny change in size can remove an entire line. Only probe when the
    // full-width compact layout still doesn't fit, never during animation.
    let low=13,high=Math.max(14,size);
    for(let i=0;i<5&&high-low>.25;i++){
      const mid=(low+high)/2;
      node.style.fontSize=mid+'px';
      if(node.offsetHeight<=room)low=mid;
      else high=mid;
    }
    node.style.fontSize=low+'px';
  }
  // Two rows on phones, a triangle on desktop. The text and the rocket
  // share one anchor, including when a long message needs more space.
  function position(item){
    const {width,height,count,stacked}=area;
    const {node,slot,featured,aim}=item;
    node.hidden=false;
    const single=featured||count===1;
    const top=(count===3||stacked)&&slot===0;
    const side=!single&&!stacked&&!top;
    const left=side&&(count===3?slot===1:slot===0);
    const x0=side&&!left?width*.51:0,x1=left?width*.49:width;
    const split=!single&&(stacked||count===3);
    const y0=split&&!top?height*.5:0,y1=split&&top?height*.5:height;
    const range=x1-x0,band=y1-y0;
    const maxWidth=Math.max(1,range-12);
    fitWish(item,maxWidth,band-14);
    const textWidth=node.offsetWidth,textHeight=node.offsetHeight;
    const padX=textWidth*.5+5,padY=textHeight*.5+4;
    item.solo=item.fromSheep&&height>=210&&height*.35>2*padY;
    const rise=clamp((band-2*padY)*.35,0,item.solo?Math.min(17,height*.04):featured?46:35);
    const u=!single&&stacked?(top ? 0.36 : 0.64):.5;
    const v=item.solo ? .79 : single ? .49 : top ? .54 : split ? .42 : left ? .6 : .4;
    const x=clamp(aim?aim.x*width:x0+range*(u+item.jitter),x0+padX,x1-padX);
    const y=clamp(aim?aim.y*height:y0+band*v+rise*.45,y0+padY+rise,y1-padY);
    // Follow the field even in the interval before ResizeObserver runs.
    node.style.left=(x-textWidth*.5)*100/Math.max(1,width)+'%';
    node.style.top=(y-textHeight*.5)*100/Math.max(1,height)+'%';
    node.hidden=band<2*padY||maxWidth<textWidth-1;
    item.x=x+area.x;item.y=y+area.y;item.rise=rise;
    item.width=textWidth;item.height=textHeight;
    item.radius=Math.min(radius()*(featured?1.33:1.03),height*.48,range*.56);
  }
  function removeWish(item){
    if(item.fromSheep)stage?.land();
    if(item.personal)field.setAttribute('aria-label','在夜空中放烟花');
    if(!item.featured)wishPool.release(item.text);
    item.node.remove();
    wishes.splice(wishes.indexOf(item),1);
  }
  function clearWishes(){
    for(const item of [...wishes])removeWish(item);
  }
  function addWish(slot,id,text,label='',aim=null,fromSheep=false){
    const featured=!!label;
    const node=document.createElement('span');
    node.className=featured?'sky-wish featured':'sky-wish';
    node.setAttribute('aria-hidden','true');
    node.style.setProperty('--light',lights[id]||ivory);
    node.style.setProperty('--flare',shows[id].colors[0]);
    if(label){
      const by=document.createElement('span');
      by.className='sky-sender';by.textContent=label;
      node.append(by);
    }
    const line=document.createElement('span');
    line.className='sky-text';line.dir='auto';
    // Scatter simple Chinese characters individually. Keep mixed scripts,
    // emoji and punctuation in their native shaping and wrapping context.
    const glyphs=[];
    const chars=globalThis.blessingPolicy?.splitGraphemes?.(text)||Array.from(text);
    const length=chars.length;
    if(/^[\u3400-\u9fff]+$/.test(text)&&length<=12){
      for(const ch of text){
        const part=document.createElement('span');
        part.textContent=ch;line.append(part);glyphs.push(part);
      }
    }else{
      // Keep pairs of short phrases together. Let longer wishes reflow
      // naturally as a whole when the field changes shape.
      let cut=0;
      if(length>12&&length<=24){
        for(let i=1;i<length;i++){
          if(/[，。！、？]/.test(chars[i-1])&&Math.abs(length/2-i)<Math.abs(length/2-cut)
            &&Math.max(i,length-i)<=12)cut=i;
        }
      }
      if(cut){
        for(const phrase of [chars.slice(0,cut),chars.slice(cut)]){
          const part=document.createElement('span');
          part.textContent=phrase.join('');line.append(part);
        }
      }else line.textContent=text;
    }
    node.append(line);field.append(node);
    const extra=fromSheep?0:clamp(length-16,0,24)*.105;
    const item={slot,node,line,glyphs,text,length,featured,id,aim,born:null,fromSheep,
      pattern:featured||!!aim||!wishes.some(a=>a.pattern),
      life:(featured?4.65:length>12?3.95:3.55)+extra,jitter:featured?0:rand(-.095,.095)};
    wishes.push(item);
    position(item);
    return item;
  }
  function lightWish(item,age=0){
    item.born=time-age;
    if(!item.featured&&!item.node.hidden)wishPool.light(item.text);
    burst(item.x,item.y,item.radius,item.id,age,true);
    field.setAttribute('aria-label',item.text+'，点击放烟花');
    if(item.featured)celebrate(item);
  }
  // Two travelling sparks open the line. The same embers lift off the
  // letter positions when the wish dissolves, after the shell has faded.
  function paintEmbers(item,t,lift,fade){
    if(item.node.hidden||t<.09)return;
    const half=item.width*.5,span=Math.min(half+10,Math.min(item.x,w-item.x)-5);
    const base=item.y-lift+item.height*.44;
    const flare=glow(shows[item.id].colors[0]);
    const sweep=unit((t-.09)/.7);
    const size=clamp(item.width/140,1,2.6);
    c.save();
    c.globalCompositeOperation='lighter';
    c.fillStyle=lights[item.id]||ivory;
    for(const side of [-1,1]){
      for(let i=0;i<18;i++){
        const u=(i+.5)/18;
        if(u>sweep)break;
        const phase=i*11.31+side*3.2;
        const shimmer=Math.sin(phase+t*4);
        const drift=(1-fade)**2;
        const x=item.x+side*(span*u+drift*12*Math.sin(phase));
        const y=base+size*(3*Math.sin(phase)+shimmer+2)-drift*(20+22*(1+Math.cos(phase)));
        const wave=unit(1-(sweep-u)*4-t*.3);
        const a=(.16+.84*shimmer**6)*(.42+.58*wave+.6*(1-fade));
        c.globalAlpha=unit(a*fade);
        c.fillRect(x,y,size,size);
        if(a>.33)c.drawImage(flare,x-4*size,y-4*size,8*size,8*size);
      }
      if(sweep<1){
        const x=item.x+side*span*(1-(1-sweep)**2),r=12*size;
        c.globalAlpha=1-sweep**3;
        c.drawImage(flare,x-r,base-r,r*2,r*2);
        c.fillRect(x-r*.43,base,r*.86,1);
        c.fillRect(x,base-r*.32,1,r*.64);
      }
    }
    c.restore();
  }
  function floatWishes(){
    for(let j=wishes.length-1;j>=0;j--){
      const item=wishes[j];
      if(item.fromSheep&&!item.solo)stage?.land();
      if(item.born===null)continue;
      const {node,glyphs,life,rise}=item;
      const t=time-item.born,p=t/life;
      if(p>=1){removeWish(item);continue}
      // Clear a sheep's caption before it descends through the text band.
      const enter=unit((t-.06)/.49),fade=unit((life-t-(item.solo ? .46:0))/.68);
      const lift=rise*(.59*p+.41*(1-(1-p)**3));
      stage?.wish(item,t,lift,lightLoad);
      paintEmbers(item,t,lift,fade);
      item.lift=lift;item.fade=fade;item.enter=enter;
      const zoom=1-.48*(1-enter)**3;
      node.style.opacity=unit((t-.06)/.23)*fade;
      node.style.transform='translateY('+(-lift)+'px) scale('+zoom+')';
      if(!item.settled||fade<1){
        for(let i=0;i<glyphs.length;i++){
          const offset=i-(glyphs.length-1)/2;
          const open=unit(enter*1.37-Math.abs(offset)*.06);
          const dx=offset*(-.7*(1-open)**2+.16*(1-fade));
          const dy=(1-open)**2*(.6+Math.abs(offset)*.13)-(1-fade)**2*(i%2 ? 0.56 : 1.14);
          glyphs[i].style.transform='translate('+dx+'em,'+dy+'em)';
          if(item.personalShort){
            const bloom=unit(enter*1.62-Math.abs(offset)*.075);
            glyphs[i].style.opacity=bloom>=1?'':bloom.toFixed(2);
          }
        }
        item.settled=enter===1;
      }
    }
  }
  function ambient(){
    c.save();
    c.fillStyle=ivory;
    const stride=lightLoad&&!premiere?2:1;
    for(let i=0;i<stars.length;i+=stride){
      const s=stars[i];
      c.globalAlpha=.5+.4*Math.sin(time*1.65+s.t);
      c.fillRect(s.x,s.y,s.r,s.r);
      if(s.r>1.45){
        c.drawImage(glow(gold),s.x-6,s.y-6,12,12);
        c.fillRect(s.x-2,s.y,5,.8);c.fillRect(s.x,s.y-2,.8,5);
      }
    }
    for(const m of meteors){
      const p=(time-m.start)%m.period;
      if(p<0||p>=1.3)continue;
      const x=m.x*w-p*h*.32,y=m.y*h+p*h*.136;
      const alpha=Math.sin(p*Math.PI/1.3);
      c.strokeStyle='#dafaff';
      for(let j=0;j<14;j+=stride){
        c.globalAlpha=alpha*(1-j/14)**2*.8;
        c.lineWidth=1.65-j*.105;
        c.beginPath();c.moveTo(x+h*.01*j,y-h*.00425*j);
        c.lineTo(x+h*.01*(j+stride),y-h*.00425*(j+stride));c.stroke();
      }
      c.globalAlpha=alpha;
      c.drawImage(glow('#acdeff'),x-13,y-13,26,26);
    }
    c.restore();
  }

  // Fireworks expand with drag and fall under gravity. Each trail is sampled
  // at a time offset, so its length does not depend on display refresh rate.
  // Reuse spent trails, including their five scatter samples. Only live
  // blooms own their arms, so simultaneous shells never share a particle.
  const spareArms=[];
  function retireBloom(i){
    for(const arm of blooms[i].arms)spareArms.push(arm);
    blooms.splice(i,1);
  }
  function burst(x,y,r,id,age=0,withWish=false){
    if(blooms.length>=(small?9:14)){
      const stale=blooms.findIndex(b=>!b.withWish);
      retireBloom(Math.max(0,stale));
    }
    const {type,colors}=shows[id];
    const arms=[];
    const long=type==='willow'||type==='brocade'||type==='bouquet'||type==='palm';
    const count=(lightLoad?30:small?42:72)+(type==='brocade'?16:0);
    const rotation=rand(0,tau);
    const life=type==='willow'?2.48:type==='palm'?2.34:type==='brocade'?2.12:type==='spiral'?2.02:1.85;
    function arm(a,len,color,thickness=1,delay=0,curl=0){
      const fall=rand(.8,1.25),duration=life*rand(.76,1.08),phase=rand(0,tau);
      const p=spareArms.pop()||{scatter:null};
      p.dx=Math.cos(a)*len;p.dy=Math.sin(a)*len;
      p.sx=p.sy=null;p.curl=curl;
      p.color=color;p.stamp=glow(color);p.head=headStamp(color);p.thickness=thickness;p.delay=delay;
      p.fall=fall;p.life=duration;p.phase=phase;p.glitter=.5+.28*Math.sin(phase);
      if(long&&!delay){
        const scatter=p.scatter||(p.scatter=[]);
        for(let k=0;k<5;k++)scatter[k]=Math.cos(k*76+phase);
      }
      arms.push(p);
    }
    if(type==='heart'){
      for(let i=0;i<count;i++){
        const a=tau*i/count;
        const dx=16*Math.sin(a)**3;
        const dy=-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))+1;
        arm(Math.atan2(dy,dx),Math.hypot(dx,dy)/16,pick(colors),1.35);
      }
    }else if(type==='spiral'){
      // Broad swirling arms: each trail curves as it opens, like a spiral galaxy.
      for(let i=0;i<count;i++){
        const a=rotation+tau*i/count;
        arm(a,rand(.68,1.05),pick(colors),rand(.82,1.28),0,rand(1.02,1.46));
      }
      for(let i=0;i<(lightLoad?6:12);i++){
        arm(rotation+rand(0,tau),rand(.38,.94),i%2?gold:'#d3f6ff',rand(1.35,1.8),0,rand(.8,1.35));
      }
    }else if(type==='palm'){
      // A golden palm: fewer, heavier arcs that rise and droop slowly.
      const n=lightLoad?10:small?15:21;
      for(let i=0;i<n;i++){
        const a=rotation+tau*i/n+rand(-.05,.05);
        arm(a,rand(.8,1.14),pick(colors),rand(1.85,2.65));
      }
      for(let i=0;i<(lightLoad?7:13);i++)arm(rotation+tau*i/13,rand(.24,.52),ivory,.95);
      for(let i=0;i<(lightLoad?6:10);i++)arm(rotation+rand(0,tau),rand(.9,1.15),'#fff0b8',1.3);
    }else if(type==='bouquet'){
      // Gilded trails carry smaller bursts. Each one opens at the
      // moving tip, so the last downbeat continues into the first wish.
      const tips=lightLoad?8:12,petals=lightLoad?5:small?8:12;
      for(let i=0;i<count;i++){
        arm(rotation+tau*i/count,rand(.38,.69),pick(colors),rand(.8,1.25));
      }
      for(let i=0;i<tips;i++){
        const a=rotation+tau*i/tips;
        arm(a,.9,gold,1.8);
        const stem=arms[arms.length-1],delay=.4+.06*(i%2);
        for(let j=0;j<petals;j++){
          arm(a,.9,j%2?ivory:i%2?'#ffa049':'#98eeff',.9,delay);
          const spark=arms[arms.length-1],b=a+tau*j/petals;
          spark.fall=stem.fall;
          spark.sx=Math.cos(b)*.16;spark.sy=Math.sin(b)*.16;
          spark.life=rand(.68,1.12);
        }
      }
    }else if(type==='split'){
      for(let i=0;i<14;i++){
        const a=rotation+tau*i/14;
        arm(a,.76,colors[i%3],1.5);
        for(let j=0;j<5;j++){
          arm(a,.69,colors[j%3],.84,.37);
          const branch=arms[arms.length-1],b=tau*j/5+rotation;
          branch.sx=Math.cos(b)*.24;branch.sy=Math.sin(b)*.24;
        }
      }
    }else{
      for(let i=0;i<count;i++){
        const a=rotation+tau*i/count;
        if(type==='peony'){
          const layer=i%3;
          arm(a,[1,.71,.44][layer]*rand(.95,1.05),colors[layer],1.24);
        }else if(type==='ring'){
          arm(a,i%3 ? 0.96 : 0.56,i%3?colors[0]:gold,i%3?1.25:1,.09*(i%3===0));
        }else{
          arm(a+rand(-.024,.024),rand(.52,1.08),pick(colors),rand(.78,1.27));
        }
      }
    }
    if(!withWish&&!lightLoad)for(let i=0;i<count/3;i++)arm(rand(0,tau),rand(.12,.38),pick(colors),.66);
    blooms.push({x,y,r,type,long,withWish,arms,born:time-age,life:life*1.1,glint:glow(colors[0])});
  }
  function paintBloom(b,opacity=1){
    const age=time-b.born;
    const willow=b.type==='willow',long=b.long;
    const drag=long?2.4:3.3,gravity=b.r*(willow ? 0.18 : long ? 0.114 : 0.062);
    const size=clamp(b.r/114,.78,1.65);
    const radius=b.r*(1.6+age*.25);
    c.globalAlpha=.55*unit(1-age/.74)*opacity;
    if(age<.74)c.drawImage(b.glint,b.x-radius,b.y-radius,radius*2,radius*2);
    const spread=1-Math.exp(-drag*age);
    const tail=Math.max(0,age-(long ? 0.48 : 0.27));
    const back=1-Math.exp(-drag*tail);
    const drift=age*age*gravity,behind=tail*tail*gravity;
    const stroke=b.withWish ? .46 : long ? .72 : .56;
    c.fillStyle=ivory;
    let lastColor;
    for(const a of b.arms){
      const t=age-a.delay,p=t/a.life;
      if(t<0||p>=1)continue;
      const branch=a.sx!=null;
      let rx=a.dx*spread*b.r,ry=a.dy*spread*b.r;
      let tx0=a.dx*back*b.r,ty0=a.dy*back*b.r;
      if(a.curl){
        const k1=a.curl*spread,c1=Math.cos(k1),s1=Math.sin(k1);
        const nx=rx*c1-ry*s1,ny=rx*s1+ry*c1;rx=nx;ry=ny;
        const k2=a.curl*back,c2=Math.cos(k2),s2=Math.sin(k2);
        const mx=tx0*c2-ty0*s2,my=tx0*s2+ty0*c2;tx0=mx;ty0=my;
      }
      let x=b.x+rx,y=b.y+ry+drift*a.fall;
      let tx=b.x+tx0,ty=b.y+ty0+behind*a.fall;
      if(branch){
        if(b.type==='bouquet'){
          // A secondary spark leaves a short tail from its own ignition
          // point instead of drawing another spoke back to the centre.
          const at=Math.max(a.delay,age-.16),distance=(1-Math.exp(-drag*at))*b.r;
          tx=b.x+a.dx*distance;
          ty=b.y+a.dy*distance+at*at*gravity*a.fall;
        }
        const v=b.r*unit(t*2.8),u=b.r*unit((t-.16)*2.8);
        x+=a.sx*v;y+=a.sy*v;
        tx+=a.sx*u;ty+=a.sy*u;
      }
      const weight=size*a.thickness;
      // The quadratic control point is between the two ends. Cull only
      // when the entire stroke, halo and drifting fragments miss the canvas.
      const pad=weight*6.4+1;
      if((x < -pad&&tx < -pad)||(x>w+pad&&tx>w+pad)||
         (y < -pad&&ty < -pad)||(y>h+pad&&ty>h+pad))continue;
      const fade=unit((1-p)*2.15)*(.86+.14*Math.cos(t*15+a.phase))*opacity;
      if(lastColor!==a.color)c.strokeStyle=lastColor=a.color;
      c.lineWidth=Math.max(.55,weight*(1.15-p*.65));
      c.globalAlpha=fade*stroke;
      c.beginPath();c.moveTo(tx,ty);
      c.quadraticCurveTo((x+tx)*.5,(y+ty)*.5-(age-tail)*(y-ty)*.22,x,y);
      c.stroke();
      const light=weight*(6.4-p*2.2);
      c.globalAlpha=fade;
      c.drawImage(a.head,x-light,y-light,light*2,light*2);
      if(!branch&&(long||a.phase<3)){
        const f=a.glitter;
        if(long){
          // Cooling fragments trail the hotter head, each at a different cadence.
          const offset=(t*2+a.phase)%1;
          for(let k=0;k<5;k+=lightLoad?2:1){
            let d=offset+k*.2;
            if(d>=1)d--;
            c.globalAlpha=fade*(1-d)*(.54+.42*Math.sin(45*d+a.phase));
            const jitter=a.scatter[k]*weight*2.4*d;
            c.fillRect(x+(tx-x)*d+jitter,y+(ty-y)*d+jitter,weight*1.35,weight*1.35);
          }
        }
        c.globalAlpha=fade*(.5+.4*Math.sin(a.phase+age*22));
        const sx=tx+(x-tx)*f,sy=ty+(y-ty)*f;
        c.fillRect(sx,sy,weight,weight);
        if(a.phase<.65&&age>.3){
          c.fillRect(x-3*weight,y,6*weight,1);c.fillRect(x,y-3*weight,1,6*weight);
        }
      }
    }
    // Light spills onto the clouds as the burst blooms.
    const spreadLight=b.r*1.8;
    c.globalAlpha=.49*unit(1-age/b.life)*opacity;
    c.drawImage(b.glint,b.x-spreadLight,horizon-b.r*.66,spreadLight*2,b.r*1.54);
  }

  function radius(){
    return Math.min(w*(portrait ? 0.275 : 0.15),h*(portrait ? 0.163 : 0.25));
  }
  function rocket(x,y,r,id,delay=0,wish=null,fromX=null){
    if(rockets.length>=14){
      const index=rockets.findIndex(a=>!a.wish);
      if(index<0)return;
      rockets.splice(index,1);
    }
    // Keep the bright initial flash of the supporting shells off the text.
    // The outer sparks can still sweep through it. Direct taps keep their aim.
    if(!wish){
      for(const item of wishes){
        const gap=item.height*.5+clamp(r*.32,22,54);
        if(item.node.hidden||Math.abs(x-item.x)>item.width*.5+gap)continue;
        const above=item.y-item.rise-gap,below=item.y+gap;
        if(y<=above||y>=below)continue;
        const up=above>area.y+10&&(below>horizon-r*.5||y-above<below-y);
        y=up?above:Math.min(below,horizon-12);
      }
    }
    const startX=fromX??(w*.5+(x-w*.5)*.65);
    rockets.push({x:startX,y:horizon-4,tx:x,ty:y,r,id,wish,start:time+delay,
      duration:wish?.featured ? .49 : rand(.56,.81),curve:rand(-.06,.06)*Math.min(w,h)});
  }
  function paintRocket(r,age,opacity=1){
    if(age<0)return;
    const p=unit(age/r.duration);
    const x=t=>r.x+(r.tx-r.x)*t+Math.sin(t*Math.PI)*r.curve;
    const y=t=>r.ty+(r.y-r.ty)*(1-t)**2;
    const color=shows[r.id].colors[0];
    const size=r.power||(r.wish?1.65:1);
    c.strokeStyle=color;c.fillStyle=ivory;
    if(r.power){
      // Long, cooling trail from the launching sheep, independent of FPS.
      const count=small?28:46;
      for(let i=0;i<count;i++){
        const u=i/count,t=p-u*.64;
        if(t<0)break;
        const j=Math.sin(97*i+r.tx);
        const px=x(t)+j*u*9,py=y(t)+u*u*23;
        c.globalAlpha=(1-u)*(.7+.3*Math.cos(i*36+time*21));
        c.fillRect(px,py,size,size*1.6);
        if(i%3===0)c.drawImage(glow(color),px-7,py-7,14,14);
      }
    }
    for(let j=0;j<14;j++){
      const t=p-j*.017;
      if(t<=0)break;
      const f=t-.018;
      c.globalAlpha=(1-j/14)*.9*opacity;c.lineWidth=(1.85-j*.1)*size;
      c.beginPath();c.moveTo(x(t),y(t));c.lineTo(x(f),y(f));c.stroke();
      if(j%2)c.fillRect(x(t)+Math.sin(j*130+time*17)*j*.36,y(t)+j,size,size);
    }
    c.globalAlpha=opacity;
    const rad=14*size;
    c.drawImage(glow(color),x(p)-rad,y(p)-rad,rad*2,rad*2);
  }
  function opening(){
    const r=radius();
    burst(w*(portrait ? 0.27 : 0.18),h*(portrait ? 0.535 : 0.32),r*.82,4,.33);
    burst(w*(portrait ? 0.79 : 0.84),h*.27,r*.89,2,.26);
    // A keyboard resize can interrupt a flight. Preserve the actual wish.
    for(const item of wishes)if(item.born===null)lightWish(item);
    if(!wishes.length)autoWish(true);
    for(let i=0;i<(small?4:7);i++){
      rocket(w*rand(.09,.91),h*rand(.19,.59),r*rand(.38,.69),pick([0,1,3,5]),i*.12);
    }
    freePlan.length=0;freeCycleEnd=time+.25;
  }
  function autoWish(first=false){
    const count=area.count;
    nextWish=time+.15;
    if(wishes.some(a=>a.featured)||area.height<70)return;
    let slot=turn%count;
    for(let i=0;i<count&&wishes.some(a=>a.slot===slot);i++)slot=(slot+1)%count;
    if(wishes.some(a=>a.slot===slot))return;
    const text=nextText(!first);
    if(!text)return;
    const id=first?0:pick([0,1,2,3,4,5].filter(i=>!wishes.some(a=>a.id===i)));
    const item=addWish(slot,id,text);
    if(first)lightWish(item,.3);
    else rocket(item.x,item.y,item.radius,id,0,item);
    turn=slot+1;
    nextWish=time+(first ? 0.36 : 4.3/count);
  }
  // Free-play score: one 36-beat arc per cycle, arranged into six templates so
  // the idle sky breathes (quiet - echo - build - short climax - fall) while
  // keeping roughly the old overall density. Palette groups shift per cycle.
  const freePalettes=[
    {main:5,aux:6,accent:0}, // vermilion, warm gold, champagne
    {main:2,aux:3,accent:1}, // teal, mint, silver
    {main:4,aux:5,accent:6}, // rose, red-gold, pale gold
    {main:1,aux:2,accent:3}, // violet-blue, ice blue, warm white
    {main:7,aux:2,accent:8}, // galaxy swirl, ice ring, golden palm
    {main:8,aux:6,accent:7}  // golden palm, bouquet, galaxy swirl
  ];
  const freeTemplates=[
    // 0 · left/right echo
    add=>{
      add(.35,.26,.42,.42,1);
      add(2.7,.72,.34,.62,0); add(3.05,.69,.37,.34,2);
      add(4.7,.2,.46,.42,1); add(5.9,.8,.42,.42,1);
      add(6.8,.78,.28,.46,0);
      for(let i=0;i<3;i++){
        const t=8.2+i*2.0,y=.4+i*.045;
        add(t,.2+i*.02,y,.66,0); add(t+.35,.14+i*.02,y+.02,.36,2);
        add(t+1.1,.8-i*.02,y-.04,.66,1); add(t+1.45,.86-i*.02,y-.01,.36,2);
      }
      add(14.4,.5,.26,.5,2); add(14.9,.5,.3,.34,1);
      for(let i=0;i<5;i++){
        add(16.2+i*1.15,.18+i*.16,.46-i*.055,.66,i===2?0:1);
      }
      add(22.2,.34,.3,.7,0); add(22.55,.66,.3,.7,1); add(22.85,.5,.22,.72,0);
      add(23.2,.22,.36,.4,2); add(23.4,.78,.36,.4,2);
      for(let i=0;i<6;i++){
        const t=24.15+i*.9,l=i%2===0,x=l?.24:.76;
        add(t,x,.36-(i%3)*.035,.74,0);
        add(t+.22,1-x,.42-(i%3)*.03,.68,1);
        add(t+.42,.5+(i%2?.12:-.12),.24,.36,2);
      }
      add(29.0,.5,.3,.82,0); add(29.25,.36,.33,.42,2); add(29.4,.64,.33,.42,2);
      add(30.6,.5,.36,.78,0);
      add(32.3,.26,.44,.44,1); add(33.5,.74,.4,.42,1); add(34.6,.5,.26,.38,2); add(35.2,.5,.3,.34,1);
    },
    // 1 · fan sweeping upward
    add=>{
      add(.4,.5,.28,.5,2); add(2.4,.34,.35,.4,1); add(2.7,.66,.35,.4,1);
      add(4.6,.5,.42,.6,0); add(5.3,.42,.4,.32,2); add(5.45,.58,.4,.32,2);
      add(6.8,.76,.3,.46,1);
      for(let i=0;i<4;i++){
        const t=8.2+i*1.65;
        add(t,.2+i*.05,.47-i*.06,.58,i%2?1:0);
        add(t+.75,.8-i*.05,.45-i*.06,.62,i%2?0:1);
        add(t+.9,.5,.3,.34,2);
      }
      for(let i=0;i<5;i++){
        const t=16.4+i*1.05,x=.5+(i-2)*.17;
        add(t,x,.52-Math.abs(i-2)*.075,.68,i===2?0:1);
        add(t+.32,x*.9+.05,.47-Math.abs(i-2)*.07,.38,2);
      }
      add(22.1,.3,.24,.76,0); add(22.5,.7,.24,.76,1); add(23.15,.5,.34,.6,0);
      for(let i=0;i<5;i++){
        const t=24.1+i*.48,x=.12+i*.19;
        add(t,x,.42-Math.abs(i-2)*.04,.62,i%2?1:0);
        add(t+.22,.5,.22+(i%2)*.05,.38,2);
      }
      for(let i=0;i<4;i++){
        const t=26.35+i*.58,x=.5+(i-1.5)*.22;
        add(t,x,.28+Math.abs(i-1.5)*.045,.72,i%2?0:1);
        add(t+.27,1-x,.38,.4,2);
      }
      add(29.0,.5,.36,.86,0); add(29.3,.5,.22,.44,2);
      add(30.6,.36,.36,.7,1); add(30.95,.64,.34,.66,0);
      add(32.8,.22,.45,.42,1); add(34.0,.78,.4,.42,1); add(35.1,.5,.28,.36,2);
    },
    // 2 · star river flowing diagonally
    add=>{
      add(.35,.18,.30,.38,2); add(2.7,.42,.38,.46,1); add(3.6,.5,.42,.62,0);
      add(5.5,.72,.36,.4,2); add(6.6,.82,.32,.38,2);
      for(let i=0;i<5;i++){
        const t=8.2+i*1.05;
        add(t,.14+i*.12,.44-i*.035,.55,i%2?2:1);
        add(t+.45,.86-i*.12,.42-i*.035,.58,i%2?1:2);
      }
      for(let i=0;i<4;i++){
        const t=16.2+i*1.3;
        add(t,.14,.48,.62,1);
        add(t+.25,.3+i*.04,.4-i*.03,.46,2);
        add(t+.55,.5+i*.03,.34-i*.025,.64,i===2?0:1);
        add(t+.8,.72+i*.03,.29-i*.02,.42,2);
      }
      for(let i=0;i<4;i++){
        const t=24.1+i*1.18;
        add(t,.18+i*.08,.22+i*.04,.7,i%2?0:1);
        add(t+.52,.5,.24+i*.05,.62,0);
        add(t+.74,.68-i*.06,.32+i*.04,.5,2);
        add(t+.96,.82-i*.08,.38+i*.03,.62,i%2?1:0);
      }
      add(29.0,.5,.3,.84,0); add(29.25,.5,.22,.4,2); add(29.4,.56,.36,.34,2);
      add(30.6,.76,.32,.62,0); add(31.0,.66,.34,.36,2); add(31.25,.56,.36,.4,1);
      add(32.5,.42,.4,.42,1); add(33.4,.32,.42,.36,2); add(34.4,.5,.28,.4,2); add(35.2,.62,.3,.34,1);
    },
    // 3 · centre-out ripple
    add=>{
      add(.4,.5,.34,.44,2); add(2.5,.5,.3,.6,0);
      add(4.8,.5,.44,.38,1); add(6.0,.34,.4,.4,1); add(6.6,.66,.38,.4,1);
      for(let i=0;i<4;i++){
        const t=8.2+i*1.65;
        add(t,.5,.38,.64,i%2?1:0);
        add(t+.78,.5-(.14+i*.05),.36,.5,2);
        add(t+.9,.5+(.14+i*.05),.35,.5,2);
      }
      for(let i=0;i<5;i++){
        const t=16.2+i*1.3;
        add(t,.5,.4,.68,i===4?0:1);
        add(t+.28,.26,.36+i*.01,.46,2);
      }
      add(22.0,.5,.24,.76,0); add(22.4,.34,.28,.4,2); add(22.55,.66,.28,.4,2); add(23.2,.5,.32,.56,0);
      for(let i=0;i<4;i++){
        const t=24.05+i*1.12;
        add(t,.5,.34-i*.015,.78,i%2?1:0);
        add(t+.25,.5-.2,.38,.52,2);
        add(t+.38,.5+.2,.38,.52,2);
        add(t+.56,.5-.1,.25,.46,1);
      }
      add(29.1,.5,.32,.86,0); add(29.35,.34,.36,.42,2); add(29.5,.66,.36,.42,2);
      add(30.7,.5,.36,.76,0); add(31.1,.4,.34,.36,2); add(31.3,.6,.34,.36,2);
      add(32.6,.5,.42,.46,1); add(33.8,.26,.43,.36,2); add(33.95,.74,.43,.36,2); add(35.1,.5,.28,.36,2);
    },
    // 4 · near/far alternation
    add=>{
      add(.3,.24,.24,.36,2); add(1.9,.7,.4,.72,0); add(3.1,.16,.32,.32,2); add(4.2,.82,.28,.38,1);
      add(5.1,.48,.42,.74,0); add(6.1,.74,.22,.34,2); add(6.9,.3,.38,.4,1);
      for(let i=0;i<4;i++){
        const t=8.2+i*1.65;
        add(t,.3+(i%2)*.4,.22+i*.025,.36,2);
        add(t+.35,.26+(i%2)*.48,.42-i*.015,.68,i%2?0:1);
        add(t+.95,.72-(i%2)*.44,.32,.34,2);
      }
      add(14.8,.5,.24,.46,2); add(15.3,.5,.32,.4,1);
      for(let i=0;i<6;i++){
        const t=16.2+i*1.1;
        add(t,.5+(i%2?.22:-.22),.22,.34,2);
        add(t+.3,.3+(i%2?.38:0),.42-.04*(i%3),.68,i%2?1:0);
      }
      add(23.0,.5,.34,.66,0);
      for(let i=0;i<6;i++){
        const t=24.1+i*.85,x=.22+(i%3)*.28;
        add(t,x,.22+(i%2)*.04,.36,2);
        add(t+.22,1-x,.4-(i%2)*.03,.74,i%2?0:1);
      }
      add(29.1,.5,.32,.84,0); add(29.35,.34,.34,.38,2); add(29.5,.66,.34,.38,2);
      add(30.7,.3,.38,.68,0); add(31.2,.7,.22,.34,2); add(32.5,.24,.28,.36,2);
      add(33.3,.74,.4,.48,1); add(34.4,.5,.24,.34,2); add(35.2,.62,.3,.36,1);
    },
    // 5 · rising stairs
    add=>{
      add(.35,.24,.44,.44,1); add(1.4,.38,.38,.4,2); add(2.6,.52,.32,.46,2);
      add(3.8,.66,.26,.62,0); add(4.6,.76,.34,.36,2); add(5.6,.5,.42,.4,1); add(6.7,.34,.3,.38,2);
      for(let i=0;i<4;i++){
        const t=8.2+i*.95, x=.18+i*.2;
        add(t,x,.47-i*.055,.58,i%2?1:0);
        add(t+.48,x+.02,.42-i*.05,.6,i%2?0:1);
      }
      add(12.4,.76,.26,.44,2); add(13.2,.64,.34,.36,2); add(14.0,.5,.3,.5,1); add(14.8,.36,.24,.36,2);
      for(let i=0;i<5;i++){
        const t=16.2+i*.85, x=.14+i*.18;
        add(t,x,.48-i*.068,.68-i*.035,i===4?0:1);
        add(t+.36,x+.04,.44-i*.06,.34,2);
      }
      add(21.6,.48,.22,.72,0); add(22.0,.24,.28,.46,1); add(22.35,.76,.28,.46,1);
      add(23.0,.5,.34,.6,0); add(23.25,.38,.26,.34,2);
      for(let i=0;i<5;i++){
        const t=24.1+i*.72, x=.16+i*.17;
        add(t,x,.44-i*.052,.7-i*.03,i%2?1:0);
        add(t+.24,1-x,.38-i*.04,.48,2);
      }
      add(27.9,.5,.22,.76,0); add(28.3,.38,.28,.44,2); add(28.55,.62,.28,.44,2);
      add(29.1,.5,.34,.84,0); add(29.35,.5,.24,.42,2);
      add(30.7,.72,.32,.68,0); add(31.1,.6,.34,.4,1); add(32.2,.46,.4,.48,1);
      add(33.5,.34,.42,.4,2); add(34.5,.24,.3,.36,2); add(35.2,.5,.28,.36,1);
    }
  ];
  // Re-orchestrate the same six formations. Time maps stay monotone so that
  // a new scene can change the phrasing without piling up late launches.
  const chapters=[
    {name:'星河漫游',forms:[2,5,0],palettes:[4,3],beats:[0,7,15,22,30,36]},
    {name:'迎春对放',forms:[0,1,3],palettes:[0,2],beats:[0,8,14,20,29,36]},
    {name:'金雨丰年',forms:[1,4,5],palettes:[5,0],beats:[0,6,13,21,31,36]},
    {name:'月下流光',forms:[4,2,3],palettes:[3,1],beats:[0,9,16,23,32,36]}
  ];
  const chapterQueue=[];
  let chapter=-1;
  function nextChapter(){
    if(!chapterQueue.length){
      chapterQueue.push(0,1,2,3);
      for(let i=chapterQueue.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [chapterQueue[i],chapterQueue[j]]=[chapterQueue[j],chapterQueue[i]];
      }
      if(chapterQueue[3]===chapter)[chapterQueue[3],chapterQueue[0]]=[chapterQueue[0],chapterQueue[3]];
    }
    return chapterQueue.pop();
  }
  function buildFreeCycle(start){
    chapter=nextChapter();
    const score=chapters[chapter],mirror=Math.random()<.5;
    const tpl=pick(score.forms.filter(i=>i!==freeTemplate));
    const pal=pick(score.palettes.filter(i=>i!==freePalette));
    freeTemplate=tpl;freePalette=pal;
    const colors=freePalettes[pal],events=[],marks=[0,8,16,22,30,36];
    freeTemplates[tpl]( (beat,x,y,size,tone)=>{
      let bar=0;
      while(bar<4&&beat>=marks[bar+1])bar++;
      const at=lerp(score.beats[bar],score.beats[bar+1],(beat-marks[bar])/(marks[bar+1]-marks[bar]));
      let id=tone===0?colors.main:tone===1?colors.aux:colors.accent;
      if(chapter===0){
        // A diagonal arc followed by a pair of swirling comets.
        y+=.09*Math.cos(x*Math.PI+beat*.18);
        if(tone===2&&bar===2)id=7;
      }else if(chapter===1){
        // Call and answer from the two banks.
        x=.5+(x-.5)*1.12;
        if(bar===3&&tone===2)id=6;
      }else if(chapter===2){
        // High gold canopy, low glittering fans.
        if(size>.6){y-=.06;id=tone===1?0:8}
        else if(tone===2){y+=.08;id=6}
      }else{
        // Silver reflections descend more slowly into the quiet last bars.
        y+=.06*Math.sin(beat*.46);
        if(bar===4)id=tone===1?2:1;
        if(tone===2)size*=.88;
      }
      events.push({
        at:start+at*seconds,
        x:clamp(mirror?1-x:x,.07,.93)*w,
        y:area.y+clamp(y,.14,.64)*area.height,
        r:radius()*size,
        id
      });
    });
    events.sort((a,b)=>a.at-b.at);
    freePlan=events;
    freeCycleEnd=start+36*seconds+.25;
  }
  function runFreeScore(){
    if(premiere||curtain||personal)return;
    if(wishes.some(a=>a.featured))return;
    if(!freePlan.length){
      if(time<freeCycleEnd)return;
      buildFreeCycle(time+.02);
    }
    while(freePlan.length&&freePlan[0].at<=time){
      const ev=freePlan.shift();
      // Never backfill paused music after a personal or sheep solo.
      if(time-ev.at>1.1)continue;
      rocket(ev.x,ev.y,ev.r,ev.id);
    }
  }
  // The selected sheep's rocket cues a fan of comets, matching shells
  // and a short shower of tumbling flecks over the clouds.
  function celebrate(item){
    const {id,x}=item;
    const r=radius(),count=small?4:7;
    for(let i=0;i<count;i++){
      const u=i/(count-1);
      const edge=i===0||i===count-1;
      const inset=portrait ? 0.22 : 0.14;
      const arc=Math.sin(Math.PI*u);
      const y=portrait ? .59-.37*arc : .45-.21*arc;
      rocket(w*(inset+u*(1-2*inset)),h*y,r*(edge ? 0.88 : 0.46),
        edge?id:pick([0,2,5]),Math.abs(u-.5)*.35,null,x);
    }
    rain.length=0;
    for(let i=0;i<(small?44:75);i++){
      const dir=i%2?1:-1;
      rain.push({born:time+rand(0,.66),dir,x:dir===1 ? 0.04 : 0.96,vx:rand(.04,.24),vy:rand(.31,.76),
        size:rand(2,4.5),phase:rand(0,tau),color:pick([gold,ivory,rose,'#91ffff',lights[id]])});
    }
  }
  function paintRain(){
    for(let i=rain.length-1;i>=0;i--){
      const a=rain[i],t=time-a.born;
      if(t<0)continue;
      if(t>2.25){rain.splice(i,1);continue}
      const x=w*(a.x+a.dir*a.vx*t)+Math.sin(t*5+a.phase)*10;
      const y=h*(.88-a.vy*t+.37*t*t);
      c.save();
      c.globalAlpha=.85*unit((2.25-t)*2);
      c.fillStyle=a.color;c.translate(x,y);c.rotate(t*4+a.phase);
      c.fillRect(-a.size,-1.25,2*a.size,2.5*Math.sin(t*7+a.phase));
      c.restore();
    }
  }
  // Sample rounded strokes once. Each hot point belongs to one of four
  // rockets and can therefore fly out of it, shimmer, then fall away.
  function yearSparks(){
    const mask=document.createElement('canvas');
    mask.width=380;mask.height=120;
    const pen=mask.getContext('2d');
    pen.lineCap=pen.lineJoin='round';pen.lineWidth=16;
    for(const digit of '2027'){
      pen.beginPath();
      if(digit==='2'){
        pen.moveTo(16,35);
        pen.bezierCurveTo(24,3,79,9,76,41);
        pen.bezierCurveTo(75,62,41,72,15,102);
        pen.lineTo(78,102);
      }else if(digit==='0'){
        pen.ellipse(47,59,32,44,0,0,tau);
      }else{
        pen.moveTo(14,17);pen.lineTo(78,17);
        pen.bezierCurveTo(59,45,43,74,35,103);
      }
      pen.stroke();pen.translate(95,0);
    }
    const pixels=pen.getImageData(0,0,380,120).data,points=[];
    for(let y=2;y<120;y+=4)for(let x=2;x<380;x+=4){
      if(pixels[(380*y+x)*4+3]<96)continue;
      const dir=rand(0,tau);
      const dust=Math.random()<.11;
      const offset=dust?16:1.85;
      points.push({x:x-190+rand(-offset,offset),y:y-60+rand(-offset,offset),base:(Math.floor(x/95)-1.5)*95,
        r:dust ? .53:rand(.86,1.82),star:Math.random()<.05,
        phase:rand(0,tau),delay:rand(0,.26),speed:rand(.28,1.4),
        dx:Math.cos(dir)*60,dy:Math.sin(dir)*60+55});
    }
    return points;
  }

  // Draw the four characters once. The same strokes guide the flying gold dust
  // and keep fine details legible as the sparks cool on small displays.
  function greetingSparks(){
    const ink=document.createElement('canvas');
    ink.width=800;ink.height=200;
    const pen=ink.getContext('2d'),dust=[];
    pen.font='bold 152px KaiTi, "Kaiti SC", STKaiti, Lucky, serif';
    pen.textAlign='center';pen.textBaseline='middle';
    const color=pen.createLinearGradient(0,20,0,178);
    color.addColorStop(0,'#fffced');color.addColorStop(.5,'#ffedab');color.addColorStop(1,'#ffae42');
    pen.fillStyle=color;
    for(let i=0;i<4;i++)pen.fillText('羊年大吉'[i],i*200+100,105);
    const pixels=pen.getImageData(0,0,800,200).data;
    for(let y=3;y<200;y+=6)for(let x=3;x<800;x+=6){
      if(pixels[(y*800+x)*4+3]<90)continue;
      dust.push({x:x-400,y:y-100,slot:Math.floor(x/200)-1.5,
        delay:rand(0,.32),phase:rand(0,tau),fall:rand(30,170)});
    }
    return {ink,dust};
  }

  // A pair of lower crowns and one high canopy. Vary the launch angle
  // and depth of each stream so the long, falling tails overlap in layers.
  function goldenWillows(){
    const streams=[];
    for(const side of [-1,1,0]){
      const count=side?(small?52:84):(small?86:144);
      for(let i=0;i<count;i++){
        const a=(i+Math.random())*tau/count;
        const height=rand(.25,1);
        const reach=Math.sqrt(1-height*height)*rand(.78,1.16);
        streams.push({side,at:(side?2:4)+rand(0,.15),phase:rand(0,tau),
          dx:Math.sin(a)*reach,dy:height*.8+Math.cos(a)*reach*.34,
          fall:rand(.8,1.22),warm:i%4!==0});
      }
    }
    return streams;
  }

  // The exponential drag is shared by all samples of a willow trail.
  // Factor out its changing age and reuse the fixed sample offsets.
  function willowSteps(n){
    return Array.from({length:n+1},(_,k)=>({dt:k*.79/n,drag:Math.exp(k*.79/n*2.25)}));
  }
  const fineSteps=willowSteps(9),lightSteps=willowSteps(5);
  function drawWillows(at,streams,soft=false){
    if(at<2||at>9.6)return;
    const radius=Math.min(w*.4,area.height*.41);
    const unitSize=clamp(radius/160,.72,1.7);
    const steps=lightLoad?lightSteps:fineSteps;
    const warm=glow('#ffac3c'),pale=glow(ivory),ember=glow(gold);
    c.fillStyle=ivory;
    let lastColor;
    for(let i=0;i<streams.length;i+=soft?3:lightLoad||area.height<245?2:1){
      const p=streams[i],t=(at-p.at)*seconds;
      if(t<0||t>=3)continue;
      const x=w*(.5+p.side*(soft ? .36:.31)),y=area.y+area.height*(p.side ? .47:.31);
      const r=radius*(soft ? (p.side ? .59:.84):p.side ? .79:1.17);
      const alpha=(soft ? .55:1)*unit((3-t)*.82)*(.75+.25*Math.sin(t*14+p.phase));
      const trail=p.warm?'#ffac3c':ivory;
      if(lastColor!==trail)c.strokeStyle=lastColor=trail;
      c.globalAlpha=.76*alpha;c.lineWidth=unitSize*(1.15-t*.19);
      c.beginPath();
      const drag=Math.exp(-t*2.25);
      for(let k=0;k<steps.length;k++){
        const u=Math.max(0,t-steps[k].dt);
        const reach=u>0?1-drag*steps[k].drag:0;
        const px=x+r*(p.dx*reach+.009*u*u);
        const py=y+r*(p.fall*u*u*.21-p.dy*reach);
        // Once the tail reaches the launch point the remaining samples
        // coincide. Still draw their sparks, but don't retrace a zero line.
        if(!k||t>steps[k-1].dt)c.lineTo(px,py);
        if(k===0){
          const s=unitSize*7.4;
          c.drawImage(p.warm?warm:pale,px-s,py-s,s*2,s*2);
          c.fillRect(px-unitSize*.6,py-unitSize*.6,unitSize*1.2,unitSize*1.2);
        }else if(Math.cos(k*9+t*29+p.phase)>.1){
          const halo=!lightLoad&&k===4;
          c.fillRect(px+Math.sin(k*p.phase)*unitSize*1.7,py,
            unitSize*(halo?1.28:1.45),unitSize*(halo?1.7:1.8));
          if(halo){
            const s=unitSize*4.5;
            c.drawImage(ember,px-s,py-s,s*2,s*2);
          }
        }
      }
      c.stroke();
    }
  }

  // The original four bars open both shows. The full performance runs
  // for one 64-beat loop of the night track.
  // Normalised shell positions live inside the clear sky, not the viewport.
  function fireworksShow(classic,saved){
    const party=field.parentElement;
    for(const el of sheep)el.classList.remove('cheering');
    const greeting=document.createElement('span');
    greeting.className='sky-greeting';
    greeting.setAttribute('aria-hidden','true');
    greeting.textContent='新年快乐';
    field.append(greeting);
    party.classList.add('premiere');
    const prompt=party.querySelector('.party-sub p')?.firstChild,originalPrompt=prompt?.nodeValue;
    if(prompt?.nodeType===3)prompt.nodeValue='点夜空放烟花';
    field.setAttribute('aria-label','六只小羊齐放烟花，羊年大吉，2027 新年快乐，点击放烟花');
    let beat=saved?.beat??-.08,size=0,dim,shade,slowFrames=0;
    // Keep the sampled lettering between plays. Only the shells and
    // falling streams need new trajectories on a replay.
    const points=showDigits||(showDigits=yearSparks());
    const message=showMessage||(showMessage=greetingSparks());
    let streams=saved?.streams;
    // The settled digit constellation is reused from a few phase-binned
    // sprites, keeping its twinkle while replacing a thousand draws per frame.
    const DIGIT_BINS=8;
    let digitLayers=null;
    function buildDigitLayer(bin){
      const ds=size/380,cx=w/2,cy=area.y+area.height*.43;
      const x0=cx-(ds*212+22),y0=cy-(ds*84+22),bw=2*(ds*212+22),bh=2*(ds*84+22);
      const pixel=canvas.width/w;
      const layer=document.createElement('canvas');
      layer.width=Math.max(1,Math.ceil(bw*pixel));layer.height=Math.max(1,Math.ceil(bh*pixel));
      const pen=layer.getContext('2d');
      pen.setTransform(pixel,0,0,pixel,-x0*pixel,-y0*pixel);
      pen.globalCompositeOperation='lighter';
      const base=Math.max(.67,ds);
      for(let i=0;i<points.length;i++){
        const p=points[i];
        const phase=((p.phase%tau)+tau)%tau;
        if(Math.floor(phase/tau*DIGIT_BINS)%DIGIT_BINS!==bin)continue;
        const x=cx+ds*p.x,y=cy+ds*p.y,s=base*p.r*.84;
        pen.globalAlpha=1;
        pen.drawImage(flare,x-7*s,y-7*s,14*s,14*s);
      }
      return {layer,x:x0,y:y0,w:bw,h:bh,ds};
    }
    // Fuse the core and halo into one sprite for the dense constellation.
    const flare=document.createElement('canvas');
    flare.width=flare.height=48;
    const core=flare.getContext('2d');
    core.drawImage(glow('#ffad36'),0,0,48,48);
    core.globalCompositeOperation='lighter';
    core.drawImage(glow(ivory),14,14,20,20);
    const cues=[];
    function shell(at,x,y,width,id,source=null,flight=1){
      const cue={at,x,y,width,id,source,flight};
      cues.push(cue);
      return cue;
    }
    function pair(at,x,y,width,left,right,from=null,flight=1){
      shell(at,x,y,width,left,from,flight);
      shell(at,1-x,y,width,right,from===null?null:5-from,flight);
    }

    // The six mascots launch in pairs, followed by three golden willows.
    pair(0,.17,.52,.91,2,4);
    shell(0,.5,.25,.94,classic?0:7);
    pair(1,.36,.31,.88,2,3,2);
    pair(1.5,.1,.21,.74,4,1);
    const flank=classic?0:8;
    pair(2,.19,.47,.68,flank,flank,1);
    pair(4,.5,.31,.8,5,0,0,2);
    pair(4.5,.09,.68,.77,1,4);
    pair(5.5,.14,.16,.74,4,2);
    pair(6,.09,.38,.76,5,5);
    pair(6.5,.2,.78,.66,3,1);

    // Four comets seed the digits. Keep the middle clear after the reveal.
    for(let i=0;i<4;i++)shell(8,.5,.43,.62,0,[0,2,3,5][i],1.35);
    pair(8,.1,.36,1.02,1,2);
    pair(9,.26,.12,.77,4,3);
    pair(10,.08,.72,.87,2,4);
    pair(11,.22,.24,.73,5,1);
    pair(12,.10,.46,1.1,0,0,0,1.4);
    pair(12,.30,.14,.85,4,2,1,1.4);
    pair(12,.42,.78,.61,3,5,2,1.4);
    pair(13,.05,.17,.84,2,4);
    pair(13.5,.21,.78,.74,4,2);
    // One last launch from each sheep. The double shell meets at the centre.
    pair(14,.3,.17,.94,1,1,1);
    pair(14.5,.1,.54,.86,0,0,0,1.5);
    shell(15,.5,.42,1.38,6,2,2);
    shell(15,.5,.42,.82,5,3,2);

    const festival=classic?null:stage;
    festival?.begin(greeting,pair,shell);
    const duration=festival?64:16;
    const progress=party.querySelector('#show-progress');
    let progressStep=-1;
    if(festival)party.classList.add('extended');

    function layout(){
      if(!streams)streams=goldenWillows();
      size=Math.min(area.width*.92,area.height*1.08,w*.82);
      let digit=0;
      for(const a of cues){
        if(a.at===8&&a.id===0)a.x=.5+(digit++-1.5)*size/(4*w);
        if(a.at===12&&a.id===0)a.y=portrait ? .625 : .46;
      }
      const cx=w/2,cy=area.y+area.height*.45;
      dim=c.createRadialGradient(cx,cy,0,cx,cy,size*.68);
      dim.addColorStop(0,'#080930d9');dim.addColorStop(.5,'#0b103899');dim.addColorStop(1,'#11144800');
      shade=c.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'#080930ce');shade.addColorStop(.61,'#08093099');shade.addColorStop(1,'#11144800');
      greeting.style.fontSize=clamp(size*.078,15,54)+'px';
      greeting.style.top=(area.height*.43+size*.235)+'px';
      digitLayers=null;
    }
    function advance(dt){
      const previous=beat;
      // Isolated late callbacks should not add up across a whole show and
      // switch an otherwise smooth finale into the sustained-load mode.
      if(dt>.045){
        if(++slowFrames>=6)lightLoad=true;
      }else if(dt<.035&&slowFrames)slowFrames--;
      const song=sound?.nightBeat();
      // No waiting for a download. Late playback joins at the visible beat.
      const predicted=beat+dt/seconds;
      // Ease onto a late media clock without reversing a shell or skipping
      // a beat. A stalled player cannot freeze the silent timeline.
      beat=Number.isFinite(song)&&Math.abs(song-predicted)<.55?
        clamp(song,previous+dt*.9,predicted+dt):predicted;
      const hit=n=>previous<n&&beat>=n;
      if(beat>=duration)return false;
      if(festival&&Math.floor(beat*4)!==progressStep){
        progressStep=Math.floor(beat*4);
        progress.setAttribute('stroke-dashoffset',62.832*(1-unit(beat/duration)));
      }
      const r=Math.min(radius()*1.07,area.height*.365);
      for(const a of cues){
        if(!hit(a.at))continue;
        const age=(beat-a.at)*seconds;
        if(age<1.6)burst(w*a.x,area.y+a.y*area.height,r*a.width,a.id,age);
      }
      const downbeat=Math.floor(beat);
      const accent=beat<16?[0,2,4,6,8,10,12,13,14,15].includes(downbeat):
        beat<40?downbeat%4===1:beat>=60||[42,46,48,52,54,56,58].includes(downbeat);
      if(hit(downbeat)&&beat-downbeat<.32&&accent){
        sound?.bloom(downbeat%4===0||beat>=16&&beat<40 ? .94 : .48);
      }
      if(beat>=16){festival.dance(beat);return true}
      for(let i=0;i<sheep.length;i++){
        const launch=2-Math.min(i,5-i);
        const p=unit((beat-launch)/.86)+unit((beat-10.6)/1.1)+unit((beat-13)/.84);
        const hop=Math.abs(Math.sin(p*Math.PI));
        sheep[i].style.transform=hop<.01?'':'translateY('+(-hop*(festival?68:31))+'%) rotate('+(i<3?-1:1)*hop*8+'deg)';
      }
      return true;
    }
    function trails(){
      if(beat>=16)festival.background(beat,lightLoad);
      // Reuse the two wish comets at the opening only. The moving trails
      // fade before the lettering takes over, even on a short viewport.
      if(festival&&beat>=0&&beat<7.5){
        c.save();
        const r=Math.min(radius()*1.07,area.height*.365);
        if(beat<3.5)festival.comets(false,beat*.86,w*.5,area.y+area.height*.25,r*1.25,lightLoad);
        if(beat>=4){
          for(const edge of [.14,.86]){
            festival.comets(true,(beat-4)*.86,w*edge,area.y+area.height*.18,r*.69,lightLoad);
          }
        }
        c.restore();
      }
      drawWillows(beat>54?beat-54:beat,streams);
      for(const a of cues){
        const age=beat-a.at+a.flight;
        if(a.at===0||age<0||age>=a.flight)continue;
        const from=origins[a.source]||{x:w*(a.x<.5?.24:.76),y:area.y+area.height};
        const tx=w*a.x;
        paintRocket({x:from.x,y:from.y,tx,ty:area.y+a.y*area.height,
          duration:a.flight,curve:(tx-from.x)*.21,id:a.id,power:1.75},age);
      }
      // Paired banks of gold comets rise in a travelling fan. The second
      // volley opens outwards, leaving the four digits unobstructed.
      for(const cue of [0,3,6.1,10.8,13,41,47,54,58,61]){
        if(beat<cue||beat>cue+3)continue;
        const count=lightLoad?6:small?8:14;
        const ice=cue===0||cue===6.1||cue===41||cue===54;
        const tint=ice?'#64eaff':gold;
        for(const sign of [-1,1]){
          for(let i=0;i<count;i++){
            const u=i/(count-1);
            const age=(beat-cue-u*.83)/1.92;
            if(age<0||age>=1)continue;
            const sx=w*(.5+sign*(ice ? .19 : cue===3 ? .43 : .34));
            const sy=area.y+area.height*1.04;
            const dx=w*sign*(ice ? -.12+.44*u : cue===3 ? -.46+.52*u : -.21+.41*u);
            const dy=area.height*(ice ? .24+.21*u : cue===3 ? .45+.35*u : cue>=58 ? .48+.43*u : .3+.47*u);
            const start=Math.max(0,age-.47);
            const x=t=>sx+t*dx,y=t=>sy-dy*t*(2.16-t*1.24);
            const fade=unit((1-age)*2.3);
            const width=clamp(size/280,.85,2.2);
            c.strokeStyle=i%3?tint:ivory;c.fillStyle=ivory;
            c.globalAlpha=.72*fade;c.lineWidth=width;
            c.beginPath();c.moveTo(x(start),y(start));
            c.quadraticCurveTo(x((start+age)/2),y(start)-dy*(age-start)*(1.08-1.24*start),x(age),y(age));c.stroke();
            const r=width*10;
            c.globalAlpha=fade;
            c.drawImage(glow(tint),x(age)-r,y(age)-r,r*2,r*2);
            for(let k=0;k<10;k++){
              const t=age-(age-start)*k*.099;
              c.globalAlpha=fade*(1-k/12)*(.65+.35*Math.sin(i+beat*19+k));
              c.fillRect(x(t)+2*Math.cos(i+k*3),y(t)+k*k*.16,width*1.55,width*1.55);
            }
          }
        }
      }
    }
    function drawGreeting(){
      if(beat<3.7)return;
      const cx=w/2,cy=area.y+area.height*.56;
      const span=size*.88,scale=span/800;
      const fade=unit((beat-3.7)*1.2)*unit(8-beat);
      c.save();
      c.save();
      c.globalAlpha=fade;
      c.translate(cx,cy);c.scale(size*.63,size*.23);
      c.fillStyle=shade;c.fillRect(-1,-1,2,2);
      c.restore();
      for(let i=0;i<4;i++){
        const t=unit((beat-4-i*.22)*1.5);
        c.globalAlpha=t*unit((7.25-beat)*3);
        c.drawImage(message.ink,200*i,0,200,200,cx+(i-2)*span/4,cy-span/8,span/4,span/4);
      }
      c.globalCompositeOperation='lighter';
      c.fillStyle=ivory;
      for(let i=0;i<message.dust.length;i+=lightLoad?2:1){
        const p=message.dust[i];
        const t=unit((beat-3.7-(p.slot+1.5)*.22-p.delay)*1.25);
        if(!t)continue;
        const rise=(1-t)**3,fold=unit((beat-6.9-p.delay)/(1.1-p.delay))**2;
        const x=cx+scale*p.x*(1-rise-fold)+p.slot*(span*rise+size*fold)/4;
        const y=cy+scale*(p.y*(1-rise-fold)+rise*p.fall)-area.height*.13*fold
          -scale*p.fall*Math.sin(fold*Math.PI);
        const twinkle=.5+.5*Math.sin(beat*7+p.phase);
        const r=Math.max(.46,scale)*(5+twinkle*6);
        c.globalAlpha=unit(t*4)*unit((8-beat)*5)*(.36+twinkle*.64);
        c.drawImage(flare,x-r,y-r,r*2,r*2);
        if(twinkle>.92&&p.delay<.04){
          c.fillRect(x-r,y-.5,r*2,1);c.fillRect(x-.5,y-r*1.4,1,r*2.8);
        }
      }
      c.restore();
    }
    function lettering(){
      if(beat<14&&beat>=7.2&&(!digitLayers||digitLayers.length<DIGIT_BINS)){
        if(!digitLayers)digitLayers=[];
        digitLayers.push(buildDigitLayer(digitLayers.length));
      }
      if(beat>=16){festival.foreground(beat,lightLoad);return}
      if(beat<8){drawGreeting();return}
      const cx=w/2,cy=area.y+area.height*.43;
      const reveal=unit((beat-8)/1.5),scatter=unit((beat-14)/1.65);
      const fade=unit((15.55-beat)*.85);
      c.save();
      c.globalAlpha=unit(reveal*2)*fade;
      c.fillStyle=dim;c.fillRect(0,0,w,h);
      c.globalCompositeOperation='lighter';
      const scale=size/380;
      const pulse=1+.055*Math.exp(-5*(beat%1));
      c.fillStyle=ivory;
      const cached=reveal===1&&scatter===0&&digitLayers&&digitLayers.length===DIGIT_BINS
        &&Math.abs(digitLayers[0].ds-scale)<1e-6;
      if(cached){
        const baseAlpha=fade*(1+.5*(pulse-1));
        for(let bin=0;bin<DIGIT_BINS;bin++){
          const layer=digitLayers[bin];
          const shimmer=.67+.33*Math.sin(beat*6+(bin+.5)*tau/DIGIT_BINS);
          c.globalAlpha=baseAlpha*(.32+.59*shimmer);
          c.drawImage(layer.layer,layer.x,layer.y,layer.w,layer.h);
        }
        const base=Math.max(.67,scale);
        for(let i=0;i<points.length;i++){
          const p=points[i];
          if(!p.star)continue;
          const shimmer=.67+.33*Math.sin(beat*6+p.phase);
          if(shimmer<=.65)continue;
          const x=cx+scale*p.x,y=cy+scale*(p.y+Math.sin(p.phase+beat*2));
          const s=base*p.r*pulse;
          c.globalAlpha=fade*(shimmer-.65)*2.8;
          c.fillRect(x-7*s,y-.58,14*s,1.16);
          c.fillRect(x-.58,y-10*s,1.16,20*s);
          c.drawImage(glow(ivory),x-11*s,y-11*s,22*s,22*s);
        }
      }else for(let i=0;i<points.length;i+=lightLoad?2:1){
        const p=points[i];
        const f=unit((reveal-p.delay)*1.42),gone=scatter**2*p.speed;
        const arrive=1-(1-f)**3;
        const x=cx+scale*(p.base+(p.x-p.base)*arrive+gone*p.dx);
        const y=cy+scale*(p.y*arrive+gone*p.dy+Math.sin(p.phase+beat*2));
        const shimmer=.67+.33*Math.sin(beat*6+p.phase);
        const s=Math.max(.67,scale)*p.r*pulse*(lightLoad?1.1:.84);
        const a=unit(f*5)*fade;
        c.globalAlpha=a*(.32+.59*shimmer);
        c.drawImage(flare,x-7*s,y-7*s,14*s,14*s);
        if(p.star&&shimmer>.65){
          c.globalAlpha=a*(shimmer-.65)*2.8;
          c.fillRect(x-7*s,y-.58,14*s,1.16);
          c.fillRect(x-.58,y-10*s,1.16,20*s);
          c.drawImage(glow(ivory),x-11*s,y-11*s,22*s,22*s);
        }
      }
      c.restore();
      const lift=unit(beat-9.15);
      greeting.style.opacity=lift*unit((15.45-beat)*1.4);
      greeting.style.transform='translate(-50%,'+(-50+24*(1-lift)**2-24*scatter)+'%)';
    }
    function finish(){
      for(const el of sheep)el.style.removeProperty('transform');
      if(festival){
        festival.finish();
        party.classList.remove('extended');
      }
      greeting.remove();
      if(prompt?.nodeType===3)prompt.nodeValue=originalPrompt;
      party.classList.remove('premiere');
      field.setAttribute('aria-label','在夜空中放烟花');
    }
    // Natural-end encore: keep the last canopy's afterglow fading on its own
    // clock while the sheep give one small collective bow.
    function settle(){
      if(festival)festival.dance(64,true);
    }
    function curtainTrails(age){
      if(!festival)return;
      const b=64+age;
      festival.background(b,lightLoad);
      festival.foreground(b,lightLoad);
    }
    return {layout,advance,trails,lettering,finish,settle,curtainTrails,extended:!!festival,
      get streams(){return streams},get beat(){return beat}};
  }
  function addGlow(x,y,r,color,alpha){
    if(alpha<=0||r<=0)return;
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha=unit(alpha);
    c.drawImage(glow(color),x-r,y-r,r*2,r*2);c.restore();
  }
  function finishShow(fromCurtain=false){
    endPersonal(false);
    suspendPlay(time+3);
    if(curtain)curtain=null;
    premiere?.finish();
    premiere=null;
    field.parentElement?.classList.remove('curtain');
    restAllPoses();
    for(const el of sheep||[])el.style.removeProperty('transition');
    freeSince=time;lightLoad=false;freePlan=[];freeTemplate=-1;rain.length=0;
    freeCycleEnd=time+(fromCurtain ? .3:0);
    nextWish=time+(fromCurtain ? .45:0);
    play.nextAt=time+(fromCurtain ? 4.2:3);
    play.cool.clear();
    encounters.inviteAt=time+13;
    guideAt=time+2.45;
  }
  function enterCurtain(){
    const n=small?24:38,dust=[];
    for(let i=0;i<n;i++){
      dust.push({x:rand(.06,.94),delay:rand(0,.9),speed:rand(.7,1.2),size:rand(2.2,5),
        phase:rand(0,tau),drift:rand(-.04,.04),warm:i%3===0});
    }
    curtain={start:time,dust};
    freePlan=[];
    field.parentElement?.classList.add('curtain');
    premiere?.settle();
  }
  function drawCurtain(age){
    // Soft gold dust falls while the six sheep take turns with a small bow.
    c.save();
    c.globalCompositeOperation='lighter';
    for(const p of curtain.dust){
      const u=unit((age-p.delay)/(CURTAIN-.35));
      if(u<=0)continue;
      const x=w*(p.x+Math.sin(age*1.1+p.phase)*.018+p.drift*u);
      const y=area.y+area.height*(.06+.78*u);
      const alpha=Math.sin(Math.PI*Math.min(1,u*1.08))*(.45+.3*Math.cos(age*4+p.phase));
      if(alpha<=.02)continue;
      const r=p.size*(2.1+.5*u);
      c.globalAlpha=unit(alpha*.52);
      c.drawImage(glow(p.warm?gold:ivory),x-r,y-r,r*2,r*2);
      c.globalAlpha=unit(alpha);
      c.fillStyle=p.warm?ivory:'#fff7dc';
      c.fillRect(x-p.size*.3,y-p.size*.3,p.size*.6,p.size*.6);
    }
    c.restore();
    if(!sheep||!sheepShown)return;
    const order=[2,3,1,4,0,5];
    for(let k=0;k<order.length;k++){
      const i=order[k],el=sheep[i],size=origins[i]?.size||44;
      const u=age-.16-k*.11;
      if(u<=0||u>=1.05)continue;
      const b=easeInOut(u/.22)*(1-easeInOut((u-.68)/.37));
      const odd=i%2?1:-1;
      el.style.transition='none';
      el.style.transform='translate(0px,'+(size*.065*b).toFixed(1)+'px) rotate('+
        (odd*1.4*b).toFixed(2)+'deg)';
    }
  }

  // ── 玩家主动发送的专属祝福 ────────────────────────────────────────────────
  // 专属演出只用于 burstBlessing，点击小羊仍走原来的 feature/cheer。
  // 上一次点选的同伴先接星，祝福内容决定谁领跳。
  const greetings=[
    [/发财|财运|暴富|红包|赚钱|涨薪|钱包|有钱/,'暴富咩','财运滚滚'],
    [/好梦|好眠|睡|晚安|失眠|休息/,'好眠咩','夜夜好梦'],
    [/好运|锦鲤|上岸|考试|考研|中签|中奖/,'锦鲤咩','好运连连'],
    [/下班|加班|放假|周末|打工|自由/,'下班咩','准点下班'],
    [/喜欢|相爱|爱你|想你|拥抱|团圆|相见|回家|陪伴/,'贴贴咩','爱有回音'],
    [/平安|健康|如意|顺遂|安康|无恙/,'醒狮咩','万事胜意']
  ];
  const relayOrders=greetings.map((_,lead)=>[0,1,2,3,4,5].sort((a,b)=>Math.abs(a-lead)-Math.abs(b-lead)));
  const PERSONAL_MAIN=1.02,RELAY_START=1.36,FAST_STEP=.13;
  const PERSONAL_STYLES=[
    {main:7,echo:2,side:8,motif:9,glint:'#ffd77a'},  // 金色星河：旋涡 + 冰蓝环 + 金棕榈 + 星河流转
    {main:2,echo:6,side:1,motif:2,glint:'#64eaff'},  // 蓝金流光：青金环 + 金束 + 蓝柳 + 青金轨道
    {main:5,echo:8,side:6,motif:10,glint:'#ff9a58'}  // 红金庆典：红牡丹 + 金棕榈 + 金束 + 锦绣牡丹
  ];
  function syncPersonalGeometry(){
    if(!personal)return;
    const {item}=personal,r=Math.max(34,item.radius*.94);
    personal.r=r;personal.mainX=item.x;
    personal.originX=w*.5;personal.originY=area.y+area.height*.93;
    if(sheepShown&&personal.receiver>=0){
      const o=origins[personal.receiver];
      personal.originX=o.x;personal.originY=o.y-o.size*.62;
    }
    personal.mainY=clamp(item.y-item.height*.5-r*.62,area.y+r*.56,area.y+area.height*.34);
    personal.curve=(personal.mainX-personal.originX)*.16+(personal.mainX>=personal.originX?1:-1)*w*.03;
  }
  function startPersonal(text,privateOnly){
    if(premiere)finishShow();
    endPersonal(false);
    suspendPlay(time+7.5);
    resize();clearWishes();
    // Let existing light die away during the gathering. Never fire old shells
    // into the new message, or resurrect a rocket whose caption was removed.
    for(const b of blooms)b.dimAt??=time;
    for(const r of rockets)r.dimAt??=time;
    rain.length=0;
    personalTurn=(personalTurn+1)%PERSONAL_STYLES.length;
    const style=PERSONAL_STYLES[personalTurn];
    const item=addWish(0,style.main,text,'你的祝福');
    if(!privateOnly)wishPool.featured(text);
    const extra=clamp(item.length-16,0,24)*.105;
    item.life=4.85+extra*.55;
    item.personal=true;
    item.personalShort=item.glyphs.length>0&&item.glyphs.length<=12;
    // A long line needs open space even in the red-and-gold variation.
    item.styleIndex=item.length>16?12:style.motif;
    position(item);
    const start=time;
    freePlan.length=0;freeCycleEnd=time+1;
    const chosen=showPick>=0?showPick:currentCompanion();
    showPick=-1;
    const match=greetings.findIndex(([pattern])=>pattern.test(text));
    const lead=match>=0?match:chosen>=0?chosen:[2,4,0,5,1,3][guestTurn++%6];
    const receiver=chosen>=0?chosen:lead,duo=receiver!==lead;
    const order=duo?relayOrders[lead].filter(i=>i!==receiver):relayOrders[lead];
    personal={item,style,start,lead,receiver,duo,order,pace:.5,seedA:rand(0,tau),lit:false,sided:false,
      preOn:false,rested:false,duration:PERSONAL_MAIN+item.life+.24};
    const prompt=field.parentElement.querySelector('.party-sub p')?.firstChild;
    if(prompt?.nodeType===3){
      personal.hint=prompt;personal.original=prompt.nodeValue;
      field.parentElement.classList.add('wishing');
      prompt.nodeValue=sheepShown?greetings[receiver][1]+'接到啦！':'你的祝福升空啦';
    }
    companion=-1;
    syncPersonalGeometry();
  }
  function endPersonal(reschedule=false){
    if(!personal)return;
    if(personal.hint)personal.hint.nodeValue=personal.original;
    field.parentElement.classList.remove('wishing');
    if(!reschedule)clearSweep();
    personal=null;
    if(!play.active&&!relay)restAllPoses();
    if(reschedule){
      nextWish=time+.72;
      guideAt=time+2.45;
      freeCycleEnd=time+.85;
      play.nextAt=time+rand(5.5,7.5);
      encounters.inviteAt=time+14;
    }
  }
  function updatePersonal(){
    if(!personal)return;
    const t=time-personal.start,{item,style,r}=personal;
    if(personal.hint){
      const [,name,answer]=greetings[personal.lead];
      const line=!sheepShown?'划过夜空，点亮双星':relay?'接住啦！'+answer:
        personal.duo&&t<.46?greetings[personal.receiver][1]+'接到啦！':
        personal.duo&&t<1.19?greetings[personal.receiver][1]+'传给'+name:t<1?name+'接到啦！':
        t<2.65?name+'祝你'+answer:'划过夜空，六羊接力';
      if(personal.hint.nodeValue!==line)personal.hint.nodeValue=line;
    }
    if(!personal.lit&&t>=PERSONAL_MAIN){
      personal.lit=true;
      item.born=time;item.settled=false;
      burst(personal.mainX,personal.mainY,r*1.04,style.main);
      field.setAttribute('aria-label',item.text+'，点击放烟花');
    }
    if(personal.lit&&!personal.sided&&t>=PERSONAL_MAIN+.2){
      personal.sided=true;
      const fy=clamp(personal.mainY+r*.26,area.y+40,personal.mainY+area.height*.16);
      const gap=Math.min(r*.88,w*.42);
      rocket(clamp(personal.mainX-gap,w*.1,w*.9),fy,r*.42,style.echo,.32,null,origins[0]?.x??w*.14);
      rocket(clamp(personal.mainX+gap,w*.1,w*.9),fy,r*.42,style.side,.42,null,origins[5]?.x??w*.86);
    }
    if(t>=personal.duration)endPersonal(true);
  }
  function drawPersonalOverlay(t){
    const {item,style,start,mainX,mainY,originX,originY,r}=personal;
    const relative=time-start;
    c.save();
    c.globalCompositeOperation='lighter';
    // 1) 云层前聚起一团暖光，几颗星点汇向升空点。
    const gather=riseFall(relative,.02,.28,.42,.64);
    if(gather>0){
      const spread=Math.min(w,r*4.5);
      const rad=lerp(spread*.05,spread*.17,easeInOut(relative/.28));
      addGlow(originX,originY-w*.008,rad,style.glint,gather*.3);
      addGlow(originX,originY-w*.006,rad*.5,gold,gather*.52);
      addGlow(originX,originY-w*.003,rad*.22,ivory,gather*.76);
      for(let i=0;i<8;i++){
        const p=unit((relative-i*.02)/.4);
        if(p<=0||p>=1)continue;
        const a=i*tau/8+personal.seedA,rr=(1-p)*spread*.13*(.6+.4*Math.sin(i*7));
        const px=originX+Math.cos(a)*rr,py=originY-Math.abs(Math.sin(a))*rr*.5-w*.01;
        const al=Math.sin(p*Math.PI);
        addGlow(px,py,w*.013,gold,al*.5);
        c.globalAlpha=al;c.fillStyle=ivory;c.fillRect(px-1,py-1,2,2);
      }
    }
    // Each sheep contributes one point of light. All six meet the launch
    // star, even when the player hasn't chosen an individual companion.
    if(sheepShown&&relative<.55){
      for(let i=0;i<6;i++){
        const o=origins[i],p=unit((relative-.018*Math.abs(i-personal.receiver))/.38);
        if(p<=0||p>=1)continue;
        const a=easeInOut(p),sx=lerp(o.x,originX,a);
        const sy=lerp(o.y-o.size*.57,originY,a)-o.size*(.9+.14*Math.abs(i-personal.lead))*bump(p);
        sparkle(sx,sy,o.size*(.095+.067*bump(p)),shows[i].colors[0],bump(p));
      }
    }
    // 2) 主火箭沿柔和弧线升到文字上方，两颗小伴星环绕。
    const launch=.3,dur=.72;
    const age=relative-launch;
    if(age>0&&age<dur+.1){
      const rocketDef={x:originX,y:originY,tx:mainX,ty:mainY,duration:dur,curve:personal.curve,
        id:style.main,power:1.85};
      const p=unit(age/dur);
      const rx=q=>originX+(mainX-originX)*q+Math.sin(q*Math.PI)*personal.curve;
      const ry=q=>mainY+(originY-mainY)*(1-q)**2;
      for(let k=0;k<2;k++){
        const px=rx(p)+Math.cos(age*10+k*Math.PI)*w*.026*(1-p*.4);
        const py=ry(p)+Math.sin(age*10+k*Math.PI)*r*.05;
        addGlow(px,py,r*.09,style.glint,.6*(1-p*.5));
        c.fillStyle=ivory;c.globalAlpha=.82*(1-p*.4);c.fillRect(px-1.1,py-1.1,2.2,2.2);
      }
      paintRocket(rocketDef,age);
      const tint=personal.lead<0?style.glint:shows[personal.lead].colors[0];
      sparkle(rx(p),ry(p),clamp(r*.086,7,16),tint,unit((1-p)*5));
      addGlow(rx(p),ry(p),r*.07,style.glint,.4*(1-p));
    }
    // 3) 主花绽放时只留克制的中心光晕，避免盖住文字。
    const flash=bump((relative-PERSONAL_MAIN)/.24);
    if(flash>0)addGlow(mainX,mainY,r*.86,style.glint,flash*.2);
    // 4) 两颗小流星从两侧滑向文字，点亮整行祝福。
    const rt=(relative-(PERSONAL_MAIN-.08))/.62,rf=unit((rt-.9)/.36);
    if(rt>0&&rf<1){
      const p=easeInOut(unit(rt));
      const y=item.y-(item.lift||0)-item.height*.1;
      for(const side of [-1,1]){
        const edge=item.x+side*(item.width*.5+8);
        const sx=item.x+side*(item.width*.5+w*.3),sy=y-h*.05;
        for(let k=8;k>=0;k--){
          const q=unit(p-k*.027),tx=lerp(sx,edge,q);
          const ty=lerp(sy,y,q)-Math.sin(q*Math.PI)*h*.022;
          const rr=lerp(8,2.2,k/8)*(1+.22*Math.sin(q*Math.PI));
          c.globalAlpha=(1-k/10)*(1-rf)*.74;
          c.drawImage(glow(style.glint),tx-rr,ty-rr,rr*2,rr*2);
          if(k===0){
            c.fillStyle=ivory;c.globalAlpha=(1-rf)*.86;
            c.fillRect(tx-1.2,ty-1.2,2.4,2.4);
          }
        }
      }
    }
    // Continue the sparks outside the text after the round motif has dissolved.
    const glowTime=relative-PERSONAL_MAIN;
    const linger=riseFall(glowTime,1.5,2.12,2.64,3.64);
    if(linger>0&&!item.node.hidden){
      const cx=item.x,cy=item.y-(item.lift||0);
      const rx=Math.min(w*.46,Math.max(r*.85,item.width*.54+12));
      const ry=Math.max(item.height*.62+9,r*.38);
      for(let i=0;i<18;i++){
        const a=i*2.4+glowTime*.24,twinkle=.55+.45*Math.cos(i*13+glowTime*4);
        const x=cx+rx*Math.cos(a),y=cy+ry*Math.sin(a)+(glowTime-2)*i*.58;
        if(Math.abs(x-cx)<item.width*.5+6&&Math.abs(y-cy)<item.height*.5+6)continue;
        const s=1+1.4*twinkle;
        c.globalAlpha=linger*(.32+.64*twinkle);
        c.drawImage(glow(style.glint),x-s*4,y-s*4,s*8,s*8);
        c.fillStyle=ivory;c.fillRect(x-s/2,y-s/2,s,s);
      }
    }
    c.restore();
    if(!relay)drawPersonalSheep(relative);
  }
  // The first sheep catches the launch light. A second spark passes under
  // the text to the sheep that answers the actual words of the wish.
  function passStar(t){
    const {receiver,lead}=personal,a=origins[receiver],b=origins[lead];
    const side=Math.sign(b.x-a.x),p=(t-.47)/.83;
    if(p<0||p>1.22)return;
    const toss=bump((t-.2)/.62),catching=bump((p-.68)/.51);
    freePose(receiver,side*.075*toss,-.26*toss,side*14*toss,1+.05*toss);
    freePose(lead,-side*.085*catching,.105*catching,-side*10*catching,1-.085*catching);
    c.save();c.globalCompositeOperation='lighter';
    // Space the tail along the arc so the giver stays legible at mid-pass.
    for(let k=14;k>=0;k-=lightLoad?2:1){
      const q=p-k*.037;
      if(q<0||q>1)continue;
      const x=lerp(a.x,b.x,q),y=lerp(a.y,b.y,q)-a.size*(.77+.79*bump(q));
      if(overWords(x,y,10))continue;
      const col=q<.52?lights[receiver]:lights[lead];
      if(!k)addGlow(x,y,a.size*.5,col,.52);
      sparkle(x,y,a.size*(k?.06-k*.0026:.17),k%2?gold:col,k?.72-k*.042:1);
    }
    c.restore();
  }
  // The chosen sheep sends a wave out to both sides. A player's sweep
  // can take over the same choreography, without replacing the words.
  function drawPersonalSheep(t){
    if(personal.rested)return;
    if(blocked()){
      if(!personal.suspended)restAllPoses();
      personal.suspended=true;return;
    }
    personal.suspended=false;
    const pre=riseFall(t,.2,.44,.64,.94);
    if(personal.duo&&t>=.47&&t<RELAY_START){
      if(personal.preOn){restAllPoses();personal.preOn=false}
      passStar(t);return;
    }
    if(t<PERSONAL_MAIN){
      if(pre>.002){
        personal.preOn=true;
        for(let i=0;i<6;i++){
          const toward=Math.sign(personal.originX-origins[i].x);
          const launch=i===personal.receiver?bump((t-.2)/.45):0;
          freePose(i,toward*.018*pre,.014*pre+.005*Math.sin(t*5.2+i)*pre-.19*launch,
            toward*1.25*pre,1,2);
        }
      }else if(personal.preOn){restAllPoses();personal.preOn=false;}
      return;
    }
    if(personal.preOn){restAllPoses();personal.preOn=false;}
    if(t>=RELAY_START){
      if(personal.duo)restPose(personal.receiver);
      if(!drawRelay(t-RELAY_START,personal.order,personal.pace,personal.duo))personal.rested=true;
    }
  }
  function drawRelay(age,order,pace=.5,serial=false){
    const step=lerp(.23,FAST_STEP,pace),len=lerp(.91,.73,pace),lead=order[0];
    const distance=serial?order.length-1:Math.max(lead,5-lead);
    if(age>=len+distance*step){restAllPoses();return false}
    c.save();
    c.globalCompositeOperation='lighter';
    for(let n=0;n<order.length;n++){
      const i=order[n],u=(age-(serial?n:Math.abs(i-lead))*step)*.82/len,o=origins[i],S=o.size;
      if(u<=0)break;
      if(u>=.82){restPose(i);continue;}
      const dir=i===lead?(i<3?1:-1):Math.sign(i-lead);
      const crouch=bump(u/.14),jump=bump((u-.14)/.45),land=bump((u-.59)/.11),spring=bump((u-.7)/.12);
      const sway=jump*Math.cos((u-.14)*Math.PI/.45);
      const height=(i===lead?.64:i===1?.4:.5)*jump*lerp(.78,1.22,pace);
      freePose(i,dir*(.13*sway-.045*crouch),.11*crouch-height+.065*land-.044*spring,
        dir*(-9*crouch+15*jump+13*sway-7*land+3*spring),1-.085*crouch+.085*jump-.06*land,3);
      const tint=shows[i].colors[0],fade=bump((u-.17)/.65);
      if(!fade)continue;
      for(let j=0;j<5;j+=lightLoad?2:1){
        const a=3.55+j*.59,p=unit((u-.17)/.65),spread=S*(.18+.62*p);
        const px=o.x+Math.cos(a)*spread,py=o.y-S*(.78-.34*p*p)-Math.abs(Math.sin(a))*spread;
        sparkle(px,py,S*(j===2?.075:.046),j%2?ivory:tint,fade);
      }
    }
    // A pair of travelling star tips arcs from one crest to the next.
    for(const dir of [-1,1]){
      const hops=serial?(dir<0?0:distance):dir<0?lead:5-lead;
      if(!hops)continue;
      for(let j=lightLoad?6:7;j>=0;j-=lightLoad?2:1){
        const at=(age-.31*len/.82-j*.014)/step;
        if(at<0||at>=hops)continue;
        const k=Math.floor(at),p=at-k,o=origins[serial?order[k]:lead+dir*k],
          next=origins[serial?order[k+1]:lead+dir*(k+1)];
        const x=lerp(o.x,next.x,p),y=lerp(o.y,next.y,p)-o.size*(1.08+.32*bump(p));
        sparkle(x,y,o.size*(j===0?.145:.073-j*.006),dir<0?'#87ebff':gold,1-j*.12);
      }
    }
    c.restore();
    return true;
  }

  // ── 自由夜空的小羊随机互动 ────────────────────────────────────────────────
  const playDefs=[
    {kind:'rich',lead:0,actors:[0],dur:2.1},
    {kind:'sleepy',lead:1,actors:[1],dur:2.3},
    {kind:'koi',lead:2,actors:[2],dur:2.25},
    {kind:'dash',lead:3,actors:[3],dur:2.0},
    {kind:'snuggle',lead:4,actors:[4],dur:1.9},
    {kind:'lion',lead:5,actors:[5],dur:2.0},
    {kind:'redpacket',lead:0,actors:[0,1],dur:2.8},
    {kind:'shoulder',lead:1,actors:[1,2],dur:3.1},
    {kind:'koiLuck',lead:2,actors:[1,2,3],dur:3.2},
    {kind:'stay',lead:3,actors:[3,4],dur:2.8},
    {kind:'bowTogether',lead:5,actors:[4,5],dur:3.0}
  ];
  // These scenes have a cause (a solo, or a caught invitation). They never
  // compete for the idle animation lottery.
  const stories=[
    {kind:'coinDream',actors:[0,1],dur:2.86},
    {kind:'fishChase',actors:[2,3],dur:2.96},
    {kind:'oneMore',actors:[3,4],dur:2.94},
    {kind:'salute',actors:[0,1,2,3,4,5],dur:2.75}
  ];
  function storyFor(id){return stories[[0,0,1,2,2,3][id]]}
  function queueStory(id,invited=false){
    const def=storyFor(id);
    if(!invited&&(time<encounters.storyAt||encounters.lastStory===def.kind||Math.random()>=.12))return;
    encounters.pending={id,def,after:time+(invited?.46:0)};
  }
  function blocked(){
    const party=field.parentElement;
    return !sheepShown||party.classList.contains('composing')||party.hasAttribute?.('inert');
  }
  function beginInvitation(){
    const preferred=currentCompanion();
    const id=preferred>=0?preferred:pick([0,1,2,3,4,5].filter(i=>i!==encounters.lastInvite));
    encounters.lastInvite=id;
    encounters.inviteAt=time+rand(24,34);
    const def={kind:'invite',actors:[id],lead:id,dur:3.65};
    play.active={def,start:time,target:null};
  }
  const gifts=['coin','moon','koi',null,'heart',null];
  const invitationNames=['金币','月牙','锦鲤','星星','爱心','星星'];
  function restoreInvitationHint(){
    const act=play.active;
    if(!act?.hint)return;
    act.hint.nodeValue=act.original;
    act.hint=null;
  }
  function drawInvitation(act,t){
    const i=act.def.lead,o=origins[i],s=o.size,side=i<3?1:-1;
    const tint=shows[i].colors[0],lift=easeInOut((t-.24)/.92),fade=riseFall(t,.24,.52,2.94,3.63);
    const toss=bump((t-.11)/.49),look=riseFall(t,.38,.9,2.94,3.64);
    freePose(i,side*.045*look,.07*bump(t/.2)-.23*toss-.035*look,side*(7*toss+5*look),1+.045*toss,3);
    if(!fade){act.target=null;restoreInvitationHint();return}
    const top=area.y+area.height;
    const dest=clamp(Math.min(top-s*.88,o.y-s*2.26),area.y+s*.7,top-s*.45);
    const x=lerp(o.x,w*.5,lift*.23)+side*s*(.38*bump(lift)+.095*Math.sin(t*3));
    const y=lerp(o.y-s*.5,dest,lift)-s*(.38*bump(lift)+.09*Math.sin(t*3.8));
    const pulse=.5+.5*Math.cos(t*5);
    act.target=t>.58&&t<3.42?{x,y,r:clamp(s*1.28,68,120)}:null;
    if(act.target&&!act.hint){
      // Reuse the six-character prompt without replacing the neighbouring
      // span, which belongs to the full show's hint and its mobile layout.
      const prompt=field.parentElement.querySelector('.party-sub p')?.firstChild;
      if(prompt?.nodeType===3){
        act.hint=prompt;act.original=prompt.nodeValue;
        prompt.nodeValue='点'+invitationNames[i]+'接好运';
      }
    }else if(!act.target)restoreInvitationHint();
    c.save();c.globalCompositeOperation='lighter';
    addGlow(x,y,s*(.65+.13*pulse),tint,fade*.8);
    for(let k=0;k<6;k++){
      const a=k*2.4+t*1.15,d=s*(.36+.12*Math.sin(a*3+t));
      sparkle(x+Math.cos(a)*d,y+Math.sin(a)*d,s*(k%2?.04:.074),tint,fade*.92);
    }
    if(gifts[i])drawProp(gifts[i],x,y,s*(.64+.08*pulse),.22*Math.sin(t*4),fade,side);
    else sparkle(x,y,s*(.24+.058*pulse),i===5?gold:tint,fade);
    c.restore();
  }
  function acceptInvitation(x,y){
    const act=play.active,target=act?.target;
    if(!target||Math.hypot(x-target.x,y-target.y)>target.r)return -1;
    const i=act.def.lead;
    suspendPlay(time+5);
    showPick=-1;companion=i;companionUntil=time+30;
    firstCatch=true;catchAfter=0;
    queueStory(i,true);
    // A matching second shell arcs from the inviting sheep, clear of the text.
    const toX=lerp(x,w*.5,.46);
    rocket(toX,area.y+area.height*.29,radius()*.81,[8,1,2,7,4,6][i],0,null,origins[i].x);
    return i;
  }
  function drawStory(kind,u){
    const o=origins,s=o[0].size;
    if(kind==='coinDream'){
      // A missed catch, a startled bounce and then back to sleep.
      const toss=bump((u-.06)/.25),wake=bump((u-.42)/.21),doze=riseFall(u,.59,.73,.84,1);
      freePose(0,.092*toss,-.24*toss,10*toss-8*bump((u-.45)/.34),1,3);
      freePose(1,.065*wake,-.26*wake+.032*doze,13*wake-9*doze,1+.05*wake,3);
      const p=unit((u-.14)/.31),q=unit((u-.45)/.25);
      const x=lerp(o[0].x,o[1].x,p)-s*.36*q;
      const y=o[1].y-s*(.53+.96*bump(p)+.59*bump(q)-q*.22);
      const alpha=riseFall(u,.12,.18,.58,.69);
      addGlow(x,y,s*.42,gold,alpha*.7);
      drawProp('coin',x,y,s*.52,u*10,alpha);
      drawProp('moon',o[1].x+s*.22,o[1].y-s*(.53+doze*.32),s*.45,-.3,doze);
    }else if(kind==='fishChase'){
      const swim=riseFall(u,.08,.42,.46,.76),chase=riseFall(u,.32,.57,.61,.89);
      const stop=bump((u-.53)/.16),leap=bump((u-.08)/.29);
      freePose(2,.06*swim,-.23*leap-.13*bump((u-.68)/.21),9*leap-6*swim);
      freePose(3,.45*chase,-.14*bump((u-.32)/.28),13*chase-25*stop,1,4);
      const x=lerp(o[2].x,o[3].x+s*.6,swim),y=o[2].y-s*(.64+.62*bump(swim)+.17*stop);
      const f=riseFall(u,.05,.14,.73,.86);
      for(let j=1;j<=4;j++)addGlow(x+(u<.44?-1:1)*j*s*.14,y+s*.06*j,s*(.18-.028*j),'#91ffff',f*.85);
      drawProp('koi',x,y,s*.85,-.5*Math.cos(swim*Math.PI),f,u<.44?1:-1);
    }else if(kind==='oneMore'){
      const dash=riseFall(u,.1,.31,.52,.78),stop=bump((u-.42)/.19);
      const toss=bump((u-.18)/.29),together=bump((u-.74)/.25);
      freePose(3,-.47*dash+.09*together,-.13*bump((u-.12)/.25)-.18*together,-11*dash+21*stop+8*together,1,3);
      freePose(4,-.12*toss-.08*together,-.19*toss-.16*together,-10*toss-7*together);
      const p=unit((u-.25)/.29),f=riseFall(u,.23,.31,.57,.76);
      const x=lerp(o[4].x,o[3].x-.47*s,p),y=o[3].y-s*(.59+.62*bump(p)+.25*stop);
      addGlow(x,y,s*.52,rose,f*.72);
      drawProp('heart',x,y,s*.57,.24*Math.sin(p*tau),f);
      drawProp('heart',(o[3].x+o[4].x)/2,y-s*.34*together,s*.48,0,together);
    }else{
      const nod=bump(u/.18);
      for(let i=5;i>=0;i--){
        const jump=bump((u-.13-(5-i)*.086)/.21),bow=bump((u-.76)/.23);
        const height=.34*jump+.125*bow;
        freePose(i,0,-height+(i===5?.09*nod:0),7*jump-6*bow+(i===5?10*nod:0),1+.038*jump);
        if(!height)continue;
        const x=o[i].x,y=o[i].y-s*(.64+height);
        addGlow(x,y,s*.46,gold,jump*.85);
        sparkle(x,y,s*.15,shows[i].colors[0],Math.min(1,jump+bow));
      }
    }
  }
  function suspendPlay(nextAt,keep=-1,preserveWake=false){
    if(!preserveWake)clearSweep();
    restoreInvitationHint();
    encounters.pending=null;
    cancelReply(keep,true);
    if(play.active){
      for(const i of play.active.def.actors){
        if(i===keep)restPose(i);
        else easeToRest(i,time);
      }
      play.active=null;
    }
    play.nextAt=nextAt;
  }
  function pickPlay(){
    const duo=Math.random()<.28;
    const ok=d=>(d.actors.length>1)===duo&&d.lead!==play.lastLead&&
      (play.cool.get(d.kind)||0)<=time;
    let pool=playDefs.filter(ok);
    if(!pool.length)pool=playDefs.filter(d=>(d.actors.length>1)===duo&&d.lead!==play.lastLead);
    if(!pool.length)pool=playDefs.filter(d=>(d.actors.length>1)===duo&&d.kind!==play.lastKind);
    return pick(pool)||playDefs[0];
  }
  function dismissGuide(){
    if(premiere)return;
    guideSeen=true;
    if(play.active?.def.kind==='guide'){
      suspendPlay(time+4);restPose(2);
    }
  }
  function drawGuide(t){
    const o=origins[2],s=o.size,jump=bump((t-.08)/.53);
    if(jump>0)freePose(2,.055*jump,-.23*jump,12*jump,1+.05*jump,3);
    else restPose(2);
    c.save();c.globalCompositeOperation='lighter';
    for(let i=lightLoad?6:12;i>=0;i-=lightLoad?2:1){
      const p=(t-.28-i*.019)/.96;
      if(p<0||p>1)continue;
      const x=lerp(o.x,origins[4].x,p),y=o.y-s*(.79+1.4*bump(p)+.45*p);
      if(overWords(x,y,12))continue;
      const alpha=riseFall(p,0,.09,.8,1)*(1-i/14);
      if(!i)addGlow(x,y,s*.56,gold,.58*alpha);
      sparkle(x,y,s*(i?.082:.19),i%2?'#77eaff':gold,alpha);
    }
    c.restore();
  }
  function updatePlay(){
    if(premiere||curtain||personal||reply||relay||gesture||wake.length||wishes.some(a=>a.featured))return;
    if(blocked()){
      if(play.active||encounters.pending)suspendPlay(time+4);
      encounters.inviteAt=time+13;
      return;
    }
    if(!guideSeen&&!play.active&&!encounters.pending&&time>=guideAt&&area.height>=175){
      guideSeen=true;
      const hint=field.parentElement.querySelector('.party-sub p')?.firstChild;
      play.active={def:{kind:'guide',lead:2,actors:[2],dur:1.48},start:time,hint,original:hint?.nodeValue};
      if(hint)hint.nodeValue='划过这颗星';
    }
    if(!play.active&&encounters.pending){
      const {def,after}=encounters.pending;
      if(time<after)return;
      play.active={def,start:time,story:true};
      encounters.pending=null;
      encounters.lastStory=def.kind;
      encounters.storyAt=time+22;
    }
    if(!play.active&&time>=encounters.inviteAt&&area.height>=185)beginInvitation();
    if(!play.active){
      if(time<play.nextAt||!origins.length)return;
      const def=pickPlay();
      const act={def,start:time,dir:Math.random()<.5?-1:1,seed:Math.random()*tau};
      play.active=act;
      play.lastLead=def.lead;play.lastKind=def.kind;
      play.cool.set(def.kind,time+def.dur+26);
    }
    const act=play.active,def=act.def,t=time-act.start,u=t/def.dur;
    if(u>=1){
      restoreInvitationHint();
      for(const i of def.actors)restPose(i);
      play.active=null;
      if(def.kind!=='guide')play.nextAt=time+rand(8,15);
      return;
    }
    if(def.kind==='guide'){drawGuide(t);return}
    if(def.kind==='invite'){drawInvitation(act,t);return}
    if(act.story){drawStory(def.kind,u);return}
    const o=i=>origins[i],S=i=>origins[i].size,dir=act.dir;
    switch(def.kind){
      case 'rich':{ // 暴富咩抛金币
        const wind=riseFall(u,0,.12,.12,.26),jump=bump((u-.24)/.4),catch1=bump((u-.58)/.26);
        freePose(0,0,.12*wind-.27*jump-.04*catch1,-7*wind+11*jump-5*catch1,
          1-.05*wind+.03*jump,2);
        const age=t-.3;
        if(age>0&&age<.98){
          for(let j=0;j<3;j++){
            const vx=(j-1)*.5+.06,vy=j===1?-2.12:-1.84,g=4.0;
            const x=o(0).x+S(0)*(.08+vx*age),y=o(0).y-S(0)*.28+S(0)*(vy*age+.5*g*age*age);
            const alpha=unit(age*9)*unit((.98-age)*7);
            if(alpha<=0)continue;
            addGlow(x,y,S(0)*.25,gold,alpha*.42);
            if(Math.abs(vy+g*age)<.42)addGlow(x,y,S(0)*.3,ivory,alpha*.85);
            drawProp('coin',x,y,S(0)*.25,Math.sin(age*5+j)*.25,alpha,
              .3+.7*Math.abs(Math.cos(age*7+j*1.4)));
          }
        }
        break;
      }
      case 'sleepy':{ // 好眠咩缓慢打瞌睡
        const lean=riseFall(u,.02,.26,.76,.98);
        freePose(1,.065*lean,.02*lean,10*lean+.7*Math.sin(t*2.1)*lean,
          1+.018*Math.sin(t*2.3)*lean,2);
        for(let j=0;j<3;j++){
          const q=(t*.36+j*.33)%1,alpha=Math.sin(q*Math.PI)*.9;
          const x=o(1).x+S(1)*(.4+.34*q+.05*Math.sin(q*7+j));
          const y=o(1).y-S(1)*(.56+.62*q);
          addGlow(x,y,S(1)*(.12+.05*q),'#d9e6ff',alpha*.42);
          drawProp('zzz',x,y,S(1)*(.2+.1*q),.08*Math.sin(q*5+j),alpha);
        }
        break;
      }
      case 'koi':{ // 锦鲤咩绕身锦鲤
        const env=riseFall(u,0,.1,.84,1),ang=-.7+u*tau*1.02;
        freePose(2,.09*Math.cos(ang)*env,.03*Math.sin(ang*2)*env,5.5*Math.sin(ang+.35)*env,1,2);
        const alpha=riseFall(u,0,.1,.82,1);
        const loopY=o(2).y-S(2)*.94;
        const kx=o(2).x+Math.cos(ang)*S(2)*.98,ky=loopY+Math.sin(ang)*S(2)*.34;
        for(let k=6;k>=1;k--){
          const aa=ang-k*.13,px=o(2).x+Math.cos(aa)*S(2)*.98,py=loopY+Math.sin(aa)*S(2)*.34;
          addGlow(px,py,S(2)*(.16-.018*k),k%2?'#9dfbe8':gold,alpha*(.66-.09*k));
        }
        addGlow(kx,ky,S(2)*.62,'#ffc758',alpha*.42);
        const kdx=-Math.sin(ang)*.98,kdy=Math.cos(ang)*.34;
        const rot=clamp(Math.atan2(kdy,Math.abs(kdx)),-.65,.65);
        drawProp('koi',kx,ky,S(2)*.82,rot,alpha,kdx<0?-1:1);
        break;
      }
      case 'dash':{ // 下班咩探头、冲刺、急停回弹
        const look=u<.28?Math.sin(t*14)*7*easeInOut((.28-u)/.09):0;
        const crouch=riseFall(u,.19,.29,.29,.36);
        const go=u<.29?0:u<.41?1-Math.exp(-(u-.29)*34):u<.62?1:1-easeInOut((u-.62)/.24);
        const reb=u>.41?Math.exp(-(u-.41)*13)*Math.cos((u-.41)*24):0;
        const dx=dir*(.56*go-.035*crouch);
        const dy=.07*crouch-.06*bump((u-.29)/.22);
        const rot=look-5*crouch-dir*14*reb;
        freePose(3,dx,dy,rot,1,2);
        if(u>.32&&u<.58){
          const a=unit((u-.32)/.26)*unit((.58-u)/.12);
          c.save();c.globalCompositeOperation='lighter';
          const bx=o(3).x+dir*S(3)*(.35+.3*go),by=o(3).y;
          for(let k=0;k<4;k++){
            const yy=by+S(3)*(.12+k*.1),ln=S(3)*(.24+.09*Math.sin(k*7+t*9));
            const g=c.createLinearGradient(bx,0,bx-dir*ln,0);
            g.addColorStop(0,'#a8fff0cc');g.addColorStop(1,'#a8fff000');
            c.strokeStyle=g;c.globalAlpha=a*.72;c.lineWidth=1.4;
            c.beginPath();c.moveTo(bx,yy);c.lineTo(bx-dir*ln,yy+.02*S(3));c.stroke();
          }
          c.restore();
        }
        break;
      }
      case 'snuggle':{ // 贴贴咩靠向邻居，送出小爱心
        const lean=riseFall(u,.06,.28,.66,.9);
        freePose(4,dir*.15*lean,-.02*lean,dir*11*lean,1+.018*Math.sin(t*7)*lean,2);
        for(let j=0;j<3;j++){
          const q=(u*.72+j*.27)%1,alpha=Math.sin(q*Math.PI)*lean;
          const hx=o(4).x+dir*S(4)*(.45+.5*q)+Math.sin(q*7+j)*S(4)*.06;
          const hy=o(4).y-S(4)*(.26+.62*q)-S(4)*.12*lean;
          addGlow(hx,hy,S(4)*.3,rose,alpha*.46);
          drawProp('heart',hx,hy,S(4)*(.19+.12*q),Math.sin(q*4+j)*.22,alpha);
        }
        break;
      }
      case 'lion':{ // 醒狮咩探头点头、蓄力小跳
        const peek=riseFall(u,.03,.16,.42,.58);
        const wind=riseFall(u,.56,.64,.64,.69),jump=bump((u-.65)/.24);
        const tilt=peek*8*Math.sin((u-.03)*13.5)+bump((u-.22)/.22)*5*peek;
        freePose(5,peek*.02,.07*wind+.045*bump((u-.22)/.22)*peek-.3*jump,
          tilt-6*jump,1-.04*wind+.025*jump,2);
        const age=(u-.88)*def.dur;
        if(age>0&&age<.28){
          const q=age/.28,alpha=1-q;
          for(let k=0;k<10;k++){
            const a=k*tau/10+.2,rr=S(5)*(.32+.56*q);
            const x=o(5).x+Math.cos(a)*rr,y=o(5).y+S(5)*(.28+.26*Math.sin(a)*q+q*q*.12);
            addGlow(x,y,S(5)*.12,k%2?gold:'#ff5747',alpha*.55);
            c.fillStyle=k%2?ivory:'#ffb35c';c.globalAlpha=alpha;
            c.fillRect(x-S(5)*.027,y-S(5)*.027,S(5)*.054,S(5)*.054);
          }
        }
        break;
      }
      case 'redpacket':{ // 双羊：偷偷送红包给打瞌睡的好眠咩
        const wind=riseFall(u,.03,.12,.14,.24),toss=bump((u-.2)/.24),bounce=bump((u-.52)/.2);
        freePose(0,.06*toss,.08*wind-.18*toss-.03*bounce,-6*wind+10*toss,1-.03*wind,2);
        const sleep=riseFall(u,0,.22,.4,.52),wake=bump((u-.4)/.24);
        freePose(1,0,-.15*wake+.02*bounce,
          -8*sleep+9*wake+5*Math.sin((u-.42)*20)*Math.exp(-(u-.42)*3.2)*unit((u-.42)/.15),1+.02*wake,2);
        const p0=o(0),p1=o(1),au=(u-.24)*def.dur;
        if(au>0&&au<.82){
          const q=au/.82,alpha=unit(q*10)*unit((1-q)*8);
          const x=lerp(p0.x+S(0)*.25,p1.x-S(1)*.2,q);
          const y=lerp(p0.y-S(0)*.12,p1.y-S(1)*.06,q)-S(0)*.86*4*q*(1-q);
          addGlow(x,y,S(0)*.34,gold,alpha*.45);
          drawProp('packet',x,y,S(0)*.36,-.35+q*1.1,alpha);
          if(q>.96){
            const ring=(q-.96)/.04;
          }
        }
        const land=u-.53;
        if(land>0&&land<.42){
          const q=land/.42,alpha=(1-q)*.9;
          const lx=p1.x-S(1)*.16,ly=p1.y-S(1)*.04;
          addGlow(lx,ly,S(1)*.55,gold,alpha*.5);
          for(let k=0;k<9;k++){
            const a=k*tau/9+.4,rr=S(1)*(.16+.4*q);
            addGlow(lx+Math.cos(a)*rr,ly+Math.sin(a)*rr*.65,S(1)*.09,
              k%2?gold:ivory,alpha*.65);
          }
        }
        if(u<.34){
          const q=u/.34;
          addGlow(p1.x-S(1)*.12,p1.y-S(1)*.4,S(1)*.16,'#d9e6ff',(1-q)*.35);
        }
        break;
      }
      case 'shoulder':{ // 双羊：好眠咩借个肩膀给锦鲤咩
        const lean=riseFall(u,.05,.26,.7,.93);
        const breath=Math.sin(t*2.2)*.6;
        freePose(1,.19*lean,.014*breath,12.5*lean,1,2);
        freePose(2,-.055*lean,.018*lean,-5.5*lean,1,2);
        const cx=lerp(o(1).x,o(2).x,.52),cy=o(1).y-S(1)*(.26-.02*lean);
        for(let k=0;k<5;k++){
          const a=k*1.7+t*.7,p=.5+.5*Math.sin(t*1.6+k);
          const x=cx+Math.cos(a)*S(1)*.2,y=cy+Math.sin(a)*S(1)*.13-S(1)*.14*lean*0;
          addGlow(x,y,S(1)*(.08+.04*p),k%2?'#ffe7a8':'#d8f7ff',lean*(.32+.32*p));
        }
        break;
      }
      case 'koiLuck':{ // 双羊：锦鲤咩的锦鲤掠过相邻小羊
        const keys=[[2,2,0,.22],[2,3,.22,.42],[3,2,.42,.62],[2,1,.62,.82],[1,2,.82,1]];
        const koiPoint=uu=>{
          if(uu<=0||uu>=1)return {x:o(2).x,y:o(2).y-S(2)*.9};
          for(const [a,b,ua,ub] of keys){
            if(uu>=ua&&uu<=ub){
              const q=easeInOut((uu-ua)/(ub-ua));
              return {x:lerp(o(a).x,o(b).x,q)+.04*dir*S(2)*Math.sin(t*3)*Math.sin(q*Math.PI),
                y:lerp(o(a).y,o(b).y,q)-S(2)*(.9+.34*Math.sin(q*Math.PI)+.03*Math.sin(t*5))};
            }
          }
          return {x:o(2).x,y:o(2).y-S(2)*.9};
        };
        const kp=koiPoint(u),before=koiPoint(Math.max(0,u-.025)),after=koiPoint(Math.min(1,u+.025));
        const kdx=after.x-before.x,kdy=after.y-before.y;
        const alpha=riseFall(u,0,.06,.9,1);
        const sway=Math.sin(t*3.4),sw=riseFall(u,0,.1,.86,1);
        freePose(2,.07*sway*sw,.025*sway*sw,5*sway*sw,1,2);
        const h3=bump((u-.08)/.3),h1=bump((u-.49)/.3);
        freePose(3,0,-.085*h3,6.5*h3,1,2);
        freePose(1,0,-.085*h1,-6*h1,1,2);
        for(let k=6;k>=1;k--){
          const wp=koiPoint(Math.max(0,u-k*.024));
          addGlow(wp.x,wp.y,S(2)*(.15-.017*k),k%2?'#9dfbe8':gold,alpha*(.58-.08*k));
        }
        addGlow(kp.x,kp.y,S(2)*.6,'#ffc758',alpha*.42);
        const rot=clamp(Math.atan2(kdy,Math.max(Math.abs(kdx),.001)),-.85,.85);
        drawProp('koi',kp.x,kp.y,S(2)*.78,rot,alpha,kdx<-.0001?-1:1);
        break;
      }
      case 'stay':{ // 双羊：下班咩想溜走，贴贴咩用爱心挽留
        const look=u<.2?Math.sin(t*15)*6*easeInOut((.2-u)/.08):0;
        const wind=riseFall(u,.14,.23,.23,.29);
        const go=u<.23?0:u<.36?1-Math.exp(-(u-.23)*32):u<.55?1:1-easeInOut((u-.68)/.24);
        const reb=u>.36?Math.exp(-(u-.36)*13)*Math.cos((u-.36)*24):0;
        const dx=-dir*(.5*go-.035*wind);
        freePose(3,dx,.07*wind-.05*bump((u-.23)/.2),look-5*wind-dir*14*reb,1,2);
        const lean=riseFall(u,.12,.32,.64,.9);
        freePose(4,-dir*.11*lean,-.015*lean,-dir*9*lean,1+.015*Math.sin(t*6.5)*lean,2);
        for(let j=0;j<2;j++){
          const u0=.2+j*.14;
          if(u<u0||u>u0+.32)continue;
          const q=(u-u0)/.32,alpha=Math.sin(q*Math.PI);
          const hx=lerp(o(4).x-dir*S(4)*.12,o(3).x+dir*S(3)*.12,q);
          const hy=lerp(o(4).y-S(4)*.2,o(3).y-S(3)*.16,q)-S(4)*.3*Math.sin(q*Math.PI);
          addGlow(hx,hy,S(4)*.24,rose,alpha*.42);
          drawProp('heart',hx,hy,S(4)*.19,.18*Math.sin(q*5),alpha);
        }
        const hit=u-.54;
        if(hit>0&&hit<.36){
          const q=hit/.36,a=1-q;
          addGlow(o(3).x,o(3).y-S(3)*.15,S(3)*.45,rose,a*.3);
          for(let k=0;k<7;k++){
            const ang=k*tau/7+.3,rr=S(3)*(.12+.34*q);
            addGlow(o(3).x+Math.cos(ang)*rr,o(3).y-S(3)*.15+Math.sin(ang)*rr, S(3)*.08,
              k%2?ivory:rose,a*.62);
          }
        }
        break;
      }
      default:{ // bowTogether 双羊：醒狮咩带头，贴贴咩回应，一起拜年跳起
        const nod5=bump((u-.06)/.22)+.4*bump((u-.25)/.16);
        const nod4=bump((u-.28)/.24);
        const jump5=bump((u-.56)/.26),jump4=bump((u-.59)/.28);
        freePose(5,.015*nod5,.05*nod5-.29*jump5,8*nod5-6*jump5,1-.015*nod5+.025*jump5,2);
        freePose(4,-.015*nod4,.05*nod4-.25*jump4,-8*nod4+5*jump4,1-.012*nod4+.022*jump4,2);
        const land=u-.81;
        if(land>0&&land<.32){
          const q=land/.32,alpha=1-q;
          for(const idx of [4,5]){
            const cx=o(idx).x,cy=o(idx).y+S(idx)*.28;
            addGlow(cx,cy,S(idx)*.4,gold,alpha*.42);
            for(let k=0;k<7;k++){
              const a=k*tau/7+idx*.4,rr=S(idx)*(.18+.42*q);
              addGlow(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*.32,S(idx)*.085,
                k%2?gold:'#ff5747',alpha*.62);
            }
          }
        }
      }
    }
  }

  // After a natural ending, let the closing canopy and last shells dissolve,
  // then enter free play calmly instead of snapping to the next launch.
  function currentCompanion(){
    return time<companionUntil?companion:-1;
  }
  function cancelReply(keep=-1,ease=false){
    if(!reply)return;
    if(ease&&reply.id!==keep)easeToRest(reply.id,time);
    else restPose(reply.id);
    reply=null;
  }
  function resetCompanion(){
    cancelReply();
    companion=-1;companionUntil=catchAfter=0;firstCatch=true;
    encounters.pending=null;encounters.lastStory='';encounters.storyAt=0;
    encounters.inviteAt=time+13;encounters.lastInvite=-1;
    chapterQueue.length=0;chapter=-1;
  }
  function answerTap(x,y){
    if(blocked()||reply||personal)return;
    if(encounters.pending||play.active?.story)return;
    let id=currentCompanion();
    if(id<0)id=nearestSheep(x);
    else companionUntil=time+30;
    const o=origins[id];
    const full=time>=catchAfter&&(firstCatch||Math.random()<.25);
    if(play.active&&!full)return;
    if(full){
      suspendPlay(time+3.5);
      firstCatch=false;catchAfter=time+3.2;
    }
    const dir=id===0?1:id===5?-1:x<o.x?-1:1;
    const flight=clamp(Math.hypot(o.x-x,o.y-y)/Math.min(w,h)*.61,.62,1.02);
    reply={id,x,y,dir,full,start:time,flight};
  }
  // A small four-point highlight shared by the falling star and the companion.
  function sparkle(x,y,s,tint,alpha){
    c.globalAlpha=alpha;c.drawImage(glow(tint),x-s*3,y-s*3,s*6,s*6);
    c.fillStyle=ivory;c.beginPath();
    c.moveTo(x,y-s);c.lineTo(x+s*.23,y-s*.23);c.lineTo(x+s*.8,y);
    c.lineTo(x+s*.23,y+s*.23);c.lineTo(x,y+s);c.lineTo(x-s*.23,y+s*.23);
    c.lineTo(x-s*.8,y);c.lineTo(x-s*.23,y-s*.23);c.closePath();c.fill();
  }
  function drawReply(){
    const chosen=currentCompanion();
    if(blocked()){
      cancelReply();return;
    }
    if(chosen>=0&&!play.active&&(!reply||!reply.full)){
      const o=origins[chosen],s=o.size,f=unit((companionUntil-time)*2);
      c.save();c.globalCompositeOperation='lighter';
      sparkle(o.x+s*.24,o.y-s*(.63+.04*Math.sin(time*3)),s*.105,shows[chosen].colors[0],
        f*(.78+.2*Math.sin(time*4)));
      c.restore();
    }
    if(!reply)return;
    const {id,x,y,dir,full,start,flight}=reply,o=origins[id],s=o.size;
    const age=time-start,hit=age-flight,tint=shows[id].colors[0];
    if(!full){
      const nod=bump(age/.46);
      if(age>=.46){cancelReply();return}
      freePose(id,dir*.035*nod,-.1*nod,dir*6*nod);
      return;
    }
    if(hit>=1.02){cancelReply();return}
    const gaze=riseFall(age,0,.18,flight-.34,flight-.12);
    const crouch=bump((hit+.39)/.18),jump=bump((hit+.22)/.44);
    const dash=id===3?riseFall(hit,.04,.28,.4,.85):0;
    const dx=dir*(.045*gaze+.075*jump+.47*dash);
    const dy=.09*crouch-.32*jump-.095*bump((hit-.24)/.36);
    const lean=id===1?10*bump((hit-.22)/.72):0;
    freePose(id,dx,dy,dir*(5*gaze-7*crouch+8*jump+lean-12*dash),
      1-.045*crouch+.07*jump,4);
    const endX=o.x+s*dir*.075,endY=o.y-s*.8;
    c.save();c.globalCompositeOperation='lighter';
    if(hit<.16){
      const arc=Math.min(s*1.5,Math.max(s*.64,(endY-y)*.18));
      const bend=(o.x>w/2?-1:1)*s*.81;
      for(let j=10;j>=0;j--){
        const p=(age-j*.016)/flight;
        if(p<0||p>1)continue;
        const a=4*p*(1-p),k=1-j/11;
        const px=lerp(x,endX,p)+bend*a,py=lerp(y,endY,p)-arc*a;
        if(!j)sparkle(px,py,s*.17,tint,unit(age*9));
        else{
          const r=s*.13*k;
          c.globalAlpha=k*.84;c.drawImage(glow(tint),px-r,py-r,r*2,r*2);
          c.fillStyle=ivory;c.fillRect(px-k,py-k,k*2,k*2);
        }
      }
    }
    if(hit>=0){
      const p=unit(hit/.93),lift=bump(p),alpha=riseFall(hit,0,.1,.65,.96);
      const pull=id===4?dir*1.02*easeInOut(p):id===2?dir*.59*Math.sin(p*tau):0;
      const px=endX+pull*s,py=endY-lift*s*(id===1?.28:.55)+p*s*.26;
      addGlow(endX,endY,s*.85,tint,.94*unit(1-hit/.32));
      if(id===3){
        for(let j=0;j<3;j++){
          const tx=o.x+s*(dx-dir*(.34+j*.18));
          sparkle(tx,o.y-s*(.32+j*.11),s*(.13-j*.023),tint,dash);
        }
      }else if(id!==5){
        const prop=id===0?'coin':id===1?'moon':id===2?'koi':'heart';
        drawProp(prop,px,py,s*(id===2?.69:.53),id===2?Math.sin(p*tau)*.48:dir*(p-.5)*.8,
          alpha,id===2&&dir*Math.cos(p*tau)<0?-1:1);
      }
      const n=id===5?12:6;
      for(let j=0;j<n;j++){
        const a=j*2.4,d=s*(.15+.8*p)*(j%2?.75:1);
        sparkle(endX+Math.sin(a)*d,endY+Math.cos(a)*d+s*(p*p-.68*p),
          s*(id===5?.105:.062),id===5&&j%2?gold:tint,unit(1-p)*(.72+.28*Math.cos(j+hit*14)));
      }
    }
    c.restore();
  }
  // Gestures are sampled in CSS pixels. Only this scene's clock paints them.
  function releaseCatchHint(){
    if(!relay?.hint)return;
    relay.hint.nodeValue=relay.original;
    relay.hint=null;
    field.parentElement.classList.remove('catching');
  }
  function clearSweep(){
    releaseCatchHint();
    if(relay||gesture?.tracking)restAllPoses();
    flight=relay=gesture=null;wake.length=0;
  }
  function cancelTracking(){
    if(gesture?.tracking)restAllPoses();
    gesture=null;
  }
  function allowSweep(){
    return active&&!paused&&area&&area.height>=70&&!premiere&&!document.hidden&&
      !field.parentElement.classList.contains('composing')&&!field.parentElement.hasAttribute?.('inert')&&
      !wishes.some(item=>item.fromSheep);
  }
  function addPoint(x,y,stamp){
    const prev=wake[wake.length-1];
    const dx=prev?x-prev.x:0,dy=prev?y-prev.y:0,d=Math.hypot(dx,dy);
    if(prev&&d<3)return;
    const speed=prev?unit(d/Math.max(16,stamp-prev.stamp)/1.4):0;
    if(wake.length===18)wake.shift();
    wake.push({x,y,t:time,stamp,nx:d?-dy/d:0,ny:d?dx/d:0,speed});
  }
  // Use the same lifted rectangles as the lettering. Never measure DOM in the pointer loop.
  function overWords(x,y,pad){
    for(const item of wishes){
      if(item.node.hidden||(item.born==null&&item!==personal?.item))continue;
      if(Math.abs(x-item.x)<item.width*.5+pad&&
         Math.abs(y-item.y+(item.lift||0))<item.height*.5+pad)return true;
    }
    return false;
  }
  function drawWake(){
    while(wake.length&&time-wake[0].t>.56)wake.shift();
    if(wake.length<2)return;
    c.save();c.globalCompositeOperation='lighter';
    const last=wake.length-1,cap=lightLoad?1:last>10?(small?2:3):5;
    const warm=headStamp(gold),cool=headStamp('#77eaff');
    for(let i=1;i<=last;i++){
      const a=wake[i-1],b=wake[i];
      if(time-b.t>.52)continue;
      const steps=Math.min(cap,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/(small?9:7)));
      for(let j=1;j<=steps;j++){
        const p=j/steps,u=(i-1+p)/last,age=time-lerp(a.t,b.t,p);
        const alpha=(1-unit(age/.56))**1.5*(.4+.6*u);
        const off=(7+14*b.speed)*Math.sin((1-u)*5.4+age*5+.32);
        const mx=lerp(a.x,b.x,p),my=lerp(a.y,b.y,p)+72*age*age;
        const r=(4+7*u+4*b.speed)*(1-age),head=i===last&&j===steps;
        c.globalAlpha=alpha;
        for(let side=-1;side<=1;side+=2){
          const x=mx+side*b.nx*off,y=my+side*b.ny*off;
          if(overWords(x,y,12))continue;
          if(head)sparkle(x,y,6+4*b.speed,side<0?gold:'#77eaff',alpha);
          else c.drawImage(side<0?warm:cool,x-r,y-r,2*r,2*r);
        }
      }
    }
    c.restore();
  }
  // Use the last ~100 ms, so a hook at the end changes direction and
  // holding still before release never launches a stale fast fling.
  function motionAt(x,y,stamp){
    let base=wake[wake.length-1];
    for(let i=wake.length-1;i>=0&&stamp-wake[i].stamp<=105;i--)base=wake[i];
    if(!base||stamp-base.stamp>145)return {pace:0,dx:0,dy:0};
    const dx=x-base.x,dy=y-base.y,speed=Math.hypot(dx,dy)/Math.max(16,stamp-base.stamp);
    return {pace:unit((speed-.17)/.73),dx,dy};
  }
  function drawTracking(g){
    const {x,y,pace}=g.tip;
    if(!overWords(x,y,12)){
      c.save();c.globalCompositeOperation='lighter';
      addGlow(x,y,24,gold,.73);sparkle(x,y,8+pace*3,ivory,1);c.restore();
    }
    if(relay||blocked()||personal&&!personal.rested||g.tracking===g.tip)return;
    g.tracking=g.tip;
    for(let i=0;i<6;i++){
      const d=(x-origins[i].x)/origins[i].size;
      const lift=unit(1-Math.abs(d)/1.48)**2*(1-.75*pace);
      if(lift<.002)restPose(i);
      else freePose(i,d*.16*lift,-.215*lift,d*24*lift,1+.064*lift,3);
    }
  }
  function drawFlight(){
    const {x,y,tx,ty,start,duration,pace}=flight;
    const u=(time-start)/duration;
    if(u>=1){
      flight=null;
      if(!overWords(tx,ty,32)){burst(tx,ty,radius()*.8,7);sound?.bloom(.66)}
      return;
    }
    c.save();c.globalCompositeOperation='lighter';
    for(let i=lightLoad?6:12;i>=0;i-=lightLoad?2:1){
      const t=u-i*.048;
      if(t<0)continue;
      const p=1-(1-t)**2,px=lerp(x,tx,p),py=lerp(y,ty,p)-bump(p)*9*pace;
      if(overWords(px,py,12))continue;
      if(!i)addGlow(px,py,29,gold,.82);
      sparkle(px,py,i?6-i*.35:12,i%2?'#77eaff':gold,1-i/14);
    }
    c.restore();
  }
  // Lock the direction before the first follower starts. A slow drag can
  // span the entire pass, so don't wait for pointerup to direct the wave.
  function steerPass(lead,pace){
    const p=personal;
    if(time-p.start>=RELAY_START+FAST_STEP)return;
    p.pace=pace;
    const left=lead>=3;
    if(p.left===left)return;
    p.left=left;
    p.order=[p.lead,...relayOrders[left?5:0].filter(i=>i!==p.receiver&&i!==p.lead)];
  }
  function echoGesture(x,y,lead,drag,motion){
    const pace=motion?.pace??.5,fromX=x,fromY=y;
    const repeat=relay&&time-relay.start<.5;
    const fling=drag&&!repeat&&pace>.45;
    if(fling){
      const reach=Math.min(175,w*.39)*pace/Math.hypot(motion.dx,motion.dy);
      x=clamp(x+motion.dx*reach,area.x+8,area.x+area.width-8);
      y+=motion.dy*reach;
    }
    y=clamp(y,area.y+8,area.y+area.height-8);
    // Find the closest clear edge across all captions. On a very short screen
    // the sheep can still catch the star even if no shell will fit.
    if(overWords(x,y,32)){
      let best=Infinity,bx=x,by=y;
      function consider(px,py){
        if(px<area.x+5||px>area.x+area.width-5||py<area.y+8||py>area.y+area.height-8)return;
        const distance=(px-x)**2+(py-y)**2;
        if(distance<best&&!overWords(px,py,32)){best=distance;bx=px;by=py}
      }
      for(const item of wishes){
        const mid=item.y-(item.lift||0),gap=item.height*.5+35;
        consider(x,mid-gap);consider(x,mid+gap);
        consider(item.x-item.width*.5-35,y);consider(item.x+item.width*.5+35,y);
      }
      x=bx;y=by;
    }
    if(fling){
      flight={x:fromX,y:fromY,tx:x,ty:y,start:time,duration:.12+.07*pace,pace};
    }else if(!repeat&&!overWords(x,y,32)){
      burst(x,y,radius()*(drag?.77:.58),drag?7:8);
      if(drag)sound?.bloom(.66);
    }
    // The star must reach its named recipient even if the player swipes
    // during the pass. Only the next four jumps change direction.
    if(personal?.duo&&(motion?.duringPass||time-personal.start<RELAY_START))return;
    // Throttle the burst, not a change of direction from the player.
    if(!sheepShown||(repeat&&(!drag||lead===relay.lead)))return;
    suspendPlay(time+4,-1,true);
    if(personal){personal.rested=true;personal.preOn=false}
    restAllPoses();
    releaseCatchHint();
    relay={lead,drag,start:time+(fling?.075:0),sparkAt:time+(fling?flight.duration:0),x,y,pace};
  }
  function updateSweep(){
    if(!relay&&!gesture&&!flight&&!wake.length)return;
    if(!allowSweep()){clearSweep();return}
    if(wake.length)drawWake();
    if(gesture?.tip)drawTracking(gesture);
    if(flight)drawFlight();
    if(!relay||time<relay.start)return;
    const {lead,start,x,y}=relay,age=time-start;
    if(!sheepShown||!drawRelay(age,relayOrders[lead],relay.pace)){releaseCatchHint();restAllPoses();relay=null;return}
    if(!caughtHintSeen&&!personal&&relay.drag&&time-relay.sparkAt>=.33&&!blocked()){
      const party=field.parentElement,hint=party.querySelector('.party-sub p')?.firstChild;
      if(hint?.nodeType===3&&!party.querySelector('#sent')?.textContent){
        relay.hint=hint;relay.original=hint.nodeValue;
        hint.nodeValue='小羊接到你的星星啦';
        party.classList.add('catching');
        caughtHintSeen=true;
      }
    }
    const target=origins[lead];
    c.save();c.globalCompositeOperation='lighter';
    for(let j=lightLoad?8:9;j>=0;j-=lightLoad?2:1){
      const p=(time-relay.sparkAt-j*.012)/.33;
      if(p<0||p>=1)continue;
      const px=lerp(x,target.x,p)+(x>w/2?-1:1)*w*.08*bump(p);
      const py=lerp(y,target.y-target.size*1.08,p*p)-target.size*.57*bump(p);
      if(!overWords(px,py,10))sparkle(px,py,j?4-j*.31:9,shows[lead].colors[0],1-j*.1);
    }
    c.restore();
  }
  field.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&!e.isPrimary){
      cancelTracking();wake.length=0;return;
    }
    if(!e.isPrimary||e.button!==0)return;
    swallowedAt=-1;
    if(!allowSweep())return;
    dismissGuide();
    const rect=canvas.getBoundingClientRect();
    gesture={id:e.pointerId,downAt:e.timeStamp,left:rect.left,top:rect.top,
      x:e.clientX-rect.left,y:e.clientY-rect.top,drag:false};
    if(e.isTrusted)field.setPointerCapture?.(e.pointerId);
  });
  function movePointer(e){
    if(!gesture||e.pointerId!==gesture.id)return;
    if(!allowSweep()){clearSweep();return}
    const g=gesture,x=clamp(e.clientX-g.left,area.x,area.x+area.width),
      y=clamp(e.clientY-g.top,area.y,area.y+area.height);
    if(!g.drag){
      if(Math.hypot(x-g.x,y-g.y)<12)return;
      suspendPlay(time+4,-1,true);
      g.duringPass=personal?.duo&&time-personal.start<RELAY_START;
      g.drag=true;wake.length=0;addPoint(g.x,g.y,g.downAt);
    }
    const motion=motionAt(x,y,e.timeStamp);
    g.tip={x,y,pace:motion.pace};
    addPoint(x,y,e.timeStamp);
    const dx=motion.pace>.45&&Math.abs(motion.dx)>12?motion.dx:x-g.x;
    const lead=Math.abs(dx)>12?(dx>0?0:5):nearestSheep(x);
    if(g.duringPass&&personal?.duo)steerPass(lead,motion.pace);
    if(e.type!=='pointerup')return;
    cancelTracking();
    swallowedAt=time;
    echoGesture(x,y,lead,true,{...motion,duringPass:g.duringPass});
  }
  field.addEventListener('pointermove',movePointer);
  field.addEventListener('pointerup',e=>{
    movePointer(e);
    if(gesture?.id!==e.pointerId)return;
    // A browser may omit the first compatibility click after a fling.
    // Handle a short single-finger tap now and consume only its own click.
    const tap=onTouchTap&&e.pointerType==='touch'&&e.timeStamp-gesture.downAt<550;
    gesture=null;
    if(tap){swallowedAt=time;onTouchTap(e)}
  });
  function cancelPointer(e){
    if(gesture?.id===e.pointerId){cancelTracking();wake.length=0}
  }
  field.addEventListener('pointercancel',cancelPointer);
  field.addEventListener('lostpointercapture',cancelPointer);
  field.addEventListener('click',e=>{
    if(e.detail&&swallowedAt>=0&&time>=swallowedAt&&time-swallowedAt<.65){
      swallowedAt=-1;e.stopImmediatePropagation();e.preventDefault();
    }
  },true);
  function nearestSheep(x){
    let id=0;
    for(let i=1;i<origins.length;i++){
      if(Math.abs(origins[i].x-x)<Math.abs(origins[id].x-x))id=i;
    }
    return id;
  }
  function tick(now,frameTime){
    if(!active||paused||document.hidden||now<=last)return;
    // Throttle high-refresh displays by vsync, not by the arrival time of
    // delayed callbacks. Use elapsed time for physics and for timer fallback.
    const stamp=Math.abs(frameTime-now)<100?frameTime:now;
    if(stamp-lastStamp<14&&now-last<25)return;
    if(!w||!h){resize();return}
    lastStamp=stamp;
    const dt=(now-last)/1000;
    if(!premiere&&!curtain){
      // Ignore isolated stalls. Keep the choreography and shed decorative work first.
      // On a small screen leave time for the next pointer event. Use the
      // existing lean effects only after repeated misses, never for the score.
      const tracing=small&&(gesture?.drag||flight||relay||wake.length);
      const budget=tracing?.026:.036;
      slowFree=clamp(slowFree+(dt>budget?2:-1),0,18);
      fastFree=dt<.026?Math.min(120,fastFree+1):Math.max(0,fastFree-8);
      if(slowFree>=18){lightLoad=true;fastFree=0}
      else if(fastFree>=120)lightLoad=false;
    }
    time+=premiere?dt:clamp(dt,0,.15);
    last=now;
    if(premiere&&!curtain){
      if(!premiere.advance(dt)){
        if(premiere.extended)enterCurtain();
        else finishShow();
      }
    }
    if(curtain&&time-curtain.start>=CURTAIN)finishShow(true);
    if(!premiere){
      if(personal)updatePersonal();
      else runFreeScore();
    }
    c.clearRect(0,0,w,h);
    ambient();
    c.save();
    c.globalCompositeOperation='lighter';
    c.lineCap='round';
    if(curtain)premiere.curtainTrails(time-curtain.start);
    else if(premiere)premiere.trails();
    else{
      const elapsed=time-freeSince;
      const cycle=elapsed/seconds%36;
      stage?.night(cycle,lightLoad);
      const phase=cycle-10;
      if(phase>=2&&phase<=9.6){
        if(!nightWillows)nightWillows=goldenWillows();
        drawWillows(phase,nightWillows,true);
      }
    }
    for(let i=rockets.length-1;i>=0;i--){
      const r=rockets[i],age=time-r.start;
      if(r.dimAt!=null){
        if(age<0||age>=r.duration||time-r.dimAt>=.32)rockets.splice(i,1);
        else if(!r.wish?.solo)paintRocket(r,age,1-easeInOut((time-r.dimAt)/.32));
        continue;
      }
      if(r.wish){
        if(!r.wish.node.isConnected){rockets.splice(i,1);continue}
        r.tx=r.wish.x;r.ty=r.wish.y;
      }
      if(age<r.duration){
        if(r.wish?.solo)stage.wish(r.wish,age-r.duration,0,lightLoad);
        else paintRocket(r,age);
        continue;
      }
      rockets.splice(i,1);
      if(r.wish)lightWish(r.wish);
      else burst(r.tx,r.ty,r.r,r.id);
    }
    for(let i=blooms.length-1;i>=0;i--){
      const b=blooms[i],fade=b.dimAt==null?1:1-easeInOut((time-b.dimAt)/.34);
      if(!fade||time-b.born>=b.life)retireBloom(i);
      else paintBloom(b,fade);
    }
    c.restore();
    if(curtain){
      drawCurtain(time-curtain.start);
      return;
    }
    if(premiere)premiere.lettering();
    paintRain();
    floatWishes();
    if(!premiere){
      updateReleases(time);
      if(personal)drawPersonalOverlay(time-personal.start);
      else if((reply||currentCompanion()>=0)&&!wishes.some(a=>a.featured))drawReply();
      updateSweep();
      updatePlay();
      if(!personal&&time>=nextWish)autoWish();
    }
  }
  function burstAt(x,y){
    if(!active||paused||!area)return;
    dismissGuide();
    if(personal&&allowSweep()){echoGesture(x,y,nearestSheep(x),false);return}
    if(relay)clearSweep();
    let id=pick([0,1,2,3,4,5]);
    // Never interrupt a personal message, even with a flurry of taps.
    if(premiere||wishes.some(a=>a.featured)||area.height<70){
      burst(x,y,radius(),id);return;
    }
    encounters.inviteAt=time+14;
    const invited=blocked()?-1:acceptInvitation(x,y);
    if(invited>=0)id=invited;
    else{
      if(play.active?.def.kind==='invite')suspendPlay(time+4);
      answerTap(x,y);
    }
    const aim={x:unit((x-area.x)/area.width),y:unit((y-area.y)/area.height)};
    let slot=0;
    if(area.count===3)slot=aim.y<.5?0:aim.x<.5?1:2;
    if(area.count===2)slot=(area.stacked?aim.y:aim.x)<.5?0:1;
    const old=wishes.find(a=>a.slot===slot);
    const text=old&&(old.born===null||time-old.born<.65)?'':nextText();
    if(!text){
      burst(x,y,radius(),id);return;
    }
    if(old)removeWish(old);
    const item=addWish(slot,id,text,'',aim);
    if(invited>=0)item.styleIndex=[14,12,6,13,4,item.length>14?9:10][invited];
    if(Math.hypot(x-item.x,y-item.y)>radius()*.38)burst(x,y,radius()*.54,id);
    lightWish(item);
    nextWish=time+1.3;
  }
  function burstSky(){
    const target=play.active?.target;
    burstAt(target?.x??w*.5,target?.y??h*.28);
  }
  // Sheep-click solo keeps its original behaviour; only personal text uses startPersonal().
  function feature(text,label,id,source){
    if(!active)return;
    if(premiere)finishShow();
    endPersonal(false);
    const keep=source&&sheep?sheep.indexOf(source):-1;
    suspendPlay(time+rand(4.5,7.5),keep);
    resize();
    clearWishes();
    rockets.length=0;rain.length=0;
    const item=addWish(0,id,text,label,null,!!source&&!!stage);
    wishPool.featured(text);
    const bounds=source?.getBoundingClientRect();
    const x=bounds?bounds.left+bounds.width/2-canvas.getBoundingClientRect().left:w/2;
    rocket(item.x,item.y,item.radius,id,0,item,x);
    nextWish=time+item.life+.5;
  }
  function cheer(id,name,text,source){
    dismissGuide();
    if(premiere?.extended){
      showPick=id;
      // During the full show or its encore, clicking a sheep only adds a side shell.
      const from=source.getBoundingClientRect();
      const x=from.left+from.width/2-canvas.getBoundingClientRect().left;
      rocket(w*(id<3?.14:.86),area.y+area.height*rand(.25,.7),radius()*.7,id,0,null,x);
      return;
    }
    feature(text,name+'送你',id,source);
    if(active&&source&&id>=0&&id<6){
      showPick=-1;
      companion=id;companionUntil=time+35;firstCatch=true;catchAfter=0;
      encounters.inviteAt=time+16;
      if(!blocked())queueStory(id);
    }
  }
  function skipShow(){
    if(!premiere)return false;
    bookmark=null;
    finishShow();
    rockets.length=blooms.length=0;
    resize();
    if(!wishes.length)autoWish(true);
    return true;
  }
  function burstBlessing(text,privateOnly=false){if(active)startPersonal(text,privateOnly)}
  function resume(){
    if(!active||paused||document.hidden)return;
    resize();
    lastStamp=last=performance.now();
    clock.start(tick);
  }
  function setPaused(value){
    if(paused===value)return;
    paused=value;
    if(paused){dismissGuide();cancelTracking();wake.length=0;swallowedAt=-1;clock.stop()}
    else resume();
  }
  function rememberShow(){
    if(!premiere)return;
    // Detach the bounded particle arrays. The free sky may recycle arms or
    // change its dimensions before we return. Never retain a wish or its DOM.
    bookmark={beat:premiere.beat,classic:!premiere.extended,streams:premiere.streams,
      curtainAge:curtain?time-curtain.start:null,lightLoad,at:time,w,h,
      blooms:blooms.splice(0),rockets:rockets.splice(0).filter(r=>!r.wish)};
  }
  function scaleShells(activeBlooms,activeRockets,sx,sy){
    const scale=Math.min(sx,sy);
    for(const b of activeBlooms){b.x*=sx;b.y*=sy;b.r*=scale}
    for(const r of activeRockets){
      r.x*=sx;r.tx*=sx;r.y*=sy;r.ty*=sy;r.curve*=scale;r.r*=scale;
    }
  }
  function restoreShow(saved){
    const offset=time-saved.at;
    lightLoad=saved.lightLoad;
    if(w&&h&&saved.w&&saved.h)scaleShells(saved.blooms,saved.rockets,w/saved.w,h/saved.h);
    for(const b of saved.blooms){b.born+=offset;blooms.push(b)}
    for(const r of saved.rockets){r.start+=offset;rockets.push(r)}
    if(saved.curtainAge!==null){
      enterCurtain();curtain.start-=saved.curtainAge;
    }
  }
  function setWriting(writing,sending=false){
    if(!premiere){if(writing)dismissGuide();return false}
    if(!writing&&sending){
      rememberShow();finishShow();
    }
    setPaused(writing);
    return writing;
  }
  function hasBookmark(){return !!bookmark}
  function startSky(show=false,classic=false){
    paused=lightLoad=false;slowFree=fastFree=0;swallowedAt=-1;
    if(!sheep){
      const party=field.parentElement;
      sheep=Array.from(party.querySelectorAll('.mascot'));
      stage=window.festivalActs?.({c,glow,party,sheep,shows,lights});
    }
    // Replays keep the sky, star field and wish pool, but no previous
    // rockets, messages or confetti should spill into the new downbeat.
    if(active){
      if(premiere)finishShow();
      endPersonal(false);
      suspendPlay(0);
      clearWishes();
      rockets.length=blooms.length=rain.length=0;
      curtain=null;restAllPoses();freePlan.length=0;
    }else freeSince=time=turn=0;
    resetCompanion();
    active=true;
    const saved=show?bookmark:null;
    if(show){
      bookmark=null;
      premiere=fireworksShow(saved?.classic??classic,saved);
    }
    else{
      freeTemplate=-1;freePlan.length=0;freeCycleEnd=time+.25;nextWish=time+.3;
      guideAt=time+2.45;play.nextAt=time+4.2;play.lastLead=-1;play.lastKind='';play.cool.clear();
    }
    resume();
    if(saved)restoreShow(saved);
  }
  function stopSky(saveProgress=false){
    if(saveProgress)rememberShow();
    else{bookmark=null;showPick=-1}
    paused=false;swallowedAt=-1;
    resetCompanion();
    active=false;
    clock.stop();
    endPersonal(false);
    suspendPlay(0);
    curtain=null;
    if(premiere)finishShow();
    restAllPoses();
    rockets.length=blooms.length=stars.length=meteors.length=0;
    spareArms.length=0;
    w=h=0;
    canvas.width=canvas.height=1;
    clearWishes();
    rain.length=0;
    field.setAttribute('aria-label','在夜空中放烟花');
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearSweep();clock.stop()}else resume();
  });
  window.addEventListener('pageshow',resume);
  canvas.addEventListener('contextrestored',()=>{w=h=0;resume()});
  function showBeat(){
    return premiere?premiere.beat+(curtain?(time-curtain.start)/seconds:0):null;
  }
  return {startSky,stopSky,setPaused,setWriting,hasBookmark,setBlessings,burstAt,burstSky,burstBlessing,cheer,showBeat,skipShow};
}
