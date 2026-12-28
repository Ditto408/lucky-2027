// Exercise both sound backends without decoding or playing any asset.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const code=readFileSync(new URL('../sound.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const offset=beat=>.045+beat*60/108;
function fixture(withWebAudio){
  const sources=[],players=[],button={setAttribute(){},contains(){return false}};
  class Audio{
    dataset={};paused=true;readyState=4;currentTime=0;duration=35.56;
    seekable={length:1,start:()=>0,end:()=>this.duration};
    constructor(){players.push(this)}
    pause(){this.paused=true;this.onpause?.()}
    play(){this.paused=false;this.onplaying?.();return Promise.resolve()}
  }
  class Context{
    state='running';currentTime=45;
    createGain(){return {connect(){},gain:{setTargetAtTime(){},setValueAtTime(){},cancelScheduledValues(){}}}}
    createBufferSource(){
      return {connect(){},start(t,at){sources.push({node:this,at})},stop(){this.ended=true}};
    }
    decodeAudioData(_,done){done({duration:35.56})}
    async suspend(){this.state='suspended'}
    async resume(){this.state='running'}
  }
  const fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
  const env={window:{AudioContext:withWebAudio?Context:null,fetch,addEventListener(){}},
    document:{hidden:false,addEventListener(){}},fetch,Audio,performance,clearTimeout,setTimeout};
  vm.runInNewContext(code,env);
  const sound=env.gameSound([button]);
  return {sound,button,sources,players};
}

for(const web of [true,false]){
  test((web?'Web Audio':'media')+' freezes the score, stays muted if requested and resumes at the saved beat',async()=>{
    const {sound,button,sources,players}=fixture(web);
    let beat=28.125;
    sound.night(true,true,()=>beat);
    button.onclick();button.onclick();await flush();
    const bed=()=>players.find(p=>p.loop);
    const pos=()=>web?sources.at(-1).at:bed().currentTime;
    assert.ok(Math.abs(pos()-offset(beat))<1e-7);
    assert.ok(Math.abs(sound.nightBeat()-beat)<1e-7);
    sound.composing(true,true);
    assert.equal(sound.nightBeat(),null);
    assert.equal(web?sources.at(-1).node.ended:bed().paused,true);
    button.onclick();sound.composing(false,false);await flush();
    assert.equal(sound.nightBeat(),null);
    button.onclick();await flush();
    assert.ok(Math.abs(sound.nightBeat()-beat)<1e-7);
    sound.composing(true,true);beat=null;
    sound.composing(false,false);await flush();
    assert.equal(web?sources.at(-1).node.ended===true:bed().paused,false);
    beat=44.25;sound.night(true,true,()=>beat);await flush();
    assert.ok(Math.abs(pos()-offset(beat))<1e-7);
    // Restoring during the bow must seek within the looping asset.
    beat=65.25;sound.night(true,true,()=>beat);await flush();
    assert.ok(Math.abs(pos()-offset(beat)%35.56)<1e-7);
  });
}