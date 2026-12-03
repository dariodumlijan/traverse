import test from 'node:test';
import assert from 'node:assert/strict';
import '../core/media.js';
import '../core/zip.js';
const T=globalThis.Traverse;
class DiskFile extends Blob {
  async arrayBuffer(){if(this.missing)throw new DOMException('A requested file or directory could not be found.','NotFoundError');return super.arrayBuffer();}
}
test('imported media remains readable after the original disk file disappears',async()=>{
  const file=new DiskFile([new Uint8Array([0,255,42])],{type:'video/mp4'});
  const owned=await T.copyMedia(file);file.missing=true;
  await assert.rejects(file.arrayBuffer(),{name:'NotFoundError'});
  const zip=await T.zip([{name:'media/test.mp4',data:owned}]);
  const files=await T.unzip(zip);assert.deepEqual(new Uint8Array(await files.get('media/test.mp4').arrayBuffer()),new Uint8Array([0,255,42]));
});
test('save recovers an unreadable cached File from durable project storage',async()=>{
  const cached=new DiskFile(['lost']);cached.missing=true;
  const result=await T.recoverMedia({id:'clip',name:'clip.mp4',type:'video/mp4'},[()=>cached,()=>new Blob(['recovered'])]);
  assert.equal(await result.text(),'recovered');
});
test('missing media errors identify the file instead of exposing an opaque browser error',async()=>{
  const asset={id:'lost',name:'My camera move.mp4',type:'video/mp4'};
  await assert.rejects(T.recoverMedia(asset,[()=>{throw new DOMException('missing','NotFoundError');},()=>null]),error=>error.code==='MEDIA_UNAVAILABLE'&&error.asset===asset&&error.message.includes(asset.name));
});
test('portable projects retain scene media and exclude unused library files',()=>{
  const p={scenes:[{loop:'bg',transition:'move',poster:'thumb'}],assets:[{id:'bg'},{id:'move'},{id:'thumb'},{id:'unused'}]};
  assert.deepEqual(T.portableProject(p).assets.map(a=>a.id),['bg','move','thumb']);assert.equal(p.assets.length,4);
});
test('portable projects include images used only by layers, including shared images',()=>{
  const p={scenes:[{loop:'bg',overlays:[{type:'image',asset:'logo'},{type:'image',asset:'logo'}]}],assets:[{id:'bg'},{id:'logo'},{id:'unused'}]};
  assert.deepEqual(T.portableProject(p).assets.map(a=>a.id),['bg','logo']);assert.equal(p.assets.length,3);
});
