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
    constructor(id=''){super();this.id=id;this.dataset={};this.style={};this.value='';this.files=[];this.hidden=false;this.open=false;this.classList={add(){},remove(){},toggle(){}};}
    querySelectorAll(){return [];}
    set innerHTML(html){this.html=html;for(const m of html.matchAll(/id="([^"]+)"/g))if(!nodes.has(m[1]))nodes.set(m[1],new Element(m[1]));}
    get innerHTML(){return this.html||'';}
    setAttribute(){}removeAttribute(){}append(){}replaceChildren(){}remove(){}focus(){}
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
  const document=new EventTarget();document.querySelector=selector=>{
    const id=selector.startsWith('#')?selector.slice(1):selector;
    if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);
  };
  document.querySelectorAll=()=>[];document.body=new Element();document.head=new Element();
  document.createElement=tag=>tag==='img'?new Image():new Element();
  const Player=class extends EventTarget{
    constructor(stage,project){super();this.project=project;this.machine={index:0};this.paused=false;}
    async start(index){this.machine.index=index;this.dispatchEvent(new Event('scene'));}
    dispose(){}renderOverlays(){}
  };
  const runtimeContext=vm.createContext({window:{}});vm.runInContext(await readFile(new URL('../runtime-source.js',import.meta.url),'utf8'),runtimeContext);
  const context=vm.createContext({document,Traverse:{...T,Player},TraverseRuntime:runtimeContext.window.TraverseRuntime,Blob,URL:{createObjectURL:blob=>{const url=`blob:${urls.size}`;urls.set(url,blob);return url;},revokeObjectURL(){}},location:{protocol:'file:'},console,setTimeout:(...args)=>{const timer=setTimeout(...args);timer.unref();return timer;},clearTimeout,structuredClone});
  vm.runInContext(await readFile(new URL('../app.js',import.meta.url),'utf8'),context);await flush();
  function action(name){const target=new Element();target.dataset.action=name;const e=new Event('click');Object.defineProperty(e,'target',{value:target});document.dispatchEvent(e);}
  async function settle(){for(let i=0;i<8;i++)await flush();}
  return {context,nodes,downloads,action,settle,input:(id,files)=>{const input=document.querySelector(`#${id}`);input.files=files;input.dispatchEvent(new Event('change'));}};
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
    const exported=await T.unzip(h.downloads[1].blob);assert.ok(exported.has('core/controls.js'));assert.ok(exported.has(config.assets[0].path));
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
