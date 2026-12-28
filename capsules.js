// Some embedded browsers suspend frame callbacks on return from another app.
// Run the same scene clock from a timer only while visible frames are stalled.
function sceneClock(stall=100){
  let frame,watch,lastFrame,draw;
  function tick(timestamp){
    if(!draw)return;
    frame=window.requestAnimationFrame?.(tick);
    if(!document.hidden)draw(performance.now(),timestamp);
    // A long draw by itself isn't a missed animation callback.
    lastFrame=performance.now();
  }
  function check(){
    if(!draw)return;
    watch=null;
    const now=performance.now(),idle=now-lastFrame;
    if(document.hidden||idle<stall){
      watch=setTimeout(check,document.hidden?100:Math.max(6,stall-idle));
      return;
    }
    // Only pay for a full-rate timer while frame callbacks are missing.
    // Account for the draw itself, and always leave time for input.
    draw(now);
    if(draw&&watch===null){
      const cost=performance.now()-now;
      watch=setTimeout(check,Math.max(4,Math.ceil(1000/60-cost)));
    }
  }
  function stop(){
    window.cancelAnimationFrame?.(frame);
    clearTimeout(watch);
    draw=null;
  }
  function start(fn){
    stop();
    draw=fn;
    lastFrame=window.requestAnimationFrame?performance.now():-Infinity;
    frame=window.requestAnimationFrame?.(tick);
    watch=setTimeout(check,window.requestAnimationFrame?stall:17);
  }
  return {start,stop};
}

// Coordinates match the painted glass chamber. Each capsule has a fixed radius
// and is solved at 120 Hz so it can't tunnel through a neighbour on a slow frame.
function toyEngine(machine, tank, canvas) {
  'use strict';
  const TW=956,TH=380;
  const t=tank.getContext('2d'),ctx=canvas.getContext('2d');
  const mix=(a,b,u)=>a+(b-a)*u;
  const rand=(a,b)=>mix(a,b,Math.random());
  const unit=u=>Math.min(1,Math.max(u,0));
  const tau=Math.PI*2;
  // A second tap ramps the remaining spin into the shell-opening finish.
  // The per-frame cap keeps egg-out and shell-open phases visible on slow frames.
  const HURRY_RAMP=160;
  const HURRY_RATE=5;
  const HURRY_STEP=120;
  const DROP_HOLD=1040;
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
  const clock=sceneClock();
  let width,height,machineRect;
  let resizeFrame=0;
  let activeSpin=null;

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
  }
  function scheduleResize(){
    if(!resizeFrame)resizeFrame=window.requestAnimationFrame?.(resize)??setTimeout(resize,16);
  }
  resize();
  window.addEventListener('resize',scheduleResize);
  window.visualViewport?.addEventListener('resize',scheduleResize);
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(scheduleResize).observe(canvas);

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

  function animate(ms,render,done,maxStep=Infinity,session=null){
    let prev=performance.now(),elapsed=0;
    function tick(now) {
      const step=clamp(now-prev,0,maxStep);
      let advance=step;
      if(session?.hurried){
        const ramp=unit((now-session.hurriedAt)/HURRY_RAMP);
        advance=Math.min(HURRY_STEP,step*(1+(HURRY_RATE-1)*ramp*ramp*(3-2*ramp)));
        // Hold the exact egg-out frame for one tick so a hurried spin still
        // shows the capsule at the chute before it lifts and opens.
        if(elapsed<DROP_HOLD&&elapsed+advance>DROP_HOLD)advance=DROP_HOLD-elapsed;
      }
      elapsed=Math.min(ms,elapsed+advance);
      ctx.clearRect(0,0,width,height);render(elapsed/1000,Math.min(.066,step/1000));
      prev=now;
      if(elapsed>=ms){
        clock.stop();ctx.clearRect(0,0,width,height);done?.();
      }
    }
    clock.start(tick);
  }

  function hurrySpin(){
    if(!activeSpin||activeSpin.hurried)return false;
    activeSpin.hurried=true;
    activeSpin.hurriedAt=performance.now();
    return true;
  }

  function spin(index,onDrop,done){
    let shake2=false,shake3=false,clicked=false,bank=0;
    machineRect=machine.parentElement.getBoundingClientRect();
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
    const session={hurried:false,hurriedAt:0};
    activeSpin=session;
    let settled=false;
    animate(1680,(s,dt)=>{
      if(!shake2&&s>.34){shake(1.08);shake2=true}
      if(!shake3&&s>.66){shake(.72);shake3=true}
      // One clock for the cabinet, crank and physics. Settle before the
      // capsule leaves the chute, even if CSS animations are disabled.
      const amplitude=1-unit((s-.45)/.37);
      const tilt=Math.sin(s*tau/.34)*amplitude*3.3;
      machine.style.transform='rotate('+tilt+'deg)';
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
      if(settled)return;
      settled=true;
      if(activeSpin===session)activeSpin=null;
      resetMachine();
      for(let i=0;i<90;i++)advance(1/120);
      drawTank();done();
    },135,session);
  }

  function celebrate(big,theme=0) {
    activeSpin=null;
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
    animate(big?3900:2050,paint);
  }

  function resetMachine(){
    machine.classList.remove('spinning');
    machine.style.removeProperty('transform');
    crank.style.removeProperty('transform');
  }
  function stop(){
    activeSpin=null;
    clock.stop();
    resetMachine();
    ctx.clearRect(0,0,width,height);
  }
  return {spin,celebrate,stop,hurrySpin};
}
