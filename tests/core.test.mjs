import test from 'node:test';
import assert from 'node:assert/strict';
import '../core/model.js';
import '../core/machine.js';
import '../core/zip.js';
const T=globalThis.Traverse;

test('one clicker burst queues exactly one scene and cannot skip a scene',()=>{
  const m=new T.SceneMachine(T.demo().scenes);
  assert.equal(m.next(),true);
  for(let i=0;i<30;i++)assert.equal(m.next(),false);
  assert.equal(m.index,0);assert.equal(m.state,'queued');
  assert.deepEqual(m.boundary(),{type:'transition',index:0,target:1});
  assert.equal(m.next(),false);assert.equal(m.index,0);
  assert.deepEqual(m.finish(),{type:'idle',index:1});
  assert.equal(m.target,null);assert.equal(m.next(),true);
});
test('idle can loop indefinitely; final scene never advances beyond the project',()=>{
  const m=new T.SceneMachine(T.demo().scenes);
  for(let i=0;i<10000;i++)assert.deepEqual(m.boundary(),{type:'loop',index:0});
  assert.equal(m.jump(3),true);assert.equal(m.next(),false);assert.equal(m.jump(4),false);
  assert.equal(m.index,3);assert.equal(m.state,'idle');
});
test('missing transition cuts to the next idle only at a loop boundary',()=>{
  const scenes=T.demo().scenes;scenes[0].transition=null;const m=new T.SceneMachine(scenes);
  m.next();assert.equal(m.index,0);assert.deepEqual(m.boundary(),{type:'idle',index:1});
});
test('backward navigation selects its own movement and rejects repeated or out-of-range inputs',()=>{
  const scenes=T.demo().scenes;scenes[1].backwardTransition='transition-3';const m=new T.SceneMachine(scenes);
  assert.equal(m.previous(),false);m.jump(1);assert.equal(m.previous(),true);
  assert.equal(m.transition,'transition-3');assert.equal(m.next(),false);assert.equal(m.previous(),false);
  assert.deepEqual(m.boundary(),{type:'transition',index:1,target:0});assert.equal(m.previous(),false);
  assert.deepEqual(m.finish(),{type:'idle',index:0});assert.equal(m.previous(),false);
});
test('legacy projects default to no backward movement and backward clips must reference an MP4',()=>{
  const p=T.demo();assert.equal(T.validate(p).scenes[1].backwardTransition,null);
  p.scenes[1].backwardTransition='transition-1';assert.equal(T.validate(p).scenes[1].backwardTransition,'transition-1');
  p.scenes[1].backwardTransition='poster-1';assert.throws(()=>T.validate(p),/transitions must be MP4/);
  p.scenes[1].backwardTransition='missing';assert.throws(()=>T.validate(p),/Missing asset.*backwardTransition/);
});
test('direct navigation cancels both queued and running transitions',()=>{
  const m=new T.SceneMachine(T.demo().scenes);m.next();m.jump(2);assert.equal(m.target,null);assert.equal(m.state,'idle');
  m.next();m.boundary();assert.equal(m.state,'transition');m.jump(0);assert.deepEqual(m.finish(),{type:'loop',index:0});
});
test('portable project round trips binary media, UTF-8 names, and editable configuration',async()=>{
  const project=T.demo(),video=new Uint8Array([0,255,1,128,42,0,254]);
  const archive=await T.zip([{name:'project.json',data:JSON.stringify(project)},{name:'media/mountain.mp4',data:new Blob([video])},{name:'notes/旅.txt',data:'A journey — offline.'}]);
  const files=await T.unzip(archive);assert.deepEqual(T.validate(JSON.parse(await files.get('project.json').text())),T.validate(project));
  assert.deepEqual(new Uint8Array(await files.get('media/mountain.mp4').arrayBuffer()),video);assert.equal(await files.get('notes/旅.txt').text(),'A journey — offline.');
});
test('damaged ZIP media is rejected by checksum',async()=>{
  const archive=await T.zip([{name:'video.mp4',data:new Uint8Array([1,2,3,4])}]);const bytes=new Uint8Array(await archive.arrayBuffer());bytes[40]^=255;
  await assert.rejects(T.unzip(new Blob([bytes])),/damaged/);
});
test('invalid project media, duplicate scene IDs and external URLs are rejected',()=>{
  const p=T.demo();p.assets[0].path='https://example.com/remote.mp4';assert.throws(()=>T.validate(p),/path/);
  p.assets[0].path='../secret.mp4';assert.throws(()=>T.validate(p),/path/);
  p.assets[0].path='assets/idle-1.mp4';p.scenes[1].id=p.scenes[0].id;assert.throws(()=>T.validate(p),/unique/);
});
test('untrusted text settings are constrained to valid styles',()=>{
  const p=T.demo(),o=p.scenes[0].overlays[0];o.x=1000;o.fontSize=-40;o.color='red; background:url(https://example.com)';o.fontFamily='RemoteFont';
  const result=T.validate(p).scenes[0].overlays[0];assert.equal(result.x,95);assert.equal(result.fontSize,12);assert.equal(result.color,'#ffffff');assert.equal(result.fontFamily,'Arial');
});

test('project validation permits image backgrounds and rejects images used as camera movements',()=>{
 const p=T.demo();p.scenes[0].loop='poster-1';assert.equal(T.validate(p).scenes[0].loop,'poster-1');p.scenes[0].transition='poster-2';assert.throws(()=>T.validate(p),/transitions must be MP4/);
});
test('image layers retain their asset, order, position and fades alongside legacy text',()=>{
  const p=T.demo(),image=T.imageOverlay('poster-1',{x:32,y:14,width:24,opacity:65,fadeIn:1200,fadeOut:800});
  p.scenes[0].overlays.splice(1,0,image);
  const result=T.validate(p);assert.deepEqual(result.scenes[0].overlays[1],image);
  assert.equal(result.scenes[0].overlays[0].text,p.scenes[0].overlays[0].text);
  image.asset='idle-1';assert.throws(()=>T.validate(p),/Image layers must reference/);
  image.asset='missing';assert.throws(()=>T.validate(p),/Image layers must reference/);
  image.asset='poster-1';image.fadeOut=20000;image.opacity=-1;image.width=200;
  const constrained=T.validate(p).scenes[0].overlays[1];assert.equal(constrained.fadeOut,10000);assert.equal(constrained.opacity,0);assert.equal(constrained.width,100);
});
test('layer opacity and custom fade durations are written as CSS properties for both layer types',()=>{
  for(const layer of [T.overlay('Title'),T.imageOverlay('poster-1')]){
    const properties=new Map(),el={style:{setProperty:(name,value)=>properties.set(name,String(value))}};
    Object.assign(layer,{opacity:65,fadeIn:1200,fadeOut:800});T.styleOverlay(el,layer);
    assert.equal(el.style.opacity,.65);assert.equal(properties.get('--text-opacity'),'0.65');
    assert.equal(properties.get('--fade-in'),'1200ms');assert.equal(properties.get('--fade-out'),'800ms');
  }
});
