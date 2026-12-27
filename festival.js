// Extra movements for the 64-beat show. The sky owns the only clock and
// animation loop. All positions are recomputed from beats and the visible field.
'use strict';
function festivalActs({c,glow,party,sheep,greeting,pair,shell,shows,lights}){
  const tau=2*Math.PI;
  const unit=t=>Math.max(0,Math.min(t,1));
  const gold='#ffb941',white='#fff4cf',mint='#54ffe2',pink='#ff689a';
  const wishes=['财运滚滚','夜夜好梦','好运连连','准点下班','爱有回音','万事胜意'];
  const hint=party.querySelector('.party-sub span');
  const original=hint.textContent;
  hint.textContent=' · 点小羊助兴';
  let width,field,origins,compact,cx,cy,radius,weight,centerShade,skyGlow;
  const solos=[];
  // Each solo launches from one sheep. Stagger the echoes on the opposite
  // side so the name of the blessing remains framed by the central bloom.
  for(let i=0;i<6;i++){
    const at=17+i*4;
    const solo=shell(at,.5,.42,.63,i,i);
    const echo=shell(at+.75,.5,.23,.79,(i+2)%6);
    const echo2=shell(at+1.65,.5,.66,.76,(i+3)%6);
    const echo3=shell(at+2.55,.5,.65,.66,i%2?0:1);
    solos.push({solo,echo,echo2,echo3});
  }
  // A cool interlude, rising lanterns, and a six-way launch into the finale.
  pair(40.5,.15,.38,.94,1,1);
  pair(42,.32,.24,.82,2,2,1);
  pair(43,.08,.6,.7,3,3);
  pair(44.5,.17,.21,.8,1,1);
  pair(46,.38,.36,.87,2,4,2,1.5);
  pair(47,.08,.52,.98,0,0);
  pair(48,.26,.17,.9,4,4,0);
  shell(49,.5,.33,1.17,6);
  pair(50.5,.14,.38,.93,5,5);
  pair(52,.27,.22,1.09,0,0,1);
  pair(53,.06,.51,.8,4,4);
  for(let i=0;i<6;i++)shell(55,.5,.42,.5,i,i,1.5+(i%3)*.22);
  pair(56,.11,.28,1.02,0,0,0,1.3);
  pair(57,.2,.72,.7,2,4);
  pair(58,.25,.14,.9,5,5,1);
  pair(59,.06,.45,.74,1,1);
  pair(60,.13,.63,1.12,6,6,2);
  pair(60,.29,.2,.8,4,2,1);
  pair(61,.18,.32,1.12,5,5,0);
  pair(62,.31,.29,1.23,0,0,1,1.4);
  pair(62.5,.09,.64,.9,2,4,0,1.4);
  shell(63,.5,.42,1.54,6,2,1.75);
  shell(63,.5,.42,.94,5,3,1.75);

  function layout(w,area,anchors,small){
    width=w;field=area;origins=anchors;compact=small;
    cx=w*.5;cy=area.y+area.height*.42;
    radius=Math.min(w*.396,area.height*.355,400);
    weight=Math.min(1.9,Math.max(.68,radius/163));
    centerShade=c.createRadialGradient(0,0,0,0,0,1);
    centerShade.addColorStop(0,'#080c32ef');
    centerShade.addColorStop(.55,'#0b1038ad');
    centerShade.addColorStop(1,'#11144800');
    skyGlow=c.createLinearGradient(0,0,0,area.y+area.height);
    skyGlow.addColorStop(0,'#001d50');
    skyGlow.addColorStop(.72,'#003b5b');
    skyGlow.addColorStop(1,'#091f4700');
    const wide=w>area.height*1.5;
    for(const [i,{solo,echo,echo2,echo3}] of solos.entries()){
      const side=i%2?1:-1;
      solo.x=.5+side*(wide ? .11:0);
      echo.x=.5-side*(wide ? .22:.37);
      echo2.x=.5+side*(wide ? .38:.4);
      echo.y=wide ? .33:.13;
      echo2.y=wide ? .59:.75;
      echo3.x=.5-side*(wide ? .32:.34);
      echo3.y=wide ? .65:.74;
    }
  }

  // Launch, land, answer the neighbour and take a bow. Translate the whole
  // mascot about its feet. The illuminated launch site stays on the ground.
  const lift=t=>t>0&&t<1?4*t*(1-t):0;
  function motion(i,b){
    const t=b-16-i*4;
    if(b<40)return lift(t/1.02)+.48*lift((t-1.08)/.72);
    if(b<48)return .7*lift((b-40-i*.44)/1.25)+.55*lift((b-44-(5-i)*.4)/1.24);
    if(b<54)return .46*lift((b-48-i*.6)/1.8);
    return .9*lift((b-54-Math.min(i,5-i)*.22)/1.1)+.76*lift((b-58-i*.36)/.94)
      +lift((b-61.35)/1.12)+.45*lift((b-62.6)/.85);
  }
  function dance(b){
    for(let i=0;i<sheep.length;i++){
      const hop=motion(i,b),dir=i<3?1:-1;
      const sway=Math.sin(Math.PI*b/2-i*.74);
      const bow=lift((b-52.7)/1.17);
      const tilt=sway*(b>=40&&b<54?7:3)+dir*(bow*15-hop*12);
      sheep[i].style.transform='translate('+sway*4+'%,'+(-hop*48+bow*6)+'%) rotate('+tilt+'deg)';
    }
  }
  function light(x,y,r,tint,alpha){
    c.globalAlpha=unit(alpha);
    c.drawImage(glow(tint),x-r,y-r,2*r,2*r);
  }
  function spark(x,y,r,tint,alpha,star=false){
    light(x,y,r*6,tint,alpha);
    c.fillStyle=white;
    c.fillRect(x-r*.54,y-r*.54,r*1.08,r*1.08);
    if(star){
      c.fillRect(x-r*4,y-.5,r*8,1);
      c.fillRect(x-.5,y-r*5.5,1,r*11);
    }
  }
  function footlights(b){
    for(let i=0;i<origins.length;i++){
      const hop=motion(i,b);
      const solo=unit(b-15.75-i*4)*unit(20-i*4-b);
      if(!hop&&!solo)continue;
      const {x,y}=origins[i],s=Math.min(84,width/6,field.height*.25)*.84;
      const tint=shows[i].colors[0];
      light(x,y,s*1.68,tint,.72*hop+.52*solo);
      for(let k=0;k<8;k++){
        const a=k*tau/8+b*1.8;
        spark(x+Math.sin(a)*s*.73,y+Math.cos(a)*s*.3-hop*s*.62,
          1.35*weight,tint,(hop+solo*.5)*(.68+.32*Math.cos(k+b*9)),k%4===1);
      }
    }
  }
  // One family of timed shells, six distinct trajectories. Particles fly
  // outwards, slow under drag and leave the outline as falling embers.
  function signature(b,lean){
    const index=Math.floor((b-16)/4),age=b-17-index*4;
    if(age<=0)return;
    const x=width*solos[index].solo.x,y=cy;
    const glowIn=unit(age*3.6),fade=glowIn*unit((3-age)*1.6);
    const fall=unit(age-1.88)**2;
    const R=radius*(1-Math.exp(-3.35*age));
    const turn=age*.26;
    const petals=index===0||index===5;
    const count=petals?(lean?192:compact?304:400):(lean?112:compact?160:240);
    const lastX=[],lastY=[];
    function bead(dx,dy,n,tint,power=1){
      const flicker=.72+.28*Math.cos(n*7.3+age*10);
      const drift=fall*(.26+.3*Math.sin(n*19));
      const px=x+R*(dx+drift*.18),py=y+R*(dy+fall*.58+drift);
      if(petals){
        const layer=n%2;
        if(n>1&&fall<.1){
          c.globalAlpha=fade*.4*(1-fall*10);c.lineWidth=weight;
          c.strokeStyle=tint;c.beginPath();c.moveTo(lastX[layer],lastY[layer]);c.lineTo(px,py);c.stroke();
        }
        lastX[layer]=px;lastY[layer]=py;
      }
      spark(px,py,weight*power*(1.12+.52*flicker),tint,fade*flicker,n%19===0&&flicker>.8);
      if(!lean&&n%3===0){
        // The slower sparks shed from the rim, briefly catching the light.
        const k=(age*.88+n*.414)%1;
        light(px-R*dx*k*.14,py+R*(k*k*.18-dy*k*.14),weight*4.5,tint,fade*(1-k)*.84);
      }
    }
    for(let n=0;n<count;n++){
      const a=tau*n/count;
      const layer=n%2;
      let r;
      switch(index){
        case 0: // Double golden dahlia
          r=layer ? .72+.28*Math.abs(Math.sin(6*a)) : .58+.18*Math.abs(Math.cos(6*a));
          bead(Math.cos(a+turn)*r,Math.sin(a+turn)*r,n,layer?gold:white,1.15);
          break;
        case 1: // A silver moon with a tilted lavender halo
          r=layer? .8:1;
          bead(Math.cos(a)*r,Math.sin(a)*r,n,layer?'#98d5ff':'#c19cff');
          break;
        case 2: { // Counter-rotating jade and amber orbits
          const u=Math.cos(a)*1.07,v=Math.sin(a)*.56,s=(layer?1:-1)*(.39+turn*.36);
          bead(u*Math.cos(s)-v*Math.sin(s),u*Math.sin(s)+v*Math.cos(s),n,layer?mint:'#ff9752');
          break;
        }
        case 3: { // Spiralling pinwheel
          const arm=n%8,f=n/count,t=arm*tau/8+f*1.25-age*.88;
          r=.42+.61*f;
          bead(r*Math.cos(t),r*Math.sin(t),n,layer?'#60ffe3':'#c3ff73',.48+f);
          break;
        }
        case 4: { // Two pink hearts
          r=layer? .83:1;
          const sy=13*Math.cos(a)-5*Math.cos(a*2)-2*Math.cos(a*3)-Math.cos(a*4);
          bead(Math.sin(a)**3*r,-(sy+1.4)/16*r,n,layer?'#ffb9d7':pink,1.12);
          break;
        }
        case 5: // Layered scarlet peony
          r=layer? .81+.2*Math.cos(5*a):.645+.13*Math.sin(10*a);
          bead(Math.cos(a+turn)*r,Math.sin(a+turn)*r,n,layer?'#ff5135':gold,1.2);
          break;
      }
    }
    if(index===1){
      for(let i=0;i<46;i++){
        const a=i/45*Math.PI;
        bead(.76-Math.sin(a)*.36,-.67+Math.cos(a)*.28,i,white,1.25);
        bead(.76-Math.sin(a)*.21,-.67+Math.cos(a)*.28,i,gold,.88);
      }
    }
    if(index===2||index===3){
      for(let i=0;i<2;i++){
        for(let j=0;j<30;j++){
          const a=age*2.2+i*Math.PI-j*.032;
          bead(Math.cos(a)*.91,Math.sin(a)*.91,j,i?mint:gold,1.9-j*.06);
        }
      }
    }
  }

  // Cool, diagonal trails, then two answering comets thread a figure eight.
  function starRiver(b,lean){
    const age=b-39,fade=unit(age*.65)*unit((49-b)*.65);
    if(!fade)return;
    const H=field.height;
    c.fillStyle=skyGlow;c.globalAlpha=.73*fade;c.fillRect(0,0,width,field.y+H);
    const count=lean?22:compact?40:70;
    c.strokeStyle='#85eaff';
    for(let i=0;i<count;i++){
      const t=(age*.39+i*.618)%1;
      const x=width*((i*.236+1.14)%1.36)-t*H*.7;
      const y=field.y+H*(t*.95-.17+(i*.46)%.21);
      const alpha=Math.sin(Math.PI*t)*fade;
      const s=weight*(.65+(i%5)*.24);
      c.lineWidth=s;
      for(let j=0;j<6;j++){
        c.globalAlpha=alpha*(6-j)*.08;
        c.beginPath();c.moveTo(x+j*s*5,y-j*s*6.8);
        c.lineTo(x+(j+1)*s*5,y-(j+1)*s*6.8);c.stroke();
      }
      spark(x,y,s,mint,alpha,i%7===0);
    }
    for(const side of [-1,1]){
      for(let i=0;i<(lean?35:72);i++){
        const t=i/(lean?35:72);
        const u=(age-t*1.1)*Math.PI/3;
        const x=cx+side*width*.38*Math.cos(u),y=cy+H*.27*Math.sin(2*u);
        spark(x,y,weight*(2.8-2.2*t),side>0?'#5cddff':'#c495ff',fade*(1-t),i===0);
      }
    }
  }
  // Small paper lanterns are painted once, then drift upward at different
  // depths. Each has a cool rim, warm paper and a bright open base.
  function lanternLight(){
    const lamp=document.createElement('canvas');
    lamp.width=128;lamp.height=128;
    const p=lamp.getContext('2d');
    p.drawImage(glow('#ff792a'),0,0,128,128);
    const g=p.createLinearGradient(0,39,0,82);
    g.addColorStop(0,'#d7371c');g.addColorStop(.5,'#ff8030');g.addColorStop(1,'#fff3a1');
    p.fillStyle=g;p.beginPath();p.moveTo(47,45);
    p.quadraticCurveTo(64,37,81,45);p.lineTo(76,81);
    p.quadraticCurveTo(64,85,52,81);p.closePath();p.fill();
    p.fillStyle='#ffdb7d6b';p.beginPath();p.moveTo(47,45);p.lineTo(55,44);
    p.lineTo(58,82);p.lineTo(52,81);p.fill();
    p.fillStyle='#fffce6';p.beginPath();p.ellipse(64,81,12,2.6,0,0,tau);p.fill();
    p.drawImage(glow('#ffc445'),44,61,40,40);
    return lamp;
  }
  const lantern=lanternLight();
  function lanterns(b,lean){
    if(b<45||b>59)return;
    const count=lean?27:compact?42:72;
    const fade=unit((59-b)*.34);
    for(let i=0;i<count;i++){
      const t=(b-45-i%8*.74)/(9+(i%9)*.65);
      if(t<0||t>1)continue;
      const side=i%2?1:-1;
      const wave=Math.sin(t*5.3+i*3.8);
      const x=cx+side*width*(.04+.44*((i*.618)%1)+wave*.034);
      const y=field.y+field.height*(1.08-t*1.2);
      const r=weight*(10+41*(i/count)**3);
      c.save();
      c.globalAlpha=fade*unit(t*8)*unit((1-t)*5)*(.88+.12*Math.cos(i+b*4));
      c.translate(x,y);c.rotate(.14*wave);
      c.drawImage(lantern,-r,-r,r*2,r*2);
      c.restore();
    }
  }
  function background(b,lean){
    c.save();
    footlights(b);
    starRiver(b,lean);
    lanterns(b,lean);
    c.restore();
  }

  // The finale uses one sampled calligraphic glyph. Six showers spiral
  // in, gather on the strokes, then fall away when the last shells fire.
  const stamp=document.createElement('canvas');
  stamp.width=stamp.height=256;
  const brush=stamp.getContext('2d');
  brush.font='bold 216px KaiTi, "Kaiti SC", STKaiti, Lucky, serif';
  brush.textAlign='center';brush.textBaseline='middle';brush.fillStyle='#ffac31';
  brush.fillText('福',128,132);
  const mask=brush.getImageData(0,0,256,256).data,embers=[];
  for(let y=2;y<256;y+=4)for(let x=2;x<256;x+=4){
    if(mask[(y*256+x)*4+3]<90)continue;
    const a=embers.length%6*tau/6;
    embers.push({x:(x-128)/256,y:(y-128)/256,a,delay:Math.random()*.42,
      phase:Math.random()*tau,speed:.5+Math.random()});
  }
  function shade(x,y,rx,ry,opacity){
    c.save();c.globalAlpha=opacity;c.fillStyle=centerShade;
    c.translate(x,y);c.scale(rx,ry);c.fillRect(-1,-1,2,2);c.restore();
  }
  function fortune(b,lean){
    const fade=unit((b-54.5)*.7)*unit((63-b)*.9);
    const span=radius*1.54;
    shade(cx,cy,span*.82,span*.76,fade);
    c.globalAlpha=unit(b-55.9)*unit(62-b)*.58;
    c.drawImage(stamp,cx-span*.5,cy-span*.5,span,span);
    c.globalCompositeOperation='lighter';
    // A rotating halo of fine gold rays frames the calligraphy.
    const arc=unit((b-55.4)*.8)*unit(62.2-b);
    if(arc>0){
      const count=lean?72:144;
      for(let i=0;i<count;i++){
        const a=tau*i/count+(b-56)*.115;
        const dx=Math.cos(a)*span,dy=Math.sin(a)*span;
        const inner=.55,outer=inner+arc*(.1+.058*Math.cos(12*a)+.036*Math.cos(i*3));
        const intensity=.57+.43*Math.sin(b*5+i*.6);
        c.strokeStyle=gold;c.lineWidth=weight*.86;c.globalAlpha=arc*intensity*.66;
        c.beginPath();c.moveTo(cx+dx*inner,cy+dy*inner);c.lineTo(cx+dx*outer,cy+dy*outer);c.stroke();
        spark(cx+dx*outer,cy+dy*outer,weight*1.18,i%4?gold:white,intensity*arc,i%12===0);
      }
    }
    for(let i=0;i<embers.length;i+=lean?2:1){
      const p=embers[i];
      const t=unit((b-54.5-p.delay)/1.85);
      const sweep=(1-t)**2,fall=unit((b-61-p.delay)/1.65)**2;
      const a=p.a+sweep*3.5+p.phase*.055;
      const x=cx+span*(p.x*(1-sweep)+Math.cos(a)*sweep*.96+fall*.33*Math.cos(p.phase));
      const y=cy+span*(p.y*(1-sweep)+Math.sin(a)*sweep*.77+fall*p.speed*.66);
      const twinkle=.5+.5*Math.sin(p.phase+b*6);
      const size=Math.max(.36,span/256)*(.74+twinkle*.78)*(lean?1.24:1);
      const tint=t<.45?shows[i%6].colors[0]:i%4?gold:'#ff6032';
      spark(x,y,size,tint,fade*(.4+.54*twinkle),twinkle>.95&&i%8===0);
    }
  }
  function foreground(b,lean){
    c.save();
    if(b<40){
      const i=Math.floor((b-16)/4);
      const t=b-17-i*4,x=solos[i].solo.x*width;
      const alpha=unit(t*2.8)*unit((2.9-t)*2.2);
      c.globalCompositeOperation='lighter';
      signature(b,lean);
      c.globalCompositeOperation='source-over';
      shade(x,cy,radius*.91,radius*.53,alpha);
      if(greeting.textContent!==wishes[i]){
        greeting.textContent=wishes[i];greeting.style.color=lights[i];
      }
      greeting.style.left=(x-field.x)+'px';
      greeting.style.top=(cy-field.y)+'px';
      greeting.style.fontSize=Math.max(15,radius*.227)+'px';
      greeting.style.opacity=alpha;
      greeting.style.transform='translate(-50%,-50%) scale('+(.85+.15*alpha)+')';
    }else{
      greeting.style.opacity=0;
      if(b>54.5&&b<63)fortune(b,lean);
    }
    c.restore();
  }
  function finish(){hint.textContent=original}
  return {layout,dance,background,foreground,finish};
}
