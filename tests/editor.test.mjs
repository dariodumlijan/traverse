import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import '../core/model.js';import '../core/media.js';import '../core/zip.js';
const T=globalThis.Traverse;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
class DiskFile extends Blob {
  constructor(parts,name,type){super(parts,{type});this.name=name;}
  async arrayBuffer(){if(this.missing)throw new DOMException('A requested file or directory could not be found.','NotFoundError');return super.arrayBuffer();}
}
async function editor(){
  const nodes=new Map(),urls=new Map(),downloads=[];
  class Element extends EventTarget{
    constructor(id=''){super();this.id=id;this.dataset={};this.children=[];this.style={setProperty(k,v){this[k]=v;}};this.value='';this.files=[];this.hidden=false;this.open=false;this.classList={add(){},remove(){},toggle(){}};}
    querySelectorAll(selector){return selector==='[data-thumbnail]'?this.thumbnails||[]:[];}
    set innerHTML(html){this.html=html;this.thumbnails=[...html.matchAll(/data-thumbnail="(\d+)"/g)].map(m=>{const el=new Element();el.dataset.thumbnail=m[1];return el;});for(const m of html.matchAll(/id="([^"]+)"/g))if(!nodes.has(m[1]))nodes.set(m[1],new Element(m[1]));}
    get innerHTML(){return this.html||'';}
    setAttribute(){}removeAttribute(){}append(el){this.children.push(el);}replaceChildren(){}remove(){}focus(){}
    matches(){return false;}
    closest(selector){return selector==='[data-action]'&&this.dataset.action?this:null;}
    showModal(){this.open=true;}close(){this.open=false;}
    click(){if(this.download)downloads.push({name:this.download,blob:urls.get(this.href)});}
  }
  class Image extends Element{
    constructor(){super();this.naturalWidth=1920;this.naturalHeight=1080;}
    set src(url){this.url=url;queueMicrotask(()=>this.onload?.());}
    async decode(){}
  }
  class Video extends Element{
    constructor(){super();this.duration=2;this.videoWidth=1920;this.videoHeight=1080;}
    load(){if(this.src)queueMicrotask(()=>this.onloadeddata?.());}
    removeAttribute(name){if(name==='src')this.src='';}
  }
  const document=new EventTarget();document.querySelector=selector=>{
    const id=selector.startsWith('#')?selector.slice(1):selector;
    if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);
  };
  document.querySelectorAll=()=>[];document.body=new Element();document.head=new Element();
  document.createElement=tag=>tag==='img'?new Image():tag==='video'?new Video():new Element();
  const Player=class extends EventTarget{
    constructor(stage,project){super();this.project=project;this.machine={index:0};this.paused=false;}
    async start(index){this.machine.index=index;this.dispatchEvent(new Event('scene'));}
    dispose(){}renderOverlays(){}
  };
  const runtimeContext=vm.createContext({window:{}});vm.runInContext(await readFile(new URL('../runtime-source.js',import.meta.url),'utf8'),runtimeContext);
  const context=vm.createContext({document,Traverse:{...T,Player},TraverseRuntime:runtimeContext.window.TraverseRuntime,Blob,URL:{createObjectURL:blob=>{const url=`blob:${urls.size}`;urls.set(url,blob);return url;},revokeObjectURL(){}},location:{protocol:'file:'},console,setTimeout:(...args)=>{const timer=setTimeout(...args);timer.unref();return timer;},clearTimeout,structuredClone});
  vm.runInContext(await readFile(new URL('../app.js',import.meta.url),'utf8'),context);await flush();
  function action(name,data={}){const target=new Element();target.dataset={action:name,...data};const e=new Event('click');Object.defineProperty(e,'target',{value:target});document.dispatchEvent(e);}
  function field(name,value){const target=new Element();target.dataset.layerField=name;target.value=value;target.nextElementSibling=new Element();const e=new Event('input');Object.defineProperty(e,'target',{value:target});nodes.get('inspector-content').dispatchEvent(e);}
  async function settle(){for(let i=0;i<8;i++)await flush();}
  return {context,nodes,downloads,action,field,settle,input:(id,files)=>{const input=document.querySelector(`#${id}`);input.files=files;input.dispatchEvent(new Event('change'));}};
}
test('editor imports JPG/PNG, saves owned image bytes, and exports the standalone player',async()=>{
  for(const [extension,type] of [['png','image/png'],['jpg','image/jpeg']]){
    const h=await editor();h.action('new');h.nodes.get('new-name').value='Image project';h.action('create-project');await h.settle();
    const bytes=new Uint8Array([0,255,42,128]);const file=new DiskFile([bytes],`scene.${extension}`,type);
    h.action('import-loop');h.input('media-input',[file]);await h.settle();file.missing=true;
    const project=h.context.TraverseStudio.project;assert.equal(project.assets.length,1);assert.equal(project.assets[0].type,type);assert.equal(project.scenes[0].loop,project.assets[0].id);assert.equal(h.nodes.get('scrubber').disabled,true);
    h.action('save');await h.settle();assert.equal(h.downloads.length,1);
    const saved=await T.unzip(h.downloads[0].blob),config=JSON.parse(await saved.get('project.json').text());
    assert.deepEqual(new Uint8Array(await saved.get(config.assets[0].path).arrayBuffer()),bytes);
    h.action('export-playback');await h.settle();assert.equal(h.downloads.length,2);
    const exported=await T.unzip(h.downloads[1].blob);assert.ok(exported.has('core/controls.js'));assert.ok(exported.has('core/output.js'));assert.ok(exported.has(config.assets[0].path));
    assert.doesNotMatch(await exported.get('index.html').text(),/presentation-progress|presentation-top/);
  }
});
test('save names missing imported media and resumes after relinking without changing text or asset IDs',async()=>{
  const h=await editor(),scene=T.scene('Existing scene');scene.loop='original';scene.poster='original';scene.overlays[0].text='Keep this title';
  const project={version:1,id:'old-draft',name:'Old draft',scenes:[scene],assets:[{id:'original',name:'original.png',path:'media/original.png',type:'image/png'}]};
  h.input('project-input',[new DiskFile([JSON.stringify(project)],'project.json','application/json')]);await h.settle();
  h.action('save');await h.settle();assert.equal(h.downloads.length,0);assert.equal(h.nodes.get('modal-title').textContent,'Locate missing media');
  assert.match(h.nodes.get('modal-content').innerHTML,/original.png/);
  h.input('relink-input',[new DiskFile(['restored image'],'original.png','image/png')]);await h.settle();
  assert.equal(h.downloads.length,1);const files=await T.unzip(h.downloads[0].blob),config=JSON.parse(await files.get('project.json').text());
  assert.equal(config.scenes[0].loop,'original');assert.equal(config.scenes[0].overlays[0].text,'Keep this title');assert.equal(await files.get('media/original.png').text(),'restored image');
});
test('image layers import, edit, duplicate, reorder, replace and round trip in projects and offline exports',async()=>{
  for(const [extension,type] of [['png','image/png'],['jpg','image/jpeg']]){
    const h=await editor();h.action('new');h.nodes.get('new-name').value='Layer project';h.action('create-project');await h.settle();
    h.action('import-loop');h.input('media-input',[new DiskFile(['background'],'bg.jpg','image/jpeg')]);await h.settle();
    const project=h.context.TraverseStudio.project,scene=project.scenes[0],background=scene.loop;
    h.action('add-image');assert.match(h.nodes.get('modal-content').innerHTML,/Import image/);
    h.action('import-image');assert.doesNotMatch(h.nodes.get('media-input').accept,/mp4/);
    const file=new DiskFile(['original layer'],`logo.${extension}`,type);h.input('media-input',[file]);await h.settle();file.missing=true;
    const image=scene.overlays[1];assert.equal(image.type,'image');assert.equal(scene.loop,background);assert.equal(project.assets.find(a=>a.id===image.asset).type,type);
    assert.match(h.nodes.get('inspector-content').innerHTML,/Fade in/);assert.doesNotMatch(h.nodes.get('inspector-content').innerHTML,/Typography/);
    for(const [field,value] of Object.entries({x:35,y:20,width:25,opacity:65,fadeIn:1200,fadeOut:800}))h.field(field,value);
    h.action('duplicate-layer');const copy=scene.overlays[2];assert.equal(copy.asset,image.asset);assert.notEqual(copy.id,image.id);
    h.action('layer-backward');assert.equal(scene.overlays[1].id,copy.id);
    h.action('delete-layer',{id:copy.id});assert.equal(scene.overlays.length,2);
    h.action('select-layer',{id:image.id});h.action('replace-image');h.input('media-input',[new DiskFile(['replacement layer'],`replacement.${extension}`,type)]);await h.settle();
    assert.equal(scene.overlays[1].id,image.id);assert.equal(image.width,25);assert.equal(scene.loop,background);
    h.action('save');await h.settle();assert.equal(h.downloads.length,1);
    const saved=await T.unzip(h.downloads[0].blob),config=T.validate(JSON.parse(await saved.get('project.json').text()));
    assert.deepEqual(config.scenes[0].overlays[1],JSON.parse(JSON.stringify(image)));assert.equal(config.assets.length,2);
    const layerAsset=config.assets.find(a=>a.id===image.asset);assert.equal(await saved.get(layerAsset.path).text(),'replacement layer');
    const reopened=await editor();reopened.input('project-input',[new DiskFile([h.downloads[0].blob],'layers.traverse','application/zip')]);await reopened.settle();
    assert.deepEqual(JSON.parse(JSON.stringify(reopened.context.TraverseStudio.project.scenes[0].overlays)),config.scenes[0].overlays);
    h.action('export-playback');await h.settle();assert.equal(h.downloads.length,2);
    const exported=await T.unzip(h.downloads[1].blob);assert.ok(exported.has(layerAsset.path));assert.match(await exported.get('core/player.js').text(),/image-overlay/);
    assert.match(await exported.get('playback.css').text(),/scene-overlay.leave/);
    h.action('assign-asset',{id:background,kind:'image'});assert.equal(scene.loop,background);assert.equal(scene.overlays[2].asset,background);
  }
});
test('an image used as both poster and layer remains required when packaging',async()=>{
  const h=await editor(),scene=T.scene();scene.loop='bg';scene.poster='logo';scene.overlays.push(T.imageOverlay('logo'));
  const project={version:1,id:'layers',name:'Required image',scenes:[scene],assets:[{id:'bg',name:'bg.jpg',path:'media/bg.jpg',type:'image/jpeg'},{id:'logo',name:'logo.png',path:'media/logo.png',type:'image/png'}]};
  h.input('project-input',[new DiskFile([JSON.stringify(project)],'project.json','application/json')]);await h.settle();
  h.action('save');await h.settle();assert.equal(h.downloads.length,0);assert.match(h.nodes.get('modal-content').innerHTML,/logo.png/);
  h.input('relink-input',[new DiskFile(['background'],'bg.jpg','image/jpeg'),new DiskFile(['logo'],'logo.png','image/png')]);await h.settle();
  assert.equal(h.downloads.length,1);const files=await T.unzip(h.downloads[0].blob);assert.equal(await files.get('media/logo.png').text(),'logo');
});
test('scene thumbnails show all layers at their final opacity, positions and order without placeholder text',async()=>{
  const h=await editor(),scene=T.scene('Thumbnail');scene.loop='bg';scene.poster=null;
  scene.overlays=[T.overlay('First title',{x:25,y:30,width:40,opacity:65,fadeIn:1200}),T.imageOverlay('logo',{x:55,y:10,width:20,opacity:80}),T.overlay('<Second title>',{fontSize:24})];
  const empty=T.scene('Empty');empty.overlays=[];
  const project={version:1,id:'thumbnails',name:'Thumbnails',scenes:[scene,empty],assets:[{id:'bg',name:'bg.jpg',path:'media/bg.jpg',type:'image/jpeg'},{id:'logo',name:'logo.png',path:'media/logo.png',type:'image/png'}]};
  h.input('project-input',[new DiskFile([JSON.stringify(project)],'project.json','application/json')]);await h.settle();
  const list=h.nodes.get('scene-list'),layers=list.thumbnails[0].children;
  assert.doesNotMatch(list.innerHTML,/Your next scene|thumb-text/);assert.match(list.innerHTML,/background-image:url\('media\/bg.jpg'\)/);
  assert.equal(layers.length,3);assert.equal(layers[0].textContent,'First title');assert.equal(layers[0].style.left,'25%');assert.equal(layers[0].style.top,'30%');assert.equal(layers[0].style.width,'40%');assert.equal(layers[0].style.opacity,.65);
  assert.equal(layers[1].className,'scene-overlay image-overlay');assert.equal(layers[1].url,'media/logo.png');assert.equal(layers[1].style.opacity,.8);assert.equal(layers[1].draggable,false);
  assert.equal(layers[2].textContent,'<Second title>');assert.equal(layers[2].style.fontSize,'1.25cqw');
  assert.ok(layers.every(el=>!el.className.includes('enter')));assert.equal(list.thumbnails[1].children.length,0);
});
test('backward MP4s import, can be replaced from the video library, and survive save, reopen and offline export',async()=>{
  const h=await editor();h.action('new');h.nodes.get('new-name').value='Backwards';h.action('create-project');await h.settle();
  h.action('import-loop');h.input('media-input',[new DiskFile(['background'],'bg.jpg','image/jpeg')]);await h.settle();
  const background=h.context.TraverseStudio.project.scenes[0].loop;
  assert.doesNotMatch(h.nodes.get('inspector-content').innerHTML,/data-action="import-backward-transition"/);
  h.action('add-scene');h.action('assign-asset',{id:background,kind:'loop'});await h.settle();
  assert.match(h.nodes.get('inspector-content').innerHTML,/Transition to previous scene/);
  h.action('import-backward-transition');assert.equal(h.nodes.get('media-input').accept,'video/mp4,.mp4');
  h.input('media-input',[new DiskFile(['wrong type'],'image.png','image/png')]);await h.settle();
  const project=h.context.TraverseStudio.project,scene=project.scenes[1];assert.equal(scene.backwardTransition,null);
  const file=new DiskFile(['backward footage'],'backward.mp4','video/mp4');h.action('import-backward-transition');h.input('media-input',[file]);await h.settle();file.missing=true;
  const movement=scene.backwardTransition;assert.ok(movement);assert.equal(scene.transition,null);assert.match(h.nodes.get('inspector-content').innerHTML,/Preview backward transition/);
  h.action('remove-backward-transition');assert.equal(scene.backwardTransition,null);
  h.action('choose-backward-transition');assert.match(h.nodes.get('modal-content').innerHTML,/data-kind="backwardTransition"/);assert.doesNotMatch(h.nodes.get('modal-content').innerHTML,/<strong title="bg.jpg"/);
  h.action('assign-asset',{id:background,kind:'backwardTransition'});assert.equal(scene.backwardTransition,null);
  h.action('assign-asset',{id:movement,kind:'backwardTransition'});assert.equal(scene.backwardTransition,movement);
  h.action('save');await h.settle();assert.equal(h.downloads.length,1);
  const files=await T.unzip(h.downloads[0].blob),config=T.validate(JSON.parse(await files.get('project.json').text()));
  const clip=config.assets.find(a=>a.id===movement);assert.equal(config.scenes[1].backwardTransition,movement);assert.equal(await files.get(clip.path).text(),'backward footage');
  const reopened=await editor();reopened.input('project-input',[new DiskFile([h.downloads[0].blob],'backwards.traverse','application/zip')]);await reopened.settle();
  assert.equal(reopened.context.TraverseStudio.project.scenes[1].backwardTransition,movement);
  h.action('export-playback');await h.settle();assert.equal(h.downloads.length,2);
  const exported=await T.unzip(h.downloads[1].blob);assert.equal(await exported.get(clip.path).text(),'backward footage');
  assert.match(await exported.get('core/machine.js').text(),/backwardTransition/);
});
test('unused media can be removed from the library and Undo / Redo retains the imported bytes',async()=>{
  for(const [extension,type] of [['png','image/png'],['jpg','image/jpeg'],['mp4','video/mp4']]){
    const h=await editor();h.action('new');h.action('create-project');await h.settle();
    const file=new DiskFile(['owned media'],`unused.${extension}`,type);
    h.action('import-library');h.input('media-input',[file]);await h.settle();file.missing=true;
    const id=h.context.TraverseStudio.project.assets[0].id;
    h.action('assets');assert.match(h.nodes.get('modal-content').innerHTML,new RegExp(`aria-label="Remove unused\\.${extension} from media library"`));
    h.action('remove-asset',{id,kind:'library'});
    assert.equal(h.nodes.get('modal-title').textContent,'Media library');assert.equal(h.context.TraverseStudio.project.assets.length,0);
    assert.match(h.nodes.get('modal-content').innerHTML,/0 local media files/);assert.match(h.nodes.get('modal-content').innerHTML,/Import an MP4, JPG or PNG to begin/);assert.equal(h.nodes.get('asset-count').textContent,0);
    h.action('close-modal');h.action('undo');await h.settle();assert.equal(h.context.TraverseStudio.project.assets[0].id,id);
    h.action('remove-asset',{id:'already-missing'});h.action('redo');await h.settle();assert.equal(h.context.TraverseStudio.project.assets.length,0);
    h.action('undo');await h.settle();h.action('assign-asset',{id,kind:'loop'});
    h.action('save');await h.settle();assert.equal(h.downloads.length,1);
    const files=await T.unzip(h.downloads[0].blob),config=T.validate(JSON.parse(await files.get('project.json').text()));
    assert.equal(config.scenes[0].loop,id);assert.equal(await files.get(config.assets[0].path).text(),'owned media');
  }
});
test('removing a shared image confirms affected scenes, supports cancellation, and saves without dangling references',async()=>{
  const h=await editor(),first=T.scene('First <scene>'),second=T.scene('Second scene'),third=T.scene('Untouched');
  first.loop=first.poster='shared';first.overlays.push(T.imageOverlay('shared'),T.imageOverlay('keep'));
  second.loop='keep';second.poster='shared';second.overlays.push(T.imageOverlay('shared'),T.imageOverlay('shared'));
  third.loop=third.poster='keep';
  const project={version:1,id:'shared',name:'Shared image',scenes:[first,second,third],assets:[
    {id:'shared',name:'<logo & "title">.png',path:'media/shared.png',type:'image/png'},
    {id:'keep',name:'keep.jpg',path:'media/keep.jpg',type:'image/jpeg'}
  ]};
  const archive=await T.zip([{name:'project.json',data:JSON.stringify(project)},...project.assets.map(a=>({name:a.path,data:a.id}))]);
  h.input('project-input',[new DiskFile([archive],'shared.traverse','application/zip')]);await h.settle();
  const before=JSON.stringify(h.context.TraverseStudio.project);
  h.action('add-image');h.action('remove-asset',{id:'shared',kind:'image'});
  assert.equal(h.nodes.get('modal-title').textContent,'Remove media?');assert.equal(JSON.stringify(h.context.TraverseStudio.project),before);
  assert.match(h.nodes.get('modal-content').innerHTML,/used in 2 scenes/);assert.match(h.nodes.get('modal-content').innerHTML,/First &lt;scene&gt;/);
  assert.match(h.nodes.get('modal-content').innerHTML,/&lt;logo &amp; &quot;title&quot;&gt;.png/);assert.doesNotMatch(h.nodes.get('modal-content').innerHTML,/Untouched/);
  h.action('cancel-remove-asset',{kind:'image'});assert.equal(JSON.stringify(h.context.TraverseStudio.project),before);assert.equal(h.nodes.get('undo-button').disabled,true);
  assert.match(h.nodes.get('modal-content').innerHTML,/Add an image layer to/);
  h.action('remove-asset',{id:'shared',kind:'image'});h.action('confirm-remove-asset',{id:'shared',kind:'image'});
  const removed=T.validate(JSON.parse(JSON.stringify(h.context.TraverseStudio.project)));
  assert.deepEqual(removed.assets.map(a=>a.id),['keep']);assert.equal(removed.scenes[0].loop,null);assert.equal(removed.scenes[0].poster,null);
  assert.deepEqual(removed.scenes[0].overlays.map(o=>o.type==='image'?o.asset:o.text),[first.overlays[0].text,'keep']);
  assert.equal(removed.scenes[1].loop,'keep');assert.equal(removed.scenes[1].poster,null);assert.equal(removed.scenes[1].overlays.length,1);
  assert.deepEqual(removed.scenes[2],T.validate(project).scenes[2]);assert.equal(h.nodes.get('canvas-empty').hidden,false);assert.equal(h.nodes.get('play-button').disabled,true);
  assert.match(h.nodes.get('modal-content').innerHTML,/Add an image layer to/);assert.doesNotMatch(h.nodes.get('modal-content').innerHTML,/&lt;logo/);
  h.action('save');await h.settle();assert.equal(h.downloads.length,1);
  const saved=await T.unzip(h.downloads[0].blob);assert.ok(!saved.has('media/shared.png'));
  const reopened=await editor();reopened.input('project-input',[new DiskFile([h.downloads[0].blob],'removed.traverse','application/zip')]);await reopened.settle();
  assert.deepEqual(T.validate(JSON.parse(JSON.stringify(reopened.context.TraverseStudio.project))),removed);
  h.action('undo');await h.settle();assert.equal(JSON.stringify(h.context.TraverseStudio.project),before);
  h.action('save');await h.settle();const restored=await T.unzip(h.downloads[1].blob);assert.equal(await restored.get('media/shared.png').text(),'shared');
});
test('video removal clears both transition directions and removes only unshared generated posters',async()=>{
  for(const [id,poster] of [['clip','clip-poster'],['idle-1','poster-1']])for(const sharedPoster of [false,true]){
    const h=await editor(),first=T.scene('Video background'),second=T.scene('Still background');
    first.loop=first.transition=id;first.poster=poster;second.loop=second.poster='bg';second.backwardTransition=id;
    if(sharedPoster)second.overlays.push(T.imageOverlay(poster));
    const project={version:1,id:'video-removal',name:'Remove video',scenes:[first,second],assets:[
      {id,name:'clip.mp4',path:'media/clip.mp4',type:'video/mp4'},
      {id:poster,name:'poster.jpg',path:'media/poster.jpg',type:'image/jpeg'},
      {id:'bg',name:'bg.jpg',path:'media/bg.jpg',type:'image/jpeg'}
    ]};
    h.input('project-input',[new DiskFile([JSON.stringify(project)],'project.json','application/json')]);await h.settle();
    const before=JSON.stringify(h.context.TraverseStudio.project);
    h.action('choose-transition');h.action('remove-asset',{id,kind:'transition'});h.action('confirm-remove-asset',{id,kind:'transition'});
    const removed=T.validate(JSON.parse(JSON.stringify(h.context.TraverseStudio.project)));
    assert.equal(removed.scenes[0].loop,null);assert.equal(removed.scenes[0].poster,null);assert.equal(removed.scenes[0].transition,null);assert.equal(removed.scenes[1].backwardTransition,null);
    assert.equal(removed.assets.some(a=>a.id===id),false);assert.equal(removed.assets.some(a=>a.id===poster),sharedPoster);
    assert.match(h.nodes.get('modal-content').innerHTML,/0 local media files/);assert.doesNotMatch(h.nodes.get('modal-content').innerHTML,/<strong title="bg.jpg"/);
    if(sharedPoster)assert.equal(removed.scenes[1].overlays[1].asset,poster);
    h.action('close-modal');h.action('undo');await h.settle();assert.equal(JSON.stringify(h.context.TraverseStudio.project),before);
    h.action('redo');await h.settle();assert.deepEqual(T.validate(JSON.parse(JSON.stringify(h.context.TraverseStudio.project))),removed);
  }
});
