import test from 'node:test';
import assert from 'node:assert/strict';
import '../core/output.js';
const T=globalThis.Traverse;

test('output fit preserves 16:9, adds black margins, and offsets the entire picture',()=>{
  assert.deepEqual(T.outputRect(1920,1080,T.defaultOutput()),{width:1920,height:1080,left:0,top:0});
  assert.deepEqual(T.outputRect(1920,1080,{width:80,x:5,y:-5}),{width:1536,height:864,left:288,top:54});
  assert.deepEqual(T.outputRect(1600,1200,{width:80}),{width:1280,height:720,left:160,top:240});
  assert.deepEqual(T.outputRect(2560,1080,{width:50}),{width:960,height:540,left:800,top:270});
  assert.deepEqual(T.outputRect(1080,1920,T.defaultOutput()),{width:1080,height:607.5,left:0,top:656.25});
  assert.deepEqual(T.outputRect(1920,1080,{width:80,height:60,linked:false}),{width:1536,height:648,left:192,top:216});
});

test('invalid saved or received fit settings fall back to usable dimensions and pure black',()=>{
  assert.deepEqual(T.normalizeOutput(null),T.defaultOutput());
  assert.deepEqual(T.normalizeOutput({width:-20,height:0,x:Infinity,y:300,background:'red'}),{width:1,height:1,x:0,y:100,linked:true,background:'#000000'});
  assert.deepEqual(T.normalizeOutput({width:NaN,height:120,linked:false,x:-300,background:'#AA22BB'}),{width:100,height:100,x:-100,y:0,linked:false,background:'#aa22bb'});
  assert.deepEqual(T.loadOutput({get localStorage(){throw new Error('Storage disabled');}}),T.defaultOutput());
  const stored=new Map(),host={localStorage:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)}};
  T.saveOutput({width:72.5,x:4,background:'#102030'},host);
  assert.equal(T.loadOutput(host).width,72.5);assert.equal(T.loadOutput(host).height,72.5);assert.equal(T.loadOutput(host).background,'#102030');
  stored.set('traverse-output-fit-1','broken JSON');assert.deepEqual(T.loadOutput(host),T.defaultOutput());
});

test('audience fit resizes with its window and fullscreen without recreating playback',()=>{
  const host=new EventTarget(),shell={clientWidth:1920,clientHeight:1080,style:{}},stage={style:{}};let resizeCount=0;
  const fit=T.bindOutput(shell,stage,{host,onResize:()=>resizeCount++});
  fit.set({width:80,x:5,y:-5,background:'#123456'});
  assert.equal(shell.style.backgroundColor,'#123456');assert.equal(stage.style.width,'1536px');assert.equal(stage.style.left,'288px');assert.equal(stage.style.top,'54px');
  shell.clientWidth=1600;shell.clientHeight=1200;host.dispatchEvent(new Event('resize'));
  assert.equal(stage.style.width,'1280px');assert.equal(stage.style.height,'720px');assert.equal(stage.style.left,'240px');assert.equal(stage.style.top,'180px');assert.equal(resizeCount,1);
  fit.set(T.defaultOutput());assert.equal(shell.style.backgroundColor,'#000000');assert.equal(stage.style.top,'150px');
  fit.dispose();host.dispatchEvent(new Event('resize'));assert.equal(resizeCount,1);
});
