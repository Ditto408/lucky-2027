// The score and the free-play sky share these effects and one animation clock.
'use strict';
function festivalActs({c,glow,party,sheep,shows,lights}){
  const tau=2*Math.PI;
  const unit=t=>Math.max(0,Math.min(t,1));
  const ease=t=>unit(t)**2*(3-2*unit(t));
  const gold='#ffb941',white='#fff4cf',mint='#54ffe2',pink='#ff689a';
  const wishes=['财运滚滚','夜夜好梦','好运连连','准点下班','爱有回音','万事胜意'];
  const hint=party.querySelector('.party-sub span'),original=hint.textContent;
  let width,field,origins,compact,short,cx,cy,radius,weight,centerShade,skyGlow;
  let greeting,actor,lead=-1;
  const solos=[];

  function begin(line,pair,shell){
    greeting=line;
    hint.textContent=' · 点小羊助兴';
    for(let i=0;i<6;i++){
      const at=17+i*4;
      // The sheep itself carries the fuse to the centre of the shell.
      const solo=shell(at,.5,.37,.64,i,i,0);
      const echo=shell(at+.64,.5,.24,.94,(i+2)%6);
      const echo2=shell(at+1.35,.5,.53,.74,(i+3)%6);
      const echo3=shell(at+2.3,.5,.65,.8,i%2?0:1);
      solos.push({solo,echo,echo2,echo3});
    }
    pair(40.5,.15,.38,.94,1,1);
    pair(42,.32,.24,.82,2,2,1);
    pair(43,.08,.6,.7,3,3);
    pair(44.5,.17,.21,.8,1,1);
    pair(46,.38,.36,.87,2,4,2,1.5);
    pair(47,.08,.52,.98,0,0);
    pair(48,.26,.17,.9,4,2,0);
    shell(49,.5,.33,1.17,6);
    pair(50.5,.14,.38,.93,5,5);
    pair(52,.27,.22,1.09,0,0,1);
    pair(53,.06,.51,.8,4,2);
    // Six fuses gather, then the colour travels from the centre outwards.
    shell(56,.5,.37,.88,6,2,0);
    pair(56.5,.32,.28,.8,1,4,1);
    pair(57,.17,.36,.98,2,2,0);
    pair(57.5,.055,.58,.7,5,5);
    pair(58.5,.23,.17,.96,4,1,0);
    pair(59.5,.1,.42,.92,0,0,2);
    shell(60,.5,.35,1.26,6,3,1.45);
    pair(60.5,.31,.18,.74,2,4,1);
    pair(61,.15,.23,1.12,5,5,0);
    pair(62,.22,.43,1.15,0,0,1,1.4);
    pair(62.5,.09,.56,.86,2,4,0,1.4);
    shell(63,.5,.34,1.5,6,2,1.75);
    shell(63,.5,.34,.98,5,3,1.75);
  }

  function layout(w,area,anchors,small){
    width=w;field=area;origins=anchors;compact=small;
    short=area.height<245&&w>area.height*2;
    cx=w*.5;cy=area.y+area.height*(short ? .44:w<area.height ? .405:.37);
    radius=Math.max(1,Math.min(w*(short ? .136:.396),area.height*(short ? .51:.338),400));
    weight=Math.min(1.9,Math.max(.72,radius/155));
    centerShade=c.createRadialGradient(0,0,0,0,0,1);
    centerShade.addColorStop(0,'#080c32ed');
    centerShade.addColorStop(.55,'#0b1038ab');
    centerShade.addColorStop(1,'#11144800');
    skyGlow=c.createLinearGradient(0,0,0,area.y+area.height);
    skyGlow.addColorStop(0,'#001d50');
    skyGlow.addColorStop(.72,'#003b5b');
    skyGlow.addColorStop(1,'#091f4700');
    const wide=w>area.height*1.5;
    for(const [i,{solo,echo,echo2,echo3}] of solos.entries()){
      const side=i%2?1:-1;
      solo.y=(cy-area.y)/Math.max(1,area.height);
      solo.x=.5+side*(short ? .123:wide ? .07:0);
      echo.x=.5-side*(short ? .33:wide ? .23:.38);
      echo2.x=.5+side*(wide ? .36:.41);
      echo.y=wide ? .34:.12;
      echo2.y=wide ? .43:.62;
      echo3.x=.5-side*(wide ? .36:.38);
      echo3.y=wide ? .62:.76;
    }
  }

  const lift=t=>t>0&&t<1?4*t*(1-t):0;
  function motion(i,b){
    if(b<40)return .72*lift(((b-16)%4-1.35-Math.abs(i-Math.floor((b-16)/4))*.17)/.93);
    if(b<48)return 1.45*lift((b-40-i*.42)/1.56)+1.22*lift((b-44-(5-i)*.4)/1.45);
    if(b<54)return .86*lift((b-48-i*.6)/1.95);
    return 1.12*lift((b-54-Math.min(i,5-i)*.25)/1.41)+.76*lift((b-56.7-i*.36)/1.12);
  }
  function chorus(i,b){
    const order=Math.min(i,5-i);
    const amount=ease((b-59.2-order*.18)/1.36)*ease((63.95-b)/1.14);
    const home=origins[i],space=short?width*.72:Math.min(width*.93,field.height*1.92);
    const size=Math.min(space/6.3,home.size*1.55);
    const x=(cx+space*(i-2.5)/6-home.x)*amount;
    const y=amount*(home.y-field.y-field.height*(.87-order*.087+.022*Math.sin(b*4+i)));
    return {x,y,scale:1+amount*(size/home.size-1),amount};
  }
  function dance(b){
    for(let i=0;i<sheep.length;i++){
      const hop=motion(i,b),dir=i<3?1:-1;
      const sway=Math.sin(Math.PI*b/2-i*.74),bow=lift((b-52.7)/1.17);
      const {x,y,scale,amount}=chorus(i,b);
      const tilt=sway*(b>=40?9:4)+dir*(bow*20-hop*13+amount*7);
      const home=origins[i];
      const angle=Math.abs(tilt)*tau/360;
      const edge=home.size*scale*.5*(Math.sin(angle)+Math.cos(angle))+2;
      const dx=Math.min(width-edge-home.x,Math.max(edge-home.x,x+home.size*sway*.04));
      sheep[i].style.transform='translate('+dx+'px,'+(-y)+'px) translateY('+(-hop*61+bow*8)+'%) rotate('+tilt+'deg) scale('+scale+')';
    }
  }

  // A single full-resolution sprite travels from its actual button. The
  // button stays in the layout so the row doesn't shuffle as each sheep flies.
  function land(){
    if(!actor)return;
    sheep[lead].classList.remove('in-flight');
    actor.remove();actor=null;lead=-1;
  }
  function soloist(i,t,x,y,r,lean){
    if(lead!==i){
      land();
      lead=i;
      actor=sheep[i].querySelector('.kitten').cloneNode(false);
      actor.classList.add('solo-sheep');
      actor.style.setProperty('--aura',shows[i].colors[0]+'85');
      party.append(actor);
      sheep[i].classList.add('in-flight');
    }
    const home=origins[i],side=i%2?1:-1;
    const u=unit(t/.96),v=unit((t-3.27)/.73);
    const travel=1-(1-u)**2.45-v*v;
    const beat=t-1;
    // Bank into the arc, hover for the downbeat and spring back to the clouds.
    const sway=[.045,.095,.13,.15,.055,.065][i]*Math.sin(beat*[4,2,3,3.6,3,5][i]);
    const bob=[.1,.036,.08,.06,.055,.12][i]*Math.sin(beat*[5,2.2,3.6,3.3,4,5.6][i]);
    const tilt=[-10,6,-14,16,9,13][i]*Math.sin(beat*3.6);
    const pos=home.x+(x-home.x)*travel+r*(sway*travel+side*.28*(lift(u)-lift(v)));
    const py=home.y+(y-home.y)*travel-r*(bob*travel+.29*lift(u)+.2*lift(v));
    const target=r*(1.04+.12*lift(beat*1.7)+.05*Math.cos(beat*4));
    const size=home.size+(target-home.size)*travel;
    const rot=side*24*(lift(u)-lift(v))+tilt*travel;
    const angle=Math.abs(rot)*tau/360;
    const edge=size*.5*(Math.sin(angle)+Math.cos(angle))+1;
    const px=Math.max(edge,Math.min(width-edge,pos));
    const span=(r*1.2)+'px';
    if(actor.style.width!==span)actor.style.width=span;
    actor.style.transform='translate3d('+(px-r*.6)+'px,'+(py-r*.6)+'px,0) rotate('+rot+'deg) scale('+size/(r*1.2)+')';
    const tone=shows[i].colors[0];
    light(px,py,size*1.19,tone,travel*.52);
    for(let n=0;n<(lean?18:32);n++){
      const a=n*2.4+t*1.2,d=size*(.52+.17*Math.cos(n+t*4));
      spark(px+Math.cos(a)*d,py+Math.sin(a)*d,weight*(1.35+.48*Math.cos(n)),
        n%2?gold:tone,travel*(.65+.35*Math.sin(n*6+t*9)),n%7===0);
    }
    // A comet tail follows the takeoff rather than a separate parallel rocket.
    if(u<1)for(let j=1;j<=28;j++){
      const q=Math.max(0,u-j*.014),a=1-(1-q)**2.45;
      const dx=home.x+(x-home.x)*a+r*side*.28*lift(q);
      const dy=home.y+(y-home.y)*a-r*.29*lift(q);
      spark(dx+Math.sin(j*7)*j*.35,dy,weight*(3-j*.078),tone,(1-j/29)*unit(q*5));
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
  function signature(index,age,x,y,size,lean){
    if(age<=0||age>=3||size<=0)return;
    const weight=Math.max(.56,Math.min(1.9,size/148));
    const glowIn=unit(age*3.6),fade=glowIn*unit((3-age)*1.6);
    const fall=unit(age-1.88)**2;
    const R=size*(1-Math.exp(-3.35*age));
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
      for(let i=0;i<32;i++){
        const a=i/31*Math.PI;
        bead(.76-Math.sin(a)*.36,-.67+Math.cos(a)*.28,i,white,.87);
        bead(.76-Math.sin(a)*.21,-.67+Math.cos(a)*.28,i,gold,.68);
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
  function starRiver(b,lean,soft=false){
    const age=b-39,fade=(soft ? .52:1)*unit(age*.65)*unit((49-b)*.65);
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
  function lanterns(b,lean,soft=false){
    if(b<45||b>59)return;
    const count=lean?27:compact?42:72;
    const fade=(soft ? .69:1)*unit((59-b)*.34);
    for(let i=0;i<count;i++){
      const t=(b-45-i%8*.74)/(9+(i%9)*.65);
      if(t<0||t>1)continue;
      const side=i%2?1:-1;
      const wave=Math.sin(t*5.3+i*3.8);
      const x=cx+side*width*((soft ? .21:.04)+(soft ? .27:.44)*((i*.618)%1)+wave*.034);
      const y=field.y+field.height*(1.08-t*1.2);
      const r=weight*(10+41*(i/count)**3);
      c.save();
      c.globalAlpha=fade*unit(t*8)*unit((1-t)*5)*(.88+.12*Math.cos(i+b*4));
      c.translate(x,y);c.rotate(.14*wave);
      c.drawImage(lantern,-r,-r,r*2,r*2);
      c.restore();
    }
  }
  // A closing canopy. Six coloured fuses blossom into two waves of
  // incandescent trails. The older wave rains down as the next opens.
  function canopy(b,lean){
    const H=field.height;
    if(b<54)return;
    const ry=H*.37;
    for(let i=0;i<6;i++){
      const p=unit((b-54-i*.06)/1.69);
      if(!p||p===1)continue;
      const start=origins[i],tone=shows[i].colors[0];
      for(let j=0;j<30;j++){
        const t=Math.max(0,p-j*.016);
        const x=start.x+(cx-start.x)*t+width*.15*Math.sin(t*Math.PI)*(i%2?1:-1);
        const y=start.y+(field.y+ry-start.y)*(1-(1-t)**1.8);
        spark(x,y,weight*(3.1-j*.092),tone,(1-j/30)*unit(t*8),!j);
      }
    }
    for(const at of [56,60]){
      const age=b-at;
      if(age<0||age>6)continue;
      const big=at===60;
      const fade=unit((6-age)*.64);
      const R=Math.min(width*(big ? .53:.4),H*(big ? .83:.61));
      const y=field.y+H*(big ? .35:.37);
      const count=short?44:lean?72:compact?102:164;
      light(cx,y,Math.min(R,width*.5),big?'#ff7d42':'#ff4d86',.8*unit(1-age));
      for(let i=0;i<count;i++){
        const a=tau*(i+.16*Math.cos(i*22))/count;
        const speed=.73+.24*Math.sin(i*78.63);
        const dx=R*Math.cos(a)*speed;
        const dy=Math.min(R,H*.43)*Math.sin(a)*speed;
        const phase=i*4.21;
        const fall=H*(.014+.008*Math.sin(i*18.7));
        const tint=i%4===0?(big?'#fff1c0':'#ba99ff'):big?'#ffb048':'#ff7c64';
        const span=Math.min(age,.53+age*.32);
        const parts=lean?5:9;
        c.strokeStyle=tint;
        c.lineWidth=weight*(.71+.21*Math.sin(phase));
        c.beginPath();
        for(let j=0;j<=parts;j++){
          const t=age-span*j/parts;
          const distance=1-Math.exp(-t*1.42);
          const x=cx+dx*distance+Math.sin(phase+t*2)*t*t*weight*.41;
          const py=y+dy*distance+fall*t*t;
          c.lineTo(x,py);
          if(j===0){
            const flicker=.66+.34*Math.sin(phase+b*14);
            const jewel=i%4===0?mint:i%4===1?pink:i%4===2?'#88afff':gold;
            spark(x,py,weight*1.75,age>1.15?jewel:tint,flicker*fade,i%11===0);
            // Secondary stars break off and open into small coloured florets.
            const dt=age-1.11-.36*Math.cos(phase);
            if(i%7===0&&dt>0&&dt<1.9){
              const size=radius*.27*(1-Math.exp(-dt*2.8));
              for(let k=0;k<12;k++){
                const ang=k*tau/12+phase;
                spark(x+size*Math.cos(ang),py+size*Math.sin(ang)+dt*dt*5,
                  1.23*weight,jewel,fade*unit((1.9-dt)*1.2),k===0);
              }
            }
          }else if(j%2){
            c.globalAlpha=fade*(1-j/parts)*(.5+.5*Math.cos(j*34+phase+t*23));
            c.fillStyle=white;c.fillRect(x+Math.sin(phase+j)*2,py,weight*1.4,weight*1.8);
          }
        }
        c.globalAlpha=fade*(.45+.19*Math.cos(phase+age*3))*unit(1.64-age*.23);
        c.stroke();
      }
    }
    for(let i=0;i<6;i++){
      const {x,y,amount}=chorus(i,b);
      if(amount)light(origins[i].x+x,origins[i].y-y,origins[i].size*1.58,lights[i],amount*.95);
    }
  }
  function background(b,lean){
    c.save();
    footlights(b);
    starRiver(b,lean);
    lanterns(b,lean);
    canopy(b,lean);
    c.restore();
  }

  function shade(x,y,rx,ry,opacity){
    c.save();c.globalAlpha=opacity;c.fillStyle=centerShade;
    c.translate(x,y);c.scale(rx,ry);c.fillRect(-1,-1,2,2);c.restore();
  }
  function foreground(b,lean){
    if(b>=40){
      greeting.style.opacity=0;land();return;
    }
    const i=Math.floor((b-16)/4),t=b-16-i*4;
    const x=solos[i].solo.x*width;
    const textX=short?width-x:x;
    const textY=short?cy:cy+radius*1.13;
    const fontSize=Math.max(14,Math.min(52,radius*(short ? .32:.226)));
    const alpha=ease((t-.91)*2.75)*ease((3.32-t)*2.65);
    c.save();c.globalCompositeOperation='lighter';
    signature(i,t-1,x,cy,radius,lean);
    soloist(i,t,x,cy,radius,lean);
    for(const side of [-1,1]){
      const offset=fontSize*(2.86+.34*alpha);
      spark(textX+side*offset,textY,weight*(1.66+.47*Math.sin(t*6)),lights[i],alpha,true);
    }
    c.restore();
    if(greeting.textContent!==wishes[i]){
      greeting.classList.add('solo-line');
      greeting.textContent=wishes[i];greeting.style.color=lights[i];
      greeting.style.setProperty('--flare',shows[i].colors[0]);
    }
    greeting.style.left=(textX-field.x)+'px';
    greeting.style.top=(textY-field.y)+'px';
    greeting.style.fontSize=fontSize+'px';
    greeting.style.opacity=alpha;
    greeting.style.transform='translate(-50%,-50%) scale('+(.83+.17*alpha)+')';
  }

  // Keep the ordinary sky alive in quieter waves between wishes.
  function night(b,lean){
    c.save();
    if(b<14)lanterns(45+b,lean,true);
    if(b>19&&b<29)starRiver(39+b-19,lean,true);
    c.restore();
  }
  function wish(item,t,lift,lean){
    if(!item.pattern||item.node.hidden)return;
    c.save();c.globalCompositeOperation='lighter';
    if(item.solo){
      const r=radius*.94;
      // Reprise the clicked sheep's entrance above its own full-length wish.
      const stay=item.life-.46;
      const stageTime=t<0?unit(1+t/.49):1+2.27*unit(t/stay)+.73*unit((t-stay)/.46);
      const y=field.y+field.height*.34;
      signature(item.id,stageTime-1,cx,y,r,lean);
      soloist(item.id,stageTime,cx,y,r,lean);
    }else if(t<2.38){
      const r=Math.min(item.radius*1.14,field.height*(item.featured ? .45:.275));
      const age=t*1.26+.04;
      signature(item.id,age,item.x,item.y-lift,r,lean);
      c.globalCompositeOperation='source-over';
      shade(item.x,item.y-lift,item.width*.8+20,item.height*1.2+12,
        .54*unit((t-.08)*4)*unit(3-age));
    }
    c.restore();
  }
  function finish(){
    land();
    solos.length=0;greeting=null;
    hint.textContent=original;
  }
  return {begin,layout,dance,background,foreground,night,wish,land,finish};
}
