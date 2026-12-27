// Render the group picture only on request. No upload or screenshot of the
// live canvas is needed, so other visitors' messages never enter the print.
window.luckyArt=(()=>{
  'use strict';
  const tau=2*Math.PI;
  const face='Lucky,"PingFang SC","Microsoft YaHei",sans-serif';
  const body='system-ui,"PingFang SC","Microsoft YaHei",sans-serif';

  // Prefer a natural pause at the end of a line. Keep joined emoji intact.
  function linesFor(c,wish,width){
    const chars=globalThis.blessingPolicy.splitGraphemes(wish);
    const weight=c.measureText(wish).width;
    const count=Math.min(3,Math.max(1,Math.ceil(weight/width)));
    const lines=[];
    let start=0;
    for(let i=0;i<count-1;i++){
      const target=c.measureText(chars.slice(start).join('')).width/(count-i);
      let end=start+1,score=Infinity;
      for(let j=start+1;j<chars.length;j++){
        const str=chars.slice(start,j).join(''),size=c.measureText(str).width;
        if(size>Math.max(width,target+60))break;
        const cost=Math.abs(size-target)+(/[，。！？、；,.!?:;\s]/.test(chars[j])?260:0)
          -(/[，。！？、；,.!?:;\s]/.test(chars[j-1])?80:0);
        if(cost<score){score=cost;end=j}
      }
      lines.push(chars.slice(start,end).join('').trim());
      start=end;
    }
    lines.push(chars.slice(start).join('').trim());
    return lines.filter(Boolean);
  }

  function render({sprites,frames,clouds,drawInvite,wish}){
    const W=1080,H=1440;
    const cv=document.createElement('canvas');
    cv.width=W;cv.height=H;
    const c=cv.getContext('2d'),mid=W/2;
    // A fixed constellation keeps the same picture when toggling the caption.
    let seed=2027;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    c.textAlign='center';c.textBaseline='middle';
    function gradient(y,h,...colors){
      const g=c.createLinearGradient(0,y,0,y+h);
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
      return g;
    }
    function aura(x,y,r,color){
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    function gleam(x,y,r,tone){
      c.fillStyle=tone;
      c.beginPath();
      c.moveTo(x,y-r);
      c.quadraticCurveTo(x+r*.11,y-r*.08,x+r*.74,y);
      c.quadraticCurveTo(x+r*.1,y+r*.08,x,y+r);
      c.quadraticCurveTo(x-r*.1,y+r*.08,x-r*.74,y);
      c.quadraticCurveTo(x-r*.11,y-r*.08,x,y-r);
      c.fill();
    }
    function shell(x,y,r,inner,outer){
      c.save();
      c.globalCompositeOperation='lighter';
      aura(x,y,r*1.1,inner+'42');
      c.lineCap='round';
      for(let i=0;i<92;i++){
        const angle=tau*(i+rand()*.35)/92;
        const reach=r*(i%3===0?.55:.91)*(.83+rand()*.36);
        const dx=reach*Math.cos(angle),dy=reach*Math.sin(angle);
        const bend=reach*(.07+rand()*.13);
        const color=i%3===0?inner:outer;
        const endX=x+dx,endY=y+dy+bend;
        const stroke=c.createLinearGradient(x,y,endX,endY);
        stroke.addColorStop(0,color+'00');
        stroke.addColorStop(.38,color+'40');
        stroke.addColorStop(.85,color+'bc');
        stroke.addColorStop(1,'#fff5d0');
        c.strokeStyle=stroke;c.lineWidth=1+rand()*2.6;
        c.beginPath();c.moveTo(x+dx*.16,y+dy*.16);
        c.quadraticCurveTo(x+dx*.58,y+dy*.58,endX,endY);
        c.stroke();
        aura(endX,endY,11,color+'90');
        c.fillStyle='#fff6d4';
        c.beginPath();c.arc(endX,endY,1+rand()*2.1,0,tau);c.fill();
        for(let k=0;k<4;k++){
          const f=.55+rand()*.57;
          c.fillStyle=color+'b0';
          c.fillRect(x+dx*f+rand()*10,y+dy*f+bend*f*f+rand()*10,2.2,2.2);
        }
      }
      aura(x,y,r*.3,inner+'b8');
      aura(x,y,r*.11,'#fff1b1');
      c.restore();
    }
    const horizon=907;
    c.fillStyle=gradient(0,horizon,'#0c1243','#262273','#8058c8','#f495af','#241649');
    c.fillRect(0,0,W,H);
    aura(mid,500,480,'#ffbb8d8a');
    for(let i=0;i<240;i++){
      const x=rand()*W,y=rand()*horizon,r=rand()*3+.5;
      if(i%8===0)gleam(x,y,r*3.8,'#ffeeac');
      else{c.fillStyle='#fff6d3ac';c.beginPath();c.arc(x,y,r*.65,0,tau);c.fill()}
    }
    shell(W*.095,178,211,'#ff6f91','#ffbe56');
    shell(W*.89,142,190,'#79ddff','#ff9bc7');
    shell(W*.76,335,121,'#ff9180','#ffce70');
    shell(W*.244,352,106,'#ffaac5','#4bdbc4');
    if(clouds?.complete&&clouds.naturalWidth){
      const top=286;
      c.drawImage(clouds,0,top,W,H-top);
    }
    c.fillStyle=gradient(662,530,'#261b5500','#342868a1','#241953','#181849');
    c.fillRect(0,662,W,565);
    // Two layers of type share the highlights and warm gold of the toy.
    function title(text,y,size){
      c.save();
      c.font='400 '+size+'px '+face;
      c.shadowColor='#fc853983';c.shadowBlur=34;
      c.fillStyle='#bb5129';c.fillText(text,mid,y+size*.06);
      c.shadowBlur=0;
      c.fillStyle='#f7a140';c.fillText(text,mid,y+size*.034);
      c.fillStyle=gradient(y-size*.35,size*.73,'#fffef4','#fff5ae','#ffd26b');
      c.fillText(text,mid,y);
      c.restore();
    }
    title('2027',122,158);
    title('新年快乐',236,76);
    for(const direction of [-1,1]){
      const x=mid+direction*202;
      gleam(x,236,20,'#fff59f');
      gleam(x+direction*24,218,9,'#fffde6');
    }

    function pose(id,x,y,size,angle){
      const [sx,sy,side]=frames[id];
      c.save();
      c.translate(x,y);c.rotate(angle);
      c.shadowColor='#150f4b91';c.shadowOffsetY=13;c.shadowBlur=24;
      c.drawImage(sprites,sx,sy,side,side,-size/2,-size/2,size,size);
      c.restore();
    }
    pose(3,245,477,318,-.15);
    pose(0,540,448,302,0);
    pose(2,843,474,325,.14);
    pose(4,241,720,330,-.06);
    pose(1,831,709,364,.08);
    pose(5,537,696,389,0);
    for(const direction of [-1,1]){
      gleam(mid+direction*354,910,10,'#ffcf73');
      gleam(mid+direction*307,925,18,'#fff1ae');
    }
    c.textAlign='center';
    let lines=['新岁有好梦，','醒来有好消息。'],size=61;
    if(wish){
      for(;size>=31;size-=2){
        c.font='700 '+size+'px '+body;
        lines=linesFor(c,wish,900);
        if(size===31||(lines.length*size*1.38<=230&&
           lines.every(line=>c.measureText(line).width<=920)))break;
      }
    }
    c.save();
    c.font='700 '+size+'px '+body;
    c.fillStyle='#fff4c9';c.shadowColor='#100b42';c.shadowBlur=8;
    lines.forEach((line,i)=>c.fillText(line,mid,1040+(i-(lines.length-1)/2)*size*1.38,920));
    c.restore();
    // Scalloped ticket edge, with a white quiet zone around the invitation.
    c.fillStyle='#fff2cc';
    c.fillRect(0,1210,W,H-1210);
    for(let x=0;x<=W;x+=36){
      c.beginPath();c.arc(x,1210,18,0,tau);c.fill();
    }
    c.fillStyle='#7c2932';c.textAlign='left';
    c.font='400 55px '+face;
    c.fillText('六只好运咩，集齐啦！',73,1290);
    c.fillStyle='#894435';c.font='600 34px '+body;
    c.fillText('扫码来扭蛋，一起放烟花',74,1360);
    drawInvite(c,828,1230,5);
    return cv;
  }

  // Load the shared illustration only when the visitor asks for the photo.
  // A failed request must not prevent a later tap from trying again.
  let reunionImage;
  function loadReunion(){
    if(!reunionImage){
      reunionImage=new Promise((resolve,reject)=>{
        const img=new Image();
        const timer=setTimeout(()=>finish(false),10000);
        function finish(ok){
          clearTimeout(timer);
          img.onload=img.onerror=null;
          if(ok)resolve(img);
          else reject(new Error('Group photo unavailable'));
        }
        img.onload=()=>finish(true);
        img.onerror=()=>finish(false);
        img.src='./assets/reunion.webp';
      }).catch(err=>{reunionImage=null;throw err});
    }
    return reunionImage;
  }
  async function reunion(drawInvite){
    const img=await loadReunion();
    const cv=document.createElement('canvas');
    cv.width=1620;cv.height=1080;
    const c=cv.getContext('2d');
    c.imageSmoothingQuality='high';
    c.drawImage(img,0,0,cv.width,cv.height);
    drawInvite(c,cv.width-180,cv.height-180,4);
    return cv;
  }
  return {render,reunion};
})();
