// Fireworks above the clouds. Coordinates are CSS pixels, time is in seconds.
// The same show runs on touch screens, in embedded browsers and on desktop.
function fireworkSky(canvas,field){
  'use strict';
  const c=canvas.getContext('2d');
  const clock=sceneClock();
  const rand=(a,b)=>a+Math.random()*(b-a);
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const unit=v=>clamp(v,0,1);
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  const tau=Math.PI*2;
  const gold='#ffce61',ivory='#fff9d0',rose='#ff7599';
  const shows=[
    {type:'brocade',colors:[gold,ivory,'#ff983e']},
    {type:'willow',colors:['#b299ff','#739cff','#ffd2fb']},
    {type:'ring',colors:['#48eadd','#99ffed',gold]},
    {type:'split',colors:['#76dfa8',ivory,'#a8eeff']},
    {type:'heart',colors:[rose,'#ffadbf','#ff556f']},
    {type:'peony',colors:['#ff4f39',gold,'#fff4aa']}
  ];
  const lights=['#fff2ad','#eee0ff','#b6fffa','#d0ffd9','#ffd4e8','#ffe1ab'];
  let active=false,w=0,h=0,small=false,portrait=false,horizon=0,scale=1;
  let time=0,last=0,nextLaunch=0,sequence=0,nextWish=0,turn=0;
  let area,lastText='';
  const wishes=[],rain=[];
  let pool=[],cursor=0;
  const rockets=[],blooms=[],stars=[],meteors=[];
  const textures=new Map();

  // Pre-render each luminous point once instead of blurring every particle.
  function glow(color){
    if(textures.has(color))return textures.get(color);
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=64;
    const pen=stamp.getContext('2d'),halo=pen.createRadialGradient(32,32,0,32,32,32);
    halo.addColorStop(0,'#fffbe9');
    halo.addColorStop(.085,color);
    halo.addColorStop(.26,color+'78');
    halo.addColorStop(.56,color+'29');
    halo.addColorStop(1,color+'00');
    pen.fillStyle=halo;pen.fillRect(0,0,64,64);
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
    if(changed)opening();
  }
  window.addEventListener('resize',resize);
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);observer.observe(field);
  }

  function setBlessings(list){
    pool=[...new Set(list.map(s=>s.trim()).filter(s=>s&&s.length<=24))];
    cursor=0;
  }
  function nextText(){
    for(let n=0;n<pool.length;n++){
      const text=pool[cursor++%pool.length];
      if(text!==lastText&&!wishes.some(item=>item.text===text))return text;
    }
    return pool.length===1?pool[0]:'';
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
    let fs=clamp(Math.min(w,h)*(featured ? 0.065 : 0.052),18,featured?48:37);
    if(item.length>12)fs*=.9;
    fs=Math.min(fs,maxWidth/Math.min(12,item.length)/1.08);
    const room=band-14;
    node.style.maxWidth=maxWidth+'px';
    node.style.fontSize=Math.max(14,fs)+'px';
    if(node.offsetHeight>room)node.style.fontSize=Math.max(13,Math.floor(fs*room/node.offsetHeight))+'px';
    const textWidth=node.offsetWidth,textHeight=node.offsetHeight;
    const padX=textWidth*.5+5,padY=textHeight*.5+4;
    const rise=clamp((band-2*padY)*.35,0,featured?46:35);
    const u=!single&&stacked?(top ? 0.36 : 0.64):.5;
    const v=single ? 0.49 : top ? 0.54 : split ? 0.42 : left ? 0.6 : 0.4;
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
    item.node.remove();
    wishes.splice(wishes.indexOf(item),1);
  }
  function clearWishes(){
    for(const item of [...wishes])removeWish(item);
  }
  function addWish(slot,id,text,label='',aim=null){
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
    const chars=Array.from(text);
    const length=chars.length;
    if(/^[\u3400-\u9fff]+$/.test(text)&&length<=12){
      for(const ch of text){
        const part=document.createElement('span');
        part.textContent=ch;line.append(part);glyphs.push(part);
      }
    }else{
      // When the sentence needs two lines, prefer a natural pause.
      let cut=0;
      if(length>12){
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
    const item={slot,node,glyphs,text,length,featured,id,aim,born:null,
      life:featured?4.65:length>12?3.95:3.55,jitter:featured?0:rand(-.095,.095)};
    wishes.push(item);
    position(item);
    lastText=text;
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
      if(item.born===null)continue;
      const {node,glyphs,life,rise}=item;
      const t=time-item.born,p=t/life;
      if(p>=1){removeWish(item);continue}
      const enter=unit((t-.06)/.49),fade=unit((life-t)/.68);
      const lift=rise*(.59*p+.41*(1-(1-p)**3));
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
    for(const s of stars){
      c.globalAlpha=.5+.4*Math.sin(time*1.65+s.t);
      c.fillStyle=ivory;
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
  function burst(x,y,r,id,age=0,withWish=false){
    const {type,colors}=shows[id];
    const arms=[];
    const count=(small?42:72)+(type==='brocade'?16:0);
    const rotation=rand(0,tau);
    const life=type==='willow'?2.48:type==='brocade'?2.12:1.85;
    function arm(a,len,color,thickness=1,delay=0){
      arms.push({dx:Math.cos(a)*len,dy:Math.sin(a)*len,color,thickness,delay,
        fall:rand(.8,1.25),life:life*rand(.76,1.08),phase:rand(0,tau)});
    }
    if(type==='heart'){
      for(let i=0;i<count;i++){
        const a=tau*i/count;
        const dx=16*Math.sin(a)**3;
        const dy=-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))+1;
        arm(Math.atan2(dy,dx),Math.hypot(dx,dy)/16,pick(colors),1.35);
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
    if(!withWish)for(let i=0;i<count/3;i++)arm(rand(0,tau),rand(.12,.38),pick(colors),.66);
    // Bound the cost of rapid taps by retiring complete old blooms.
    if(blooms.length>=(small?9:14)){
      const stale=blooms.findIndex(b=>!b.withWish);
      blooms.splice(Math.max(0,stale),1);
    }
    blooms.push({x,y,r,type,withWish,arms,born:time-age,life:life*1.1,glint:glow(colors[0])});
  }
  function paintBloom(b){
    const age=time-b.born;
    const willow=b.type==='willow',long=willow||b.type==='brocade';
    const drag=long?2.4:3.3,gravity=b.r*(willow ? 0.18 : long ? 0.114 : 0.062);
    const size=clamp(b.r/114,.78,1.65);
    const radius=b.r*(1.6+age*.25);
    c.globalAlpha=.55*unit(1-age/.74);
    if(age<.74)c.drawImage(b.glint,b.x-radius,b.y-radius,radius*2,radius*2);
    const spread=1-Math.exp(-drag*age);
    const tail=Math.max(0,age-(long ? 0.48 : 0.27));
    const back=1-Math.exp(-drag*tail);
    const drift=age*age*gravity,behind=tail*tail*gravity;
    for(const a of b.arms){
      const t=age-a.delay,p=t/a.life;
      if(t<0||p>=1)continue;
      const branch=a.sx!=null;
      let x=b.x+a.dx*spread*b.r,y=b.y+a.dy*spread*b.r+drift*a.fall;
      let tx=b.x+a.dx*back*b.r,ty=b.y+a.dy*back*b.r+behind*a.fall;
      if(branch){
        const v=b.r*unit(t*2.8),u=b.r*unit((t-.16)*2.8);
        x+=a.sx*v;y+=a.sy*v;
        tx+=a.sx*u;ty+=a.sy*u;
      }
      const fade=unit((1-p)*2.15)*(.86+.14*Math.cos(t*15+a.phase));
      const weight=size*a.thickness;
      c.strokeStyle=a.color;c.fillStyle=ivory;
      c.lineWidth=Math.max(.55,weight*(1.15-p*.65));
      c.globalAlpha=fade*(b.withWish ? 0.46 : long ? 0.72 : 0.56);
      c.beginPath();c.moveTo(tx,ty);
      c.quadraticCurveTo((x+tx)*.5,(y+ty)*.5-(age-tail)*(y-ty)*.22,x,y);
      c.stroke();
      const light=weight*(6.4-p*2.2);
      c.globalAlpha=fade;
      c.drawImage(glow(a.color),x-light,y-light,light*2,light*2);
      c.fillRect(x-weight*.65,y-weight*.65,weight*1.3,weight*1.3);
      if(long||a.phase<3){
        const f=.5+.28*Math.sin(a.phase);
        if(long){
          // Cooling fragments trail the hotter head, each at a different cadence.
          for(let k=0;k<5;k++){
            const d=((t*2+a.phase+k*.2)%1);
            c.globalAlpha=fade*(1-d)*(.54+.42*Math.sin(45*d+a.phase));
            const jitter=Math.cos(k*76+a.phase)*weight*2.4*d;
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
    const size=r.wish?1.65:1;
    c.strokeStyle=color;c.fillStyle=ivory;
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
    const text=nextText();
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
  function tick(now){
    if(!active||document.hidden||now-last<14)return;
    if(!w||!h){resize();return}
    time+=clamp((now-last)/1000,0,.15);
    last=now;
    if(time>=nextLaunch)launch();
    c.clearRect(0,0,w,h);
    ambient();
    c.save();
    c.globalCompositeOperation='lighter';
    c.lineCap='round';
    for(let i=rockets.length-1;i>=0;i--){
      const r=rockets[i],age=time-r.start;
      if(r.wish){
        if(!r.wish.node.isConnected){rockets.splice(i,1);continue}
        r.tx=r.wish.x;r.ty=r.wish.y;
      }
      if(age<r.duration){paintRocket(r,age);continue}
      rockets.splice(i,1);
      if(r.wish)lightWish(r.wish);
      else burst(r.tx,r.ty,r.r,r.id);
    }
    for(let i=blooms.length-1;i>=0;i--){
      if(time-blooms[i].born>=blooms[i].life)blooms.splice(i,1);
      else paintBloom(blooms[i]);
    }
    c.restore();
    paintRain();
    floatWishes();
    if(time>=nextWish)autoWish();
  }
  function burstAt(x,y){
    if(!active||!area)return;
    const id=pick([0,1,2,3,4,5]);
    // Never interrupt a personal message, even with a flurry of taps.
    if(wishes.some(a=>a.featured)||area.height<70){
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
    resize();
    clearWishes();
    rockets.length=0;
    const item=addWish(0,id,text,label);
    const bounds=source?.getBoundingClientRect();
    const x=bounds?bounds.left+bounds.width/2-canvas.getBoundingClientRect().left:w/2;
    rocket(item.x,item.y,item.radius,id,0,item,x);
    nextWish=time+item.life+.5;
  }
  function cheer(id,name,text,source){feature(text,name+'送你',id,source)}
  function burstBlessing(text){feature(text,'你的祝福',0)}
  function resume(){
    if(!active||document.hidden)return;
    resize();
    last=performance.now();
    clock.start(tick);
  }
  function startSky(){
    active=true;
    time=sequence=turn=0;
    resume();
  }
  function stopSky(){
    active=false;
    clock.stop();
    rockets.length=blooms.length=stars.length=meteors.length=0;
    w=h=0;
    canvas.width=canvas.height=1;
    clearWishes();
    rain.length=0;
    field.setAttribute('aria-label','在夜空中放烟花');
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clock.stop();else resume()});
  window.addEventListener('pageshow',resume);
  canvas.addEventListener('contextrestored',()=>{w=h=0;resume()});
  return {startSky,stopSky,setBlessings,burstAt,burstSky,burstBlessing,cheer};
}
