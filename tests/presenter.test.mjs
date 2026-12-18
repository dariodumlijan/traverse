import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import '../core/model.js';import '../core/machine.js';import '../core/player.js';import '../core/controls.js';import '../core/output.js';import '../core/link.js';
const T=globalThis.Traverse;
const flush=()=>new Promise(resolve=>setImmediate(resolve));

// Minimal media DOM, as in player.test.mjs.
class Classes{constructor(){this.s=new Set();}add(...s){s.forEach(x=>this.s.add(x));}remove(...s){s.forEach(x=>this.s.delete(x));}contains(s){return this.s.has(s);}}
class Element extends EventTarget{
  constructor(){super();this.classList=new Classes();this.style={setProperty(k,v){this[k]=v;}};this.dataset={};this.children=[];}
  append(el){this.children.push(el);el.parent=this;}replaceChildren(){this.children=[];}setAttribute(){}removeAttribute(){}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  set className(value){this.classList=new Classes();this.classList.add(...value.split(' '));}
  querySelector(selector){const id=selector.match(/data-id="([^"]+)"/)?.[1];return this.children.find(el=>el.dataset.id===id)||null;}
  querySelectorAll(selector){return this.children.filter(el=>el.classList.contains(selector.slice(1)));}
}
class Video extends Element{
  constructor(){super();this._time=0;this.duration=8;this.readyState=0;this.paused=true;}
  get currentTime(){return this._time;}set currentTime(t){this._time=t;queueMicrotask(()=>this.dispatchEvent(new Event('seeked')));}
  load(){if(!this.src)return;queueMicrotask(()=>{this.readyState=2;this.dispatchEvent(new Event('loadeddata'));});}
  async play(){this.paused=false;}pause(){this.paused=true;}
  requestVideoFrameCallback(fn){queueMicrotask(()=>fn(0,{}));return 1;}cancelVideoFrameCallback(){}
}
class Image extends Element{
  set src(url){this._src=url;queueMicrotask(()=>this.dispatchEvent(new Event('load')));}get src(){return this._src;}async decode(){}
}
globalThis.document={createElement:tag=>tag==='video'?new Video():tag==='img'?new Image():new Element()};
globalThis.CSS={escape:s=>s};

// Two fake tabs. Each one's postMessage delivers to it with the other tab as the source, like window.postMessage.
function tabs({block=false}={}){
  const tab=()=>{const w=new EventTarget();w.closed=false;w.sent=[];return w;};
  const presenter=tab(),audience=tab();
  const deliver=(to,from)=>data=>{to.sent.push(data);queueMicrotask(()=>{if(to.closed)return;const e=new Event('message');e.data=data;e.source=from;to.dispatchEvent(e);});};
  audience.postMessage=deliver(audience,presenter);presenter.postMessage=deliver(presenter,audience);
  audience.close=()=>{audience.closed=true;};audience.focus=()=>{};
  presenter.opened=[];presenter.open=(url,name)=>{presenter.opened.push([url,name]);return block?null:audience;};
  return {presenter,audience};
}

test('player status reports the queued countdown for video loops, transitions and static exit fades',async()=>{
  const project=T.demo();project.assets.push({id:'still',name:'still.jpg',path:'still.jpg',type:'image/jpeg'});
  project.scenes[2].loop='still';project.scenes[2].overlays.forEach(o=>{o.fadeOut=500;});
  const p=new T.Player(new Element(),project,id=>id);await p.start();await flush();
  let s=p.status();assert.equal(s.state,'idle');assert.equal(s.kind,'video');assert.equal(s.index,0);assert.equal(s.target,null);assert.equal(s.standbyReady,true);
  p.videos[p.active]._time=5;s=p.status();assert.equal(s.remaining,3000);assert.equal(s.total,8000);
  p.next();s=p.status();assert.equal(s.state,'queued');assert.equal(s.target,1);assert.equal(s.direction,1);assert.equal(s.movement,true);assert.equal(s.remaining,3000);
  await p.boundary();await flush();s=p.status();assert.equal(s.state,'transition');p.videos[p.active].duration=2;p.videos[p.active]._time=.5;
  assert.equal(p.status().remaining,1500);assert.equal(p.status().target,1);
  await p.jump(2);await flush();s=p.status();assert.equal(s.kind,'image');assert.equal(s.remaining,null);assert.equal(s.pending,null);
  p.next();s=p.status();assert.equal(s.state,'queued');assert.equal(s.total,500);assert.ok(s.remaining>400&&s.remaining<=500);
  p.cancelQueue();assert.equal(p.status().state,'idle');
  const jumping=p.jump(0);assert.equal(p.status().pending,0);await jumping;assert.equal(p.status().pending,null);p.dispose();
});

