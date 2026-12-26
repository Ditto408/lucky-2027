// Fireworks above the clouds. Coordinates are CSS pixels, time is in seconds.
// The same show runs on touch screens, in embedded browsers and on desktop.
function fireworkSky(canvas,field,message,sender){
  'use strict';
  const c=canvas.getContext('2d');
  const clock=sceneClock();
  const envelope=message.parentElement;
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
  let active=false,w=0,h=0,small=false,portrait=false,horizon=0,scale=1;
  let time=0,last=0,nextLaunch=0,sequence=0,until=0,featured=false;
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
  function resize(){
    if(!active)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height||width===w&&height===h)return;
    w=width;h=height;
    small=Math.min(w,h)<550;
    portrait=matchMedia('(max-aspect-ratio:1/1)').matches;
    horizon=h*(portrait?.79:.81);
    scale=Math.min(devicePixelRatio||1,small?1.55:2,Math.sqrt(2400000/(w*h)));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    c.setTransform(scale,0,0,scale,0,0);
    resetBackdrop();
    rockets.length=blooms.length=0;
    opening();
  }
  window.addEventListener('resize',resize);
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);

  // Wishes stay sharp at native text resolution, independent of canvas DPR.
  function setBlessings(list){
    pool=[...new Set(list.map(s=>s.trim()).filter(s=>s&&s.length<=24))];
    cursor=0;
  }
  function wish(text,label=''){
    if(!text){
      if(!pool.length)return;
      text=pool[cursor++%pool.length];
      if(text===message.textContent&&pool.length>1)text=pool[cursor++%pool.length];
    }
    featured=!!label;
    const n=Array.from(text).length;
    until=time+(featured?4.5:n>12?3.85:3.1);
    sender.textContent=label;
    sender.hidden=!label;
    message.textContent=text;
    message.classList.toggle('long',n>12);
    envelope.classList.remove('unfurl');
    void envelope.offsetWidth;
    envelope.classList.add('unfurl');
    field.setAttribute('aria-label',text+'，点击放烟花');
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
  function burst(x,y,r,id,age=0){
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
          arm(a,i%3?.96:.56,i%3?colors[0]:gold,i%3?1.25:1,.09*(i%3===0));
        }else{
          arm(a+rand(-.024,.024),rand(.52,1.08),pick(colors),rand(.78,1.27));
        }
      }
    }
    for(let i=0;i<count/3;i++)arm(rand(0,tau),rand(.12,.38),pick(colors),.66);
    // Bound the cost of rapid taps by retiring complete old blooms.
    if(blooms.length>=(small?6:9))blooms.shift();
    blooms.push({x,y,r,type,arms,born:time-age,life:life*1.1,glint:glow(colors[0])});
  }
  function paintBloom(b){
    const age=time-b.born;
    const willow=b.type==='willow',long=willow||b.type==='brocade';
    const drag=long?2.4:3.3,gravity=b.r*(willow?.18:long?.114:.062);
    const size=clamp(b.r/114,.78,1.65);
    const radius=b.r*(1.6+age*.25);
    c.globalAlpha=.55*unit(1-age/.74);
    if(age<.74)c.drawImage(b.glint,b.x-radius,b.y-radius,radius*2,radius*2);
    const spread=1-Math.exp(-drag*age);
    const tail=Math.max(0,age-(long?.48:.27));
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
      c.globalAlpha=fade*(long?.72:.56);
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
    return Math.min(w*(portrait?.275:.15),h*(portrait?.163:.25));
  }
  function rocket(x,y,r,id,delay=0){
    if(rockets.length>=12)rockets.shift();
    rockets.push({x:w*.5+(x-w*.5)*.78,y:horizon-4,tx:x,ty:y,r,id,start:time+delay,duration:rand(.62,.87)});
  }
  function paintRocket(r,age){
    if(age<0)return;
    const p=unit(age/r.duration),s=1-(1-p)**2;
    const x=r.x+(r.tx-r.x)*p,y=r.y+(r.ty-r.y)*s;
    c.strokeStyle=gold;
    for(let j=1;j<=8;j++){
      const t=Math.max(0,p-j*.021);
      const tx=r.x+(r.tx-r.x)*t,ty=r.y+(r.ty-r.y)*(1-(1-t)**2);
      c.globalAlpha=(1-j/9)*.9;c.lineWidth=2-j*.16;
      c.beginPath();c.moveTo(tx,ty);
      c.lineTo(tx+(r.tx-r.x)*.02,ty+(r.ty-r.y)*.04*(1-t));c.stroke();
    }
    c.globalAlpha=1;
    c.drawImage(glow(gold),x-13,y-13,26,26);
  }
  function opening(){
    const r=radius();
    burst(w*(portrait?.25:.2),h*.285,r,0,.27);
    burst(w*(portrait?.74:.79),h*.24,r*.85,4,.14);
    rocket(w*.67,h*(portrait?.56:.205),r*.62,2,.06);
    rocket(w*.28,h*.52,r*.57,1,.22);
    nextLaunch=time+.63;
  }
  function launch(){
    const left=sequence++%2===0;
    const inset=portrait?rand(.22,.33):rand(.16,.25);
    const x=left?inset:1-inset;
    const r=radius(),id=pick([0,0,1,2,3,4,5,5]);
    rocket(w*x,h*rand(.215,portrait?.315:.38),r*rand(.83,1.11),id);
    if(sequence%3!==0){
      const other=left?rand(.61,.76):rand(.24,.39);
      rocket(w*other,h*(sequence%2?.21:.535),r*rand(.39,.62),pick([0,1,2,5]),.24);
    }
    nextLaunch=time+rand(.71,.98);
  }
  function tick(now){
    if(!active||document.hidden||now-last<14)return;
    if(!w||!h){resize();return}
    time+=clamp((now-last)/1000,0,.15);
    last=now;
    if(time>=nextLaunch)launch();
    if(time>=until)wish();
    c.clearRect(0,0,w,h);
    ambient();
    c.save();
    c.globalCompositeOperation='lighter';
    c.lineCap='round';
    for(let i=rockets.length-1;i>=0;i--){
      const r=rockets[i],age=time-r.start;
      if(age>=r.duration){
        burst(r.tx,r.ty,r.r,r.id);
        rockets.splice(i,1);
      }else paintRocket(r,age);
    }
    for(let i=blooms.length-1;i>=0;i--){
      if(time-blooms[i].born>=blooms[i].life)blooms.splice(i,1);
      else paintBloom(blooms[i]);
    }
    c.restore();
  }
  function burstAt(x,y){
    if(!active)return;
    burst(x,y,radius()*1.13,pick([0,1,2,3,4,5]));
    if(!featured)wish();
  }
  function burstSky(){
    burstAt(w*.5,h*.23);
  }
  function feature(text,label,id){
    if(!active)return;
    resize();
    wish(text,label);
    const r=radius();
    burst(w*.5,h*.23,r*(portrait?1.14:.78),id);
    const side=portrait?.25:.19,y=h*(portrait?.555:.36);
    rocket(w*side,y,r*.88,id,.02);
    rocket(w*(1-side),y,r*.88,id,.12);
    nextLaunch=time+1.2;
  }
  function cheer(id,name,text){feature(text,name+'送你',id)}
  function burstBlessing(text){feature(text,'你的祝福',0)}
  function resume(){
    if(!active||document.hidden)return;
    resize();
    last=performance.now();
    clock.start(tick);
  }
  function startSky(){
    active=true;
    time=sequence=0;
    resize();
    wish();
    resume();
  }
  function stopSky(){
    active=false;
    clock.stop();
    rockets.length=blooms.length=stars.length=meteors.length=0;
    w=h=0;
    canvas.width=canvas.height=1;
    message.textContent=sender.textContent='';
    sender.hidden=true;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clock.stop();else resume()});
  window.addEventListener('pageshow',resume);
  canvas.addEventListener('contextrestored',()=>{w=h=0;resume()});
  return {startSky,stopSky,setBlessings,burstAt,burstSky,burstBlessing,cheer};
}
