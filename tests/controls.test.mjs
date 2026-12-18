import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import '../core/controls.js';
const T=globalThis.Traverse;

function send(target,type,properties={}) {
  const event=new Event(type,{cancelable:true});
  Object.keys(properties).forEach(key=>Object.defineProperty(event,key,{value:properties[key]}));
  target.dispatchEvent(event);return event;
}
function setup(t) {
  const keyboardTarget=new EventTarget(),surface=new EventTarget(),calls=[];
  const player={project:{scenes:Array.from({length:20},()=>({}))},next(){calls.push('next');},previous(){calls.push('previous');},togglePause(){calls.push('pause');},cancelQueue(){calls.push('cancel');},jump(index){calls.push(['jump',index]);}};
  const binding=T.bindPresentationControls({keyboardTarget,surface,getPlayer:()=>player,toggleFullscreen:()=>calls.push('fullscreen')});
  t.after(()=>binding.dispose());
  return {keyboardTarget,surface,calls,binding,key:(key,props={})=>send(keyboardTarget,'keydown',{key,...props})};
}

test('presentation navigation stays invisible for clickers, clicks, pause and mouse movement',t=>{
  const h=setup(t);
  for(const key of ['PageDown','ArrowRight',' ','Enter'])assert.equal(h.key(key).defaultPrevented,true);
  h.key('PageUp');h.key('ArrowLeft');h.key('p');h.key('Backspace');h.key('f');
  send(h.surface,'pointermove');send(h.surface,'pointerdown',{button:0});
  send(h.surface,'click',{button:0});
  assert.deepEqual(h.calls,['next','next','next','next','previous','previous','pause','cancel','fullscreen','next']);
  assert.equal(send(h.surface,'contextmenu').defaultPrevented,true);
});
test('numeric scene selection is silent, validates its destination, and clears partial input',t=>{
  const h=setup(t);h.key('1');h.key('2');assert.deepEqual(h.calls,[]);h.key('Enter');
  assert.deepEqual(h.calls,[['jump',11]]);
  h.key('9');h.key('9');h.key('Enter');assert.equal(h.calls.length,1);
  h.key('2');h.key('ArrowRight');h.key('Enter');assert.deepEqual(h.calls,[['jump',11],'next','next']);
});
test('former HUD shortcuts, repeated key events and save shortcuts cannot open presentation UI',t=>{
  const h=setup(t);
  for(const key of ['g','d','?'])assert.equal(h.key(key).defaultPrevented,true);
  assert.equal(h.key('Tab').defaultPrevented,false,'Tab keeps native keyboard focus navigation');
  assert.equal(h.key('s',{ctrlKey:true}).defaultPrevented,true);
  assert.equal(h.key('s',{metaKey:true}).defaultPrevented,true);
  h.key('PageDown',{repeat:true});h.key('ArrowRight',{altKey:true});
  send(h.surface,'click',{button:1});assert.deepEqual(h.calls,[]);
  h.binding.dispose();h.key('PageDown');send(h.surface,'click',{button:0});assert.deepEqual(h.calls,[]);
});
test('presenter fields and buttons keep native keys without navigating scenes',t=>{
  const h=setup(t),field={closest:()=>true};
  for(const key of ['1','ArrowRight','ArrowLeft','Backspace',' ','Enter','p','f','Tab']) {
    assert.equal(h.key(key,{target:field}).defaultPrevented,false);
  }
  assert.deepEqual(h.calls,[]);
  h.key('PageDown');assert.deepEqual(h.calls,['next'],'clicker navigation resumes outside controls');
});
test('editor presentation markup contains only the stage and loads shared silent controls',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const playback=html.match(/<dialog id="preview-dialog"[^>]*>([\s\S]*?)<\/dialog>/)[1];
  assert.match(playback,/id="presentation-stage"/);assert.match(playback,/is-presenting/);
  assert.doesNotMatch(playback,/<button|presentation-top|presentation-bottom|progress|picker|diagnostics|error/);
  assert.match(html,/src="core\/controls.js"/);
});
test('standalone playback starts without HUD DOM, keeps navigation silent, and records errors offscreen',async()=>{
  class Element extends EventTarget {
    constructor(id){super();this.id=id;this.hidden=false;this.disabled=false;this.classes=new Set();this.classList={add:name=>this.classes.add(name)};}
  }
  const document=new EventTarget(),ids=new Map(['shell','presentation-stage','start-screen','start-name','start-copy','start','start-presenter'].map(id=>[id,new Element(id)]));
  document.querySelector=selector=>{const el=ids.get(selector.slice(1));assert.ok(el,`Playback requested unexpected UI: ${selector}`);return el;};
  const calls=[],errors=[];
  class Player extends EventTarget {
    constructor(stage,project){super();assert.equal(stage.id,'presentation-stage');this.project=project;}
    async start(){calls.push('start');}next(){calls.push('next');}togglePause(){calls.push('pause');}
  }
  const context=vm.createContext({document,location:{hash:'',href:'file:///show/index.html'},console:{error:(...args)=>errors.push(args)},Traverse:{...T,Player,validate:p=>p},TRAVERSE_PROJECT:{name:'Sample',assets:[],scenes:[{}]}});
  vm.runInContext(await readFile(new URL('../player-ui.js',import.meta.url),'utf8'),context);
  let stopped=false;await ids.get('start').onclick({stopPropagation(){stopped=true;}});
  assert.equal(stopped,true);assert.equal(ids.get('start-screen').hidden,true);assert.equal(ids.get('shell').classes.has('is-presenting'),true);
  for(const key of ['PageDown','p','g','d','?'])send(document,'keydown',{key});
  send(ids.get('shell'),'pointermove');send(ids.get('shell'),'click',{button:0});
  assert.deepEqual(calls,['start','next','pause','next']);
  const error=new Event('error');error.detail={message:'A file could not be decoded.'};context.TraversePlayback.player.dispatchEvent(error);
  assert.equal(context.TraversePlayback.error,error.detail.message);assert.equal(errors.length,1);assert.equal(ids.get('start-screen').hidden,true);
});