test('the audience link hands over the project, relays status, and accepts commands only from the presenter tab',async t=>{
  const {presenter,audience}=tabs(),blob=new Blob(['x'],{type:'video/mp4'});
  const project=T.demo(),remote=T.connectAudience({url:'player.html#audience',project,media:{'idle-1':blob,'idle-2':'assets/idle-2.mp4'},host:presenter,retry:5});t.after(()=>remote.dispose());
  const inits=[],calls=[];let player=null;
  const fakePlayer={status:()=>({state:'idle',index:1}),next(){calls.push('next');},previous(){calls.push('previous');},jump(i){calls.push(['jump',i]);},togglePause(){calls.push('pause');},cancelQueue(){calls.push('cancel');},addEventListener(){},removeEventListener(){}};
  const served=T.serveAudience({opener:presenter,host:audience,getPlayer:()=>player,onInit:(p,m)=>inits.push([p,m]),onStart:()=>{player=fakePlayer;served.attach(player);}});
  assert.equal(remote.open(),true);assert.deepEqual(presenter.opened,[['player.html#audience','traverse-audience']]);assert.equal(remote.link,'connecting');
  await flush();
  assert.equal(inits[0][0],project);assert.equal(inits[0][1]['idle-1'],blob,'imported media is passed by reference, not copied');
  assert.equal(remote.link,'connected');assert.equal(remote.status.started,false);
  remote.next();await flush();assert.deepEqual(calls,[],'commands before start are ignored');
  remote.start();await flush();assert.equal(remote.status.started,true);assert.equal(remote.status.index,1);
  remote.next();remote.previous();remote.jump(3);remote.togglePause();remote.cancelQueue();await flush();
  assert.deepEqual(calls,['next','previous',['jump',3],'pause','cancel']);
  // A message from any other window is ignored, as is an unknown command.
  const stranger=new Event('message');stranger.data={channel:T.presenterChannel,type:'command',name:'next'};stranger.source={};audience.dispatchEvent(stranger);
  const unknown=new Event('message');unknown.data={channel:T.presenterChannel,type:'command',name:'dispose'};unknown.source=presenter;audience.dispatchEvent(unknown);
  await flush();assert.equal(calls.length,5);
  // Closing the audience tab is detected; ending closes it.
  audience.closed=true;await new Promise(r=>setTimeout(r,20));assert.equal(remote.link,'closed');
  remote.dispose({close:true});served.dispose();
});

test('a blocked audience tab is reported and can be reopened from a later click',async()=>{
  const {presenter}=tabs({block:true});
  const remote=T.connectAudience({url:'index.html#audience',project:T.demo(),host:presenter});
  assert.equal(remote.open(),false);assert.equal(remote.link,'blocked');assert.equal(remote.next(),false);remote.dispose();
});

