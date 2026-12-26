// Coordinates match the painted glass chamber. Each capsule has a fixed radius
// and is solved at 120 Hz so it can't tunnel through a neighbour on a slow frame.
function toyEngine(machine, tank, canvas, skyCanvas) {
  'use strict';
  const TW=956,TH=380;
  const t=tank.getContext('2d'),ctx=canvas.getContext('2d');
  const skyCtx=skyCanvas?skyCanvas.getContext('2d'):null;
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
  let width,height,frameId,serial=0,machineRect;
  let skyWidth=0,skyHeight=0,skyScale=1,skyFrameId=0,skyActive=false,skyRockets=[],skyBursts=[],skyLast=0,skyNext=0;
  let reduced=false;
  const field=document.getElementById('night-sky');
  let skyBands=[],skyCenter=null,resizeFrame=0;

  // TW already exceeds the displayed glass on most phones, even at high DPR.
  const tankScale=Math.min(2,Math.max(1,(devicePixelRatio||1)*tank.clientWidth/TW));
  tank.width=Math.round(TW*tankScale);
  tank.height=Math.round(TH*tankScale);
  t.setTransform(tankScale,0,0,tankScale,0,0);

  function fitCanvas(el,c,w,h,maxDpr){
    const ratio=Math.min(devicePixelRatio||1,maxDpr,Math.sqrt(2200000/(w*h)));
    el.width=Math.round(w*ratio);
    el.height=Math.round(h*ratio);
    c.setTransform(ratio,0,0,ratio,0,0);
    return ratio;
  }
  function resize(){
    resizeFrame=0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w>0&&h>0&&(w!==width||h!==height)){
      width=w;height=h;
      fitCanvas(canvas,ctx,w,h,Math.min(w,h)<520?1.6:2);
    }
    // Measure the stationary stand, not the bounding box of the rocking toy.
    machineRect=machine.parentElement.getBoundingClientRect();
    if(skyActive)ensureSkySize();
  }
  function scheduleResize(){
    if(!resizeFrame)resizeFrame=requestAnimationFrame(resize);
  }
  resize();
  window.addEventListener('resize',scheduleResize);
  window.visualViewport?.addEventListener('resize',scheduleResize);
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(scheduleResize).observe(field);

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
    c.beginPath();c.moveTo(119,11);c.lineTo(830,11);
    c.bezierCurveTo(911,13,926,320,874,368);
    c.lineTo(528,368);c.quadraticCurveTo(477,334,429,368);
    c.lineTo(83,368);c.bezierCurveTo(28,320,44,13,119,11);c.closePath();c.clip();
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

  const bottomGrad=t.createLinearGradient(0,10,0,370);
  bottomGrad.addColorStop(0,'#041f22b0');bottomGrad.addColorStop(.18,'#041f2200');
  bottomGrad.addColorStop(.76,'#092a3000');bottomGrad.addColorStop(1,'#071e25a3');
  const roundGlass=t.createLinearGradient(45,0,TW-45,0);
  for(const [pos,color] of [[0,'#efffff70'],[.06,'#dcfaff26'],[.19,'#dcfaff00'],[.81,'#dcfaff00'],[.94,'#dcfaff26'],[1,'#efffff70']]){
    roundGlass.addColorStop(pos,color);
  }

  // Six reusable shells. Drawing gradients and clipping both halves of all
  // fifteen balls on every frame can stall the first shake in mobile WebViews.
  const shells=colors.map((_,id)=>{
    const sprite=document.createElement('canvas');
    sprite.width=sprite.height=Math.ceil(144*tankScale);
    const pen=sprite.getContext('2d');
    const r=sprite.width/2;
    shell(pen,r,r,r-1,0,id);
    return sprite;
  });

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
      t.save();t.translate(b.x,b.y);t.rotate(b.angle);
      t.drawImage(shells[b.id],-b.r,-b.r,b.r*2,b.r*2);
      t.restore();
    }
    t.fillStyle=bottomGrad;t.fillRect(0,0,TW,TH);
    t.fillStyle=roundGlass;t.fillRect(0,0,TW,TH);
    t.restore();
  }
  for(let i=0;i<390;i++)advance(1/120);
  drawTank();

  function animate(ms,render,done,maxStep=Infinity){
    cancelAnimationFrame(frameId);
    const key=++serial;
    let prev=performance.now(),elapsed=0;
    function tick(now) {
      if(key!==serial)return;
      const step=clamp(now-prev,0,maxStep);
      elapsed=Math.min(ms,elapsed+step);
      ctx.clearRect(0,0,width,height);render(elapsed/1000,Math.min(.066,step/1000));
      prev=now;
      if(elapsed<ms)frameId=requestAnimationFrame(tick);
      else{ctx.clearRect(0,0,width,height);done?.()}
    }
    frameId=requestAnimationFrame(tick);
  }

  function spin(index,onDrop,done){
    // Keep direct feedback on every tap. Reduced motion softens the tilt,
    // removes the flash and big zoom, and still shows the ball coming out.
    const gentle=reduced;
    const force=gentle?.52:1;
    let shake2=false,shake3=false,clicked=false,bank=0;
    machineRect=machine.parentElement.getBoundingClientRect();
    machine.classList.add('spinning');
    shake(1.38*force);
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
    animate(gentle?1220:1680,(s,dt)=>{
      if(!shake2&&s>.34){shake(1.08*force);shake2=true}
      if(!shake3&&s>.66){shake(.72*force);shake3=true}
      // One clock for the cabinet, crank and physics. Settle before the
      // capsule leaves the chute, even if CSS animations are disabled.
      const amplitude=1-unit((s-.45)/.37);
      const tilt=Math.sin(s*tau/(gentle?.52:.34))*amplitude*(gentle?1.15:3.3);
      machine.style.transform='rotate('+tilt+'deg)';
      bank+=dt;
      while(bank>=1/120){advance(1/120);bank-=1/120}
      drawTank();
      crank.style.transform='rotate('+(-35+(gentle?360:720)*(1-(1-unit(s/.96))**2.2))+'deg)';
      const m=machineRect;
      const mx=m.left+m.width*.5, my=m.top+m.height*.52;
      const dialX=m.left+m.width*.65, dialY=m.top+m.height*.82;
      // Immediate tactile visual burst from t=0 so mobile taps feel snappy and exciting.
      if(!gentle&&s<.86){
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
      if(!gentle&&s>.58&&s<1.12){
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
      const u=gentle?0:unit((s-1.04)/.44),lift=u*u*(3-2*u);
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
      resetMachine();
      for(let i=0;i<90;i++)advance(1/120);
      drawTank();done();
    },135);
  }

  function celebrate(big,theme=0) {
    const unitSize=Math.min(width,height);
    const palette=prizePalettes[theme]||flakes;
    const flecks=Array.from({length:reduced?0:big?107:54},(_,i)=>{
      const a=rand(0,tau),r=rand(.32,.86)*unitSize;
      return {vx:Math.cos(a)*r,vy:Math.sin(a)*r-height*.35,spin:rand(4,12),color:palette[i%palette.length],size:rand(3,8),delay:rand(0,.18)};
    });
    const groups=Array.from({length:reduced?2:big?9:3},(_,i)=>({x:width*((i%2?.84:.16)+rand(-.09,.09)),y:height*rand(.14,.52),t:.15+i*.29,color:palette[(i*2+1)%palette.length],a:rand(0,4)}));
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
    animate(big&&!reduced?3900:2050,paint);
  }

  // Full-sky New Year grand finale for #sky:
  // 6 firework archetypes (peony, willow, ring, crossette, brocade, heart) + glowing blessing blooms
  // + wish-character sky lanterns + stage spark fountains + 3D gold-foil confetti + stardust.
  let skySparks=[],skyLanterns=[],skyConfetti=[],skyDust=[],skyBlessings=[],skyTime=0,fountainLeft=0,blessIdx=0;
  const skyColors=['#ffd84d','#ff442e','#ff6ea8','#3be8dc','#ffe985','#ff942e','#cf94ff','#ff5e5e'];
  const confettiColors=['#ffd854','#ff4b36','#fff3b8','#ff85a8','#ffae2b','#ffe066'];
  const lanternChars=['福','吉','顺','喜','财','安','乐','羊'];
  let blessingPool=[],nextWish=0,lastWish='';
  function setBlessings(list){
    blessingPool=[...new Set((list||[]).map(s=>String(s||'').trim()).filter(s=>s.length>0&&s.length<=24))];
    blessIdx=0;
  }
  const isMobileSky=()=>Math.min(skyWidth||innerWidth,skyHeight||innerHeight)<520;
  function ensureSkySize(){
    if(!skyCanvas||!skyCtx)return;
    const w=skyCanvas.clientWidth,h=skyCanvas.clientHeight;
    if(w<=0||h<=0)return;
    if(w!==skyWidth||h!==skyHeight){
      skyWidth=w;skyHeight=h;
      skyScale=fitCanvas(skyCanvas,skyCtx,w,h,isMobileSky()?1.5:2);
    }
    // Each line group owns a disjoint part of the open sky, even after an
    // orientation change or when the on-screen keyboard opens.
    const top=field.offsetTop+6;
    const available=Math.max(0,field.clientHeight-12);
    const count=clamp(Math.floor(available/135),1,w>900?3:2);
    const step=available/count;
    skyCenter=[top,top+available];
    skyBands=Array.from({length:count},(_,i)=>[top+step*i,top+step*(i+1)]);
    skyBlessings=skyBlessings.filter(b=>b.featured||b.slot<count);
    if(!skyBlessings.length)nextWish=skyTime;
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
    if(reduced)return;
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
  // Wishes have a cadence of their own. A burst of rockets must neither
  // exhaust all rows together nor leave the sky waiting on a random draw.
  function spawnBlessing(x,tapY,customText){
    if(!skyBands.length)return;
    const featured=!!customText;
    if(featured)skyBlessings=[];
    else if(skyBlessings.some(b=>b.featured)){
      if(tapY!=null)spawnSkyBurst(x,tapY,true);
      return;
    }
    let text=customText;
    for(let i=0;!text&&i<blessingPool.length;i++){
      const candidate=blessingPool[blessIdx++%blessingPool.length];
      if(candidate!==lastWish&&!skyBlessings.some(b=>b.text===candidate))text=candidate;
    }
    if(!text)return;
    if(skyBlessings.length>=skyBands.length)skyBlessings.shift();
    let slot=0;
    while(skyBlessings.some(b=>b.slot===slot))slot++;
    const band=featured?skyCenter:skyBands[slot];
    const cy=tapY??(band[0]+band[1])/2;
    const life=featured?4.2:3.6;
    const color=featured?'#ffd854':skyColors[blessIdx%skyColors.length];
    skyBlessings.push({x,text,color,age:0,life,featured,slot});
    lastWish=text;
    nextWish=skyTime+(featured?life:life/skyBands.length);
    spawnSkyBurst(x,cy,true,featured?'brocade':null);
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
  function spawnSkyBurst(cx,cy,big,forcedType){
    const types=['peony','willow','brocade','ring','crossette','heart'];
    const type=forcedType||types[Math.floor(Math.random()*types.length)];
    const color=skyColors[Math.floor(Math.random()*skyColors.length)];
    const color2=skyColors[Math.floor(Math.random()*skyColors.length)];
    const maxR=Math.min(skyWidth,skyHeight)*(reduced?.24:big?rand(.25,.37):rand(.17,.25));
    // Warm atmospheric flash lighting the sky
    if(!reduced){
      if(skyBursts.length>=24)skyBursts.shift();
      skyBursts.push({x:cx,y:cy,age:0,life:.42,maxR});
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
    if(instant){
      // 3-point immediate grand burst + stage fountains + confetti burst
      spawnSkyBurst(skyWidth*rand(.14,.25),skyHeight*rand(.18,.34),true,'brocade');
      spawnSkyBurst(skyWidth*rand(.75,.86),skyHeight*rand(.18,.34),true,'peony');
      spawnSkyBurst(skyWidth*rand(.44,.56),skyHeight*rand(.1,.19),true,'willow');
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
    if(!skyActive)return;
    if(!reduced){
      if(skyBursts.length>=24)skyBursts.shift();
      skyBursts.push({x,y,age:0,life:.38,maxR:Math.min(skyWidth,skyHeight)*.24,ring:true});
    }
    spawnBlessing(x,y);
    spawnConfettiWave(14);
  }
  function wrapBlessing(pen,text,maxWidth){
    const width=s=>pen.measureText(s).width;
    if(width(text)<=maxWidth)return [text];
    // Prefer a phrase boundary and keep punctuation with the preceding phrase.
    const phrases=text.split(/([，。！？、,!?])/);
    for(let i=2;i<phrases.length;i+=2){
      const a=phrases.slice(0,i).join(''),b=phrases.slice(i).join('').trim();
      if(b&&Math.max(width(a),width(b))<=maxWidth)return [a,b];
    }
    const chars=Array.from(text),out=[];
    const count=Math.ceil(width(text)/maxWidth);
    const per=Math.ceil(chars.length/count);
    for(let i=0;i<chars.length;i+=per)out.push(chars.slice(i,i+per).join('').trim());
    return out;
  }
  // Rasterize a wish once. Repainting outlined, glowing glyphs every frame
  // costs more than the particles on small devices.
  function layoutWish(bl,areaHeight,maxWidth){
    const stamp=document.createElement('canvas');
    const pen=stamp.getContext('2d');
    let fs=clamp(Math.round(Math.min(skyWidth,skyHeight)*(isMobileSky()?.063:.046)),22,38);
    if(bl.featured)fs=Math.round(fs*1.2);
    let lines,font;
    do{
      font='700 '+fs+'px "PingFang SC","Microsoft YaHei",sans-serif';
      pen.font=font;
      lines=wrapBlessing(pen,bl.text,maxWidth);
      if(fs*1.3*lines.length<=areaHeight-6||fs<=15)break;
      fs--;
    }while(true);
    const widest=Math.min(maxWidth,Math.max(...lines.map(line=>pen.measureText(line).width)));
    const lineH=fs*1.3,total=lineH*lines.length;
    const w=Math.ceil(widest+48),h=Math.ceil(total+48);
    stamp.width=Math.ceil(w*skyScale);stamp.height=Math.ceil(h*skyScale);
    pen.scale(skyScale,skyScale);
    pen.font=font;pen.textAlign='center';pen.textBaseline='middle';pen.lineJoin='round';
    pen.lineWidth=5;pen.strokeStyle='#4e1022';pen.shadowColor='#180714';pen.shadowBlur=8;
    const gradient=pen.createLinearGradient(0,24,0,24+total);
    gradient.addColorStop(0,'#fffef4');gradient.addColorStop(.55,'#ffeb98');gradient.addColorStop(1,'#ffbd43');
    pen.fillStyle=gradient;
    lines.forEach((line,i)=>{
      const y=24+lineH*(i+.5);
      pen.shadowColor='#180714';
      pen.strokeText(line,w/2,y,maxWidth);
      pen.shadowColor=bl.featured?'#ff9100':bl.color;
      pen.fillText(line,w/2,y,maxWidth);
    });
    return {stamp,w,h,widest,total};
  }
  function drawBlessingText(bl,p){
    const band=bl.featured?skyCenter:skyBands[bl.slot];
    if(!band)return;
    const available=band[1]-band[0];
    if(available<46)return;
    const maxWidth=Math.floor(Math.min(skyWidth-36,skyWidth*(bl.featured?.91:.86),840));
    const key=[maxWidth,available,skyScale,skyHeight].join('|');
    if(bl.layoutKey!==key){
      bl.layout=layoutWish(bl,available,maxWidth);
      bl.layoutKey=key;
    }
    const {stamp,w,h,widest,total}=bl.layout;
    const pad=Math.min(skyWidth/2,widest/2+Math.max(20,skyWidth*.065));
    const x=bl.featured?skyWidth/2:clamp(bl.x,pad,skyWidth-pad);
    const lift=reduced?0:Math.max(0,Math.min(48,available-total-8));
    const y=(band[0]+band[1])/2-(p-.5)*lift;
    const pop=reduced?1:.85+.15*unit(bl.age/.32);
    skyCtx.save();
    skyCtx.globalAlpha=Math.min(unit(bl.age/.2),unit((1-p)*4));
    skyCtx.translate(x,y);skyCtx.scale(pop,pop);
    skyCtx.drawImage(stamp,-w/2,-h/2,w,h);
    skyCtx.restore();
  }

  function tickSky(now){
    if(!skyActive||!skyCtx||document.hidden)return;
    // Avoid repainting hundreds of particles at 120/144 Hz in mobile WebViews.
    if(now-skyLast<(reduced?30:14)){
      skyFrameId=requestAnimationFrame(tickSky);
      return;
    }
    if(!skyWidth||!skyHeight)ensureSkySize();
    const dt=clamp((now-skyLast)/1000,.001,.15);
    skyLast=now;skyTime+=dt;
    skyCtx.clearRect(0,0,skyWidth,skyHeight);
    if(now>=skyNext){
      if(reduced)spawnSkyBurst(skyWidth*rand(.16,.84),skyHeight*rand(.18,.6),false,'peony');
      else launchSalvo(isMobileSky()?3:4,false);
      if(skyLanterns.length<9)spawnLantern();
      skyNext=now+(reduced?1640:rand(780,1220));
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
    skyCtx.save();skyCtx.fillStyle='#ffeeb0';
    for(const d of skyDust){
      if(!reduced)d.y+=d.vy*dt;
      if(d.y<-10){d.y=skyHeight+10;d.x=rand(.03,.97)*skyWidth}
      skyCtx.globalAlpha=.22+.58*(.5+.5*Math.sin(skyTime*d.speed+d.phase));
      star(skyCtx,d.x,d.y,d.r);
    }
    skyCtx.restore();
    for(let i=skyLanterns.length-1;i>=0;i--){
      const l=skyLanterns[i];
      if(!reduced){
        l.y+=l.vy*dt;
        l.x+=Math.sin(skyTime*l.freq+l.phase)*l.sway*dt;
      }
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
      if(b.ring){
        skyCtx.strokeStyle=`rgba(255,232,122,${(1-p)*.85})`;
        skyCtx.lineWidth=Math.max(1.5,4*(1-p));
        skyCtx.beginPath();skyCtx.arc(b.x,b.y,b.maxR*(.18+p*.95),0,tau);skyCtx.stroke();
        continue;
      }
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
      if(sp.twinkle&&!reduced)alpha*=.55+.45*Math.sin(sp.age*30);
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

    // 3. Near layer: 3D shimmering gold-foil confetti & festive ribbons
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
    // 4. Keep the text above confetti and away from the controls.
    for(let i=skyBlessings.length-1;i>=0;i--){
      const bl=skyBlessings[i];
      bl.age+=dt;
      if(bl.age>=bl.life){skyBlessings.splice(i,1);continue}
      drawBlessingText(bl,bl.age/bl.life);
    }
    if(skyTime>=nextWish)spawnBlessing(skyWidth*rand(.26,.74));
    skyFrameId=requestAnimationFrame(tickSky);
  }
  function startSky(){
    if(!skyCtx)return;
    cancelAnimationFrame(skyFrameId);
    ensureSkySize();
    skyActive=true;skyRockets=[];skyBursts=[];skySparks=[];skyBlessings=[];skyTime=0;fountainLeft=0;
    initSkyAmbience();
    skyLast=performance.now();skyNext=skyLast+900;
    nextWish=0;
    if(!reduced)launchSalvo(isMobileSky()?7:11,true);
    skyFrameId=requestAnimationFrame(tickSky);
  }
  function burstSky(){
    if(!skyActive)return;
    burstAt(skyWidth*rand(.4,.6),skyHeight*.32);
    if(!reduced)launchSalvo(8,false);
  }
  function burstBlessing(text){
    if(!skyActive)return;
    const clean=String(text||'').trim().slice(0,24);
    ensureSkySize();
    if(!clean){burstSky();return}
    // Do not replace a featured wish while the sender is reading it.
    spawnBlessing(skyWidth*.5,null,clean);
    if(reduced)return;
    spawnSkyBurst(skyWidth*rand(.14,.26),skyHeight*rand(.22,.36),true,'peony');
    spawnSkyBurst(skyWidth*rand(.74,.86),skyHeight*rand(.22,.36),true,'willow');
    spawnConfettiWave(44);
    spawnLantern();spawnLantern();
    fountainLeft=Math.max(fountainLeft,2.8);
    launchSalvo(10,false);
  }
  function setReducedMotion(value){
    if(reduced===value)return;
    reduced=value;
    if(!skyActive)return;
    if(reduced){
      skyRockets=[];skyBursts=[];skySparks=[];skyConfetti=[];fountainLeft=0;
      skyNext=performance.now();
    }else launchSalvo(7,true);
  }
  function resumeSky(){
    if(!skyActive||document.hidden)return;
    ensureSkySize();
    skyLast=performance.now();
    skyNext=skyLast+800;
    cancelAnimationFrame(skyFrameId);
    skyFrameId=requestAnimationFrame(tickSky);
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)cancelAnimationFrame(skyFrameId);
    else resumeSky();
  });
  window.addEventListener('pageshow',resumeSky);
  function stopSky(){
    skyActive=false;fountainLeft=0;
    cancelAnimationFrame(skyFrameId);
    skyRockets=[];skyBursts=[];skySparks=[];skyLanterns=[];skyConfetti=[];skyDust=[];skyBlessings=[];
    if(skyCanvas){
      skyCanvas.width=skyCanvas.height=1;
      skyWidth=skyHeight=0;
    }
  }

  function resetMachine(){
    machine.classList.remove('spinning');
    machine.style.removeProperty('transform');
    crank.style.removeProperty('transform');
  }
  function stop(){
    serial++;cancelAnimationFrame(frameId);
    resetMachine();
    ctx.clearRect(0,0,width,height);
  }
  return {spin,celebrate,stop,startSky,burstSky,burstAt,burstBlessing,setBlessings,stopSky,setReducedMotion};
}
