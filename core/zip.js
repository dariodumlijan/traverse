(function (T) {
  'use strict';
  // ZIP STORE: no dependencies, no recompression of already-compressed MP4s.
  const encoder = new TextEncoder(), decoder = new TextDecoder();
  const table = new Uint32Array(256);
  for (let n=0; n<256; n++) { let c=n; for (let k=0;k<8;k++) c=(c&1)?0xedb88320^(c>>>1):c>>>1; table[n]=c>>>0; }
  const crc32 = bytes => { let c=0xffffffff; for (const b of bytes) c=table[(c^b)&255]^(c>>>8); return (c^0xffffffff)>>>0; };
  function header(size) { const bytes = new Uint8Array(size); return { bytes, view: new DataView(bytes.buffer) }; }
  async function zip(entries) {
    const local=[], central=[]; let offset=0, centralSize=0;
    for (const entry of entries) {
      const name=encoder.encode(entry.name), data=entry.data instanceof Blob ? new Uint8Array(await entry.data.arrayBuffer()) : typeof entry.data==='string' ? encoder.encode(entry.data) : entry.data;
      if (data.length > 0xffffffff || offset + data.length > 0xffffffff) throw new Error('This project exceeds the 4 GB portable archive limit. Split it into smaller presentations.');
      const crc=crc32(data), h=header(30); h.view.setUint32(0,0x04034b50,true); h.view.setUint16(4,20,true); h.view.setUint16(6,0x800,true); h.view.setUint32(14,crc,true); h.view.setUint32(18,data.length,true); h.view.setUint32(22,data.length,true); h.view.setUint16(26,name.length,true);
      local.push(h.bytes,name,data);
      const c=header(46); c.view.setUint32(0,0x02014b50,true); c.view.setUint16(4,20,true); c.view.setUint16(6,20,true); c.view.setUint16(8,0x800,true); c.view.setUint32(16,crc,true); c.view.setUint32(20,data.length,true); c.view.setUint32(24,data.length,true); c.view.setUint16(28,name.length,true); c.view.setUint32(42,offset,true);
      central.push(c.bytes,name); centralSize+=46+name.length; offset+=30+name.length+data.length;
    }
    if (offset+centralSize+22>0xffffffff) throw new Error('Archive is too large for portable ZIP format.');
    const e=header(22); e.view.setUint32(0,0x06054b50,true); e.view.setUint16(8,entries.length,true); e.view.setUint16(10,entries.length,true); e.view.setUint32(12,centralSize,true); e.view.setUint32(16,offset,true);
    return new Blob([...local,...central,e.bytes],{type:'application/zip'});
  }
  async function unzip(blob) {
    const buf=await blob.arrayBuffer(), view=new DataView(buf), bytes=new Uint8Array(buf);
    let end=-1;
    for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-65557);i--) if(view.getUint32(i,true)===0x06054b50){end=i;break;}
    if(end<0) throw new Error('Not a valid Traverse project archive.');
    const count=view.getUint16(end+10,true); let pos=view.getUint32(end+16,true); const files=new Map();
    for(let i=0;i<count;i++) {
      if(pos+46>buf.byteLength || view.getUint32(pos,true)!==0x02014b50) throw new Error('The project archive is incomplete.');
      const method=view.getUint16(pos+10,true), size=view.getUint32(pos+20,true), expected=view.getUint32(pos+16,true), len=view.getUint16(pos+28,true), extra=view.getUint16(pos+30,true), comment=view.getUint16(pos+32,true), at=view.getUint32(pos+42,true);
      const name=decoder.decode(bytes.subarray(pos+46,pos+46+len));
      if(/(^\/|\\|(^|\/)\.\.(\/|$))/.test(name) || files.has(name)) throw new Error('Unsafe or duplicate path in archive.');
      if(method!==0) throw new Error('Open the original .traverse archive saved by the editor. Recompressed ZIP files are not supported.');
      if(at+30>buf.byteLength || view.getUint32(at,true)!==0x04034b50) throw new Error('Invalid archive entry.');
      const start=at+30+view.getUint16(at+26,true)+view.getUint16(at+28,true);
      if(start+size>buf.byteLength) throw new Error('Truncated media in project archive.');
      const data=bytes.subarray(start,start+size);
      if(crc32(data)!==expected) throw new Error('A project file is damaged.');
      files.set(name,new Blob([data])); pos+=46+len+extra+comment;
    }
    return files;
  }
  Object.assign(T,{zip,unzip,crc32});
})(globalThis.Traverse = globalThis.Traverse || {});