test('a reloaded audience asks for the project again and the presenter resends it',async t=>{
  const {presenter,audience}=tabs(),inits=[];
  const remote=T.connectAudience({url:'a',project:T.demo(),host:presenter,retry:1000});t.after(()=>remote.dispose());
  let served=T.serveAudience({opener:presenter,host:audience,getPlayer:()=>null,onInit:p=>inits.push(p),onStart(){}});t.after(()=>served.dispose());
  remote.open();await flush();assert.ok(inits.length>=1);assert.equal(remote.link,'connected');
  audience.dispatchEvent(new Event('pagehide'));await flush();assert.equal(remote.link,'connecting');
  const before=inits.length;served.dispose();served=T.serveAudience({opener:presenter,host:audience,getPlayer:()=>null,onInit:p=>inits.push(p),onStart(){}});
  await flush();await flush();assert.ok(inits.length>before);assert.equal(remote.link,'connected');
});

test('screen fit is sent before start, updated live, remembered, and restored after audience reload',async t=>{
  const {presenter,audience}=tabs(),stored=new Map(),outputs=[];
  presenter.localStorage={getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)};
  const remote=T.connectAudience({url:'a',project:T.demo(),host:presenter,retry:1000});t.after(()=>remote.dispose());
  let served=T.serveAudience({opener:presenter,host:audience,getPlayer:()=>null,onInit(){},onStart(){},onOutput:o=>outputs.push(o)});t.after(()=>served.dispose());
  remote.setOutput({width:75,x:-4,y:3,background:'#112233'});
  remote.open();await flush();assert.deepEqual(outputs.at(-1),remote.output);
  remote.setOutput({width:65,height:80,linked:false,x:6,y:-2,background:'#000000'});await flush();
  assert.deepEqual(outputs.at(-1),remote.output);assert.deepEqual(T.loadOutput(presenter),remote.output);
  const before=outputs.length,e=new Event('message');e.source={};e.data={channel:T.presenterChannel,type:'output',output:{width:1}};audience.dispatchEvent(e);
  assert.equal(outputs.length,before,'other windows cannot change the audience fit');
  audience.dispatchEvent(new Event('pagehide'));await flush();served.dispose();
  served=T.serveAudience({opener:presenter,host:audience,getPlayer:()=>null,onInit(){},onStart(){},onOutput:o=>outputs.push(o)});
  await flush();assert.equal(outputs.length,before+1);assert.deepEqual(outputs.at(-1),remote.output);
  remote.setOutput(T.defaultOutput());await flush();assert.equal(outputs.at(-1).width,100);assert.equal(outputs.at(-1).background,'#000000');
});

test('presenter keys work without a click surface and report typed scene numbers',t=>{
  const keyboardTarget=new EventTarget(),calls=[],numbers=[];
  const player={project:{scenes:Array.from({length:12},()=>({}))},next(){calls.push('next');},previous(){calls.push('previous');},togglePause(){},cancelQueue(){calls.push('cancel');},jump(i){calls.push(['jump',i]);}};
  const binding=T.bindPresentationControls({keyboardTarget,getPlayer:()=>player,toggleFullscreen(){},onNumber:n=>numbers.push(n)});t.after(()=>binding.dispose());
  const key=k=>{const e=new Event('keydown',{cancelable:true});Object.defineProperty(e,'key',{value:k});keyboardTarget.dispatchEvent(e);};
  key('PageDown');key('1');key('1');key('Enter');key('4');key('Backspace');
  assert.deepEqual(calls,['next',['jump',10],'cancel']);assert.deepEqual(numbers,['1','11','','4','']);
});

