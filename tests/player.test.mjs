import test from 'node:test';
import assert from 'node:assert/strict';
import '../core/model.js';import '../core/machine.js';import '../core/player.js';
const T=globalThis.Traverse;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
class Classes{constructor(){this.s=new Set();}add(...s){s.forEach(x=>this.s.add(x));}remove(...s){s.forEach(x=>this.s.delete(x));}contains(s){return this.s.has(s);}}
class Element extends EventTarget{
  constructor(){super();this.classList=new Classes();this.style={setProperty(k,v){this[k]=v;}};this.dataset={};this.children=[];}
  append(el){this.children.push(el);el.parent=this;}
  replaceChildren(){this.children=[];}
  setAttribute(){}
  removeAttribute(){}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  set className(value){this.classList=new Classes();this.classList.add(...value.split(' '));}
  querySelector(selector){const id=selector.match(/data-id="([^"]+)"/)?.[1];return this.children.find(el=>el.dataset.id===id)||null;}
  querySelectorAll(selector){return this.children.filter(el=>el.classList.contains(selector.slice(1)));}
}
class Video extends Element{
  constructor(){super();this._time=0;this.duration=8;this.readyState=0;this.paused=true;this.playCount=0;}
  get currentTime(){return this._time;}
  set currentTime(t){this._time=t;queueMicrotask(()=>this.dispatchEvent(new Event('seeked')));}
  load(){if(!this.src)return;this.readyState=0;const fail=this.failNextLoad||this.src.includes('broken');this.failNextLoad=false;if(!this.src.includes('slow'))queueMicrotask(()=>{this.readyState=2;this.dispatchEvent(new Event(fail?'error':'loadeddata'));});}
  release(){this.readyState=2;this.dispatchEvent(new Event('loadeddata'));}
  async play(){this.paused=false;this.playCount++;}
  pause(){this.paused=true;}
  requestVideoFrameCallback(fn){queueMicrotask(()=>fn(0,{}));return 1;}
  cancelVideoFrameCallback(){}
}
class Image extends Element{
  constructor(){super();this.naturalWidth=1920;this.naturalHeight=1080;}
  set src(url){this._src=url;if(!url.includes('slow'))queueMicrotask(()=>this.dispatchEvent(new Event(url.includes('broken')?'error':'load')));}
  get src(){return this._src;}
  async decode(){this.decoded=true;}
  release(){this.dispatchEvent(new Event('load'));}
}
globalThis.document={createElement:tag=>tag==='video'?new Video():tag==='img'?new Image():new Element()};
globalThis.CSS={escape:s=>s};

