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
  let greeting,actor,actorSpan,lead=-1,finalWish,portrait;
  const limited=(v,a,b)=>Math.max(a,Math.min(b,v));
  const lerp=(a,b,t)=>a+(b-a)*t;
  let lettersSettled=false;
  const bank=party.querySelector('.bank');
  const dancers=sheep.map(()=>({x:0,y:0,size:0,amount:0}));
  const solos=[];

  function begin(line,pair,shell){
    greeting=line;
    hint.textContent=' · 点小羊助兴';
    for(let i=0;i<6;i++){
      const at=17+i*4;
      // The sheep itself carries the fuse to the centre of the shell.
      const solo=shell(at,.5,.37,.64,i,i,0);
      const echo=shell(at+.7,.5,.24,.77,(i+2)%6);
      const echo2=shell(at+1.64,.5,.53,.62,(i+3)%6);
      const echo3=shell(at+2.75,.5,.65,.55,i%2?0:1);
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
    pair(52,.19,.25,.83,0,0,1);
    // Let the star form, then fan out from the centre in half-beats.
    shell(56,.5,.19,1.03,6,2,0);
    pair(56.5,.25,.21,.98,1,4,1);
    pair(57,.14,.46,.93,2,2,0);
    pair(57.5,.06,.57,.76,5,5);
    pair(58,.23,.18,1.02,4,1,0);
    pair(59,.09,.42,.88,3,3,1);
    // Three gold crowns on the downbeat, with colour between their
    // falling trails. The last volley continues as the sheep land.
    pair(60,.205,.22,1.2,0,0,0,1.45);
    shell(60,.5,.17,1.3,6,3,1.45);
    pair(60.5,.31,.19,.85,2,4,1);
    pair(61,.085,.47,.95,5,5,0);
    pair(62,.2,.23,1.17,0,0,1,1.4);
    pair(63,.09,.45,.94,2,4,0,1.4);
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
    portrait=compose();
    if(finalWish)placeTitle();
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
  // Ease both ends of a gesture so a resting pose has no residual velocity.
  const arc=t=>t>0&&t<1?Math.sin(Math.PI*t)**2:0;
  function motion(i,b){
    if(b<40)return .72*lift(((b-16)%4-1.35-Math.abs(i-Math.floor((b-16)/4))*.17)/.93);
    if(b<48)return 1.28*lift((b-40-i*.42)/1.56)+1.08*lift((b-44-(5-i)*.4)/1.45);
    if(b<51.8)return .65*lift((b-48-i*.4)/1.55);
    return .9*lift((b-52.15-Math.min(i,5-i)*.5)/1.03);
  }

  // A close group portrait on phones, one continuous arc on wide screens.
  // Stage coordinates are independent of CSS transforms on the buttons.
  function compose(){
    const H=field.height;
    const twoRows=width<H*1.16&&!short;
    const span=short?Math.min(width*.82,H*3.66):Math.min(width*.92,H*2);
    const size=twoRows?Math.min(width*.292,H*.233):span/6.04;
    const font=Math.max(15,Math.min(width*.105,H*(short ? .184:.13),82));
    const baseline=field.y+H*(short ? .185:twoRows ? .342:.39);
    const starY=field.y+H*(short ? .20:twoRows ? .162:.155);
    const places=origins.map((home,i)=>{
      const col=Math.floor(i/2)-1,front=i%2===1;
      if(twoRows){
        const offset=col*size*(front ? 1.01:1.075);
        const base=front ? .822:.595;
        return {x:cx+offset+(front?1:-1)*size*.038,
          y:field.y+H*base+size*(col===0?(front ? .116:-.115):.008),
          size:size*(front?1.06:.98)};
      }
      const rim=Math.abs(i-2.5)/2.5;
      return {x:cx+(i-2.5)*span/6,
        y:field.y+H*((short ? .72:.708)+rim*rim*(short ? .068:.1)),
        size:size*(1-.055*rim)};
    });
    return {places,font,baseline,starY,twoRows};
  }

  function dance(b,rest=false){
    const idle=rest?0:1;
    const gathering=b>53.5&&b<63.2;
    party.classList.toggle('giving',gathering);
    const together=ease((b-54.8)/2.4)*ease((64-b)/1.18);
    if(together>0||bank.style.transform){
      bank.style.transform=together?'scaleY('+(1+(portrait.twoRows ? .32:.18)*together)+')':'';
    }
    for(let i=0;i<sheep.length;i++){
      const home=origins[i],spot=portrait.places[i],pair=Math.min(i,5-i);
      const dir=i<3?1:-1;
      // On a phone the back row needs to clear the front row before
      // they spread sideways. Reverse that order on the way home.
      const front=portrait.twoRows&&i%2===1;
      const enter=portrait.twoRows?54.36+(front ? .88:0)+Math.floor(i/2)*.1:54.55+pair*.32;
      const exit=portrait.twoRows?(front?62.39:62.98):62.65+pair*.12;
      const up=unit((b-enter)/(front?1.58:1.85)),down=unit((b-exit)/(front?1.06:63.98-exit));
      const amount=ease(up)*(1-ease(down));
      const hop=motion(i,b);
      const sway=Math.sin(Math.PI*b/2-i*.74);
      // All six lean in and take one bow.
      const bow=arc((b-57.44-pair*.12)/1.44);
      const bounce=arc((b-59.69-pair*.13)/1.58);
      const size=home.size+(spot.size-home.size)*amount;
      const turn=dir*(-10*lift(up)+7*lift(down)+amount*(4+9*bow-4*bounce)-hop*12);
      const tilt=sway*(b>=40?7:4)*(1-amount*.8)*idle+turn;
      const angle=Math.abs(tilt)*tau/360;
      const edge=size*.5*(Math.sin(angle)+Math.cos(angle))+2;
      const x=home.x+(spot.x-home.x)*amount+size*.025*sway*idle;
      const y=home.y+(spot.y-home.y)*amount-size*(.58*hop+.16*lift(up)+.12*bounce-.078*bow);
      const px=Math.min(width-edge,Math.max(edge,x));
      const el=sheep[i];
      el.style.transform='translate('+(px-home.x)+'px,'+(y-home.y)+'px) rotate('+tilt+'deg) scale('+size/home.size+')';
      const pose=dancers[i];
      el.style.zIndex=amount&&front?'1':'';
      pose.x=px;pose.y=y;pose.size=size;pose.amount=amount;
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
      actorSpan=0;
      actor=sheep[i].querySelector('.kitten').cloneNode(false);
      actor.classList.add('solo-sheep');
      actor.style.setProperty('--aura',shows[i].colors[0]+'85');
      party.append(actor);
      sheep[i].classList.add('in-flight');
    }
    const point=pose(i,t,x,y,r);
    const span=r*1.3;
    if(actorSpan!==span){actor.style.width=span+'px';actorSpan=span}
    actor.style.transform='translate3d('+(point.x-span/2)+'px,'+(point.y-span/2)+'px,0) rotate('+point.turn+'deg) scale('+point.size/span+')';
    const tone=shows[i].colors[0];
    if(t<1.37||t>3.3){
      const n=lean?16:25;
      const tail=t<1.37?unit((1.37-t)*3):unit((t-3.3)*5)*unit((4-t)*5);
      for(let j=1;j<n;j++){
        const q=j/n,then=t-q*.44;
        if(then<=0)break;
        const dot=pose(i,then,x,y,r);
        const dx=dot.x+Math.sin(j*7)*q*8;
        const dy=dot.y+q*q*10;
        spark(dx,dy,weight*(3-2.45*q),tone,(1-q)*tail,j%9===0);
      }
    }
    flourish(i,t,point,r,lean);
  }

  // One four-beat solo. Sample the same path for the live sheep and its
  // wake so the trail follows sharp turns even when a frame is dropped.
  function pose(i,t,x,y,r){
    const home=origins[i];
    const u=unit(t),v=unit((t-3.3)/.7),hold=unit((t-1)/2.3);
    const rest=ease((t-.74)/.37)*(1-ease(v));
    let p,dx=0,dy=0,turn=0,zoom=1;
    switch(i){
      case 0: { // A wind-up, a spring off the coins and two catches.
        const jump=unit((t-.13)/.87),wind=lift(t/.15);
        const catch1=lift((t-1.04)/.82),catch2=lift((t-1.94)/.68);
        p=1-(1-jump)**2.5-v*v;
        dx=.25*lift(jump)-.08*catch1+.08*catch2;
        dy=.1*wind-.33*lift(jump)-.18*catch1-.12*catch2;
        turn=-13*wind+17*lift(jump)-12*catch1+12*catch2+17*lift(v);
        zoom=1+.15*(catch1+catch2)-.1*wind;
        break;
      }
      case 1: { // A slow climb on a drifting pillow, then a pendulum.
        const swing=Math.sin(t*2.32-.48);
        p=ease(u)-ease(v);
        dx=.42*lift(u)+p*.16*swing-.36*lift(v);
        dy=-.12*lift(u)+.072*p*Math.cos(t*3-.5);
        turn=p*(12*swing-4)+9*lift(u)-10*lift(v);
        zoom=1+.047*Math.sin(t*3)*p;
        break;
      }
      case 2: { // One broad swim. The body and the koi float on the same wave.
        const phase=(t-1.82)*2.14,swim=Math.sin(phase),crest=Math.cos(phase);
        p=ease(u)-ease(v);
        dx=.35*Math.sin(u*tau)*arc(u)+.145*rest*swim-.28*arc(v);
        dy=-.195*arc(u)-.065*rest*crest+.055*arc(v);
        turn=-17*arc(u)+9*rest*crest+18*arc(v);
        zoom=1+.032*rest*crest;
        break;
      }
      case 3: { // Dash in, brake once, then catch a breath while the wish is read.
        const run=unit((t-.05)/.9),stride=arc(run),brake=arc((t-.68)/1.02);
        const breath=arc((t-1.55)/1.72);
        p=ease(run)-ease(v);
        dx=-.38*stride+.19*brake-.055*breath+.26*arc(v);
        dy=-.15*stride+.042*brake-.063*breath;
        turn=-19*stride+12*brake-5*breath+17*arc(v);
        zoom=1-.034*brake+.036*breath;
        break;
      }
      case 4: { // Peek in, lean close, two little heartbeats.
        const pulse=lift((t-1.08)/.48)+.8*lift((t-1.63)/.51)+.58*lift((t-2.51)/.57);
        p=ease(u)-ease(v);
        dx=-.46*lift(u)+.1*rest*Math.sin(hold*tau)+.26*lift(v);
        dy=-.16*lift(u)-.06*pulse;
        turn=-23*lift(u)+12*rest*Math.sin(hold*tau+.7)-13*lift(v);
        zoom=1+.23*pulse;
        break;
      }
      case 5: { // Lion dance: crouch, high vault, bow twice to the crowd.
        const wind=lift(t/.23),jump=unit((t-.2)/.8);
        const bow=lift((t-1.16)/.57),answer=lift((t-2.14)/.61);
        p=1-(1-jump)**2.15-v*v;
        dx=-.25*lift(jump)+.14*(bow-answer);
        dy=.12*wind-.42*lift(jump)+.14*(bow+answer)-.18*lift((t-1.71)/.43)-.17*lift(v);
        turn=16*wind-27*lift(jump)+19*bow-19*answer-22*lift(v);
        zoom=1+.14*lift(jump)+.12*lift((t-1.71)/.43)-.12*wind;
        break;
      }
    }
    const size=(home.size+(r*1.055-home.size)*p)*zoom;
    const angle=Math.abs(turn)*tau/360;
    const edge=size*.5*(Math.sin(angle)+Math.cos(angle))+1;
    const px=home.x+(x-home.x)*p+r*dx;
    const py=home.y+(y-home.y)*p+r*dy;
    return {x:Math.max(edge,Math.min(width-edge,px)),y:Math.max(edge,py),size,turn,p};
  }

  // Tiny hand-painted props. Only their paths, light and spin change per frame.
  function ornament(kind){
    const art=document.createElement('canvas');
    art.width=art.height=64;
    const pen=art.getContext('2d');
    pen.translate(32,32);
    const coin=kind==='coin',heart=kind==='heart';
    const paint=pen.createLinearGradient(-8,-23,10,23);
    paint.addColorStop(0,coin?'#fff7a2':heart?'#ffc6d2':'#fffde7');
    paint.addColorStop(.38,coin?'#ffca35':heart?'#ff7498':'#ffe391');
    paint.addColorStop(1,coin?'#ef780c':heart?'#ee255d':'#ffae48');
    pen.fillStyle=paint;
    pen.strokeStyle=coin?'#ff9b12':heart?'#ffb5cb':'#fffbd2';pen.lineWidth=2;
    pen.beginPath();
    if(coin){
      pen.arc(0,0,26,0,tau);
      pen.fill();pen.stroke();
      pen.beginPath();pen.arc(0,0,20,0,tau);
      pen.strokeStyle='#fff5aa';pen.stroke();
      pen.fillStyle='#d27014';pen.fillRect(-7,-7,14,14);
      pen.strokeRect(-7,-7,14,14);
    }else{
      if(heart){
        pen.moveTo(0,25);
        pen.bezierCurveTo(-45,-5,-20,-36,0,-16);
        pen.bezierCurveTo(20,-36,45,-5,0,25);
      }else{
        for(let k=0;k<10;k++){
          const a=tau*(k/10-.25),r=k%2?13:26;
          pen.lineTo(Math.cos(a)*r,Math.sin(a)*r);
        }
      }
      pen.closePath();pen.fill();pen.stroke();
    }
    pen.fillStyle='#fffbd8';pen.beginPath();
    pen.ellipse(-11,-13,5,2.8,-.55,0,tau);pen.fill();
    return art;
  }
  const coin=ornament('coin'),heart=ornament('heart'),star=ornament('star');
  function charm(art,x,y,s,tilt,alpha,spin=1){
    c.save();c.globalCompositeOperation='source-over';
    c.globalAlpha=unit(alpha);c.translate(x,y);c.rotate(tilt);
    c.drawImage(art,-s*spin,-s,s*spin*2,s*2);c.restore();
  }
  function flourish(i,t,point,r,lean){
    const {x,y,size,p}=point;
    const power=unit(t*3)*unit((3.72-t)*3);
    if(!power)return;
    const tone=shows[i].colors[0];
    light(x,y,size*1.14,tone,p*.48);
    const count=lean?6:9;
    if(i===0||i===4){
      // Coins rise from the treasure bowl. Hearts float up in pairs.
      const rich=i===0;
      for(let j=0;j<count;j++){
        const side=j%2?1:-1;
        const age=(t*(rich ? .87:.62)+j*.618)%1;
        const alpha=power*unit(age*6)*unit((1-age)*5);
        const px=x+side*size*(.28+age*(.43+.09*Math.cos(j*17)));
        const py=y+size*(rich ? .18-2.95*age+3.18*age*age:.32-age*1.22);
        const s=size*(.058+.043*(j%3)/2);
        const spin=rich ? .18+.82*Math.abs(Math.cos(j+t*6)) : 1;
        light(px,py,s*2,rich?gold:pink,alpha*.69);
        charm(rich?coin:heart,px,py,s,side*(rich?t*2:.25+.23*Math.sin(t*4+j)),alpha,spin);
      }
    }else if(i===1){
      for(let j=0;j<5;j++){
        const a=j*tau/5+t*.79;
        const phase=.67+.33*Math.cos(t*4+j);
        const px=x+size*Math.cos(a)*.63,py=y+size*Math.sin(a)*.48;
        light(px,py,size*.21,'#e5c2ff',phase*power);
        charm(star,px,py,size*.092*phase,a*.5,power);
      }
    }else if(i===2){
      // Twin wake rings and buoyant droplets follow the koi.
      for(let j=0;j<2;j++){
        const age=(t*.68+j*.5)%1;
        c.globalAlpha=power*(1-age)*.68;c.strokeStyle=mint;c.lineWidth=weight*1.6;
        c.beginPath();c.ellipse(x,y+size*.36,size*(.28+.44*age),size*(.048+.078*age),-.09,0,tau);c.stroke();
      }
      for(let j=0;j<count;j++){
        const a=(t*.58+j*.618)%1;
        const px=x+(j%2?1:-1)*size*(.39+.37*a),py=y+size*(.43-a*(.77+.29*Math.cos(9*j)));
        const s=size*(.016+.019*(j%3)/2);
        light(px,py,s*2.3,mint,power*.7);
        c.globalAlpha=power*Math.sin(a*Math.PI);c.strokeStyle='#aaffff';c.lineWidth=weight;
        c.beginPath();c.arc(px,py,s,0,tau);c.stroke();
        c.fillStyle=white;c.fillRect(px-s*.42,py-s*.58,s*.55,s*.55);
      }
    }else if(i===3){
      // Speed lines settle with the feet. A single glint catches the glasses.
      const rush=1-ease((t-.78)/.84);
      for(let j=0;rush&&j<count;j++){
        const a=(t*1.18+j*.62)%1;
        const py=y+size*(j/count-.44)*.92,px=x-size*(.22+a*.46);
        c.strokeStyle=j%2?'#91ffe5':'#fff7b0';c.lineWidth=weight*(1+j%3*.55);
        c.globalAlpha=power*rush*Math.sin(a*Math.PI)*.8;
        c.beginPath();c.moveTo(px,py);c.lineTo(px-size*(.08+a*.26),py+size*.025);c.stroke();
      }
      const glint=arc((t-1.62)/1.06);
      if(glint){
        const px=x+size*.19,py=y-size*.22;
        light(px,py,size*.19,gold,glint*.74);
        charm(star,px,py,size*.085*glint,t*.58,glint);
      }
    }else{
      for(const side of [-1,1]){
        for(let j=0;j<2;j++){
          c.strokeStyle=j?'#ffca57':'#ff4733';
          c.lineWidth=weight*(j?1.7:4);c.globalAlpha=power*.86;
          c.beginPath();
          for(let k=0;k<=18;k++){
            const u=k/18,a=t*6-u*6+side*.61;
            c.lineTo(x+side*size*(.25+.55*u+.1*Math.sin(a)),y+size*(.04+.41*u+.18*Math.cos(a)+.045*j));
          }
          c.stroke();
        }
      }
      for(let j=0;j<count;j++){
        const a=(j*.61+t*.84)%1;
        charm(star,x+size*Math.cos(j*4)*.63,y+size*(.58-a*1.37),size*.043,t*5+j,power*Math.sin(a*Math.PI));
      }
    }
  }

  // Free-play wish motifs stay round and organic around the phrase. A soft
  // local shade in wish() keeps text readable without stretching the shapes.
  function light(x,y,r,tint,alpha){
    c.globalAlpha=unit(alpha);
    if(alpha<=0)return;
    c.drawImage(glow(tint),x-r,y-r,2*r,2*r);
  }
  // Glow and hot core share one cached sprite so dense motifs issue one draw per spark.
  const sparkStamps=new Map();
  function sparkStamp(tint){
    let stamp=sparkStamps.get(tint);
    if(stamp)return stamp;
    stamp=document.createElement('canvas');stamp.width=stamp.height=64;
    const pen=stamp.getContext('2d');
    pen.drawImage(glow(tint),0,0,64,64);
    pen.fillStyle=white;
    const core=64*1.08/12;
    pen.fillRect(32-core/2,32-core/2,core,core);
    sparkStamps.set(tint,stamp);
    return stamp;
  }
  function spark(x,y,r,tint,alpha,star=false){
    if(alpha<=0)return;
    c.globalAlpha=unit(alpha);
    const span=r*6;
    c.drawImage(sparkStamp(tint),x-span,y-span,span*2,span*2);
    if(star){
      c.fillStyle=white;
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
  // Ray directions and shimmer phases don't change with the age of a shell.
  // Keep normalised coordinates so these tables also survive rotation.
  const raySets=new Map();
  const jewels=[mint,pink,'#88afff',gold];
  function canopyRays(count){
    if(raySets.has(count))return raySets.get(count);
    const rays=Array.from({length:count},(_,i)=>{
      const a=tau*(i+.16*Math.cos(i*22))/count;
      const speed=.73+.24*Math.sin(i*78.63),phase=i*4.21;
      const sin=Math.sin(phase),cos=Math.cos(phase);
      return {x:Math.cos(a)*speed,y:Math.sin(a)*speed,phase,sin,cos,
        fall:.014+.008*Math.sin(i*18.7),width:.71+.21*sin,
        delay:.36*cos,jewel:jewels[i%4]};
    });
    raySets.set(count,rays);
    return rays;
  }
  // Every ray in a wave samples the same ten instants (six in light mode).
  const samples=Array.from({length:10},(_,j)=>({
    t2:0,distance:0,swayX:0,swayY:0,glintX:0,glintY:0,
    jitterX:2*Math.cos(j),jitterY:2*Math.sin(j)
  }));
  const waves=[
    {at:56,colors:['#ff4d86','#ba99ff','#ff7c64']},
    {at:60,colors:['#ff7d42','#fff1c0','#ffb048']}
  ];
  const cloudColors=['#ffbf7d','#fff1be'],starColors=['#ffb02d','#ffe79a'];
  const finaleColors=[...cloudColors,...starColors,...waves[0].colors,...jewels,...waves[1].colors];
  let warmed=0;
  // A closing canopy. Six coloured fuses blossom into two waves of
  // incandescent trails. The older wave rains down as the next opens.
  function canopy(b,lean){
    const H=field.height;
    const count=short?44:lean?72:compact?102:164;
    if(b<56){
      // Spread first-use bitmap creation over the approach to the finale.
      if(b>=50&&warmed<=finaleColors.length){
        if(warmed<finaleColors.length)glow(finaleColors[warmed]);
        else canopyRays(count);
        warmed++;
      }
      return;
    }
    for(const {at,colors} of waves){
      const age=b-at;
      if(age<0||age>6)continue;
      const big=at===60;
      const fade=unit((6-age)*.64);
      const R=Math.min(width*(big ? .56:.45),H*(big ? .91:.66));
      const y=field.y+H*(big ? .35:.27);
      const floretStep=big&&!lean?5:7;
      const rays=canopyRays(count),parts=lean?5:9;
      const span=Math.min(age,.53+age*(big ? .46:.32));
      for(let j=0;j<=parts;j++){
        // Rotate a shared sample by each ray's phase in the inner loop.
        const s=samples[j],t=age-span*j/parts;
        s.t2=t*t;
        s.distance=1-Math.exp(-t*1.42);
        const sway=s.t2*weight*.41;
        s.swayX=sway*Math.cos(t*2);
        s.swayY=sway*Math.sin(t*2);
        if(j%2&&j<parts){
          s.glintX=Math.cos(j*34+t*23);
          s.glintY=Math.sin(j*34+t*23);
        }
      }
      light(cx,y,Math.min(R,width*.5),colors[0],.8*unit(1-age));
      let lastColor;
      for(let i=0;i<count;i++){
        const ray=rays[i],phase=ray.phase;
        const dx=R*ray.x,dy=Math.min(R,H*.43)*ray.y,fall=H*ray.fall;
        const tint=i%4===0?colors[1]:colors[2];
        if(lastColor!==tint)c.strokeStyle=lastColor=tint;
        c.lineWidth=weight*ray.width;
        c.beginPath();
        for(let j=0;j<=parts;j++){
          const s=samples[j];
          const x=cx+dx*s.distance+ray.sin*s.swayX+ray.cos*s.swayY;
          const py=y+dy*s.distance+fall*s.t2;
          c.lineTo(x,py);
          if(j===0){
            const flicker=.66+.34*Math.sin(phase+b*14);
            const jewel=ray.jewel;
            spark(x,py,weight*1.75,age>1.15?jewel:tint,flicker*fade,i%11===0);
            // Secondary stars break off and open into small coloured florets.
            const dt=age-(big?1.52:1.11)-ray.delay;
            if(i%floretStep===0&&dt>0&&dt<1.9){
              const size=radius*(big ? .32:.27)*(1-Math.exp(-dt*2.8));
              for(let k=0;k<12;k++){
                const ang=k*tau/12+phase;
                spark(x+size*Math.cos(ang),py+size*Math.sin(ang)+dt*dt*5,
                  1.23*weight,jewel,fade*unit((1.9-dt)*1.2),k===0);
              }
            }
          }else if(j%2&&j<parts){
            const glint=ray.cos*s.glintX-ray.sin*s.glintY;
            c.globalAlpha=fade*(1-j/parts)*(.5+.5*glint);
            c.fillRect(x+ray.sin*s.jitterX+ray.cos*s.jitterY,py,weight*1.4,weight*1.8);
          }
        }
        c.globalAlpha=fade*(.45+.19*Math.cos(phase+age*3))*unit(1.64-age*.23);
        c.stroke();
      }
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

  // Keep a star from each solo. Its launch follows the animal's actual
  // position, then follows a fixed arc, independent of the display rate.
  function keepsakes(b,lean){
    c.save();
    c.globalCompositeOperation='lighter';
    for(let i=0;i<6;i++){
      const age=b-18.7-i*4;
      const start=52.4+.5*Math.min(i,5-i);
      const flight=unit((b-start)/(55.85-start));
      if(age<0||flight>=1)continue;
      const pose=dancers[i],home=origins[i],solo=solos[i].solo;
      const x0=width*solo.x,y0=cy;
      const x1=home.x,y1=home.y-home.size*.82;
      const release=unit(age/1.36);
      const head=ease(release);
      const twinkle=.75+.25*Math.sin(b*4+i);
      const tone=shows[i].colors[0];
      const n=lean?13:24;
      const parked=b>=start-.32?ease((b-start+.32)/.32):0;
      const dockX=pose.x+(x1-pose.x)*parked;
      const dockY=pose.y-pose.size*.85;
      const baseY=dockY+(y1-dockY)*parked;
      for(let j=flight?n:0;j>=0;j--){
        const q=j/n;
        const a=unit(flight-q*.235);
        const arc=Math.sin(a*Math.PI);
        const x=flight?x1+(cx-x1)*ease(a)+(i<3?-1:1)*width*.076*arc:
          x0+(dockX-x0)*head+(i<3?-1:1)*radius*.69*lift(release);
        const y=flight?y1+(portrait.starY-y1)*(1-(1-a)**1.72):
          y0+(baseY-y0)*head-radius*.28*lift(release)+Math.sin(b*2+i)*weight*2;
        const alpha=unit(age*3)*(1-q)*unit((1-flight)*6);
        if(!j){
          const r=Math.min(pose.size*.25,weight*11+3)*(.88+.25*arc);
          light(x,y,r*3.35,tone,alpha*(.74-.57*ease((flight-.7)/.25)));
          charm(star,x,y,r,-.21+.24*Math.sin(i+b*2),alpha*twinkle);
          spark(x-r*.54,y-r*.52,weight,tone,alpha*twinkle,true);
        }else{
          spark(x,y,(.7+1.53*alpha)*weight,tone,alpha*unit((1-a)*4),j%11===0);
        }
      }
    }
    c.restore();
  }

  function wishStar(b,lean){
    const age=b-55.38;
    if(age<0||short)return;
    const show=ease(age/.5)*ease((63.48-b)/.96);
    const shine=lift((age-.19)/1.37);
    const size=portrait.font*(.8+.34*shine+.042*Math.cos(b*3.25));
    const y=portrait.starY;
    c.save();c.globalCompositeOperation='lighter';
    light(cx,y,size*(3.3+shine),starColors[0],show*(.48+.24*shine));
    light(cx,y,size*1.4,starColors[1],show*.68);
    // Leave the centre clear for the same gold star each sheep brought.
    const n=lean?15:30;
    c.translate(cx,y);c.rotate(.095*Math.sin(age*2));
    for(let k=0;k<n;k++){
      const a=tau*k/n;
      const l=(.9+.24*Math.sin(13*k+b)+.55*shine)*size;
      c.lineWidth=weight*.77;c.strokeStyle=gold;c.globalAlpha=.44*show;
      c.beginPath();c.moveTo(.56*size*Math.cos(a),.56*size*Math.sin(a));
      c.lineTo(l*Math.cos(a),l*Math.sin(a));c.stroke();
      if(k%2===0)spark(l*Math.cos(a),l*Math.sin(a),weight*.86,white,show*.76,k%10===0);
    }
    charm(star,0,0,size*.91,0,show);
    spark(-size*.36,-size*.31,weight*(1.86+.44*Math.sin(6*b)),white,show,true);
    c.restore();
  }

  // Light beneath the feet and a shared band of stardust bring the
  // group onto the cloud bank. Leave the sky above them for the message.
  function cloudLight(b,lean){
    c.save();c.globalCompositeOperation='lighter';
    for(let i=0;i<6;i++){
      const {x,y,size,amount}=dancers[i];
      if(!amount)continue;
      const z=y+size*.39;
      c.save();c.translate(x,z);c.scale(1,.29);
      light(0,0,size*1.25,cloudColors[0],amount*.76);
      light(0,0,size*.74,cloudColors[1],amount*.74);
      c.restore();
      const count=lean?12:23;
      for(let j=0;j<count;j++){
        const u=(j+.18*Math.cos(j*87+i))/count-.5;
        const py=z+size*(.2*u*u+.024*Math.sin(u*8+i+b*2)+.036*Math.cos(j*14));
        spark(x+u*size*1.29,py,weight*(.61+.47*Math.cos(j*74)),j%2?white:gold,
          amount*(.55+.44*Math.sin(b*5+j*13)),j%9===0);
      }
    }
    c.restore();
  }

  function placeTitle(){
    finalWish.style.fontSize=portrait.font+'px';
    finalWish.style.left=cx+'px';
    finalWish.style.top=portrait.baseline+'px';
  }
  function dedication(b,lean){
    if(b<52)return;
    const {font,baseline,starY}=portrait;
    const fade=ease((63.52-b)/.92);
    const frame=ease((b-52)/2.65)*fade;
    c.save();
    // Local contrast follows the six letters, leaving the willow
    // trails bright above the star and below the words.
    const ink=frame*ease((b-55.7)/1.1);
    for(const offset of [-2.25,0,2.25]){
      shade(cx+offset*font,baseline,2.4*font,1.29*font,ink*.86);
    }
    if(!short)shade(cx,starY,font*1.43,font*1.35,frame*.66);
    cloudLight(b,lean);
    c.restore();
    if(b<55.57||b>=63.52){
      finalWish?.remove();finalWish=null;return;
    }
    if(!finalWish){
      finalWish=document.createElement('span');
      finalWish.className='final-wish';
      finalWish.setAttribute('aria-hidden','true');
      for(const ch of '愿你闪闪发光'){
        const letter=document.createElement('span');
        letter.textContent=ch;finalWish.append(letter);
      }
      party.append(finalWish);
      placeTitle();
      lettersSettled=false;
    }
    const step=font*1.14;
    // During the loudest bars the text is stationary. Keep the fireworks
    // moving without rewriting six identical CSS transforms every frame.
    const settled=b>=57.58&&fade===1;
    const update=!settled||!lettersSettled;
    if(update)finalWish.style.opacity=ease((b-56.24)/.76)*fade;
    lettersSettled=settled;
    c.save();c.globalCompositeOperation='lighter';
    for(let i=0;i<6;i++){
      const offset=i-2.5;
      const age=b-55.95-Math.abs(offset)*.24;
      const x=cx+offset*step;
      if(update){
        const letter=finalWish.children[i],arrive=ease((age-.2)/.83);
        letter.style.opacity=arrive;
        letter.style.transform='translate('+(-offset*(1-arrive)*.19)+'em,'+((1-arrive)*.22-(1-fade)*.24)+'em) scale('+(.77+.23*arrive)+')';
      }
      if(age<=0)continue;
      const tone=lights[i];
      // Light breaks from the shared star and settles on each letter.
      if(age<1.06){
        for(let j=0;j<15;j++){
          const u=unit((age-j*.018)/.8);
          if(!u||u===1)continue;
          const px=cx+(x-cx)*ease(u);
          const py=starY+(baseline-starY)*u*u;
          spark(px,py,weight*(2.2-j*.104),tone,(1-j/15)*unit((1-u)*6)*ease(u*3),j===0);
        }
      }
      light(x,baseline,font*1.01,gold,lift((age-.56)/.88)*.54);
      if(b>62.5){
        for(let k=0;k<17;k++){
          const t=unit((b-62.5-k%4*.11)/.67);
          const dx=font*t*Math.sin(k*43+i);
          spark(x+dx,baseline-font*t*(.42+.62*Math.cos(k*9)),weight,white,lift(t)*.85,k===0);
        }
      }
    }
    const sweep=unit((b-57.34)/3.1),length=step*3.46;
    for(let j=0;sweep<1&&j<=96;j++){
      const p=sweep-j/130;
      if(p<0)break;
      const y=baseline+font*(.52+.22*Math.sin(p*Math.PI));
      spark(cx+(p*2-1)*length,y,weight*(j===0?2.1:.72),
        gold,(1-j/97)*unit((1-sweep)*6)*fade,j===0);
    }
    for(const side of [-1,1]){
      const x=cx+side*step*3.4;
      const twinkle=1.84+.47*Math.sin(b*4+side);
      spark(x,baseline,weight*twinkle,gold,ease(b-56.9)*fade,true);
    }
    c.restore();
  }
  function foreground(b,lean){
    if(b>=40){
      greeting.style.opacity=0;land();
      dedication(b,lean);
      keepsakes(b,lean);
      wishStar(b,lean);
      return;
    }
    const i=Math.floor((b-16)/4),t=b-16-i*4;
    const x=solos[i].solo.x*width;
    const textX=short?width-x:x;
    const textY=short?cy:cy+radius*1.13;
    const fontSize=Math.max(14,Math.min(52,radius*(short ? .32:.226)));
    const alpha=ease((t-.6)*3.45)*ease((3.49-t)*3.45);
    c.save();c.globalCompositeOperation='lighter';
    signature(i,t-1,x,cy,radius,lean);
    soloist(i,t,x,cy,radius,lean);
    for(const side of [-1,1]){
      const offset=fontSize*(2.86+.34*alpha);
      spark(textX+side*offset,textY,weight*(1.66+.47*Math.sin(t*6)),lights[i],alpha,true);
    }
    c.restore();
    keepsakes(b,lean);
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
  // Free-play text only. Six gold shooting stars.
  // Sample a curved wake by age so its shape survives skipped frames.
  function wishComets(age,x,y,size,lean){
    const spread=1-Math.exp(-3.35*age),r=size*spread;
    const dot=Math.max(.9,Math.min(2.1,size/92));
    const fade=unit(age*3.6)*unit((3-age)*1.48);
    const fall=unit(age-1.94)**2;
    const spin=-(.24+1.38*(age-.37*fall));
    const count=lean?14:compact?21:29;
    for(let i=0;i<6;i++){
      const head=spin+i*tau/6;
      const reach=i%2 ? .9:1;
      const tint=i%2?'#ffdd73':'#ff9a25';
      for(let j=0;j<count;j++){
        const u=j/(count-1),trail=1-u;
        const phase=i*8.7+j*13.71;
        const twinkle=.74+.26*Math.cos(phase+age*9);
        const a=head+1.12*u;
        const d=r*(reach-.48*u+.026*u*Math.sin(phase));
        const px=x+d*Math.cos(a),py=y+d*Math.sin(a)+r*fall*(.56+.32*Math.sin(phase));
        const power=fade*(1-u*u)*(1-u*(1-twinkle));
        if(j<4)light(px,py,dot*(15-j*2),tint,power*(.84-.16*j));
        spark(px,py,dot*(j===0?2.1:.65+trail*1.07),tint,power,j===0||j===7&&twinkle>.9);
        if(!lean&&j%2===0){
          const drift=(age*.92+phase)%1;
          light(px+r*.105*drift*Math.sin(phase),py+r*.2*drift*drift,
            dot*4.6,white,power*(1-drift));
        }
      }
    }
  }

  // Each motif is evaluated from elapsed time, with no per-frame particle list.
  // Preserve the launch and allow the points to separate as they fall.
  function wishSparks(kind,age,x,y,size,lean){
    const r=size*(1-Math.exp(-3.35*age));
    const dot=Math.max(.68,Math.min(1.85,size/119));
    const fade=unit(age*3.8)*unit((3-age)*1.45);
    const fall=unit(age-1.89)**2;
    function point(u,v,n,color,strength=1,opacity=1,star=false){
      const shimmer=.75+.25*Math.sin(8*age+n*7.13);
      const dx=.14*fall*Math.cos(n*18.2);
      const dy=fall*(.58+.34*Math.sin(n*23));
      spark(x+r*(u+dx),y+r*(v+dy),dot*strength*(.64+.72*shimmer),color,
        fade*opacity*shimmer,star&&shimmer>.65);
    }
    if(kind==='crackle'){
      // Eight red stars split into little showers of gold in opposing pairs.
      const count=lean?10:compact?15:21;
      for(let i=0;i<8;i++){
        const t=age-.36-(i%4)*.31;
        if(t>1.55)continue;
        const a=i*tau/8+.28+.24*Math.min(age,1.5);
        const d=(i%2 ? .7:.86)+.06*Math.min(t,.8);
        const u=d*Math.cos(a),v=d*Math.sin(a)+.09*Math.max(0,t)**2;
        if(t<0){
          for(let j=0;j<7;j++){
            const p=1-j*.045;
            point(u*p,v*p,i+j,'#ff4046',j?1:1.85,p**3,j===0);
          }
          continue;
        }
        const burn=unit((1.55-t)*1.38),open=1-Math.exp(-4.2*t);
        light(x+r*u,y+r*v,dot*30,'#ff3025',fade*unit(1-t*1.4));
        point(u,v,i,'#ff4345',2.14,burn,t<.34);
        for(let j=0;j<count;j++){
          const theta=a+j*2.4;
          const reach=open*(.21+.075*Math.sin(j*8.25+i));
          const dx=Math.cos(theta)*reach,dy=Math.sin(theta)*reach;
          point(u+dx,v+dy,i*count+j,j%3?gold:'#ff5141',1.28,burn,j===0);
          if(!lean)point(u+dx*.7,v+dy*.7,j,'#ff602e',.88,burn*.76);
        }
      }
    }else if(kind==='tide'){
      // Curling blue jets shed smaller sparks as their tails disappear.
      const count=lean?16:compact?24:34;
      for(let i=0;i<5;i++){
        const head=i*tau/5+1.48*age-.26*fall;
        for(let j=0;j<count;j++){
          const p=j/count,a=head-1.18*p-.34*p*p;
          const d=.94-.45*p+.06*Math.sin(age*3+i*5);
          const u=d*Math.cos(a),v=d*Math.sin(a);
          const color=p<.23?'#6bfffb':p<.6?'#51acff':'#9287ff';
          if(j<4)light(x+r*u,y+r*(v+fall*.54),dot*(17-j*2),color,fade*(.7-.13*j));
          point(u,v,i*count+j,color,j===0?2.24:1.65-.83*p,1-p*p,j===0);
          if(!lean||j%2===0){
            const phase=7.63*j+i*14.1,spray=.04+.15*p;
            const glint=.72+.28*Math.cos(phase+age*9);
            point(u+spray*Math.sin(phase),v+spray*Math.cos(phase),
              i+j,j%2?mint:'#a7ccff',.92,glint*(1-p),j%13===2);
          }
        }
      }
    }else if(kind==='blossom'){
      // Small shells open in a staggered arc and drift like falling petals.
      const count=lean?3:compact?5:7;
      for(let i=0;i<5;i++){
        const t=age-i*.155;
        if(t<=0)continue;
        const a=-Math.PI/2+i*2*tau/5+age*.31;
        const u=Math.cos(a)*.77,v=Math.sin(a)*.75;
        const reach=(i%2 ? .245:.31)*(1-Math.exp(-5*t));
        point(u,v,i,gold,1.44,1,true);
        for(let k=0;k<5;k++){
          const angle=a+k*tau/5-t*.64;
          for(let j=0;j<count;j++){
            const n=k*count+j,b=angle+.32*Math.sin(tau*j/count);
            const d=reach*(.65-.35*Math.cos(tau*j/count));
            point(u+d*Math.cos(b),v+d*Math.sin(b),n,j%2?'#ff427f':'#ffb2d8',1.17);
          }
        }
        for(let j=0;j<5;j++){
          const p=(t*.84+j*.35)%1;
          point(u+.14*Math.sin(j*7+t),v+p*.27,i+j,pink,.86,1-p);
        }
      }
    }else if(kind==='stardust'){
      // Two waves of silver sparks flash independently and fall away.
      const count=lean?84:compact?135:190;
      for(let i=0;i<count;i++){
        const t=age-(i%2)*.54;
        if(t<=0)continue;
        const a=i*2.4+t*.17,wave=1-Math.exp(-3*t);
        const phase=Math.sin(i*19.71)*31;
        const d=.38+wave*(.43+.225*Math.sin(phase));
        const u=Math.cos(a)*d,v=Math.sin(a)*d+.041*t*t;
        const pulse=(.5+.5*Math.cos(phase*3+t*(5+i%4)))**7;
        const power=unit(t*4)*(.36+.64*wave);
        point(u,v,i,i%3?'#9deaff':'#baa1ff',.82+1.04*pulse,power*(.64+.36*pulse),pulse>.88&&i%2===0);
        if(i%3===0)point(u*.93,v*.93,i+21,white,.76,power*(1-pulse)*.8);
      }
    }
  }

  // ── 新款圆形祝福烟花（保持球形比例，不横向拉伸）────────────────────────
  // 星河流转：三条松散旋臂绕过文字，暖金核心、青蓝中段、淡紫外缘。
  function wishGalaxy(age,x,y,size,lean){
    const open=1-Math.exp(-3.05*age);
    const fade=unit(age*3.6)*unit((3.05-age)*1.42);
    const fall=unit(age-1.95)**2,dot=limited(size/116,.66,2);
    const R=size*open,per=lean?20:compact?34:52;
    for(let arm=0;arm<3;arm++){
      for(let n=0;n<per;n++){
        const u=(n+.35+.5*Math.sin(n*1.37+arm))/per,d=Math.pow(unit(u),.7);
        const scatter=ease((age-1.25)/1.55)*u;
        const spin=arm*tau/3+u*4.2+age*(.41+.085*arm+.12*u)+
          (.045+.26*scatter)*Math.sin(n*7.31+arm*2.1+age*1.3);
        const px=x+Math.cos(spin)*R*d,py=y+Math.sin(spin)*R*d+fall*size*(.32+.26*Math.sin(n*4.3))*u;
        const tint=u<.26?'#ffe9a6':u<.6?'#91e9ff':'#b49cff';
        const tw=.68+.32*Math.cos(age*6+arm*17+n*2.13);
        const power=fade*(1-u*.34)*(.58+.42*tw);
        spark(px,py,dot*(1.42-.56*u)*tw,tint,power*1.26,u>.78&&n%9===2&&tw>.72);
        if(!lean&&n%4===0){
          const back=spin-.15-u*.1,d2=d*.92;
          spark(x+Math.cos(back)*R*d2,y+Math.sin(back)*R*d2+fall*size*.48*u,
            dot*.62,tint,power*.5*unit(age*4));
        }
        if(!lean&&n%10===3)light(px,py,dot*(10-4.5*u),tint,power*.24);
      }
    }
    light(x,y,dot*32,'#ffdf9a',fade*.54*(1-unit((age-1.6)/1.2)*.5));
    light(x,y,dot*14,white,fade*.76);
    spark(x,y,dot*2.3,white,fade);
    const dust=lean?14:compact?22:34;
    for(let i=0;i<dust;i++){
      const a=i*2.39996+age*.2*(i%2?1:-1),d=.22+.76*Math.sqrt((i+.5)/dust);
      const tw=.55+.45*Math.cos(age*4.6+i*1.9);
      spark(x+Math.cos(a)*R*d,y+Math.sin(a)*R*d+fall*size*.34,
        dot*.56*d,tw>.74?'#fff5d6':'#bfe4ff',fade*(.34+.5*tw)*unit(age*3.4));
    }
  }
  // 锦绣牡丹：三层弯瓣由内向外舒展，玫红、杏橙到香槟金，花心洒下金粉。
  function wishPeony(age,x,y,size,lean){
    const fade=unit(age*3.4)*unit((3.02-age)*1.45);
    const fall=unit(age-1.92)**2,dot=limited(size/118,.72,1.95);
    const R=size*(1-Math.exp(-3.2*age));
    const layers=[
      {n:lean?7:compact?10:14,r0:.18,r1:1.0,bend:.24,delay:0,inner:'#ff9b6e',outer:'#ff5b7f',tip:'#ffe6a8',w:1.1},
      {n:lean?6:compact?9:12,r0:.1,r1:.73,bend:-.32,delay:.08,inner:'#ffd08a',outer:'#ff9a4f',tip:'#fff2c0',w:1.26},
      {n:lean?5:compact?7:10,r0:.05,r1:.45,bend:.38,delay:.14,inner:'#fff6cd',outer:'#ffd166',tip:'#fffbe8',w:1.44}
    ];
    for(const L of layers){
      const growth=unit((age-L.delay)/1.05);
      if(growth<=0)continue;
      for(let i=0;i<L.n;i++){
        const a=i*tau/L.n+(i%2?.5:0)*L.bend*.14+L.bend*(age-.6)*.16;
        const petal=L.r1*(.84+.16*((i*7)%5)/4);
        const pts=lean?4:compact?5:6;
        for(let k=0;k<pts;k++){
          const q=(k+1)/pts,d=L.r0+(petal-L.r0)*q*ease(growth);
          // The tips break free before gravity pulls them through the petals.
          const loose=ease((age-.93)/1.28);
          const aa=a+L.bend*q*q*.62+(.024+.19*loose)*Math.sin(i*13.7+k*8.3);
          const py=y+Math.sin(aa)*R*d+size*(.19*loose+fall*(.22+.38*q))*(1+.38*Math.sin(i+k*7));
          const px=x+Math.cos(aa)*R*d;
          const tw=.68+.32*Math.cos(age*6.2+i*1.7+k*.85);
          const color=k===pts-1?L.tip:q<.5?L.inner:L.outer;
          const power=fade*(.62+.38*tw)*(1-q*.18)*(1-loose*(k%2?.78:.26));
          const thick=L.w*(.64+.5*Math.sin(Math.PI*Math.min(1,q*1.1)));
          spark(px,py,dot*thick*tw,color,power*1.2,k===pts-1&&i%2===0&&tw>.72);
          if(k===pts-1&&!lean)light(px,py,dot*5.4,color,power*.18);
        }
      }
    }
    const stam=lean?10:compact?16:24;
    for(let i=0;i<stam;i++){
      const a=i*2.39996+age*.34,d=.05+.24*((i*7)%9)/9;
      const tw=.5+.5*Math.cos(age*8.4+i*1.9);
      spark(x+Math.cos(a)*R*d,y+Math.sin(a)*R*d,dot*(.92+.58*tw),
        i%3?'#ffe58a':'#fff8dc',fade*(.55+.45*tw)*unit(age*4));
    }
    light(x,y,dot*30,'#ffb04a',fade*.5*(1-unit((age-1.4)/1.4)*.55));
    light(x,y,dot*12,'#fff4cf',fade*.7);
    const embers=lean?9:compact?15:22;
    for(let i=0;i<embers;i++){
      const t=unit((age-1.2-i*.035)/1.15);if(t<=0||t>=1)continue;
      const a=i*2.39996+.4,d=.86+.22*t;
      spark(x+Math.cos(a)*R*d,y+Math.sin(a)*R*d+fall*size*.55*t+size*.1*t*t,
        dot*.76,'#ffe7a6',fade*(1-t)*.68,i%6===0);
    }
  }
  // 流星回旋：几颗彩色小流星沿自己的圆形轨道滑过，拖着弯曲光尾与碎星。
  function wishMeteors(age,x,y,size,lean){
    const open=1-Math.exp(-2.75*age);
    const fade=unit(age*3.35)*unit((3.02-age)*1.45);
    const fall=unit(age-1.86)**2,dot=limited(size/114,.72,1.9);
    const R=size*open,count=lean?4:compact?6:7;
    const tints=['#ffd76a','#ff8fb2','#8fe9ff','#c3a8ff','#9dffd9','#ffb36d','#fff0c2'];
    for(let i=0;i<count;i++){
      const dir=i%2?1:-1,tint=tints[i%tints.length];
      const rad=R*(.58+.38*((i*4)%5)/4)*(1+.05*Math.sin(age*1.7+i*2.2));
      // Shed the orbit along its tangent before gravity takes over.
      const speed=dir*(.58+.1*(i%3)),release=Math.max(0,age-1.32-i*.075);
      const head=i*tau/count+(age-release)*speed+.45;
      const tail=lean?8:compact?12:16;
      for(let j=tail-1;j>=0;j--){
        const q=j/(tail-1),fly=Math.max(0,release-q*.82),a=head-dir*q*.95*unit(1-release*.68);
        const r=rad*(1-.1*q*q);
        const cos=Math.cos(a),sin=Math.sin(a),drift=speed*fly*.63;
        const px=x+(cos-sin*drift)*r,py=y+(sin+cos*drift)*r+fall*size*(.34+.26*q);
        const pulse=.72+.28*Math.cos(age*7+i*2.3-j*.42);
        if(j===0){
          light(px,py,dot*12,tint,fade*.44);
          light(px,py,dot*5,'#fff6dc',fade*.5);
          spark(px,py,dot*(1.85+.25*pulse),tint,fade,pulse>.5);
          spark(px,py,dot*1.05,'#fff9e0',fade*.88);
        }else{
          const c=j>tail*.55?tint:'#fff0cf';
          spark(px,py,dot*(1.22-.78*q)*pulse,c,fade*(1-q)*.92,j===4&&pulse>.82);
          if(j%4===0&&!lean)light(px,py,dot*3.8,tint,fade*(1-q)*.15);
        }
      }
    }
    const dust=lean?14:compact?22:34;
    for(let i=0;i<dust;i++){
      const a=i*2.39996+age*.16*(i%2?1:-1),d=.2+.76*Math.sqrt((i+.5)/dust);
      const tw=.55+.45*Math.cos(age*5+i*1.7);
      spark(x+Math.cos(a)*R*d,y+Math.sin(a)*R*d+fall*size*.4,
        dot*.5*d,tw>.76?'#fff3c8':tints[i%tints.length],fade*(.3+.5*tw)*unit(age*3.3));
    }
    light(x,y,dot*16,'#cfd6ff',fade*.24*(1-unit((age-1.5)/1.3)));
  }
  // 流萤星野：立体空间里慢慢呼吸、漂浮的萤火，带柔光、小尾迹与薄雾。
  function wishFireflies(age,x,y,size,lean){
    const fade=unit(age*3.3)*unit((3.02-age)*1.45);
    const fall=unit(age-2.05)**2,dot=limited(size/112,.74,1.9);
    const R=size*(1-Math.exp(-2.6*age));
    const count=lean?12:compact?18:26;
    for(let i=0;i<count;i++){
      const s1=i*2.39996,s2=i*1.618+1.3;
      const lat=Math.sin(age*(.38+.1*(i%4))+s1)*1.08;
      const lon=age*(.3*(i%2?1:-1))+s2;
      const depth=.44+.5*(.5+.5*Math.sin(s1*2+age*.6));
      const px=x+Math.cos(lat)*Math.cos(lon)*R*depth+Math.sin(age*1.3+s2)*size*.055;
      const py=y+Math.sin(lat)*R*depth-size*.035*age+fall*size*.42*.6;
      const pulse=.5+.5*Math.sin(age*(2.8+(i%5)*.44)+s1*2);
      const tw=.34+.66*pulse*pulse;
      const tint=i%4===0?'#b8ffe0':i%4===1?'#ffe3a0':i%4===2?'#d5e2ff':'#ffd3a1';
      const power=fade*tw*(.74+.26*((i%3)/2))*unit(age*3.8);
      light(px,py,dot*(11+.16*size)*depth,tint,power*.5);
      spark(px,py,dot*(1.05+.95*pulse)*depth,tint,power*1.4,i%5===0&&pulse>.55);
      c.fillStyle=white;c.globalAlpha=unit(power*1.1);
      c.fillRect(px-dot*.62,py-dot*.62,dot*1.24,dot*1.24);
      if(i%4===0&&pulse>.58){
        c.fillStyle='#fff8e2';c.globalAlpha=unit(power*.82);
        c.fillRect(px-dot*4.6,py-.55,dot*9.2,1.1);c.fillRect(px-.55,py-dot*4.6,1.1,dot*9.2);
      }
    }
    const veil=lean?12:compact?20:30;
    for(let i=0;i<veil;i++){
      const a=i*2.39996+age*.16,d=.28+.68*((i*7)%11)/10;
      const px=x+Math.cos(a)*R*d,py=y+Math.sin(a)*R*d-size*.04*age+fall*size*.34;
      spark(px,py,dot*.52,'#fff0c4',fade*(.26+.3*(.5+.5*Math.cos(age*4+i)))*unit(age*3.6));
    }
    light(x,y,size*.34,'#8fe9ff',fade*.15);
    light(x,y,size*.18,'#ffe6a8',fade*.26);
  }

  // Draw once per visible text wish. The same wish keeps its motif on resize.
  // Twin comets chase each other then shed short showers. The gold variant
  // turns into a fan of falling sparks rather than a closed graphic.
  function wishTrails(golden,age,x,y,size,lean){
    const dot=limited(size/108,.75,1.84),count=golden?4:2;
    const steps=lean?10:compact?16:21;
    for(let i=0;i<count;i++){
      const tint=golden?(i%2?'#ffc255':'#fff2a7'):(i?'#92efff':'#ffcd75');
      const start=i*tau/count+(golden?.52:0);
      for(let j=0;j<steps;j++){
        const q=j/steps,t=age-.042*j-i*.036;
        if(t<0)break;
        const p=unit((t-1.34)/1.46),drift=p*p;
        const angle=start+(golden?.74:2.45)*(1-Math.exp(-t*1.6))+t*(golden?.16:.52);
        const radius=size*(1-Math.exp(-3.1*t))*(golden?.84:.91);
        const px=x+Math.cos(angle)*radius;
        const py=y+Math.sin(angle)*radius+size*drift*(golden?.71:.4);
        const alpha=unit(t*6)*unit((3-age)*1.62)*(1-q);
        const f=j===0?2.3:1.34-q*.74;
        spark(px,py,dot*f,tint,alpha,j===0);
        if(!j)light(px,py,14*dot,tint,alpha*.7);
        if(j%2||lean)continue;
        const spread=size*(.03+.16*p)*q;
        spark(px+spread*Math.cos(j*4),py+spread*(2+Math.sin(i+j*3)),
          dot*.72,white,alpha*(.67+.31*Math.cos(age*10+j)));
      }
    }
  }
  const styles=[
    {scale:.72,draw:wishComets},
    {scale:.76,draw:signature.bind(null,1)},
    {scale:.78,draw:signature.bind(null,2)},
    {scale:1,draw:signature.bind(null,3)},
    {scale:.77,draw:signature.bind(null,4)},
    {scale:.75,draw:wishSparks.bind(null,'crackle')},
    {scale:.78,draw:wishSparks.bind(null,'tide')},
    {scale:.78,draw:wishSparks.bind(null,'blossom')},
    {scale:.78,draw:wishSparks.bind(null,'stardust')},
    {scale:.8,draw:wishGalaxy},
    {scale:.70,draw:wishPeony},
    {scale:.82,draw:wishMeteors},
    {scale:.82,draw:wishFireflies},
    {scale:.84,draw:wishTrails.bind(null,false)},
    {scale:.78,draw:wishTrails.bind(null,true)}
  ];
  const shortBag=[],longBag=[];
  let previous,peonyRound=false;
  function nextStyle(length){
    const long=length>14,remaining=long?longBag:shortBag;
    if(!remaining.length){
      if(long)remaining.push(0,3,6,8,9,11,12,13,14);
      else{
        peonyRound=!peonyRound;
        for(let i=0;i<styles.length;i++)if(i!==10||peonyRound)remaining.push(i);
      }
      for(let i=remaining.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [remaining[i],remaining[j]]=[remaining[j],remaining[i]];
      }
    }
    const last=remaining.length-1;
    if(remaining[last]===previous){
      if(!last)return previous=previous===12?9:12;
      [remaining[0],remaining[last]]=[remaining[last],remaining[0]];
    }
    previous=remaining.pop();
    return previous;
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
      if(!item.fromSheep&&item.styleIndex===undefined)item.styleIndex=nextStyle(item.length);
      const style=item.fromSheep?null:styles[item.styleIndex];
      const scale=style?style.scale:1;
      // v75 circular composition: the same radius for every phrase length;
      // readability comes from the local shade below, never from flattening.
      const r=Math.min(item.radius*1.14,field.height*(item.featured ? .45:.275))*scale;
      const age=t*1.26+.04;
      if(style)style.draw(age,item.x,item.y-lift,r,lean);
      else signature(item.id,age,item.x,item.y-lift,r,lean);
      c.globalCompositeOperation='source-over';
      const contrast=scale<1&&item.width>r*1.1 ? .76:.54;
      shade(item.x,item.y-lift,item.width*.8+20,item.height*1.2+12,
        contrast*unit((t-.08)*4)*unit(3-age));
    }
    c.restore();
  }
  function finish(){
    land();
    finalWish?.remove();finalWish=null;
    solos.length=0;greeting=null;
    bank.style.removeProperty('transform');
    party.classList.remove('giving');
    for(const el of sheep)el.style.removeProperty('z-index');
    hint.textContent=original;
  }
  return {begin,layout,dance,background,foreground,night,wish,comets:wishTrails,land,finish};
}