test('presenter fit controls link dimensions, validate edits, reset, and remove listeners on exit',async()=>{
  class Node extends EventTarget {
    constructor(){super();this.dataset={};this.style={};this.classList={add(){},remove(){},toggle(){}};this.value='';this.textContent='';}
    append(){}replaceChildren(){}setAttribute(){}blur(){}closest(){return this.dataset.pc?this:null;}
  }
  const refs=new Map(),buttons=new Map(),fields=[],root=new Node();
  Object.defineProperty(root,'innerHTML',{set(html){
    for(const [,key] of html.matchAll(/data-ref="([^"]+)"/g))refs.set(key,new Node());
    for(const [,key] of html.matchAll(/data-pc="([^"]+)"/g)){const node=new Node();node.dataset.pc=key;buttons.set(key,node);}
    for(const [,attrs] of html.matchAll(/<input\s+([^>]+)>/g)){const node=new Node();node.dataset.output=attrs.match(/data-output="([^"]+)"/)[1];node.type=attrs.match(/type="([^"]+)"/)[1];fields.push(node);}
  }});
  root.querySelectorAll=selector=>selector==='[data-ref]'?[...refs].map(([key,node])=>{node.dataset.ref=key;return node;}):selector==='[data-output]'?fields:[];
  root.querySelector=selector=>buttons.get(selector.match(/data-pc="([^"]+)"/)?.[1])||null;
  const values=[],remote=new EventTarget();remote.link='closed';remote.output=T.defaultOutput();remote.setOutput=o=>values.push(o);
  const context=vm.createContext({Traverse:{...T},document:{createElement:()=>new Node()},requestAnimationFrame:()=>1,cancelAnimationFrame(){},Date});
  vm.runInContext(await readFile(new URL('../presenter.js',import.meta.url),'utf8'),context);
  const ui=new context.Traverse.PresenterConsole(root,{project:{name:'Fit test',assets:[],scenes:[{name:'One',overlays:[]}]},resolve:()=>null,remote});
  const field=(key,type='number')=>fields.find(n=>n.dataset.output===key&&n.type===type);
  const edit=(key,value,type='number',event='input')=>{const target=field(key,type);if(type==='checkbox')target.checked=value;else target.value=value;const e=new Event(event);Object.defineProperty(e,'target',{value:target});root.dispatchEvent(e);};
  assert.equal(field('width').value,100);assert.equal(field('background','color').value,'#000000');
  edit('height','72.5');assert.equal(values.at(-1).width,72.5);assert.equal(field('width').value,72.5);
  edit('linked',false,'checkbox','change');edit('width','60');assert.equal(values.at(-1).height,72.5);
  edit('x','-4.5');edit('y','3');assert.equal(values.at(-1).x,-4.5);assert.equal(values.at(-1).y,3);
  edit('background','#123ABC','text');assert.equal(values.at(-1).background,'#123abc');assert.equal(field('background','color').value,'#123abc');
  const count=values.length;edit('width','');edit('background','oops','text','change');assert.equal(values.length,count);assert.equal(field('background','text').value,'#123abc');
  const status=new Event('status');status.detail={started:false,viewport:{width:1920,height:1080}};remote.dispatchEvent(status);
  assert.match(refs.get('outputSize').textContent,/Picture 1152 × 783 px/);
  const reset=new Event('click');Object.defineProperty(reset,'target',{value:buttons.get('reset-output')});root.dispatchEvent(reset);
  assert.deepEqual(values.at(-1),T.defaultOutput());assert.equal(field('height').value,100);
  ui.dispose();const after=values.length;edit('width','50');assert.equal(values.length,after);
});

async function playerUI({hash='',opener=null}={}){
  class El extends EventTarget{
    constructor(id){super();this.id=id;this.hidden=false;this.disabled=false;this.textContent='';this.style={};this.clientWidth=1920;this.clientHeight=1080;this.classes=new Set();this.classList={add:n=>this.classes.add(n),remove:n=>this.classes.delete(n)};}
    replaceChildren(){}
  }
  const document=new EventTarget(),ids=new Map(),calls=[],consoles=[];
  document.querySelector=selector=>{const id=selector.slice(1);if(!ids.has(id))ids.set(id,new El(id));return ids.get(id);};
  document.documentElement={requestFullscreen:async()=>{calls.push('fullscreen');}};
  class Player extends EventTarget{
    constructor(stage,project,resolve){super();this.project=project;this.resolve=resolve;calls.push(['player',project.name]);}
    async start(){calls.push('start');}next(){calls.push('next');}status(){return {state:'idle',index:0};}dispose(){calls.push('dispose');}
  }
  class PresenterConsole{constructor(root,options){consoles.push(options);this.root=root;}setNumber(){}dispose(){}}
  const win=new EventTarget();
  const context=vm.createContext({document,location:{hash,href:`file:///show/index.html${hash}`},opener,console,Blob,URL,
    addEventListener:(...a)=>win.addEventListener(...a),removeEventListener:(...a)=>win.removeEventListener(...a),dispatch:e=>win.dispatchEvent(e),
    Traverse:{...T,Player,PresenterConsole,validate:p=>p},TRAVERSE_PROJECT:{name:'Local',assets:[{id:'a',path:'media/a.mp4'}],scenes:[{}]}});
  context.open=(url,name)=>{calls.push(['open',url,name]);return null;};
  vm.runInContext(await readFile(new URL('../player-ui.js',import.meta.url),'utf8'),context);
  return {context,ids,calls,consoles,win};
}

