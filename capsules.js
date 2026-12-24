// Coordinates match the painted glass chamber. Each capsule has a fixed radius
// and is solved at 120 Hz so it can't tunnel through a neighbour on a slow frame.
function toyEngine(machine, tank, canvas) {
  'use strict';
  const t=tank.getContext('2d'),ctx=canvas.getContext('2d');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const mix=(a,b,u)=>a+(b-a)*u;
  const rand=(a,b)=>mix(a,b,Math.random());
  const unit=u=>Math.min(1,Math.max(u,0));
  const tau=Math.PI*2;
  const colors=[
    ['#ff8a52','#f42e28','#af0415'], ['#fff67b','#ffbf0f','#ec6106'],
    ['#83fff3','#01c4ba','#07768f'], ['#ffafd4','#ff548a','#c3196c'],
    ['#d9c7ff','#a27eff','#6431bd'], ['#fff99f','#ffbb16','#e45509']
  ];
  const flakes=['#ffb413','#f33c36','#2ccbc3','#fff2a3','#f76b95','#f8f7eb'];
  const crank=machine.querySelector('.crank');
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  let width,height,scale,frameId,serial=0;
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight;
    scale=Math.min(devicePixelRatio||1,2,Math.sqrt(2500000/(width*height)));
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
  }
  resize();window.addEventListener('resize',resize);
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
    const palette=colors[index];
    c.save(); c.translate(x,y); c.rotate(angle);
    for(let half=0;half<2;half++){
      c.save();c.translate((half?1:-1)*gap*.22,half?gap:-gap);c.rotate(gap/r*(half?.39:-.52));
      c.beginPath();c.arc(0,0,r,half?0:Math.PI,half?Math.PI:tau);
      c.bezierCurveTo((half?-1:1)*r,r*.24,(half?1:-1)*r,r*.24,(half?1:-1)*r,0);
      c.closePath();c.clip();
      const g=c.createRadialGradient(-r*.31,-r*.53,.02*r,0,0,1.06*r);
      const paint=half?['#fffefe','#fff5d4','#d9ae7e']:palette;
      g.addColorStop(0,paint[0]);g.addColorStop(.58,paint[1]);g.addColorStop(.935,paint[2]);g.addColorStop(1,paint[0]);
      c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);
      c.beginPath();c.ellipse(0,0,r,r*.18,0,0,Math.PI);
      c.lineWidth=.054*r;c.strokeStyle=half?'#a4502166':'#fffbdfbd';c.stroke();
      if(!half){
        c.fillStyle='#ffffffaf';c.beginPath();c.ellipse(-r*.44,-r*.65,.27*r,.105*r,-.59,0,tau);c.fill();
        c.fillStyle='#fffde9f0';star(c,.05*r,-.29*r,.29*r);
      }else{
        c.fillStyle='#ffffffc0';c.beginPath();c.ellipse(r*.39,.44*r,.22*r,.056*r,-.41,0,tau);c.fill();
      }
      c.restore();
    }
    c.restore();
  }
  const balls=Array.from({length:15},(_,i)=>({
    x:145+i%6*132+(i>11?110:0),y:290-Math.floor(i/6)*136,r:rand(60,68),angle:rand(-1.3,1.3),
    id:[1,0,2,3,1,4,2,4,1,0,2,3,0,3,1][i],vx:rand(-50,50),vy:0,omega:0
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
        if(a.x<edge||a.x>956-edge){a.x=clamp(a.x,edge,956-edge);a.vx*=-.59}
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
    t.clearRect(0,0,956,380);t.save();
    t.beginPath();t.moveTo(119,11);t.lineTo(830,11);t.bezierCurveTo(921,12,958,310,874,370);
    t.lineTo(83,370);t.bezierCurveTo(0,303,34,51,119,11);t.closePath();t.clip();
    for(let i=0;i<8;i++)shell(t,88+i*111,248+(i%3)*29,59,i*.8,(i+1)%5);
    t.fillStyle='#00233155';t.fillRect(0,0,956,380);
    for(const b of balls){
      t.fillStyle='#00382a70';t.beginPath();t.arc(b.x+4,b.y+7,b.r*1.035,0,tau);t.fill();
      shell(t,b.x,b.y,b.r,b.angle,b.id);
    }
    const g=t.createLinearGradient(0,320,0,378);g.addColorStop(0,'#0d254000');g.addColorStop(1,'#48281475');
    t.fillStyle=g;t.fillRect(0,314,956,66);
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
    let shake2=false,clicked=false,bank=0;
    shake(1.12);
    animate(1660,(s,dt)=>{
      if(!shake2&&s>.44){shake(.82);shake2=true}
      bank+=dt;
      while(bank>=1/120){advance(1/120);bank-=1/120}
      drawTank();
      crank.style.transform='rotate('+(-35+720*(1-(1-unit(s/.99))**2.2))+'deg)';
      if(s<.72)return;
      const m=machine.getBoundingClientRect();
      const r0=m.width*.085, slot=m.left+m.width*.346, base=m.top+m.height*.91;
      const v=unit((s-.72)/.32);
      if(v===1&&!clicked){clicked=true;onDrop()}
      const u=unit((s-1.04)/.47),lift=u*u*(3-2*u);
      const r=mix(r0,Math.min(width*.191,height*.138),lift);
      const x=mix(slot,width/2,lift);
      const y=mix(base-r0-m.height*.183*(1-v*v),height*.46,lift)-Math.sin(u*Math.PI)*height*.105;
      const gap=unit((s-1.45)/.21);
      if(v<1){
        ctx.save();ctx.beginPath();ctx.rect(slot-r0*1.23,m.top+m.height*.775,r0*2.46,m.height*.139);ctx.clip();
      }
      ctx.globalAlpha=1-gap**3;
      shell(ctx,x,y,r,v*1.7+u*(tau-1.7),index,r*1.75*gap**2);
      ctx.globalAlpha=1;
      if(v<1)ctx.restore();
    },()=>{
      crank.style.removeProperty('transform');
      for(let i=0;i<90;i++)advance(1/120);
      drawTank();done();
    });
  }
  function celebrate(big) {
    if(motion.matches)return;
    const unitSize=Math.min(width,height);
    const flecks=Array.from({length:big?107:54},(_,i)=>{
      const a=rand(0,tau),r=rand(.32,.86)*unitSize;
      return {vx:Math.cos(a)*r,vy:Math.sin(a)*r-height*.35,spin:rand(4,12),color:flakes[i%6],size:rand(3,8),delay:rand(0,.18)};
    });
    const groups=Array.from({length:big?9:3},(_,i)=>({x:width*((i%2?.84:.16)+rand(-.09,.09)),y:height*rand(.14,.52),t:.15+i*.29,color:flakes[i%5],a:rand(0,4)}));
    animate(big?3900:2050,s=>{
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
    });
  }
  function stop(){serial++;cancelAnimationFrame(frameId);ctx.clearRect(0,0,width,height)}
  return {spin,celebrate,stop};
}
