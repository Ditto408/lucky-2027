// Fireworks above the clouds. Coordinates are CSS pixels, time is in seconds.
// The same show runs on touch screens, in embedded browsers and on desktop.
function fireworkSky(canvas,field,sound){
  'use strict';
  const c=canvas.getContext('2d');
  // Keep the music-synced sky moving if the WebView stops issuing frames.
  // Allow a normal 30 Hz frame to arrive before waking the fallback.
  const clock=sceneClock(38);
  const rand=(a,b)=>a+Math.random()*(b-a);
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const unit=v=>clamp(v,0,1);
  const pick=list=>list[Math.floor(Math.random()*list.length)];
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
    {type:'bouquet',colors:[gold,ivory,'#ff9944']}
  ];
  const lights=['#fff2ad','#eee0ff','#b6fffa','#d0ffd9','#ffd4e8','#ffe1ab'];
  let active=false,w=0,h=0,small=false,portrait=false,horizon=0,scale=1;
  let time=0,last=0,lastStamp=0,nextLaunch=0,sequence=0,nextWish=0,turn=0;
  let area;
  const wishes=[],rain=[];
  const wishPool=globalThis.createWishPool();
  let premiere=null,lightLoad=false,showDigits,showMessage;
  let stage,sheep,origins=[],freeSince=0,nightWillows;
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
  }
  function resize(){
    if(!active)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const changed=width!==w||height!==h;
    if(changed){
      w=width;h=height;
      small=Math.min(w,h)<550;
      portrait=w<=h;
      horizon=h*(portrait ? 0.79 : 0.81);
      scale=Math.min(devicePixelRatio||1,small?1.55:2,Math.sqrt(2400000/(w*h)));
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
      c.setTransform(scale,0,0,scale,0,0);
      resetBackdrop();
      rockets.length=blooms.length=0;
    }
    measureField();
    if(changed&&!premiere)opening();
  }
  window.addEventListener('resize',resize);
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);observer.observe(field);
  }

  function setBlessings(list,mine=[]){
    const valid=s=>typeof s==='string'&&s&&(globalThis.blessingPolicy?.fits(s)??true);
    const publicList=list.filter(valid);
    wishPool.set(publicList.length?publicList:['好运满满','天天有惊喜','新的一年，一路生花'],mine.filter(valid));
  }
  function nextText(automatic=false){
    return wishPool.next(automatic,wishes.map(item=>item.text));
  }
  // Measure the shaped text once, so narrow letters and joined emoji don't
  // cost the same space as a whole row of Chinese characters. The estimate
  // also keeps the last line balanced on WebViews without text-wrap:balance.
  function fitWish(item,available,room){
    const {node,line,featured,length}=item;
    let maxWidth=available;
    // Short wishes use more of their slot width; long ones still taper by units.
    let size=clamp(Math.min(w,h)*(featured ? .066 : .058),18,featured?52:42);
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
    item.frameW=range;item.frameH=band;
    item.radius=Math.min(radius()*(featured?1.33:1.03),height*.48,range*.56);
  }
  function removeWish(item){
    if(item.fromSheep)stage?.land();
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
    node.style.setProperty('--light',lights[id]);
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
    if(featured)wishPool.featured(text);
    return item;
  }
  function lightWish(item,age=0){
    item.born=time-age;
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
    c.fillStyle=lights[item.id];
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
        }
        item.settled=enter===1;
      }
    }
  }
  function ambient(){
    c.save();
    c.fillStyle=ivory;
    for(const s of stars){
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
      for(let j=0;j<14;j++){
        c.globalAlpha=alpha*(1-j/14)**2*.8;
        c.lineWidth=1.65-j*.105;
        c.beginPath();c.moveTo(x+h*.01*j,y-h*.00425*j);
        c.lineTo(x+h*.01*(j+1),y-h*.00425*(j+1));c.stroke();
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
    // Free-play shells get a little more depth and organic drift; the show keeps its exact look.
    const free=!premiere;
    const long=type==='willow'||type==='brocade'||type==='bouquet';
    const count=(lightLoad?30:small?42:72)+(type==='brocade'?16:0);
    const rotation=rand(0,tau);
    const life=type==='willow'?2.48:type==='brocade'?2.12:1.85;
    function arm(a,len,color,thickness=1,delay=0){
      const fall=rand(.8,1.25),duration=life*rand(.76,1.08),phase=rand(0,tau);
      const p=spareArms.pop()||{scatter:null};
      p.dx=Math.cos(a)*len;p.dy=Math.sin(a)*len;
      p.sx=p.sy=null;
      p.color=color;p.stamp=glow(color);p.thickness=thickness;p.delay=delay;
      p.fall=fall;p.life=duration;p.phase=phase;p.glitter=.5+.28*Math.sin(phase);
      p.depth=free?rand(.62,1.12):1;p.sway=free?rand(.55,1.25):1;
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
    blooms.push({x,y,r,type,long,withWish,free,arms,born:time-age,life:life*1.1,glint:glow(colors[0])});
  }
  function paintBloom(b){
    const age=time-b.born;
    const willow=b.type==='willow',long=b.long;
    const drag=long?2.4:3.3,gravity=b.r*(willow ? 0.18 : long ? 0.114 : 0.062);
    const size=clamp(b.r/114,.78,1.65);
    const radius=b.r*(1.6+age*.25);
    c.globalAlpha=.55*unit(1-age/.74);
    if(age<.74)c.drawImage(b.glint,b.x-radius,b.y-radius,radius*2,radius*2);
    if(b.free&&age<.42){
      // Brief hot core for free-play shells; the show draws its own opening.
      const flash=1-age/.42,cr=b.r*.3*(.55+age*.5);
      c.globalAlpha=.82*flash*flash;
      c.drawImage(b.glint,b.x-cr,b.y-cr,cr*2,cr*2);
      c.fillStyle=ivory;c.globalAlpha=.92*flash*flash*flash;
      const core=size*1.45;
      c.fillRect(b.x-core,b.y-core,core*2,core*2);
    }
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
      let x=b.x+a.dx*spread*b.r,y=b.y+a.dy*spread*b.r+drift*a.fall;
      let tx=b.x+a.dx*back*b.r,ty=b.y+a.dy*back*b.r+behind*a.fall;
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
      const depth=b.free?a.depth:1;
      const weight=size*a.thickness*(b.free ? .68+.42*depth : 1);
      // The quadratic control point is between the two ends. Cull only
      // when the entire stroke, halo and drifting fragments miss the canvas.
      const pad=weight*6.4+1;
      if((x < -pad&&tx < -pad)||(x>w+pad&&tx>w+pad)||
         (y < -pad&&ty < -pad)||(y>h+pad&&ty>h+pad))continue;
      const fade=unit((1-p)*2.15)*(.86+.14*Math.cos(t*15+a.phase));
      if(lastColor!==a.color)c.strokeStyle=lastColor=a.color;
      c.lineWidth=Math.max(.55,weight*(1.15-p*.65));
      c.globalAlpha=fade*stroke*(b.free ? .74+.34*depth : 1);
      c.beginPath();c.moveTo(tx,ty);
      const driftArc=b.free ? a.sway*weight*1.5*(1-p) : 0;
      c.quadraticCurveTo((x+tx)*.5+driftArc*Math.cos(a.phase),
        (y+ty)*.5-(age-tail)*(y-ty)*.22+driftArc*Math.sin(a.phase),x,y);
      c.stroke();
      const light=weight*(6.4-p*2.2)*(b.free ? .9+.16*depth : 1);
      c.globalAlpha=fade;
      c.drawImage(a.stamp,x-light,y-light,light*2,light*2);
      c.fillRect(x-weight*.65,y-weight*.65,weight*1.3,weight*1.3);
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
      if(b.free&&!branch&&a.phase<1.25&&!lightLoad){
        // Slow embers keep drifting after the bright head has moved on.
        for(let k=0;k<2;k++){
          const d=((t*.52+a.phase*.23+k*.5)%1)*.82;
          const ex=x+(tx-x)*d+Math.sin(a.phase+k*2+age*1.4)*weight*1.8;
          const ey=y+(ty-y)*d+d*d*weight*2.4;
          c.globalAlpha=fade*(1-d)*.46;
          c.fillStyle=k?'#ffd27a':ivory;
          c.fillRect(ex,ey,weight*.85,weight*.85);
        }
        c.fillStyle=ivory;
      }
    }
    // Light spills onto the clouds as the burst blooms.
    const spreadLight=b.r*1.8;
    c.globalAlpha=.49*unit(1-age/b.life);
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
  function paintRocket(r,age){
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
      c.globalAlpha=(1-j/14)*.9;c.lineWidth=(1.85-j*.1)*size;
      c.beginPath();c.moveTo(x(t),y(t));c.lineTo(x(f),y(f));c.stroke();
      if(j%2)c.fillRect(x(t)+Math.sin(j*130+time*17)*j*.36,y(t)+j,size,size);
    }
    c.globalAlpha=1;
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
    nextLaunch=time+.74;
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
  function launch(){
    const left=sequence++%2===0;
    const x=rand(.12,.28),r=radius();
    const hero=wishes.some(a=>a.featured);
    rocket(w*(left?x:1-x),h*rand(.18,.43),r*rand(.66,.99),pick([0,1,2,3,4,5]));
    const other=left?rand(.59,.91):rand(.09,.41);
    rocket(w*other,h*rand(.24,.61),r*rand(.37,.62),pick([0,1,2,5]),.2);
    if(!small&&sequence%2===0){
      rocket(w*rand(.31,.69),h*rand(.2,.56),r*.46,pick([2,4,5]),.34);
    }
    nextLaunch=time+(hero ? 0.95 : rand(.64,.86));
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
    nextLaunch=time+1;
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
          c.fillRect(px+Math.sin(k*p.phase)*unitSize*1.7,py,unitSize*1.28,unitSize*1.7);
          if(!lightLoad&&k%3===1){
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
  function fireworksShow(classic){
    const party=field.parentElement;
    for(const el of sheep)el.classList.remove('cheering');
    const greeting=document.createElement('span');
    greeting.className='sky-greeting';
    greeting.setAttribute('aria-hidden','true');
    greeting.textContent='新年快乐';
    field.append(greeting);
    party.classList.add('premiere');
    field.setAttribute('aria-label','六只小羊齐放烟花，羊年大吉，2027 新年快乐，点击放烟花');
    let beat=-.08,size=0,dim,shade,slowFrames=0;
    // Keep the sampled lettering between plays. Only the shells and
    // falling streams need new trajectories on a replay.
    const points=showDigits||(showDigits=yearSparks());
    const message=showMessage||(showMessage=greetingSparks());
    let streams;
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
    shell(0,.5,.25,.94,0);
    pair(1,.36,.31,.88,2,3,2);
    pair(1.5,.1,.21,.74,4,1);
    pair(2,.19,.47,.68,0,0,1);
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
      for(let i=0;i<points.length;i+=lightLoad?2:1){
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
      party.classList.remove('premiere');
      field.setAttribute('aria-label','在夜空中放烟花');
    }
    return {layout,advance,trails,lettering,finish,extended:!!festival,get beat(){return beat}};
  }
  function finishShow(){
    premiere?.finish();
    premiere=null;
    freeSince=time;
    lightLoad=false;
    nextLaunch=time+.12;
    nextWish=time;
  }
  function tick(now,frameTime){
    if(!active||document.hidden||now<=last)return;
    // Throttle high-refresh displays by vsync, not by the arrival time of
    // delayed callbacks. Use elapsed time for physics and for timer fallback.
    const stamp=Math.abs(frameTime-now)<100?frameTime:now;
    if(stamp-lastStamp<14&&now-last<25)return;
    if(!w||!h){resize();return}
    lastStamp=stamp;
    const dt=(now-last)/1000;
    time+=premiere?dt:clamp(dt,0,.15);
    last=now;
    if(premiere&&!premiere.advance(dt))finishShow();
    if(!premiere&&time>=nextLaunch)launch();
    c.clearRect(0,0,w,h);
    ambient();
    c.save();
    c.globalCompositeOperation='lighter';
    c.lineCap='round';
    premiere?.trails();
    if(!premiere){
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
      if(time-blooms[i].born>=blooms[i].life)retireBloom(i);
      else paintBloom(blooms[i]);
    }
    c.restore();
    premiere?.lettering();
    paintRain();
    floatWishes();
    if(!premiere&&time>=nextWish)autoWish();
  }
  function burstAt(x,y){
    if(!active||!area)return;
    const id=pick([0,1,2,3,4,5]);
    // Never interrupt a personal message, even with a flurry of taps.
    if(premiere||wishes.some(a=>a.featured)||area.height<70){
      burst(x,y,radius(),id);return;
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
    if(Math.hypot(x-item.x,y-item.y)>radius()*.38)burst(x,y,radius()*.54,id);
    lightWish(item);
    nextWish=time+1.3;
  }
  function burstSky(){burstAt(w*.5,h*.28)}
  function feature(text,label,id,source){
    if(!active)return;
    if(premiere)finishShow();
    resize();
    clearWishes();
    rockets.length=0;
    const item=addWish(0,id,text,label,null,!!source&&!!stage);
    const bounds=source?.getBoundingClientRect();
    const x=bounds?bounds.left+bounds.width/2-canvas.getBoundingClientRect().left:w/2;
    rocket(item.x,item.y,item.radius,id,0,item,x);
    nextWish=time+item.life+.5;
  }
  function cheer(id,name,text,source){
    if(premiere?.extended){
      const from=source.getBoundingClientRect();
      const x=from.left+from.width/2-canvas.getBoundingClientRect().left;
      rocket(w*(id<3?.14:.86),area.y+area.height*rand(.25,.7),radius()*.7,id,0,null,x);
      return;
    }
    feature(text,name+'送你',id,source);
  }
  function skipShow(){
    if(!premiere)return false;
    finishShow();
    rockets.length=blooms.length=0;
    resize();
    if(!wishes.length)autoWish(true);
    return true;
  }
  function burstBlessing(text){feature(text,'你的祝福',0)}
  function resume(){
    if(!active||document.hidden)return;
    resize();
    lastStamp=last=performance.now();
    clock.start(tick);
  }
  function startSky(show=false,classic=false){
    if(!sheep){
      const party=field.parentElement;
      sheep=Array.from(party.querySelectorAll('.mascot'));
      stage=window.festivalActs?.({c,glow,party,sheep,shows,lights});
    }
    // Replays keep the sky, star field and wish pool, but no previous
    // rockets, messages or confetti should spill into the new downbeat.
    if(active){
      if(premiere)finishShow();
      clearWishes();
      rockets.length=blooms.length=rain.length=0;
    }else freeSince=time=sequence=turn=0;
    active=true;
    if(show)premiere=fireworksShow(classic);
    resume();
  }
  function stopSky(){
    active=false;
    clock.stop();
    if(premiere)finishShow();
    rockets.length=blooms.length=stars.length=meteors.length=0;
    spareArms.length=0;
    w=h=0;
    canvas.width=canvas.height=1;
    clearWishes();
    rain.length=0;
    field.setAttribute('aria-label','在夜空中放烟花');
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clock.stop();else resume()});
  window.addEventListener('pageshow',resume);
  canvas.addEventListener('contextrestored',()=>{w=h=0;resume()});
  function showBeat(){return premiere?.beat??null}
  return {startSky,stopSky,setBlessings,burstAt,burstSky,burstBlessing,cheer,showBeat,skipShow};
}