test('offline player opens the audience tab and becomes the presenter view',async()=>{
  const h=await playerUI();
  h.ids.get('start-presenter').onclick({stopPropagation(){}});
  assert.deepEqual(h.calls,[['open','file:///show/index.html#audience','traverse-audience']]);
  assert.equal(h.ids.get('start-screen').hidden,true);assert.equal(h.ids.get('presenter-console').hidden,false);
  assert.equal(h.consoles[0].project.name,'Local');assert.equal(h.consoles[0].resolve('a'),'media/a.mp4');
  assert.equal(h.context.TraversePlayback.presenter.link,'blocked','the pop-up blocker result is shown with a Reopen action');
  // Keys go to the remote, not to a local player: nothing starts playing in the presenter tab.
  const key=new Event('keydown',{cancelable:true});Object.defineProperty(key,'key',{value:' '});h.context.document?.dispatchEvent?.(key);
  assert.equal(h.context.TraversePlayback.player,undefined);
});

test('audience tab waits for the presenter project, starts fullscreen on click, and keeps playing on reconnect',async()=>{
  const opener=new EventTarget(),posted=[];opener.closed=false;opener.postMessage=data=>posted.push(data);
  const h=await playerUI({hash:'#audience',opener});
  const send=data=>{const e=new Event('message');e.data={channel:T.presenterChannel,...data};e.source=opener;h.win.dispatchEvent(e);};
  assert.equal(posted[0].type,'hello');assert.equal(h.ids.get('start').disabled,true);assert.equal(h.ids.get('start-presenter').hidden,true);
  const project={name:'From editor',assets:[{id:'x',path:'media/x.mp4'}],scenes:[{}]};
  send({type:'init',project,media:{x:'assets/x.mp4'}});
  assert.equal(h.ids.get('start').disabled,false);assert.equal(h.ids.get('start-name').textContent,'From editor');
  assert.equal(posted.at(-1).type,'status');assert.equal(posted.at(-1).status.started,false);
  await h.ids.get('start').onclick({stopPropagation(){}});
  assert.deepEqual(h.calls,['fullscreen',['player','From editor'],'start']);
  assert.equal(h.context.TraversePlayback.player.resolve('x'),'assets/x.mp4');assert.equal(posted.at(-1).status.started,true);
  send({type:'command',name:'next',args:[]});assert.equal(h.calls.at(-1),'next');
  send({type:'init',project:JSON.parse(JSON.stringify(project)),media:{x:'assets/x.mp4'}});
  assert.equal(h.calls.includes('dispose'),false,'a reconnecting presenter view does not interrupt playback');
  send({type:'output',output:{width:80,x:5,y:-5,background:'#123456'}});
  assert.equal(h.ids.get('presentation-stage').style.width,'1536px');assert.equal(h.ids.get('presentation-stage').style.left,'288px');assert.equal(h.ids.get('presentation-stage').style.top,'54px');
  assert.equal(h.ids.get('shell').style.backgroundColor,'#123456');assert.equal(h.calls.includes('dispose'),false,'fitting the output keeps the running player');
  send({type:'init',project:{...project,name:'Changed'},media:{}});
  assert.deepEqual(h.calls.slice(-3),['dispose',['player','Changed'],'start']);
});