test('real player orchestration alternates exactly two buffers across idle → queued → transition → idle',async()=>{
  const stage=new Element(),p=new T.Player(stage,T.demo(),id=>id);
  await p.start();await flush();assert.equal(p.videos.length,2);assert.equal(stage.children.length,6);assert.equal(p.active,0);assert.equal(p.videos[0].loop,true);
  assert.equal(p.next(),true);for(let i=0;i<20;i++)assert.equal(p.next(),false);
  assert.equal(p.videos[0].loop,false);assert.equal(p.active,0);assert.equal(p.machine.index,0);
  await p.boundary();await flush();assert.equal(p.active,1);assert.equal(p.machine.state,'transition');assert.equal(p.videos[1].loop,false);assert.equal(p.machine.index,0);
  assert.equal(p.videos[0].paused,true);assert.equal(p.records[0].id,'idle-2');
  await p.boundary();await flush();assert.equal(p.active,0);assert.equal(p.machine.state,'idle');assert.equal(p.machine.index,1);assert.equal(p.videos[0].loop,true);
  assert.equal(p.videos.filter(v=>v.classList.contains('is-active')).length,1);p.dispose();assert.equal(stage.children.length,0);
});
test('slow standby keeps the current loop visible and retries only at a later boundary',async()=>{
  const p=new T.Player(new Element(),T.demo(),id=>id==='transition-1'?'slow-transition':id);
  await p.start();assert.equal(p.next(),true);const current=p.videos[p.active];
  await p.boundary();assert.equal(p.machine.state,'queued');assert.equal(p.active,0);assert.equal(current.classList.contains('is-active'),true);assert.equal(current.paused,false);
  p.videos[1].release();await flush();await p.boundary();assert.equal(p.machine.state,'transition');assert.equal(p.active,1);p.dispose();
});
test('preload decode failures preserve the visible scene and report a useful error',async()=>{
  const p=new T.Player(new Element(),T.demo(),id=>id==='transition-1'?'broken':id),errors=[];
  p.addEventListener('error',e=>errors.push(e.detail.message));await p.start();await flush();
  assert.equal(p.active,0);assert.equal(p.videos[0].classList.contains('is-active'),true);assert.match(errors[0],/decode/);p.dispose();
});
test('direct selection during a queued advance resets the destination and loop mode',async()=>{
  const p=new T.Player(new Element(),T.demo(),id=>id);await p.start();await flush();p.next();await p.jump(3);await flush();
  assert.equal(p.machine.index,3);assert.equal(p.machine.state,'idle');assert.equal(p.machine.target,null);assert.equal(p.videos[p.active].loop,true);assert.equal(p.next(),false);p.dispose();
});
test('cancel restores native looping and pause toggles without navigation',async()=>{
  const p=new T.Player(new Element(),T.demo(),id=>id);assert.equal(p.next(),false);await p.start();p.next();p.cancelQueue();assert.equal(p.machine.state,'idle');assert.equal(p.videos[p.active].loop,true);
  p.togglePause();assert.equal(p.videos[p.active].paused,true);p.togglePause();assert.equal(p.videos[p.active].paused,false);assert.equal(p.machine.index,0);p.dispose();
});
test('a transient decode failure can retry the same file and continue at a boundary',async()=>{
  const p=new T.Player(new Element(),T.demo(),id=>id);p.videos[1].failNextLoad=true;
  await p.start();await flush();assert.equal(p.records[1].ready,false);
  await p.prepare(1,'transition-1');assert.equal(p.records[1].ready,true);
  p.next();await p.boundary();assert.equal(p.machine.state,'transition');assert.equal(p.active,1);p.dispose();
});
test('Previous during the first camera movement cancels it and returns to the first idle',async()=>{
  const p=new T.Player(new Element(),T.demo(),id=>id);await p.start();await flush();p.next();await p.boundary();await flush();
  assert.equal(p.machine.state,'transition');await p.previous();assert.equal(p.machine.index,0);assert.equal(p.machine.state,'idle');assert.equal(p.videos[p.active].loop,true);p.dispose();
});
test('Previous uses the backward clip at the loop boundary with exactly two buffers and one advance',async()=>{
  const project=T.demo();project.scenes[1].backwardTransition='transition-3';
  const errors=[],p=new T.Player(new Element(),project,id=>id);p.addEventListener('error',e=>errors.push(e.detail.message));
  await p.start(1);await flush();const active=p.active;
  assert.equal(p.previous(),true);for(let i=0;i<20;i++){assert.equal(p.previous(),false);assert.equal(p.next(),false);}
  assert.equal(p.active,active);assert.equal(p.machine.index,1);assert.equal(p.videos[active].loop,false);
  await flush();assert.equal(p.records[1-active].id,'transition-3');
  await p.boundary();await flush();assert.equal(p.machine.state,'transition');assert.equal(p.records[p.active].id,'transition-3');
  assert.equal(p.previous(),false);assert.equal(p.records[1-p.active].id,'idle-1');
  await p.boundary();await flush();assert.equal(p.machine.index,0);assert.equal(p.machine.state,'idle');
  assert.equal(p.videos.length,2);assert.equal(p.videos[p.active].loop,true);assert.deepEqual(errors,[]);p.dispose();
});
test('canceling a backward queue restores the forward standby before Next',async()=>{
  const project=T.demo();project.scenes[1].backwardTransition='transition-3';
  const p=new T.Player(new Element(),project,id=>id);await p.start(1);await flush();
  p.previous();p.cancelQueue();await flush();assert.equal(p.machine.index,1);assert.equal(p.machine.state,'idle');
  assert.equal(p.videos[p.active].loop,true);assert.equal(p.records[1-p.active].id,'transition-2');
  p.next();await flush();await p.boundary();await flush();assert.equal(p.records[p.active].id,'transition-2');
  await p.boundary();assert.equal(p.machine.index,2);p.dispose();
});
test('slow or broken backward clips keep the current scene visible',async()=>{
  for(const url of ['slow-backward','broken-backward']){
    const project=T.demo();project.scenes[1].backwardTransition='transition-3';
    const errors=[],p=new T.Player(new Element(),project,id=>id==='transition-3'?url:id);p.addEventListener('error',e=>errors.push(e.detail.message));
    await p.start(1);await flush();const active=p.active;p.previous();await flush();await p.boundary();
    assert.equal(p.active,active);assert.equal(p.machine.index,1);assert.equal(p.machine.state,'queued');
    assert.equal(p.videos[active].classList.contains('is-active'),true);
    if(url.startsWith('slow')){p.videos[1-active].release();await flush();await p.boundary();await flush();await p.boundary();assert.equal(p.machine.index,0);}
    else {assert.match(errors.at(-1),/decode/);p.cancelQueue();assert.equal(p.machine.state,'idle');}
    p.dispose();
  }
});
test('Previous without a backward clip still switches directly and direct selection cancels a backward queue',async()=>{
  const project=T.demo(),p=new T.Player(new Element(),project,id=>id);await p.start(2);await flush();
  await p.previous();assert.equal(p.machine.index,1);assert.equal(p.machine.state,'idle');
  project.scenes[1].backwardTransition='transition-3';p.previous();await p.jump(3);await flush();
  assert.equal(p.machine.index,3);assert.equal(p.machine.target,null);assert.equal(p.machine.state,'idle');p.dispose();
});
test('browsers without video frame callbacks still wait for decoded data and swap two buffers',async()=>{
  globalThis.requestAnimationFrame=callback=>queueMicrotask(callback);
  const p=new T.Player(new Element(),T.demo(),id=>id);p.videos.forEach(v=>v.requestVideoFrameCallback=null);
  await p.start();await flush();p.next();await p.boundary();await flush();await p.boundary();
  assert.equal(p.machine.index,1);assert.equal(p.machine.state,'idle');assert.equal(p.videos.filter(v=>v.classList.contains('is-active')).length,1);p.dispose();
});

