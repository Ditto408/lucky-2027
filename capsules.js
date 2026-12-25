// Coordinates match the painted glass chamber. Each capsule has a fixed radius
// and is solved at 120 Hz so it can't tunnel through a neighbour on a slow frame.
function toyEngine(machine, tank, canvas, skyCanvas) {
  'use strict';
  const TW=956,TH=380;
  const t=tank.getContext('2d'),ctx=canvas.getContext('2d');
  const skyCtx=skyCanvas?skyCanvas.getContext('2d'):null;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const mix=(a,b,u)=>a+(b-a)*u;
  const rand=(a,b)=>mix(a,b,Math.random());
  const unit=u=>Math.min(1,Math.max(u,0));
  const tau=Math.PI*2;
  const colors=[
    ['#ff8a52','#f42e28','#af0415'], ['#fff67b','#ffbf0f','#ec6106'],
    ['#83fff3','#01c4ba','#07768f'], ['#ffafd4','#ff548a','#c3196c'],
    ['#d9c7ff','#a27eff','#6431bd'], ['#fff5b8','#e81e1c','#8f0710']
  ];
  const flakes=['#ffb413','#f33c36','#2ccbc3','#fff2a3','#f76b95','#f8f7eb'];
  const prizePalettes=[
    ['#ffd854','#ff5a36','#fff3b8','#ffb02b','#ff8a52','#fff8e0'],
    ['#c9b8ff','#7b6be8','#fff1c9','#a99bff','#ffd1e8','#eef0ff'],
    ['#7ff0e0','#22c9bd','#ffe86b','#ff8a5c','#c9fff6','#fff4c2'],
    ['#c8f27a','#5bc236','#fff3a8','#a6e05a','#f7c948','#e8ffd0'],
    ['#ff9ec4','#ff6fa8','#fff0f6','#ffc1d9','#ffd854','#ffdce9'],
    ['#ffe066','#ff5a36','#fff6c9','#ffb02b','#ff85a8','#fff0d0']
  ];
  const crank=machine.querySelector('.crank');
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  let width,height,scale,frameId,serial=0,machineRect;
  let skyWidth=0,skyHeight=0,skyScale=1,skyFrameId=0,skyActive=false,skyRockets=[],skyBursts=[],skyLast=0,skyNext=0,stillText='';

  // High-DPI backing store for #tank while keeping 956x380 logical physics coordinates.
  const tankScale=Math.min(devicePixelRatio||1,2);
  tank.width=Math.round(TW*tankScale);
  tank.height=Math.round(TH*tankScale);
  t.setTransform(tankScale,0,0,tankScale,0,0);

  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w>0&&h>0&&(w!==width||h!==height)){
      width=w;height=h;
      const maxDpr=Math.min(w,h)<520?1.6:2;
      scale=Math.min(devicePixelRatio||1,maxDpr,Math.sqrt(2200000/Math.max(1,width*height)));
      canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
      ctx.setTransform(scale,0,0,scale,0,0);
    }
    if(skyCanvas&&skyCtx){
      const sw=skyCanvas.clientWidth||innerWidth,sh=skyCanvas.clientHeight||innerHeight;
      if(sw>0&&sh>0&&(sw!==skyWidth||sh!==skyHeight)){
        skyWidth=sw;skyHeight=sh;
        const skyDpr=Math.min(sw,sh)<520?1.5:2;
        skyScale=Math.min(devicePixelRatio||1,skyDpr,Math.sqrt(2200000/Math.max(1,skyWidth*skyHeight)));
        skyCanvas.width=Math.round(skyWidth*skyScale);
        skyCanvas.height=Math.round(skyHeight*skyScale);
        skyCtx.setTransform(skyScale,0,0,skyScale,0,0);
        if(motion.matches&&skyCanvas.classList.contains('on'))drawStillSky(stillText);
      }
    }
    machineRect=machine.getBoundingClientRect();
  }
  resize();window.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize);

  function star(c,x,y,r){
    c.beginPath();
    for(let n=0;n<10;n++) {
      const a=n*Math.PI/5-Math.PI/2, rad=n%2?r*.52:r;
      c.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad);
    }
    c.closePath();c.fill();
  }
  // Rigid hemispheres separate at the seam when the capsule pops.
  function shell(c,x,y,r,angle,index,gap=0) {
    const palette=colors[index],secret=index===5;
    c.save(); c.translate(x,y); c.rotate(angle);
    for(let half=0;half<2;half++){
      c.save();c.translate((half?1:-1)*gap*.22,half?gap:-gap);c.rotate(gap/r*(half?.39:-.52));
      c.beginPath();c.arc(0,0,r,half?0:Math.PI,half?Math.PI:tau);
      c.bezierCurveTo((half?-1:1)*r,r*.24,(half?1:-1)*r,r*.24,(half?1:-1)*r,0);
      c.closePath();c.clip();
      const g=c.createRadialGradient(-r*.31,-r*.53,.02*r,0,0,1.06*r);
      const paint=half?(secret?['#fffce0','#ffd44d','#c47b0e']:['#fffefe','#fff5d4','#d9ae7e']):palette;
      g.addColorStop(0,paint[0]);g.addColorStop(.58,paint[1]);g.addColorStop(.935,paint[2]);g.addColorStop(1,paint[0]);
      c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);
      c.beginPath();c.ellipse(0,0,r,r*.18,0,0,Math.PI);
      c.lineWidth=(secret?.068:.054)*r;c.strokeStyle=secret?'#ffe87ae8':(half?'#a4502166':'#fffbdfbd');c.stroke();
      if(!half){
        c.fillStyle=secret?'#fff8d6d8':'#ffffffaf';c.beginPath();c.ellipse(-r*.44,-r*.65,.27*r,.105*r,-.59,0,tau);c.fill();
        c.fillStyle=secret?'#ffe866':'#fffde9f0';star(c,.05*r,-.29*r,(secret?.34:.29)*r);
        if(secret){
          c.fillStyle='#fffef0';
          star(c,-.42*r,-.24*r,.12*r);
          star(c,.45*r,-.42*r,.11*r);
        }
      }else{
        c.fillStyle='#ffffffc0';c.beginPath();c.ellipse(r*.39,.44*r,.22*r,.056*r,-.41,0,tau);c.fill();
      }
      c.restore();
    }
    c.restore();
  }

  function clipChamber(c){
    c.beginPath();c.moveTo(119,11);c.lineTo(830,11);c.bezierCurveTo(921,12,958,310,874,370);
    c.lineTo(83,370);c.bezierCurveTo(0,303,34,51,119,11);c.closePath();c.clip();
  }

  // Pre-render static background capsules + tint onto an offscreen canvas.
  const bgTank=document.createElement('canvas');
  bgTank.width=tank.width;bgTank.height=tank.height;
  const bgCtx=bgTank.getContext('2d');
  bgCtx.setTransform(tankScale,0,0,tankScale,0,0);
  bgCtx.save();clipChamber(bgCtx);
  for(let i=0;i<8;i++)shell(bgCtx,88+i*111,248+(i%3)*29,59,i*.8,(i+1)%5);
  bgCtx.fillStyle='#3a0d1244';bgCtx.fillRect(0,0,TW,TH);
  bgCtx.restore();

  const bottomGrad=t.createLinearGradient(0,320,0,378);
  bottomGrad.addColorStop(0,'#0d254000');bottomGrad.addColorStop(1,'#48281475');

  // Include 1 secret red-gold capsule (id: 5) inside the chamber for visual anticipation.
  const balls=Array.from({length:15},(_,i)=>({
    x:145+i%6*132+(i>11?110:0),y:290-Math.floor(i/6)*136,r:rand(60,68),angle:rand(-1.3,1.3),
    id:[1,0,2,3,1,4,2,5,1,0,2,3,0,3,1][i],vx:rand(-50,50),vy:0,omega:0
  }));

  function advance(dt){
    for(const a of balls){
      a.vy+=1970*dt;a.x+=a.vx*dt;a.y+=a.vy*dt;
      a.angle+=(a.omega+a.vx/a.r*.45)*dt;a.omega*=.993;
    }
    for(let pass=0;pass<4;pass++){
      for(let i=0;i<balls.length;i++){
        const a=balls[i];
        for(let j=i+1;j<balls.length;j++) {
          const b=balls[j],dx=b.x-a.x,dy=b.y-a.y;
          const d=Math.hypot(dx,dy)||.0001,penetration=a.r+b.r-d;
          if(penetration<=0)continue;
          const nx=dx/d,ny=dy/d,dist=penetration*.5;
          a.x-=nx*dist;a.y-=ny*dist;b.x+=nx*dist;b.y+=ny*dist;
          const vel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
          if(vel>=0)continue;
          const bounce=vel< -80?.61:.5;
          const impulse=-vel*bounce;
          a.vx-=nx*impulse;a.vy-=ny*impulse;b.vx+=nx*impulse;b.vy+=ny*impulse;
        }
        const edge=38+((a.y-190)/185)**2*57+a.r, floor=368-a.r;
        if(a.x<edge||a.x>TW-edge){a.x=clamp(a.x,edge,TW-edge);a.vx*=-.59}
        if(a.y<14+a.r){a.y=14+a.r;a.vy=Math.abs(a.vy)*.56}
        if(a.y>=floor){a.y=floor;a.vy=a.vy>52?-a.vy*.38:0;a.vx*=.969;a.omega*=.944}
      }
    }
  }
  function shake(force) {
    for(const b of balls){
      b.vx+=rand(-440,440)*force;b.vy=rand(-890,-381)*force;b.omega=rand(-12,12);
    }
  }
  function drawTank() {
    t.clearRect(0,0,TW,TH);t.save();
    clipChamber(t);
    t.drawImage(bgTank,0,0,TW,TH);
    for(const b of balls){
      t.fillStyle='#4a140c5a';t.beginPath();t.arc(b.x+4,b.y+7,b.r*1.035,0,tau);t.fill();
      shell(t,b.x,b.y,b.r,b.angle,b.id);
    }
    t.fillStyle=bottomGrad;t.fillRect(0,314,TW,66);
    t.restore();
  }
  for(let i=0;i<390;i++)advance(1/120);
  drawTank();

  function animate(ms,render,done){
    cancelAnimationFrame(frameId);
    const key=++serial,begin=performance.now();
    let prev=begin;
    function tick(now) {
      if(key!==serial)return;
      const elapsed=Math.min(ms,Math.max(0,now-begin));
      ctx.clearRect(0,0,width,height);render(elapsed/1000,Math.min(.066,(now-prev)/1000));
      prev=now;
      if(elapsed<ms)frameId=requestAnimationFrame(tick);
      else{ctx.clearRect(0,0,width,height);done?.()}
    }
    frameId=requestAnimationFrame(tick);
  }

  function spin(index,onDrop,done){
    if(motion.matches){onDrop();done();return}
    let shake2=false,shake3=false,clicked=false,bank=0;
    machineRect=machine.getBoundingClientRect();
    machine.classList.add('spinning');
    shake(1.38);
    const spinBurst=Array.from({length:16},(_,i)=>({
      a:tau*i/16+rand(-.14,.14),
      dist:rand(.42,.86),
      size:rand(4.5,9),
      speed:rand(.75,1.25),
      color:i%2?'#ffe66b':flakes[i%flakes.length]
    }));
    const popCount=index===5?32:24;
    const popSparks=Array.from({length:popCount},(_,i)=>({
      a:tau*i/popCount+rand(-.12,.12),
      dist:rand(1.15,2.55),
      size:rand(5,index===5?11:8.5),
      color:index===5?(i%2?'#ffe666':'#ff5a36'):flakes[i%flakes.length]
    }));
    animate(1680,(s,dt)=>{
      if(!shake2&&s>.34){shake(1.08);shake2=true}
      if(!shake3&&s>.66){shake(.72);shake3=true}
      bank+=dt;
      while(bank>=1/120){advance(1/120);bank-=1/120}
      drawTank();
      crank.style.transform='rotate('+(-35+720*(1-(1-unit(s/.96))**2.2))+'deg)';
      const m=machineRect;
      const mx=m.left+m.width*.5, my=m.top+m.height*.52;
      const dialX=m.left+m.width*.65, dialY=m.top+m.height*.82;
      // Immediate tactile visual burst from t=0 so mobile taps feel snappy and exciting.
      if(s<.86){
        const p=unit(s/.86), ringR=m.width*(.22+p*.52);
        ctx.save();
        ctx.globalAlpha=(1-p)*.65;
        ctx.strokeStyle='#ffe87a';
        ctx.lineWidth=Math.max(2,5*(1-p));
        ctx.beginPath();ctx.arc(mx,my,ringR,0,tau);ctx.stroke();
        ctx.globalAlpha=Math.sin(p*Math.PI)*.9;
        for(const sp of spinBurst){
          const d=m.width*sp.dist*Math.pow(p,.68)*sp.speed;
          const sx=mx+Math.cos(sp.a+s*2.2)*d;
          const sy=my+Math.sin(sp.a+s*2.2)*d;
          ctx.fillStyle=sp.color;
          star(ctx,sx,sy,sp.size*(1-p*.55));
        }
        // Glowing crank flash on turn.
        const cg=ctx.createRadialGradient(dialX,dialY,0,dialX,dialY,m.width*.2);
        cg.addColorStop(0,'rgba(255,244,170,.72)');
        cg.addColorStop(1,'rgba(255,190,45,0)');
        ctx.globalAlpha=Math.sin(p*Math.PI)*.85;
        ctx.fillStyle=cg;ctx.beginPath();ctx.arc(dialX,dialY,m.width*.2,0,tau);ctx.fill();
        ctx.restore();
      }
      const r0=m.width*.085, slot=m.left+m.width*.346, base=m.top+m.height*.91;
      if(s>.58&&s<1.12){
        const sp=unit((s-.58)/.54);
        const sg=ctx.createRadialGradient(slot,base-r0,0,slot,base-r0,r0*2.6);
        sg.addColorStop(0,'rgba(255,244,170,.85)');
        sg.addColorStop(1,'rgba(255,180,40,0)');
        ctx.save();
        ctx.globalAlpha=Math.sin(sp*Math.PI)*.9;
        ctx.fillStyle=sg;ctx.beginPath();ctx.arc(slot,base-r0,r0*2.6,0,tau);ctx.fill();
        ctx.restore();
      }
      if(s<.72)return;
      const v=unit((s-.72)/.32);
      if(v===1&&!clicked){clicked=true;onDrop()}
      const u=unit((s-1.04)/.44),lift=u*u*(3-2*u);
      const targetR=width<520?Math.min(width*.25,height*.165):Math.min(width*.191,height*.138);
      const r=mix(r0,targetR,lift);
      const x=mix(slot,width/2,lift);
      const y=mix(base-r0-m.height*.183*(1-v*v),height*.45,lift)-Math.sin(u*Math.PI)*height*.115;
      const gap=unit((s-1.42)/.24);
      if(v<1){
        ctx.save();ctx.beginPath();ctx.rect(slot-r0*1.23,m.top+m.height*.775,r0*2.46,m.height*.139);ctx.clip();
      }
      if(gap>0){
        const flashR=r*(1.35+gap*3.1);
        const fg=ctx.createRadialGradient(x,y,0,x,y,flashR);
        fg.addColorStop(0,index===5?'rgba(255,244,170,.98)':'rgba(255,250,210,.94)');
        fg.addColorStop(.45,index===5?'rgba(255,190,45,.62)':'rgba(255,214,102,.48)');
        fg.addColorStop(1,'rgba(255,180,40,0)');
        ctx.save();
        ctx.globalAlpha=Math.sin(gap*Math.PI);
        ctx.fillStyle=fg;
        ctx.beginPath();ctx.arc(x,y,flashR,0,tau);ctx.fill();
        ctx.strokeStyle=index===5?'#ffe252':'#fff3a8';
        ctx.lineWidth=Math.max(2,7*(1-gap));
        ctx.beginPath();ctx.arc(x,y,r*(1+gap*2.2),0,tau);ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha=1-gap**3;
      shell(ctx,x,y,r,v*1.7+u*(tau-1.7),index,r*1.75*gap**2);
      ctx.globalAlpha=1;
      if(gap>0){
        const ease=1-(1-gap)**2;
        ctx.save();
        ctx.globalAlpha=1-gap*.9;
        for(const sp of popSparks){
          const px=x+Math.cos(sp.a)*r*sp.dist*ease;
          const py=y+Math.sin(sp.a)*r*sp.dist*ease;
          ctx.fillStyle=sp.color;
          star(ctx,px,py,sp.size*(1-gap*.4));
        }
        ctx.restore();
      }
      if(v<1)ctx.restore();
    },()=>{
      machine.classList.remove('spinning');
      crank.style.removeProperty('transform');
      for(let i=0;i<90;i++)advance(1/120);
      drawTank();done();
    });
  }

  function celebrate(big,theme=0) {
    const unitSize=Math.min(width,height);
    const palette=prizePalettes[theme]||flakes;
    const flecks=Array.from({length:big?107:54},(_,i)=>{
      const a=rand(0,tau),r=rand(.32,.86)*unitSize;
      return {vx:Math.cos(a)*r,vy:Math.sin(a)*r-height*.35,spin:rand(4,12),color:palette[i%palette.length],size:rand(3,8),delay:rand(0,.18)};
    });
    const groups=Array.from({length:big?9:3},(_,i)=>({x:width*((i%2?.84:.16)+rand(-.09,.09)),y:height*rand(.14,.52),t:.15+i*.29,color:palette[(i*2+1)%palette.length],a:rand(0,4)}));
    const paint=s=>{
      for(const p of flecks) {
        const a=s-p.delay;
        if(a<0||a>2)continue;
        ctx.save();ctx.translate(width/2+p.vx*a,height*.42+p.vy*a+height*.5*a*a);
        ctx.rotate(a*p.spin);ctx.globalAlpha=unit((1.95-a)*2);ctx.fillStyle=p.color;
        ctx.fillRect(-p.size,0,p.size*1.8,Math.cos(a*p.spin)*p.size);ctx.restore();
      }
      for(const f of groups){
        const age=s-f.t;
        if(age<0||age>1.28)continue;
        ctx.save();ctx.translate(f.x,f.y);ctx.globalAlpha=unit(1.3-age);
        for(let i=0;i<31;i++){
          const a=f.a+tau*i/31;
          const R=unitSize*(i%2?.2:.138)*(1-Math.exp(-3.55*age));
          const x=R*Math.sin(a),y=R*Math.cos(a),fall=age*age*unitSize*.088;
          ctx.strokeStyle=i%3?f.color:'#fff8c0';ctx.lineWidth=1.8;
          ctx.beginPath();ctx.moveTo(x*.77,y*.77+fall*.88);ctx.lineTo(x,y+fall);ctx.stroke();
          ctx.fillStyle='#fffcce';star(ctx,x,y+fall,i%3?2.4:5.3);
        }
        ctx.restore();
      }
    };
    if(motion.matches){
      cancelAnimationFrame(frameId);
      ctx.clearRect(0,0,width,height);
      paint(1.05);
      return;
    }
    animate(big?3900:2050,paint);
  }

  // Full-sky New Year grand finale for #sky:
  // 6 firework archetypes (peony, willow, ring, crossette, brocade, heart) + glowing blessing blooms
  // + wish-character sky lanterns + stage spark fountains + 3D gold-foil confetti + stardust.
  let skySparks=[],skyLanterns=[],skyConfetti=[],skyDust=[],skyBlessings=[],skyTime=0,fountainLeft=0,blessIdx=0,suppressText='',suppressTimer;
  const skyColors=['#ffd84d','#ff442e','#ff6ea8','#3be8dc','#ffe985','#ff942e','#cf94ff','#ff5e5e'];
  const confettiColors=['#ffd854','#ff4b36','#fff3b8','#ff85a8','#ffae2b','#ffe066'];
  const lanternChars=['福','吉','顺','喜','财','安','乐','羊'];
  let blessingPool=[];
  function setBlessings(list){
    blessingPool=[...new Set((list||[]).map(s=>String(s||'').trim()).filter(s=>s.length>0&&s.length<=24))];
    blessIdx=0;
  }
  const isMobileSky=()=>Math.min(skyWidth||innerWidth,skyHeight||innerHeight)<520;
  function ensureSkySize(){
    if(!skyCanvas||!skyCtx)return;
    const w=skyCanvas.clientWidth||innerWidth,h=skyCanvas.clientHeight||innerHeight;
    if(w>0&&h>0&&(w!==skyWidth||h!==skyHeight)){
      skyWidth=w;skyHeight=h;
      const skyDpr=Math.min(w,h)<520?1.5:2;
      skyScale=Math.min(devicePixelRatio||1,skyDpr,Math.sqrt(2200000/Math.max(1,w*h)));
      skyCanvas.width=Math.round(w*skyScale);skyCanvas.height=Math.round(h*skyScale);
      skyCtx.setTransform(skyScale,0,0,skyScale,0,0);
    }
  }
  function initSkyAmbience(){
    const mob=isMobileSky();
    skyDust=Array.from({length:mob?22:34},()=>({
      x:rand(.03,.97)*skyWidth,y:rand(.04,.86)*skyHeight,
      r:rand(1.8,4.8),phase:rand(0,tau),speed:rand(1.6,3.6),vy:rand(-7,-16)
    }));
    skyLanterns=[];
    for(let i=0;i<(mob?6:9);i++)spawnLantern(rand(.12,1.06)*skyHeight);
    skyConfetti=[];
    spawnConfettiWave(mob?26:44);
  }
  function spawnLantern(startY){
    if(skyLanterns.length>=(isMobileSky()?7:11))return;
    const leftSide=Math.random()<.5;
    const x=skyWidth*(leftSide?rand(.03,.23):rand(.77,.97));
    const s=rand(.72,1.25);
    skyLanterns.push({
      x,y:startY??skyHeight+rand(20,90),scale:s,
      vy:rand(-24,-42)*s,sway:rand(10,22),phase:rand(0,tau),freq:rand(.6,1.15),
      flicker:rand(0,tau),char:lanternChars[Math.floor(Math.random()*lanternChars.length)]
    });
  }
  function spawnConfettiWave(n=36){
    const cap=isMobileSky()?72:120;
    const count=isMobileSky()?Math.ceil(n*.65):n;
    for(let i=0;i<count;i++){
      if(skyConfetti.length>=cap)skyConfetti.shift();
      const fromSide=Math.random()<.5;
      const x=fromSide?(Math.random()<.5?rand(.02,.26):rand(.74,.98))*skyWidth:rand(.04,.96)*skyWidth;
      skyConfetti.push({
        x,y:fromSide?rand(.04,.45)*skyHeight:rand(-70,-10),
        vx:rand(-46,46),vy:rand(48,125),
        w:rand(6,14),h:rand(4,8),ribbon:i%3===0,
        rot:rand(0,tau),vrot:rand(-6,6),tilt:rand(0,tau),vtilt:rand(4.5,10),
        color:confettiColors[i%confettiColors.length],life:rand(4,6.4),age:0
      });
    }
  }
  function partyBand(){
    const partyEl=document.getElementById('party');
    const card=partyEl&&!partyEl.hidden?partyEl.querySelector('.party-card'):null;
    if(!card||!skyWidth||!skyHeight)return null;
    const cardTop=card.getBoundingClientRect().top;
    const mob=isMobileSky();
    if(cardTop<44)return [8,Math.min(skyHeight*.22,64)];
    const span=mob?68:96;
    const top=Math.max(mob?6:12,cardTop-span);
    const bottom=Math.max(top+28,cardTop-(mob?6:10));
    return [top,bottom];
  }
  function partyBottomBand(){
    const partyEl=document.getElementById('party');
    const card=partyEl&&!partyEl.hidden?partyEl.querySelector('.party-card'):null;
    if(!card||!skyWidth||!skyHeight)return null;
    const cardBottom=card.getBoundingClientRect().bottom;
    if(skyHeight-cardBottom<44)return null;
    return [cardBottom+6,skyHeight-10];
  }
  function spawnBlessing(x,y,color,customText,featured=false){
    const text=customText||(blessingPool.length?blessingPool[blessIdx++%blessingPool.length]:'');
    if(!text)return;
    if(featured)skyBlessings=skyBlessings.filter(b=>b.text!==text&&!(isMobileSky()&&b.slot==='top'));
    else if(text===suppressText||skyBlessings.some(b=>b.text===text))return;
    if(skyBlessings.length>=6)skyBlessings.shift();
    const padX=Math.min(140,skyWidth*.22);
    let bx=clamp(x,padX,skyWidth-padX);
    let by=clamp(y,64,skyHeight*.76);
    let band=null,slot='';
    if(featured){
      bx=skyWidth/2;
      band=partyBand();
      slot='top';
      if(band)by=(band[0]+band[1])/2;
    }else if(isMobileSky()){
      const topFree=!skyBlessings.some(b=>b.slot==='top');
      const topB=topFree?partyBand():null;
      const botB=partyBottomBand();
      if(topB&&(!botB||Math.random()<.65)){
        bx=skyWidth*rand(.34,.66);band=topB;by=(topB[0]+topB[1])/2;slot='top';
      }else if(botB&&!skyBlessings.some(b=>b.slot==='bottom')){
        bx=skyWidth*rand(.34,.66);band=botB;by=(botB[0]+botB[1])/2;slot='bottom';
      }else{
        return;
      }
    }
    if(!featured&&!slot&&skyBlessings.some(b=>Math.abs(b.x-bx)<130&&Math.abs(b.y-by)<66))return;
    skyBlessings.push({x:bx,y:by,text,color:color||'#ffd854',age:0,life:featured?3.6:2.45,featured,band,slot});
  }
  function drawLantern(c,l,t){
    const s=l.scale,w=23*s,h=30*s;
    const pulse=.88+.12*Math.sin(t*5.5+l.flicker);
    c.save();c.translate(l.x,l.y);
    c.rotate(Math.sin(t*l.freq+l.phase)*.07);
    const glow=c.createRadialGradient(0,2*s,2*s,0,0,46*s);
    glow.addColorStop(0,`rgba(255,214,112,${.46*pulse})`);
    glow.addColorStop(.5,`rgba(255,118,40,${.2*pulse})`);
    glow.addColorStop(1,'rgba(255,90,20,0)');
    c.fillStyle=glow;c.beginPath();c.arc(0,0,46*s,0,tau);c.fill();
    c.beginPath();
    c.moveTo(-w*.52,-h*.48);
    c.quadraticCurveTo(0,-h*.66,w*.52,-h*.48);
    c.quadraticCurveTo(w*.66,0,w*.32,h*.48);
    c.lineTo(-w*.32,h*.48);
    c.quadraticCurveTo(-w*.66,0,-w*.52,-h*.48);
    c.closePath();
    const lg=c.createRadialGradient(0,h*.18,2*s,0,-h*.05,h*.72);
    lg.addColorStop(0,'#fff9d6');lg.addColorStop(.38,'#ffbe4a');lg.addColorStop(.82,'#e3481e');lg.addColorStop(1,'#a82010');
    c.fillStyle=lg;c.fill();
    // Auspicious wish character painted on lantern
    c.fillStyle='rgba(128,18,10,.78)';
    c.font=`700 ${Math.round(13*s)}px "PingFang SC","Microsoft YaHei",sans-serif`;
    c.textAlign='center';c.textBaseline='middle';
    c.fillText(l.char,0,-h*.02);
    c.strokeStyle='rgba(120,24,10,.65)';c.lineWidth=1.4*s;
    c.beginPath();c.ellipse(0,h*.48,w*.32,2.8*s,0,0,tau);c.stroke();
    c.fillStyle=`rgba(255,252,220,${.94*pulse})`;
    c.beginPath();c.arc(0,h*.36,3.2*s,0,tau);c.fill();
    c.restore();
  }
  function pushSpark(sp){
    const cap=isMobileSky()?320:560;
    if(skySparks.length>=cap)skySparks.shift();
    skySparks.push(sp);
  }
  function spawnSkyBurst(cx,cy,big,forcedType,withBlessing=false,suppressPool=false){
    const types=['peony','willow','brocade','ring','crossette','heart'];
    const type=forcedType||types[Math.floor(Math.random()*types.length)];
    const color=skyColors[Math.floor(Math.random()*skyColors.length)];
    const color2=skyColors[Math.floor(Math.random()*skyColors.length)];
    const maxR=Math.min(skyWidth,skyHeight)*(big?rand(.25,.37):rand(.17,.25));
    // Warm atmospheric flash lighting the sky
    if(skyBursts.length>=24)skyBursts.shift();
    skyBursts.push({x:cx,y:cy,age:0,life:.42,maxR,color:type==='willow'||type==='brocade'?'#ffe58a':color});

    // Show glowing blessing text on featured bursts (avoiding center sheep card unless explicitly requested)
    const inCenter=cx>skyWidth*.31&&cx<skyWidth*.69&&cy>skyHeight*.22&&cy<skyHeight*.76;
    if(withBlessing||(!suppressPool&&big&&!inCenter&&Math.random()<.46)){
      spawnBlessing(cx,cy,type==='heart'?'#ff9ec4':color);
    }

    if(type==='willow'){
      const n=big?50:32;
      for(let i=0;i<n;i++){
        const a=tau*i/n+rand(-.06,.06),spd=maxR*rand(.95,1.62);
        pushSpark({
          x:cx,y:cy,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,
          age:0,life:rand(1.6,2.35),drag:.962,grav:165,
          size:rand(2.4,3.8),color:i%3?'#ffe37a':'#fff8d6',trail:[],twinkle:true
        });
      }
    }else if(type==='brocade'){
      // Dense golden crown with crackling white strobe tips
      const n=big?58:36;
      for(let i=0;i<n;i++){
        const a=tau*i/n+rand(-.05,.05),spd=maxR*rand(.85,1.58);
        pushSpark({
          x:cx,y:cy,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,
          age:0,life:rand(1.3,1.95),drag:.952,grav:130,
          size:rand(2.6,4),color:i%4===0?'#ffffff':(i%2?'#ffd84d':'#ff9d3b'),
          trail:[],twinkle:true,starTip:i%5===0
        });
      }
    }else if(type==='heart'){
      // Romantic glowing heart burst
      const n=big?44:30,sc=maxR*.082;
      for(let i=0;i<n;i++){
        const t=tau*i/n;
        const hx=16*Math.sin(t)**3;
        const hy=-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));
        pushSpark({
          x:cx,y:cy,vx:hx*sc,vy:hy*sc,
          age:0,life:rand(1.25,1.65),drag:.94,grav:52,
          size:rand(2.8,4.2),color:i%3===0?'#ffe885':'#ff6699',trail:[],starTip:i%4===0,twinkle:true
        });
      }
    }else if(type==='ring'){
      const n=big?40:26,spd=maxR*1.38;
      for(let i=0;i<n;i++){
        const a=tau*i/n;
        pushSpark({
          x:cx,y:cy,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,
          age:0,life:rand(1.15,1.55),drag:.94,grav:68,
          size:rand(3,4.4),color:i%2?color:'#fff6c2',trail:[],starTip:true
        });
      }
      for(let i=0;i<22;i++){
        const a=rand(0,tau),s2=maxR*rand(.35,.82);
        pushSpark({
          x:cx,y:cy,vx:Math.cos(a)*s2,vy:Math.sin(a)*s2,
          age:0,life:rand(.9,1.3),drag:.93,grav:58,
          size:rand(2.4,3.6),color:color2,trail:[],twinkle:true
        });
      }
    }else if(type==='crossette'){
      const n=big?14:10,spd=maxR*1.3;
      for(let i=0;i<n;i++){
        const a=tau*i/n+rand(-.08,.08);
        pushSpark({
          x:cx,y:cy,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,
          age:0,life:rand(.46,.64),drag:.95,grav:75,
          size:4.5,color:i%2?color:color2,trail:[],split:true,splitColor:color2
        });
      }
    }else{
      // Lush triple-layer peony
      const n=big?56:36;
      for(let i=0;i<n;i++){
        const a=tau*i/n+rand(-.05,.05),layer=i%3;
        const spd=maxR*(layer===0?rand(1.32,1.62):layer===1?rand(.86,1.12):rand(.48,.68));
        pushSpark({
          x:cx,y:cy,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,
          age:0,life:rand(1.2,1.75),drag:.946,grav:96,
          size:layer===0?3.8:layer===1?3:2.3,
          color:layer===0?color:layer===1?color2:'#fff8cc',
          trail:[],starTip:layer===0&&i%6===0,twinkle:layer>0
        });
      }
    }
  }
  function launchSalvo(count=10,instant=false){
    if(!skyCanvas)return;
    ensureSkySize();
    if(instant){
      // 3-point immediate grand burst + stage fountains + confetti burst
      spawnSkyBurst(skyWidth*rand(.14,.25),skyHeight*rand(.18,.34),true,'brocade',true);
      spawnSkyBurst(skyWidth*rand(.75,.86),skyHeight*rand(.18,.34),true,'peony',true);
      spawnSkyBurst(skyWidth*rand(.44,.56),skyHeight*rand(.1,.19),true,'willow',false);
      spawnConfettiWave(42);
      spawnLantern();spawnLantern();
      fountainLeft=Math.max(fountainLeft,2.6);
    }
    for(let i=0;i<count;i++){
      if(skyRockets.length>=36)skyRockets.shift();
      const lane=i%4;
      const side=lane===0?rand(.06,.26):lane===1?rand(.74,.94):lane===2?rand(.16,.38):rand(.62,.84);
      const x=skyWidth*side,targetY=skyHeight*rand(.11,.46);
      skyRockets.push({
        x,y:skyHeight+24,tx:x+rand(-48,48),ty:targetY,
        age:-i*.11,dur:rand(.36,.54),big:i%3!==2,trail:[]
      });
    }
  }
  function burstAt(x,y){
    if(!skyCanvas)return;
    if(motion.matches){ensureSkySize();skyCanvas.classList.add('on');drawStillSky();return}
    ensureSkySize();
    if(!skyActive){startSky()}
    spawnSkyBurst(x,y,true,null,true);
    spawnConfettiWave(14);
  }
  function wrapBlessing(text,maxChars){
    const chars=Array.from(String(text||''));
    if(chars.length<=maxChars)return [chars.join('')];
    const lines=Math.ceil(chars.length/maxChars),per=Math.ceil(chars.length/lines),out=[];
    for(let i=0;i<chars.length;i+=per)out.push(chars.slice(i,i+per).join(''));
    return out;
  }
  function drawBlessingText(bl,p,mobSky){
    const blessFontSize=clamp(Math.round(Math.min(skyWidth,skyHeight)*(mobSky?.056:.044)),20,38);
    const maxTextW=Math.max(180,skyWidth-36);
    const pop=bl.age<.24?(0.55+0.53*Math.sin((bl.age/.24)*Math.PI*.62)):1.02-(p-.1)*.04;
    const alpha=bl.age<.2?bl.age/.2:unit((1-p)*2.2);
    const lift=p*(mobSky?16:32);
    const liveBand=bl.slot==='top'?partyBand():bl.slot==='bottom'?partyBottomBand():bl.band;
    const band=liveBand||bl.band;
    const charsFor=size=>Math.max(6,Math.min(20,Math.floor(maxTextW/(size*1.02))));
    let fs=bl.featured?Math.round(blessFontSize*1.2):blessFontSize;
    let lines=wrapBlessing(bl.text,charsFor(fs));
    if(band){
      const fit=Math.floor((band[1]-band[0])/(lines.length*1.16));
      const next=Math.max(15,Math.min(fs,fit));
      if(next!==fs){fs=next;lines=wrapBlessing(bl.text,charsFor(fs));}
    }
    const lineH=fs*1.16,totalH=lineH*lines.length;
    skyCtx.save();
    skyCtx.font=`700 ${fs}px Lucky,"PingFang SC","Microsoft YaHei",sans-serif`;
    const widest=Math.max(...lines.map(line=>Math.min(maxTextW,skyCtx.measureText(line).width)));
    const baseX=bl.featured?skyWidth/2:bl.x;
    const baseY=band?(band[0]+band[1])/2:bl.y;
    const drawX=clamp(baseX,16+widest/2,skyWidth-16-widest/2);
    const drawY=band
      ?clamp(baseY-lift,band[0]+totalH/2,Math.max(band[0]+totalH/2,band[1]-totalH/2))
      :clamp(baseY-lift,16+totalH/2,Math.max(16+totalH/2,skyHeight-18-totalH/2));
    skyCtx.translate(drawX,drawY);
    skyCtx.scale(pop,pop);
    skyCtx.globalAlpha=alpha;
    skyCtx.textAlign='center';skyCtx.textBaseline='middle';
    skyCtx.shadowColor=bl.color;skyCtx.shadowBlur=mobSky?12:22;
    skyCtx.lineWidth=mobSky?4:5;skyCtx.strokeStyle='rgba(128,16,8,.88)';skyCtx.lineJoin='round';
    const tg=skyCtx.createLinearGradient(0,-totalH/2,0,totalH/2);
    tg.addColorStop(0,'#fffef4');tg.addColorStop(.52,'#ffe066');tg.addColorStop(1,'#ff9e2c');
    skyCtx.fillStyle=tg;
    for(let li=0;li<lines.length;li++){
      const ly=(li-(lines.length-1)/2)*lineH;
      skyCtx.strokeText(lines[li],0,ly,maxTextW);
      skyCtx.fillText(lines[li],0,ly,maxTextW);
    }
    skyCtx.restore();
  }
  function paintStillBurst(c,x,y,R,color,color2,type){
    const glow=c.createRadialGradient(x,y,0,x,y,R*1.3);
    glow.addColorStop(0,'rgba(255,250,220,.46)');
    glow.addColorStop(.45,'rgba(255,190,70,.2)');
    glow.addColorStop(1,'rgba(255,140,20,0)');
    c.fillStyle=glow;c.beginPath();c.arc(x,y,R*1.3,0,tau);c.fill();
    const n=type==='willow'?40:32;
    c.lineCap='round';
    for(let i=0;i<n;i++){
      const a=tau*i/n+rand(-.05,.05);
      const r1=R*(type==='ring'?.8:i%3===0?.38:i%3===1?.62:.36);
      const r2=R*(type==='ring'?1:i%3===0?1:i%3===1?.84:.62);
      c.strokeStyle=i%4===0?'#fff8d6':(i%2?color:color2);
      c.globalAlpha=type==='ring'?(i%2?.95:.5):(i%3===0?1:.8);
      c.lineWidth=i%4===0?2.6:1.8;
      c.beginPath();
      c.moveTo(x+Math.cos(a)*r1,y+Math.sin(a)*r1);
      c.lineTo(x+Math.cos(a)*r2,y+Math.sin(a)*r2);
      c.stroke();
      c.fillStyle='#fffbdc';
      star(c,x+Math.cos(a)*r2,y+Math.sin(a)*r2,i%5===0?5.2:2.4);
    }
    if(type==='ring'){
      c.globalAlpha=.85;c.strokeStyle=color;c.lineWidth=2.2;
      c.beginPath();c.arc(x,y,R*.74,0,tau);c.stroke();
    }
    c.globalAlpha=1;
  }
  // Static festive frame for prefers-reduced-motion: same blessing text, no motion loop.
  function drawStillSky(featuredText=''){
    if(!skyCanvas||!skyCtx)return;
    ensureSkySize();
    if(!skyWidth||!skyHeight)return;
    stillText=featuredText||'';
    const mob=isMobileSky();
    skyCtx.clearRect(0,0,skyWidth,skyHeight);
    skyCtx.save();
    for(let i=0;i<(mob?24:36);i++){
      const x=rand(.03,.97)*skyWidth,y=rand(.04,.88)*skyHeight,r=rand(1.8,4.6);
      skyCtx.globalAlpha=rand(.35,.85);skyCtx.fillStyle='#ffeeb0';star(skyCtx,x,y,r);
    }
    skyCtx.restore();
    const lanternSpots=[[.07,.3],[.93,.34],[.09,.68],[.91,.7]];
    lanternSpots.forEach(([px,py],i)=>{
      drawLantern(skyCtx,{x:px*skyWidth,y:py*skyHeight,scale:rand(.8,1.15),char:lanternChars[i%lanternChars.length],flicker:0,phase:0,freq:0},0);
    });
    skyCtx.save();
    skyCtx.globalCompositeOperation='lighter';
    const R=Math.min(skyWidth,skyHeight);
    const bursts=mob
      ?[[.15,.17,.3],[.85,.19,.28],[.1,.47,.24],[.9,.5,.25],[.18,.8,.26],[.82,.83,.27]]
      :[[.13,.2,.25],[.87,.2,.24],[.08,.5,.2],[.92,.52,.21],[.17,.82,.22],[.83,.84,.23]];
    const types=['brocade','peony','ring','willow','peony','ring'];
    bursts.forEach(([px,py,rr],i)=>{
      paintStillBurst(skyCtx,px*skyWidth,py*skyHeight,R*rr,skyColors[(i*2)%skyColors.length],skyColors[(i*2+3)%skyColors.length],types[i]);
    });
    skyCtx.restore();
    for(let i=0;i<(mob?34:52);i++){
      const x=rand(.03,.97)*skyWidth,y=rand(.03,.97)*skyHeight,w=rand(6,14),h=rand(4,8);
      skyCtx.save();skyCtx.translate(x,y);skyCtx.rotate(rand(0,tau));skyCtx.globalAlpha=rand(.55,.95);
      skyCtx.fillStyle=confettiColors[i%confettiColors.length];
      skyCtx.fillRect(-w/2,-h/2,i%3===0?w*1.6:w,h);skyCtx.restore();
    }
    const staticBless=(text,x,y,color,featured=false,band=null)=>{
      drawBlessingText({x,y,text,color:color||'#ffd854',age:.9,life:3.6,featured,band},.25,mob);
    };
    if(featuredText){
      let bx=skyWidth/2,by=skyHeight*.15,band=null;
      const b=partyBand();
      if(b){band=b;by=(b[0]+b[1])/2}
      staticBless(featuredText,bx,by,'#ffd854',true,band);
    }
  }
  function tickSky(now){
    if(!skyActive||!skyCtx||document.hidden)return;
    const dt=Math.min(.05,Math.max(.001,(now-skyLast)/1000));
    skyLast=now;skyTime+=dt;
    skyCtx.clearRect(0,0,skyWidth,skyHeight);
    if(now>=skyNext){
      launchSalvo(4,false);
      if(skyLanterns.length<9)spawnLantern();
      skyNext=now+rand(780,1220);
    }
    // Stage golden spark fountains at bottom-left and bottom-right during grand salvos
    if(fountainLeft>0){
      fountainLeft=Math.max(0,fountainLeft-dt);
      const emitCount=Math.min(4,Math.ceil(dt*110));
      for(let side=0;side<2;side++){
        const fx=skyWidth*(side===0?.07:.93),fy=skyHeight+6;
        for(let e=0;e<emitCount;e++){
          const angle=-Math.PI/2+(side===0?rand(.04,.38):rand(-.38,-.04));
          const spd=rand(320,560);
          pushSpark({
            x:fx,y:fy,vx:Math.cos(angle)*spd,vy:Math.sin(angle)*spd,
            age:0,life:rand(.65,1.15),drag:.975,grav:320,
            size:rand(2.1,3.5),color:e%2?'#ffe27a':'#ff8a36',trail:[],twinkle:true
          });
        }
      }
    }

    // 1. Far layer: twinkling stardust & rising wish-character sky lanterns
    for(const d of skyDust){
      d.y+=d.vy*dt;
      if(d.y<-10){d.y=skyHeight+10;d.x=rand(.03,.97)*skyWidth}
      const a=.22+.58*(.5+.5*Math.sin(skyTime*d.speed+d.phase));
      skyCtx.save();skyCtx.globalAlpha=a;skyCtx.fillStyle='#ffeeb0';
      star(skyCtx,d.x,d.y,d.r);skyCtx.restore();
    }
    for(let i=skyLanterns.length-1;i>=0;i--){
      const l=skyLanterns[i];
      l.y+=l.vy*dt;
      l.x+=Math.sin(skyTime*l.freq+l.phase)*l.sway*dt;
      drawLantern(skyCtx,l,skyTime);
      if(l.y<-80){skyLanterns.splice(i,1);spawnLantern()}
    }

    // 2. Mid layer: additive-blended glowing rockets, sky flash halos & 6 firework types
    skyCtx.save();
    skyCtx.globalCompositeOperation='lighter';
    for(let i=skyRockets.length-1;i>=0;i--){
      const r=skyRockets[i];
      r.age+=dt;
      if(r.age<0)continue;
      const u=unit(r.age/r.dur),ease=1-(1-u)**2;
      const cx=mix(r.x,r.tx,ease),cy=mix(r.y,r.ty,ease);
      r.trail.push([cx,cy]);
      if(r.trail.length>5)r.trail.shift();
      if(r.trail.length>1){
        skyCtx.strokeStyle='rgba(255,224,128,.92)';skyCtx.lineWidth=3;skyCtx.lineCap='round';
        skyCtx.beginPath();skyCtx.moveTo(r.trail[0][0],r.trail[0][1]);
        for(let k=1;k<r.trail.length;k++)skyCtx.lineTo(r.trail[k][0],r.trail[k][1]);
        skyCtx.stroke();
      }
      skyCtx.fillStyle='#fffbe6';star(skyCtx,cx,cy,5.4);
      if(u>=1){spawnSkyBurst(r.tx,r.ty,r.big);skyRockets.splice(i,1)}
    }
    for(let i=skyBursts.length-1;i>=0;i--){
      const b=skyBursts[i];
      b.age+=dt;
      if(b.age>=b.life){skyBursts.splice(i,1);continue}
      const p=b.age/b.life,flashA=(1-p)*.84,fr=b.maxR*(.4+p*1.35);
      const fg=skyCtx.createRadialGradient(b.x,b.y,0,b.x,b.y,fr);
      fg.addColorStop(0,`rgba(255,252,225,${flashA})`);
      fg.addColorStop(.4,`rgba(255,196,74,${flashA*.52})`);
      fg.addColorStop(1,'rgba(255,140,20,0)');
      skyCtx.fillStyle=fg;skyCtx.beginPath();skyCtx.arc(b.x,b.y,fr,0,tau);skyCtx.fill();
    }
    for(let i=skySparks.length-1;i>=0;i--){
      const sp=skySparks[i];
      sp.age+=dt;
      if(sp.age>=sp.life){
        if(sp.split){
          for(let m=0;m<7;m++){
            const ma=tau*m/7+rand(-.2,.2),mspd=rand(60,128);
            pushSpark({
              x:sp.x,y:sp.y,vx:Math.cos(ma)*mspd,vy:Math.sin(ma)*mspd,
              age:0,life:rand(.55,.95),drag:.93,grav:95,
              size:2.6,color:m%2?sp.splitColor:'#fff6c2',trail:[],twinkle:true
            });
          }
        }
        skySparks.splice(i,1);continue;
      }
      const step=Math.pow(sp.drag,dt*60);
      sp.vx*=step;sp.vy=sp.vy*step+sp.grav*dt;
      sp.x+=sp.vx*dt;sp.y+=sp.vy*dt;
      sp.trail.push([sp.x,sp.y]);
      if(sp.trail.length>4)sp.trail.shift();
      const p=sp.age/sp.life;
      let alpha=unit(1.14-p*1.14);
      if(sp.twinkle)alpha*=.55+.45*Math.sin(sp.age*30);
      skyCtx.globalAlpha=alpha;
      if(sp.trail.length>1){
        skyCtx.strokeStyle=sp.color;skyCtx.lineWidth=Math.max(1.2,sp.size*(1-p*.52));skyCtx.lineCap='round';
        skyCtx.beginPath();skyCtx.moveTo(sp.trail[0][0],sp.trail[0][1]);
        for(let k=1;k<sp.trail.length;k++)skyCtx.lineTo(sp.trail[k][0],sp.trail[k][1]);
        skyCtx.stroke();
      }
      if(sp.starTip){
        skyCtx.fillStyle='#fffef0';star(skyCtx,sp.x,sp.y,sp.size*1.48);
      }else{
        skyCtx.fillStyle='#fffbe8';skyCtx.beginPath();skyCtx.arc(sp.x,sp.y,Math.max(1.2,sp.size*.56),0,tau);skyCtx.fill();
      }
    }
    skyCtx.restore();

    // 3. Glowing New Year blessing blooms rising from featured fireworks
    const mobSky=isMobileSky();
    for(let i=skyBlessings.length-1;i>=0;i--){
      const bl=skyBlessings[i];
      bl.age+=dt;
      if(bl.age>=bl.life){skyBlessings.splice(i,1);continue}
      drawBlessingText(bl,bl.age/bl.life,mobSky);
    }

    // 4. Near layer: 3D shimmering gold-foil confetti & festive ribbons
    for(let i=skyConfetti.length-1;i>=0;i--){
      const cf=skyConfetti[i];
      cf.age+=dt;
      if(cf.age>=cf.life||cf.y>skyHeight+30){skyConfetti.splice(i,1);continue}
      cf.x+=cf.vx*dt+Math.sin(skyTime*2.6+cf.tilt)*28*dt;
      cf.y+=cf.vy*dt;
      cf.rot+=cf.vrot*dt;cf.tilt+=cf.vtilt*dt;
      const fade=unit((cf.life-cf.age)*1.4);
      skyCtx.save();
      skyCtx.translate(cf.x,cf.y);skyCtx.rotate(cf.rot);
      skyCtx.scale(1,Math.cos(cf.tilt));
      skyCtx.globalAlpha=fade*.9;
      skyCtx.fillStyle=cf.color;
      if(cf.ribbon){
        skyCtx.fillRect(-cf.w*.9,-cf.h*.28,cf.w*1.8,cf.h*.56);
      }else{
        skyCtx.fillRect(-cf.w*.5,-cf.h*.5,cf.w,cf.h);
      }
      skyCtx.restore();
    }
    skyFrameId=requestAnimationFrame(tickSky);
  }
  function startSky(){
    if(!skyCanvas)return;
    ensureSkySize();
    skyCanvas.classList.add('on');
    if(motion.matches){skyActive=false;cancelAnimationFrame(skyFrameId);drawStillSky();return}
    stillText='';
    skyActive=true;skyRockets=[];skyBursts=[];skySparks=[];skyBlessings=[];skyTime=0;fountainLeft=0;
    initSkyAmbience();
    skyLast=performance.now();skyNext=skyLast+900;
    launchSalvo(11,true);
    cancelAnimationFrame(skyFrameId);
    skyFrameId=requestAnimationFrame(tickSky);
  }
  function burstSky(){
    if(!skyCanvas)return;
    if(motion.matches){ensureSkySize();skyCanvas.classList.add('on');drawStillSky();return}
    if(!skyActive){startSky();return}
    launchSalvo(12,true);
  }
  function burstBlessing(text){
    if(!skyCanvas)return;
    const clean=String(text||'').trim().slice(0,24);
    if(motion.matches){ensureSkySize();skyCanvas.classList.add('on');drawStillSky(clean);return}
    ensureSkySize();
    if(!skyActive){startSky()}
    if(!clean){launchSalvo(12,true);return}
    suppressText=clean;
    clearTimeout(suppressTimer);
    suppressTimer=setTimeout(()=>{suppressText=''},3000);
    // Featured custom blessing bursts at upper-center with twin companion salvos & fountains
    const cx=skyWidth*.5,cy=skyHeight*rand(.15,.23);
    spawnSkyBurst(cx,cy,true,'brocade',false,true);
    spawnBlessing(cx,cy,'#ffd854',clean,true);
    spawnSkyBurst(skyWidth*rand(.14,.26),skyHeight*rand(.22,.36),true,'peony',false);
    spawnSkyBurst(skyWidth*rand(.74,.86),skyHeight*rand(.22,.36),true,'willow',false);
    spawnConfettiWave(44);
    spawnLantern();spawnLantern();
    fountainLeft=Math.max(fountainLeft,2.8);
    launchSalvo(10,false);
  }
  document.addEventListener('visibilitychange',()=>{
    if(!skyActive)return;
    if(document.hidden){
      cancelAnimationFrame(skyFrameId);
    }else{
      skyLast=performance.now();
      skyNext=skyLast+800;
      cancelAnimationFrame(skyFrameId);
      skyFrameId=requestAnimationFrame(tickSky);
    }
  });
  function stopSky(){
    skyActive=false;fountainLeft=0;suppressText='';stillText='';clearTimeout(suppressTimer);
    cancelAnimationFrame(skyFrameId);
    skyRockets=[];skyBursts=[];skySparks=[];skyLanterns=[];skyConfetti=[];skyDust=[];skyBlessings=[];
    if(skyCanvas){
      skyCanvas.classList.remove('on');
      skyCtx?.clearRect(0,0,skyWidth,skyHeight);
    }
  }

  function stop(){
    serial++;cancelAnimationFrame(frameId);
    machine.classList.remove('spinning');
    ctx.clearRect(0,0,width,height);
  }
  return {spin,celebrate,stop,startSky,burstSky,burstAt,burstBlessing,setBlessings,stopSky};
}