function stillProject(transition=false){const project=T.demo();project.scenes[0].loop='poster-1';project.scenes[0].transition=transition?'transition-1':null;project.scenes[1].loop='poster-2';project.scenes[0].overlays.forEach(o=>o.fadeOut=0);return project;}
test('a static scene fades both layer types before its backward transition and decodes destination layers',async()=>{
  const project=stillProject();project.scenes[1].backwardTransition='transition-3';
  project.scenes[0].overlays.push(T.imageOverlay('poster-4'));
  project.scenes[1].overlays=[T.overlay('Title',{fadeOut:10}),T.imageOverlay('poster-3',{fadeOut:30})];
  const p=new T.Player(new Element(),project,id=>id);await p.start(1);await flush();p.previous();
  assert.equal(p.machine.state,'queued');assert.equal(p.layer.children.every(el=>el.classList.contains('leave')),true);
  await new Promise(resolve=>setTimeout(resolve,45));assert.equal(p.machine.state,'transition');
  await p.boundary();assert.equal(p.machine.index,0);assert.equal(p.records[p.active].kind,'image');
  assert.equal(p.overlayMedia.get('poster-4').image.decoded,true);assert.equal(p.layer.children.at(-1).src,'poster-4');p.dispose();
});
test('a static background advances immediately and one burst still moves only one scene',async()=>{
  const p=new T.Player(new Element(),stillProject(),id=>id);await p.start();await flush();
  assert.equal(p.diagnostics().kind,'image');assert.equal(p.images[0].decoded,true);
  assert.equal(p.next(),true);for(let i=0;i<20;i++)assert.equal(p.next(),false);await flush();
  assert.equal(p.machine.index,1);assert.equal(p.machine.state,'idle');assert.equal(p.images[p.active].classList.contains('is-active'),true);
  assert.equal(p.videos.every(v=>v.paused),true);p.dispose();
});
test('an image starts its camera movement immediately and enters the next image when it ends',async()=>{
  const p=new T.Player(new Element(),stillProject(true),id=>id);await p.start();await flush();p.next();await flush();
  assert.equal(p.machine.state,'transition');assert.equal(p.records[p.active].kind,'video');
  await flush();await p.boundary();assert.equal(p.machine.index,1);assert.equal(p.records[p.active].kind,'image');p.dispose();
});
test('video scenes still wait for their loop boundary before entering an image',async()=>{
  const project=stillProject(true);project.scenes[0].loop='idle-1';const p=new T.Player(new Element(),project,id=>id);await p.start();await flush();
  p.next();await flush();assert.equal(p.machine.state,'queued');assert.equal(p.machine.index,0);
  await p.boundary();await flush();await p.boundary();assert.equal(p.machine.index,1);assert.equal(p.diagnostics().kind,'image');p.dispose();
});
test('slow image preload holds the old decoded image and cancellation prevents a late advance',async()=>{
  const p=new T.Player(new Element(),stillProject(),id=>id==='poster-2'?'slow-image':id);await p.start();await flush();p.next();
  assert.equal(p.machine.state,'queued');assert.equal(p.images[0].classList.contains('is-active'),true);p.cancelQueue();p.images[1].release();await flush();
  assert.equal(p.machine.index,0);assert.equal(p.machine.state,'idle');assert.equal(p.images[0].classList.contains('is-active'),true);
  p.next();await flush();assert.equal(p.machine.index,1);p.dispose();
});
test('image and text layers render in order and share opacity and fades at video loop boundaries',async()=>{
  const project=T.demo(),image=T.imageOverlay('poster-1',{x:25,y:20,width:30,opacity:65,fadeIn:1200,fadeOut:800});
  project.scenes[0].overlays.splice(1,0,image);
  const p=new T.Player(new Element(),project,id=>id);await p.start();await flush();
  const el=p.layer.children[1];assert.ok(el instanceof Image);assert.equal(el.src,'poster-1');assert.equal(el.draggable,false);
  assert.equal(p.overlayMedia.get('poster-1').image.decoded,true);assert.equal(el.style.opacity,.65);assert.equal(el.style.left,'25%');assert.equal(el.style['--fade-in'],'1200ms');
  assert.equal(p.layer.children[0].classList.contains('text-overlay'),true);assert.equal(el.classList.contains('enter'),true);
  p.videos[p.active].currentTime=7.5;p.next();assert.equal(el.classList.contains('leave'),true);assert.equal(el.style['--fade-out'],'500ms');
  p.cancelQueue();assert.equal(el.classList.contains('leave'),false);
  p.next();await p.boundary();assert.equal(p.layer.children.length,0);p.dispose();
});
test('static backgrounds keep both layer types visible through exit fades and cancellation clears the timer',async()=>{
  const project=stillProject(true);project.scenes[0].overlays=[T.overlay('Title',{fadeOut:10}),T.imageOverlay('poster-3',{fadeOut:30})];
  const p=new T.Player(new Element(),project,id=>id);await p.start();await flush();
  p.next();assert.equal(p.machine.state,'queued');assert.equal(p.layer.children.every(el=>el.classList.contains('leave')),true);
  p.cancelQueue();assert.equal(p.layer.children.some(el=>el.classList.contains('leave')),false);
  await new Promise(resolve=>setTimeout(resolve,45));assert.equal(p.machine.state,'idle');assert.equal(p.machine.index,0);
  p.next();assert.equal(p.machine.state,'queued');await new Promise(resolve=>setTimeout(resolve,45));
  assert.equal(p.machine.state,'transition');assert.equal(p.layer.children.length,0);p.dispose();
});
test('a scene waits for its image layers to decode and failed layers preserve the current scene',async()=>{
  const project=T.demo();project.scenes[1].overlays.push(T.imageOverlay('poster-4'));
  const p=new T.Player(new Element(),project,id=>id==='poster-4'?'slow-layer':id);await p.start();await flush();
  const old=p.active,jump=p.jump(1);await flush();assert.equal(p.active,old);assert.equal(p.machine.index,0);
  p.overlayMedia.get('poster-4').image.release();await jump;assert.equal(p.machine.index,1);
  project.scenes[2].overlays.push(T.imageOverlay('poster-3'));p.resolve=id=>id==='poster-3'?'broken-layer':id;
  const errors=[];p.addEventListener('error',e=>errors.push(e.detail.message));await p.jump(2);
  assert.equal(p.machine.index,1);assert.match(errors.at(-1),/decode an image layer/);p.dispose();
});
