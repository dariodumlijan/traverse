(async function () {
  'use strict';
  const T = globalThis.Traverse;
  const $ = (s, root = document) => root.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths = {
    plus:'M12 5v14M5 12h14', close:'m6 6 12 12M6 18 18 6', play:'m9 5 11 7-11 7Z', pause:'M8 5v14M16 5v14',
    next:'m9 6 6 6-6 6M19 5v14', previous:'m15 6-6 6 6 6M5 5v14', repeat:'m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4M21 13v3a2 2 0 0 1-2 2H3',
    folder:'M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11H3Z', save:'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2ZM7 3v6h10V3M7 21v-8h10v8',
    export:'M12 15V3m-4 4 4-4 4 4M5 11H3v9h18v-9h-2', 'file-plus':'M14 2H5v20h14V7l-5-5v5h5M8 14h8m-4-4v8',
    layers:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5', undo:'M3 10h10a7 7 0 0 1 7 7M3 10l5-5m-5 5 5 5', redo:'M21 10H11a7 7 0 0 0-7 7m17-7-5-5m5 5-5 5',
    expand:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5', move:'M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3',
    film:'M3 3h18v18H3ZM7 3v18M17 3v18M3 8h4m-4 8h4M17 8h4m-4 8h4', mouse:'M8 3h8a3 3 0 0 1 3 3v10a7 7 0 0 1-14 0V6a3 3 0 0 1 3-3ZM12 3v6',
    cursor:'m4 3 6 18 3-8 8-3Z', shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6ZM8 12l3 3 5-6',
    'chevron-down':'m6 9 6 6 6-6', 'chevron-up':'m6 15 6-6 6 6', sliders:'M4 5h16M4 12h16M4 19h16M8 3v4m8 3v4m-7 3v4',
    type:'M4 5V3h16v2M12 3v18m-4 0h8', library:'M3 3h6v18H3ZM12 3h3v18h-3Zm6 1 3 0 2 16-3 1Z',
    keyboard:'M2 5h20v14H2ZM6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M7 16h10',
    lightbulb:'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0l-1 1v1H9v-1Z', more:'M5 12h.01M12 12h.01M19 12h.01',
    check:'m5 12 4 4 10-10', upload:'M12 16V3m-5 5 5-5 5 5M3 16v5h18v-5', trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    copy:'M8 8h13v13H8ZM16 8V3H3v13h5', grid:'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
    image:'M3 3h18v18H3Zm0 13 5-5 4 4 3-3 6 6M16 7h.01',
    'align-left':'M3 4h18M3 9h12M3 14h18M3 19h12', 'align-center':'M3 4h18M6 9h12M3 14h18M6 19h12', 'align-right':'M3 4h18M9 9h12M3 14h18M9 19h12',
    link:'m10 13 4-4M8 16l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m4 0 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0',
    download:'M12 3v13m-5-5 5 5 5-5M3 16v5h18v-5', monitor:'M3 4h18v12H3ZM8 20h8M12 16v4', info:'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', spark:'m12 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z'
  };
  const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.film}"></path></svg>`;
  function icons(root = document) { root.querySelectorAll('i[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); }); }
  icons();
  const state = { project: null, index: 0, overlayId: null, tab: 'scene', urls: new Map(), blobs: new Map(), editor: null, player: null, history: [], future: [], importKind: 'library', importing: false, db: null, saveTimer: null, revision: 0, sourceMedia: null, importLayerId: null };
  const current = () => state.project.scenes[state.index];
  const currentOverlay = () => current().overlays.find(o => o.id === state.overlayId);
  const asset = id => state.project.assets.find(a => a.id === id);
  const resolve = id => state.urls.get(id) || null;
  const isStill = a => !!a?.type.startsWith('image/');
  const isTransition = kind => ['transition', 'backwardTransition'].includes(kind);
  const libraryAssets = () => state.project.assets.filter(a=>a.type==='video/mp4'||isStill(a)&&!/-poster$|^poster-\d+$/.test(a.id));
  const time = n => `${String(Math.floor((Number(n)||0)/60)).padStart(2,'0')}:${String(Math.floor((Number(n)||0)%60)).padStart(2,'0')}`;
  const duration = n => `${(Number(n)||0).toFixed(1)}s`;
  let toastTimer, menu, presenter=null;
  function toast(message) { if(state.player||presenter)return; const el=$('#toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),4500); }
  function checkpoint() { state.history.push(JSON.stringify(state.project)); if(state.history.length>40)state.history.shift(); state.future=[]; updateHistory(); }
  function updateHistory() { $('#undo-button').disabled=!state.history.length; $('#redo-button').disabled=!state.future.length; }
  async function history(direction) {
    const from = direction==='undo' ? state.history : state.future, to = direction==='undo' ? state.future : state.history;
    if(!from.length)return; to.push(JSON.stringify(state.project)); state.project=JSON.parse(from.pop());
    state.index=Math.min(state.index,state.project.scenes.length-1); state.overlayId=null; state.editor?.dispose(); state.editor=null;
    mountEditor(); render(); changed(); updateHistory();
  }
  function dbRequest(store, method, ...args) {
    return new Promise((resolve,reject) => {
      if(!state.db) return resolve(null);
      const tx=state.db.transaction(store,method==='get'?'readonly':'readwrite');
      const request=tx.objectStore(store)[method](...args); let result;
      request.onsuccess=()=>{result=request.result;}; tx.oncomplete=()=>resolve(result); tx.onerror=()=>reject(tx.error); tx.onabort=()=>reject(tx.error);
    });
  }
  async function openDB() {
    try { state.db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('traverse-studio',1); r.onupgradeneeded=()=>{r.result.createObjectStore('project');r.result.createObjectStore('media');}; r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    }); } catch { state.db=null; }
  }
  function changed() {
    state.revision++; $('#save-state').innerHTML='<span></span>Saving…';
    clearTimeout(state.saveTimer); state.saveTimer=setTimeout(async()=>{
      try { await dbRequest('project','put',JSON.parse(JSON.stringify(state.project)),'draft'); $('#save-state').innerHTML=state.db?'<span></span>Saved locally':'<span></span>Session only'; }
      catch { $('#save-state').innerHTML='<span></span>Save a project copy'; toast('Local autosave is unavailable. Use Save project to keep your work.'); }
    },450);
    $('#project-name').textContent=state.project.name; $('#sample-label').hidden=!state.project.sample;
  }
  async function installProject(project, media = new Map(), keepHistory = false) {
    const valid=T.validate(project);
    state.editor?.dispose(); state.editor=null;
    state.urls.forEach(url=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url);}); state.urls.clear(); state.blobs.clear();
    state.project=valid; state.index=0; state.overlayId=null; state.tab='scene';
    if(!keepHistory){state.history=[];state.future=[];}
    for(const a of valid.assets){ const blob=media.get(a.id); if(blob){state.blobs.set(a.id,blob);state.urls.set(a.id,URL.createObjectURL(blob));}else state.urls.set(a.id,a.path); }
    mountEditor();render();changed();updateHistory();
  }
  function posterFor(id) {
    if(isStill(asset(id)))return resolve(id);
    const s=state.project.scenes.find(s=>s.loop===id||s.transition===id||s.backwardTransition===id);
    return resolve(asset(`${id}-poster`)?.id || s?.poster) || '';
  }
  function render() { renderScenes(); renderInspector(); renderTop(); }
  function renderTop() {
    $('#scene-number').textContent=`SCENE ${String(state.index+1).padStart(2,'0')}`; $('#scene-title').textContent=current().name;
    $('#scene-count').textContent=state.project.scenes.length; $('#layer-count').textContent=current().overlays.length;
    $('#asset-count').textContent=libraryAssets().length;
    $('#project-name').textContent=state.project.name; $('#sample-label').hidden=!state.project.sample;syncBackgroundUI();
  }
  function renderScenes() {
    $('#scene-list').innerHTML=state.project.scenes.map((s,i)=>{
      const loop=asset(s.loop),poster=resolve(isStill(loop)?s.loop:s.poster);
      return `<div class="scene-card ${i===state.index?'selected':''}" data-scene="${i}" draggable="true" tabindex="0" role="button" aria-label="Scene ${i+1}: ${esc(s.name)}" aria-pressed="${i===state.index}"><div class="scene-thumbnail" ${poster?`style="background-image:url('${esc(poster)}')"`:''}><div class="thumbnail-preview" aria-hidden="true"><div class="cinema-shade"></div><div class="cinema-overlays" data-thumbnail="${i}"></div></div><span class="scene-num">${String(i+1).padStart(2,'0')}</span><span class="scene-duration">${icon(isStill(loop)?'grid':'repeat')}${loop?(isStill(loop)?'Static':time(loop.duration)):'No background'}</span></div><div class="scene-card-bottom"><strong>${esc(s.name)}</strong><span class="scene-actions"><button class="icon-button" data-action="scene-menu" data-index="${i}" aria-label="Options for ${esc(s.name)}">${icon('more')}</button></span></div></div>`;
    }).join('');
    $('#scene-list').querySelectorAll('[data-thumbnail]').forEach(container=>{
      state.project.scenes[Number(container.dataset.thumbnail)].overlays.forEach(o=>{
        const image=o.type==='image',el=document.createElement(image?'img':'div');
        el.className=`scene-overlay ${image?'image-overlay':'text-overlay'}`;
        if(image){el.alt='';el.draggable=false;el.src=resolve(o.asset);}
        // A thumbnail shows the final appearance after the entry fade.
        T.styleOverlay(el,o);container.append(el);
      });
    });
  }
  function selectScene(index) {
    if(index<0||index>=state.project.scenes.length)return;
    state.index=index;state.overlayId=null;
    if(!state.editor)mountEditor(); else if(current().loop)state.editor.jump(index);
    $('#canvas-empty').hidden=!!current().loop;
    if(!current().loop){state.editor?.dispose();state.editor=null;$('#time-current').textContent='00:00';$('#time-total').textContent='00:00';$('#scrubber').value=0;}
    render();
  }
  function mountEditor() {
    $('#canvas-empty').hidden=!!current().loop;
    if(!current().loop)return;
    state.editor=new T.Player($('#editor-stage'),state.project,resolve);
    state.editor.addEventListener('loading',()=>{ $('#editor-status').textContent='Preparing scene…'; });
    state.editor.addEventListener('time',e=>{
      $('#time-current').textContent=time(e.detail.time);$('#time-total').textContent=e.detail.isStatic?'Static':time(e.detail.duration);
      $('#scrubber').value=e.detail.duration?e.detail.time/e.detail.duration*1000:0;
    });
    state.editor.addEventListener('scene',()=>{selectOverlayStyle();syncBackgroundUI();$('#editor-status').innerHTML='<span class="live-dot"></span>Ready to tell your story';});
    state.editor.addEventListener('error',e=>{ $('#editor-status').textContent=e.detail.message;toast(e.detail.message); });
    state.editor.addEventListener('pause',e=>{ $('#play-button').innerHTML=icon(e.detail.paused?'play':'pause');$('#play-button').setAttribute('aria-label',e.detail.paused?'Play preview':'Pause preview'); });
    state.editor.start(state.index);
  }
  function syncBackgroundUI(){
    const bg=asset(current().loop),still=isStill(bg),exitFades=current().overlays.some(o=>o.fadeOut>0);
    $('.loop-label').innerHTML=`${icon(still?'grid':'repeat')}${still?'Static image':'Idle loop'}`;
    $('#scrubber').disabled=still||!bg;$('#play-button').disabled=still||!bg;
    $('#play-button').innerHTML=icon(state.editor?.paused?'play':'pause');
    $('#sequence-idle-label').textContent=still?'Static background':'Idle loop';
    $('#sequence-idle-description').textContent=still?'Stays until Next':'Plays continuously';
    $('#sequence-next-description').textContent=still?(exitFades?'After layer fades':'Starts immediately'):'Waits for loop to finish';
    if(still){$('#time-current').textContent='00:00';$('#time-total').textContent='Static';$('#scrubber').value=0;}
  }
  const mediaDetails = a => a ? `${a.width||'—'} × ${a.height||'—'} <span class="tiny-divider">·</span> ${isStill(a)?(a.type==='image/png'?'PNG':'JPG'):`MP4 <span class="tiny-divider">·</span> ${duration(a.duration)}`}` : '';
  function transitionProperties(kind) {
    const backward=kind==='backwardTransition',clip=asset(current()[kind]),still=isStill(asset(current().loop));
    const direction=backward?'previous':'next',action=backward?'backward-transition':'transition';
    const unavailable=backward?state.index===0:state.index===state.project.scenes.length-1;
    if(unavailable)return `<section class="property-section"><h2>Transition to ${direction} scene</h2><p class="property-help">${backward?'This is your first scene. There is no previous scene.':'This is your final scene. It stays until you end the presentation.'}</p></section>`;
    return `<section class="property-section"><h2>Transition to ${direction} scene</h2><div data-drop="${kind}">${clip?`<div class="transition-media"><span class="transition-thumb" style="background-image:url('${esc(posterFor(clip.id))}')">${icon('film')}</span><div class="media-file-meta"><strong>${esc(clip.name)}</strong><span>${duration(clip.duration)} <span class="tiny-divider">·</span> Plays once</span></div><button class="icon-button" data-action="choose-${action}" title="Choose transition" aria-label="Choose ${direction} transition from library">${icon('library')}</button><button class="icon-button" data-action="remove-${action}" title="Remove transition" aria-label="Remove ${direction} transition">${icon('close')}</button></div><button class="replace-media" data-action="import-${action}">${icon('upload')}Replace transition</button>`:`<div class="media-drop"><button class="media-empty button quiet wide" data-action="import-${action}">${icon('film')}<strong>Add ${backward?'a backward':'a camera'} movement</strong><span>Drop or choose a transition MP4</span></button><button class="replace-media" data-action="choose-${action}">${icon('library')}Choose from media library</button></div>`}</div><p class="property-help">${clip?(still?`Starts on ${backward?'Previous':'Next'} after any layer exit fades, then flows into the ${direction} scene.`:`Starts at the end of the current loop, then flows into the ${direction} scene.`):backward?'Optional. Without a transition, Previous switches directly to the previous scene.':still?'Next switches to the following background after any layer exit fades.':'Without a transition, the next background starts at the loop boundary.'}</p>${backward&&clip?'<button class="replace-media" data-action="preview-backward-transition">'+icon('play')+'Preview backward transition</button>':''}</section>`;
  }
  function sceneProperties() {
    const s=current(),loop=asset(s.loop),poster=resolve(s.poster),still=isStill(loop),exitFades=s.overlays.some(o=>o.fadeOut>0);
    return `<section class="property-section"><label class="property-label" for="scene-name">Scene name</label><input id="scene-name" data-field="scene-name" type="text" maxlength="160" value="${esc(s.name)}"></section>
      <section class="property-section"><h2>Background <span class="label-tag">${still?'IMAGE':'IDLE'}</span></h2><div class="media-drop" data-drop="loop">${loop?`<div class="media-preview" style="background-image:url('${esc(poster||'')}')"><span>${icon(still?'grid':'repeat')}${still?'Static image':'Seamless loop'}</span>${still?'':`<span class="media-play">${icon('play')}</span>`}</div><div class="media-file-row"><span class="media-file-icon">${icon(still?'grid':'film')}</span><div class="media-file-meta"><strong>${esc(loop.name)}</strong><span>${mediaDetails(loop)}</span></div><button class="icon-button" data-action="choose-loop" title="Choose from media library" aria-label="Choose background from library">${icon('library')}</button></div><button class="replace-media" data-action="import-loop">${icon('upload')}Replace background</button>`:`<button class="media-empty button quiet wide" data-action="import-loop">${icon('upload')}<strong>Drop a video or image</strong><span>MP4, JPG or PNG</span></button><button class="replace-media" data-action="choose-loop">${icon('library')}Choose from media library</button>`}</div><p class="property-help">${still?'Stays on screen until Next. No loop boundary to wait for.':'Video loops until you choose to move on. JPG and PNG images are also supported.'}</p></section>
      ${transitionProperties('transition')}${transitionProperties('backwardTransition')}
      <section class="property-section"><h2>Playback behavior</h2><div class="behavior-row"><span>Advance</span><strong>On presenter input</strong></div><div class="behavior-row"><span>Transition starts</span><strong>${still?(exitFades?'After layer fades':'Immediately'):'At loop boundary'}</strong></div><div class="behavior-row"><span>Preload next media</span><strong class="enabled">${icon('check')}Enabled</strong></div></section>`;
  }
  function layerProperties() {
    const overlays=current().overlays,o=currentOverlay(),image=o?.type==='image',index=overlays.indexOf(o);
    const name=t=>t.type==='image'?(asset(t.asset)?.name||'Image'):(t.text.replace(/\n/g,' ')||'Empty text');
    return `<section class="property-section" data-drop="image"><h2>Layers</h2><div class="layer-add-actions"><button class="button small" data-action="add-text">${icon('type')}Add text</button><button class="button small" data-action="add-image">${icon('image')}Add image</button></div><div class="text-list">${overlays.map(t=>`<div class="text-select-wrap"><button class="text-item ${t.id===state.overlayId?'selected':''}" data-action="select-layer" data-id="${esc(t.id)}">${icon(t.type==='image'?'image':'type')}<span>${esc(name(t))}</span></button><button class="icon-button" data-action="delete-layer" data-id="${esc(t.id)}" aria-label="Delete ${esc(name(t))}">${icon('trash')}</button></div>`).join('')}</div>${!o?'<p class="text-selection-note">Select a layer here or on the canvas. Drop JPG or PNG files here to add image layers.</p>':''}</section>${o?`
    <section class="property-section"><h2>${image?'Image':'Text'}<button class="icon-button small" data-action="duplicate-layer" title="Duplicate layer" aria-label="Duplicate layer">${icon('copy')}</button></h2>${image?`<img class="layer-image-preview" src="${esc(resolve(o.asset))}" alt="${esc(name(o))}"><div class="media-file-meta"><strong>${esc(name(o))}</strong><span>${mediaDetails(asset(o.asset))}</span></div><button class="replace-media" data-action="replace-image">${icon('upload')}Replace image</button><p class="property-help">Original proportions and PNG transparency are preserved.</p>`:`<label class="property-label" for="text-content">Content</label><textarea id="text-content" data-layer-field="text" maxlength="10000">${esc(o.text)}</textarea>`}<div class="layer-order-actions"><button class="button small" data-action="layer-backward" ${index===0?'disabled':''}>Send backward</button><button class="button small" data-action="layer-forward" ${index===overlays.length-1?'disabled':''}>Bring forward</button></div></section>
    ${!image?`<section class="property-section"><h2>Typography</h2><div class="property-grid"><label class="full"><span>Font family</span><select data-layer-field="fontFamily">${T.fonts.map(f=>`<option ${f===o.fontFamily?'selected':''}>${esc(f)}</option>`).join('')}</select></label><label><span>Size · px at 1080p</span><input type="number" data-layer-field="fontSize" min="12" max="240" value="${o.fontSize}"></label><label><span>Weight</span><select data-layer-field="fontWeight"><option value="400" ${o.fontWeight==='400'?'selected':''}>Regular</option><option value="700" ${o.fontWeight==='700'?'selected':''}>Bold</option></select></label><label class="full"><span>Color</span><span class="property-inline"><input type="color" data-layer-field="color" value="${o.color}" aria-label="Text color"><input type="text" data-layer-field="color" value="${o.color}" pattern="#[a-fA-F0-9]{6}" aria-label="Text color hex"></span></label><div class="full align-buttons" role="group" aria-label="Text alignment">${['left','center','right'].map(a=>`<button class="${o.align===a?'selected':''}" data-action="align-text" data-value="${a}" aria-label="Align ${a}" aria-pressed="${o.align===a}">${icon(`align-${a}`)}</button>`).join('')}</div></div></section>`:''}
    <section class="property-section"><h2>Position & size</h2><div class="property-grid"><label><span>X · %</span><input type="number" min="0" max="95" step="0.1" data-layer-field="x" value="${o.x}"></label><label><span>Y · %</span><input type="number" min="0" max="95" step="0.1" data-layer-field="y" value="${o.y}"></label><label><span>Width · %</span><input type="number" min="5" max="100" data-layer-field="width" value="${o.width}"></label>${!image?`<label><span>Letter spacing · px</span><input type="number" min="-5" max="20" data-layer-field="letterSpacing" value="${o.letterSpacing}"></label>`:''}<label class="full"><span>Opacity</span><span class="property-inline"><input type="range" data-layer-field="opacity" min="0" max="100" value="${o.opacity}" aria-label="Layer opacity"><output>${o.opacity}%</output></span></label></div></section>
    <section class="property-section"><h2>Animation</h2><div class="property-grid"><label><span>Fade in · ms</span><input type="number" min="0" max="10000" step="100" data-layer-field="fadeIn" value="${o.fadeIn}"></label><label><span>Fade out · ms</span><input type="number" min="0" max="10000" step="100" data-layer-field="fadeOut" value="${o.fadeOut}"></label></div><p class="property-help">Layers fade in on arrival and out before advancing. Static backgrounds wait for the exit fades to finish.</p></section>`:''}`;
  }
  function renderInspector() {
    $('#scene-tab').setAttribute('aria-selected',state.tab==='scene');$('#layers-tab').setAttribute('aria-selected',state.tab==='layers');
    $('#inspector-content').innerHTML=state.tab==='scene'?sceneProperties():layerProperties();
  }
  function selectOverlayStyle() { $('#editor-stage').querySelectorAll('.scene-overlay').forEach(el=>el.classList.toggle('selected',el.dataset.id===state.overlayId)); }
  function refreshOverlays() { if(state.editor?.machine.index===state.index&&!state.editor.switching)state.editor.renderOverlays(false);selectOverlayStyle();renderScenes();renderTop();changed(); }
  function addText() { if(current().overlays.length>=50)return toast('A scene can have up to 50 layers.'); checkpoint();const o=T.overlay('Your next idea', {y:45,fontSize:72});current().overlays.push(o);state.overlayId=o.id;state.tab='layers';refreshOverlays();renderInspector();$('#text-content')?.focus(); }
  function attachImage(scene,id,layerId=null) {
    let o=scene.overlays.find(o=>o.id===layerId&&o.type==='image');
    if(o)o.asset=id;
    else {
      if(scene.overlays.length>=50){toast('A scene can have up to 50 layers.');return false;}
      o=T.imageOverlay(id);scene.overlays.push(o);
    }
    if(scene===current()){state.overlayId=o.id;state.tab='layers';}
    return true;
  }
  function addScene() { if(state.project.scenes.length>=200)return toast('A project can have up to 200 scenes.');checkpoint();state.project.scenes.splice(state.index+1,0,T.scene(`Scene ${state.project.scenes.length+1}`));selectScene(state.index+1);changed(); }
  function sceneMenu(index, button) {
    closeMenu();menu=document.createElement('div');menu.className='scene-menu';menu.innerHTML=`<button data-action="duplicate-scene" data-index="${index}">${icon('copy')}Duplicate scene</button><button data-action="move-up" data-index="${index}" ${index===0?'disabled':''}>${icon('chevron-up')}Move up</button><button data-action="move-down" data-index="${index}" ${index===state.project.scenes.length-1?'disabled':''}>${icon('chevron-down')}Move down</button><button class="danger" data-action="delete-scene" data-index="${index}" ${state.project.scenes.length===1?'disabled':''}>${icon('trash')}Remove scene</button>`;document.body.append(menu);const r=button.getBoundingClientRect();menu.style.left=`${Math.min(r.right+6,innerWidth-170)}px`;menu.style.top=`${Math.min(r.top,innerHeight-175)}px`;menu.querySelector('button').focus();
  }
  function closeMenu(){menu?.remove();menu=null;}
  function mutateScenes(action,index) {
    const scenes=state.project.scenes;if(action==='delete-scene'&&scenes.length===1)return;
    checkpoint();let next=index;
    if(action==='duplicate-scene'){const copy=structuredClone(scenes[index]);copy.id=T.uid();copy.name+=' (copy)';copy.overlays.forEach(o=>o.id=T.uid());scenes.splice(index+1,0,copy);next=index+1;}
    if(action==='delete-scene'){scenes.splice(index,1);next=Math.min(index,scenes.length-1);}
    if(action==='move-up'||action==='move-down'){const dest=index+(action==='move-up'?-1:1);if(dest<0||dest>=scenes.length)return;[scenes[index],scenes[dest]]=[scenes[dest],scenes[index]];next=dest;}
    closeMenu();selectScene(next);changed();
  }
  function showModal(title,content) { $('#modal-title').textContent=title;$('#modal-content').innerHTML=content;if(!$('#modal').open)$('#modal').showModal(); }
  function busy(message) { showModal(message,`<div class="busy-overlay"><div class="spinner"></div><p>${esc(message)}</p><p class="property-help">Keeping all your media together. This may take a moment.</p></div>`); }
  async function inspectVideo(file,url) {
    return new Promise((resolve,reject)=>{
      const v=document.createElement('video');v.preload='auto';v.muted=true;v.playsInline=true;
      const timer=setTimeout(()=>done(new Error('Could not read the video. Try an H.264 MP4.')),20000);
      function done(error,result){clearTimeout(timer);v.removeAttribute('src');v.load();error?reject(error):resolve(result);}
      v.onerror=()=>done(new Error(`“${file.name}” could not be decoded. Use H.264 MP4.`));
      v.onloadeddata=()=>{
        if(!Number.isFinite(v.duration)||v.duration<=0)return done(new Error('The video has no valid duration.'));
        const info={duration:v.duration,width:v.videoWidth,height:v.videoHeight};
        try{const c=document.createElement('canvas');c.width=640;c.height=360;c.getContext('2d').drawImage(v,0,0,640,360);c.toBlob(blob=>done(null,{...info,poster:blob}),'image/jpeg',.8);}catch{done(null,info);}
      };v.src=url;v.load();
    });
  }
  async function inspectImage(file,url){
    const image=document.createElement('img');
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{image.removeAttribute('src');reject(new Error(`Could not read “${file.name}”. Use a JPG or PNG.`));},15000);
      image.onerror=()=>{clearTimeout(timer);reject(new Error(`“${file.name}” is not a readable JPG or PNG.`));};
      image.onload=async()=>{try{if(image.decode)await image.decode();clearTimeout(timer);resolve({width:image.naturalWidth,height:image.naturalHeight,duration:0});}catch{clearTimeout(timer);reject(new Error(`Could not decode “${file.name}”.`));}};
      image.src=url;
    });
  }
  async function importMedia(files,kind='library',layerId=null) {
    if(state.importing)return;const sceneId=current().id;state.importing=true;let attached=false,count=0;
    try {
      for(const file of files){
        const extension=file.name.split('.').pop().toLowerCase(),still=['jpg','jpeg','png'].includes(extension);
        if(!still&&extension!=='mp4'){toast('Choose an MP4 video, JPG or PNG image.');continue;}
        if(isTransition(kind)&&still){toast('Camera transitions use MP4 videos. Choose an image for a background instead.');continue;}
        if(kind==='image'&&!still){toast('Image layers use JPG or PNG files.');continue;}
        if(kind==='image'&&!layerId&&state.project.scenes.find(s=>s.id===sceneId)?.overlays.length>=50){toast('A scene can have up to 50 layers.');break;}
        const type=still?(extension==='png'?'image/png':'image/jpeg'):'video/mp4';
        if(file.size>(still?50*1024**2:1024**3)){toast(still?'Choose an image under 50 MB.':'Choose a video under 1 GB to keep local projects manageable.');continue;}
        let owned;try{owned=await T.copyMedia(file,type);}catch{toast(`Could not read “${file.name}”. Select it again from its current location.`);continue;}
        const url=URL.createObjectURL(owned);let info;
        try{info=await(still?inspectImage(file,url):inspectVideo(file,url));}catch(e){URL.revokeObjectURL(url);toast(e.message);continue;}
        if(!count)checkpoint();const id=T.uid(),a={id,name:file.name,path:`media/${id}.${still?(extension==='png'?'png':'jpg'):'mp4'}`,type,duration:info.duration,width:info.width,height:info.height};
        state.project.assets.push(a);state.urls.set(id,url);state.blobs.set(id,owned);
        await dbRequest('media','put',owned,id).catch(()=>toast('Media imported. Save a project copy to keep it.'));
        if(info.poster){const posterId=`${id}-poster`;state.project.assets.push({id:posterId,name:`${file.name}.jpg`,path:`media/${posterId}.jpg`,type:'image/jpeg'});state.blobs.set(posterId,info.poster);state.urls.set(posterId,URL.createObjectURL(info.poster));await dbRequest('media','put',info.poster,posterId).catch(()=>{});}
        const s=state.project.scenes.find(s=>s.id===sceneId);
        if(s&&kind==='image')attached=attachImage(s,id,attached?null:layerId)||attached;
        else if(!attached&&s&&kind!=='library'){s[kind]=id;if(kind==='loop')s.poster=still?id:info.poster?`${id}-poster`:null;attached=true;}
        count++;
      }
      if(count){state.project.sample=false;state.editor?.dispose();state.editor=null;mountEditor();render();changed();toast(`${count} media file${count>1?'s':''} imported${attached?' and added to this scene':''}.`);if($('#modal').open&&$('#modal-title').textContent==='Media library'){if(kind==='image'||kind==='backwardTransition')$('#modal').close();else showLibrary();}}
    } finally {state.importing=false;state.importLayerId=null;$('#media-input').value='';}
  }
  function requestMedia(kind,layerId=null){state.importKind=kind;state.importLayerId=layerId;$('#media-input').accept=kind==='image'?'image/jpeg,image/png,.jpg,.jpeg,.png':isTransition(kind)?'video/mp4,.mp4':'video/mp4,image/jpeg,image/png,.mp4,.jpg,.jpeg,.png';$('#media-input').multiple=!layerId;$('#media-input').click();}
  function showLibrary(kind='library') {
    const media=libraryAssets().filter(a=>kind==='image'?isStill(a):!isTransition(kind)||!isStill(a));
    showModal('Media library',`<div class="library-toolbar"><span>${media.length} local media file${media.length!==1?'s':''}</span><button class="button primary small" data-action="${kind==='image'?'import-image':kind==='backwardTransition'?'import-backward-transition':'import-library'}">${icon('upload')}Import ${kind==='image'?'image':'media'}</button></div>${kind!=='library'?`<p class="modal-copy">${kind==='image'?'Add an image layer to':`Choose the ${kind==='loop'?'background':kind==='backwardTransition'?'backward transition':'transition'} for`} “${esc(current().name)}”.</p>`:''}<div class="library-grid">${media.map(a=>`<article class="asset-card"><div class="asset-poster" style="background-image:url('${esc(posterFor(a.id))}')"></div><div class="asset-card-body"><strong title="${esc(a.name)}">${esc(a.name)}</strong><p>${mediaDetails(a)}</p><div class="asset-card-actions">${kind==='library'?`<button class="button" data-action="assign-asset" data-kind="loop" data-id="${esc(a.id)}">Set as background</button>${isStill(a)?`<button class="button" data-action="assign-asset" data-kind="image" data-id="${esc(a.id)}">Add image layer</button>`:`<button class="button" data-action="assign-asset" data-kind="transition" data-id="${esc(a.id)}" ${state.index===state.project.scenes.length-1?'disabled':''}>Set as transition</button>`}`:`<button class="button primary" data-action="assign-asset" data-kind="${kind}" data-id="${esc(a.id)}">${kind==='image'?'Add image layer':`Use ${kind==='loop'?'background':kind==='backwardTransition'?'backward transition':'transition'}`}</button>`}<button class="button quiet danger asset-remove" data-action="remove-asset" data-kind="${kind}" data-id="${esc(a.id)}" aria-label="Remove ${esc(a.name)} from media library">${icon('trash')}Remove from library</button></div></div></article>`).join('')}</div>${!media.length?`<p class="asset-empty">${kind==='image'?'Import a JPG or PNG image to add a layer.':'Import an MP4, JPG or PNG to begin.'}</p>`:''}<p class="modal-notice">Your media stays on this device. Save a .traverse project to keep your scenes and media together.</p>`);
  }
  function scenesUsingAsset(id) {
    return state.project.scenes.filter(s=>['loop','transition','backwardTransition','poster'].some(field=>s[field]===id)||s.overlays.some(o=>o.type==='image'&&o.asset===id));
  }
  function requestRemoveAsset(id,kind='library') {
    const a=asset(id);if(!a)return;
    const scenes=scenesUsingAsset(id);
    if(!scenes.length)return removeAsset(id,kind);
    showModal('Remove media?',`<p class="modal-copy">“${esc(a.name)}” is used in ${scenes.length} scene${scenes.length!==1?'s':''}. Removing it from the library also clears its backgrounds, transitions, posters and image layers from these scenes:</p><ul>${scenes.map(s=>`<li>${esc(s.name)}</li>`).join('')}</ul><p class="modal-copy">You can undo this change after closing the library.</p><div class="modal-actions"><button class="button" data-action="cancel-remove-asset" data-kind="${kind}">Cancel</button><button class="button danger" data-action="confirm-remove-asset" data-kind="${kind}" data-id="${esc(id)}">${icon('trash')}Remove from library</button></div>`);
  }
  function removeAsset(id,kind='library') {
    const a=asset(id);if(!a)return;
    checkpoint();
    for(const s of state.project.scenes){
      if(s.loop===id){s.loop=null;s.poster=null;}
      for(const field of ['transition','backwardTransition','poster'])if(s[field]===id)s[field]=null;
      s.overlays=s.overlays.filter(o=>o.type!=='image'||o.asset!==id);
    }
    const posters=new Set(a.type==='video/mp4'?[`${id}-poster`,id.replace(/^idle-(\d+)$/,'poster-$1')]:[]);
    state.project.assets=state.project.assets.filter(a=>a.id!==id&&(!posters.has(a.id)||scenesUsingAsset(a.id).length));
    // Keep owned bytes and URLs available for Undo / Redo, like other history edits.
    state.editor?.dispose();state.editor=null;selectScene(state.index);changed();
    showLibrary(kind);toast(`“${a.name}” removed from the library. You can undo this change.`);
  }
  function assignAsset(id,kind){
    if(!['loop','transition','backwardTransition','image'].includes(kind)||!asset(id))return;
    if(isTransition(kind)&&isStill(asset(id)))return toast('Camera transitions must be MP4 videos.');
    if(kind==='image'&&!isStill(asset(id)))return toast('Image layers use JPG or PNG files.');
    if(kind==='image'&&current().overlays.length>=50)return toast('A scene can have up to 50 layers.');
    checkpoint();const source=state.project.scenes.find(s=>s.loop===id&&s.poster);
    if(kind==='image')attachImage(current(),id);else current()[kind]=id;
    if(kind==='loop'){const defaultPoster=id.startsWith('idle-')?asset(id.replace('idle-','poster-'))?.id:null;current().poster=isStill(asset(id))?id:asset(`${id}-poster`)?.id||defaultPoster||source?.poster||null;}
    state.editor?.dispose();state.editor=null;mountEditor();render();changed();$('#modal').close();
  }
  async function loadDemoMedia(){
    if(globalThis.TraverseDemoMedia)return globalThis.TraverseDemoMedia;
    if(!state.sourceMedia)state.sourceMedia=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='demo-media.js';s.onload=()=>resolve(globalThis.TraverseDemoMedia);s.onerror=()=>{state.sourceMedia=null;reject(new Error('The bundled sample media is missing. Import your own MP4s, or restore demo-media.js.'));};document.head.append(s);});
    return state.sourceMedia;
  }
  async function mediaBlob(a) {
    const blob=await T.recoverMedia(a,[
      ()=>state.blobs.get(a.id),
      ()=>dbRequest('media','get',a.id),
      async()=>{if(location.protocol==='file:'||!resolve(a.id))return null;const response=await fetch(resolve(a.id));return response.ok?response.blob():null;},
      async()=>{if(!a.path.startsWith('assets/'))return null;const samples=await loadDemoMedia(),base64=samples[a.path];if(!base64)return null;const binary=atob(base64),data=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)data[i]=binary.charCodeAt(i);return new Blob([data],{type:a.type});}
    ]);
    state.blobs.set(a.id,blob);return blob;
  }
  let missingMedia=[],pendingPackage=false;
  function locateMedia(missing,playback){
    missingMedia=missing;pendingPackage=playback;
    showModal('Locate missing media',`<p class="modal-copy">The project still has your scenes and layers. Select these original files to restore its media:</p><ul>${missing.map(a=>`<li>${esc(a.name)}</li>`).join('')}</ul><p class="modal-notice">Files are matched by name. After selecting them, saving resumes automatically.</p><div class="modal-actions"><button class="button" data-action="close-modal">Close</button><button class="button primary" data-action="relink-media">Locate files</button></div>`);
  }
  async function relinkMedia(files){
    let restored=0;
    for(const file of files){
      const matches=missingMedia.filter(a=>a.name===file.name||a.path.split('/').pop()===file.name);if(!matches.length)continue;
      try{const owned=await T.copyMedia(file,matches[0].type);for(const a of matches){state.blobs.set(a.id,owned);const old=state.urls.get(a.id);state.urls.set(a.id,URL.createObjectURL(owned));if(old?.startsWith('blob:'))URL.revokeObjectURL(old);await dbRequest('media','put',owned,a.id).catch(()=>{});restored++;}}catch{toast(`Could not read “${file.name}”. Select a file stored on this device.`);}
    }
    $('#relink-input').value='';
    if(!restored)return toast('No matching files were selected. Choose the filenames listed in the dialog.');
    state.editor?.dispose();state.editor=null;mountEditor();changed();await packageProject(pendingPackage);
  }
  const slug=()=>state.project.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'presentation';
  function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  async function packageProject(playback=false) {
    if(playback&&state.project.scenes.some(s=>!s.loop)){toast('Add a background to every scene before exporting playback.');return;}
    busy(playback?'Preparing offline presentation':'Saving portable project');
    const snapshot=T.portableProject(state.project),revision=state.revision;
    try {
      const entries=[],missing=[],optionalPosters=new Set(snapshot.scenes.map(s=>s.poster).filter(Boolean));
      for(const s of snapshot.scenes){optionalPosters.delete(s.loop);optionalPosters.delete(s.transition);optionalPosters.delete(s.backwardTransition);for(const o of s.overlays)if(o.type==='image')optionalPosters.delete(o.asset);}
      for(const a of [...snapshot.assets]){
        try{entries.push({name:a.path,data:await mediaBlob(a)});}catch(error){
          if(optionalPosters.has(a.id)){snapshot.assets=snapshot.assets.filter(item=>item.id!==a.id);snapshot.scenes.forEach(s=>{if(s.poster===a.id)s.poster=null;});}
          else missing.push(a);
        }
      }
      if(missing.length){locateMedia(missing,playback);return;}
      entries.unshift({name:'project.json',data:JSON.stringify(snapshot,null,2)});
      if(playback){
        if(!globalThis.TraverseRuntime)throw new Error('Playback source is missing. Run npm run build to restore runtime-source.js.');
        for(const [name,data] of Object.entries(globalThis.TraverseRuntime))entries.push({name,data});
        entries.push({name:'project.js',data:`window.TRAVERSE_PROJECT=${JSON.stringify(snapshot).replace(/</g,'\\u003c')};\n`});
        entries.push({name:'READ ME.txt',data:'TRAVERSE — OFFLINE PRESENTATION\n\nExtract this entire ZIP into one folder, then open index.html in Chrome, Edge, Firefox or Safari. No internet or server is required. Keep the media folders beside index.html.\n\nClick Start, then use Right / Space / Page Down for Next. Next is queued once, until the current loop ends. Left / Page Up returns to the previous scene immediately. Click anywhere also advances. F toggles fullscreen. Number + Enter jumps directly. Escape exits fullscreen. Playback has no HUD; mouse movement and navigation never reveal controls.\n\nPRESENTER VIEW (TWO TABS): Click Presenter view instead of Start. The audience screen opens in a new tab: drag it to the projector or the screen you share, then click it to go fullscreen. It shows only the presentation. Your original tab becomes the presenter view, with the current, next and previous scenes, a countdown until a queued transition starts, and the navigation controls. Keyboard and clicker keys work in either tab. If your browser blocks the new tab, allow pop-ups for this file and choose Reopen audience screen.\n\nYou can reopen this ZIP in the Traverse editor to edit it. Videos are muted by design. Matching clip endpoints are required for an invisible cut.\n'});
      }
      const archive=await T.zip(entries);download(archive,`${slug()}${playback?'-offline.zip':'.traverse'}`);$('#modal').close();
      toast(playback?'Offline export ready. Extract the ZIP, then open index.html.':'Project saved with all local media included.');
      if(revision!==state.revision)toast('A snapshot was saved. Save again to include your latest edits.');
    } catch(e){$('#modal').close();toast(e.message);}
  }
  async function openProject(file){
    busy('Opening your presentation');
    try{
      let raw,media=new Map();
      if(/\.json$/i.test(file.name)){raw=JSON.parse(await file.text());}
      else {const files=await T.unzip(file),config=files.get('project.json');if(!config)throw new Error('This archive does not contain project.json.');raw=JSON.parse(await config.text());const valid=T.validate(raw);for(const a of valid.assets){const blob=files.get(a.path);if(!blob)throw new Error(`The archive is missing ${a.name}.`);media.set(a.id,new Blob([blob],{type:a.type}));}}
      T.validate(raw);await installProject(raw,media);
      for(const [id,blob] of media)await dbRequest('media','put',blob,id);
      $('#modal').close();toast('Project opened. Your story is ready.');
    }catch(e){$('#modal').close();toast(e.message);}finally{$('#project-input').value='';}
  }
  function exportDialog(){showModal('Take your story anywhere',`<p class="modal-copy">Everything you need. Nothing connected. Export your presentation with its videos, ready to play offline.</p><div class="export-options"><button class="export-option" data-action="export-playback">${icon('film')}<strong>Offline presentation</strong><span>Fullscreen player, local videos, and your project in one portable folder.</span><small>DOWNLOAD .ZIP</small></button><button class="export-option" data-action="export-json">${icon('sliders')}<strong>JSON configuration</strong><span>An editable scene manifest. Media files are referenced by their local paths.</span><small>DOWNLOAD .JSON</small></button></div><p class="modal-notice">To keep editing later, use Save project in the top bar. The .traverse file includes all your media.</p>`);}
  function help(){showModal('A few keys. A whole new perspective.',`<p class="modal-copy">Standard presentation clickers work with Page Up and Page Down. During a presentation:</p>${[['Next scene (queued once)','Click','Space','Right','Page Down'],['Previous scene','Left','Page Up'],['Jump directly to a scene','1–200','Enter'],['Fullscreen','F'],['Pause / resume','P'],['Cancel a queued transition','Backspace'],['Close preview / exit fullscreen','Esc'],['Save project in the editor','Ctrl / ⌘','S'],['Undo / redo in the editor','Ctrl / ⌘','Z / Shift Z']].map(([label,...keys])=>`<div class="shortcut-row"><span>${label}</span><span>${keys.map(k=>`<kbd>${k}</kbd>`).join('')}</span></div>`).join('')}<p class="modal-notice">Next waits for the current loop to finish. Extra Next presses while queued or moving are ignored. Previous uses its optional backward transition with the same timing; otherwise it switches directly. Direct scene selection switches after the destination is ready.</p>`);}
  let playbackControls=null,playbackError=null,closingPreview=false,transitionPreview=false;
  async function startPreview(fullscreen=false,transition=false) {
    if(!current().loop)return toast('Add a background before previewing.');
    if(fullscreen&&state.project.scenes.some(s=>!s.loop))return toast('Add a background to every scene before presenting. Individual scenes can still be previewed.');
    if(transition){
      const target=state.index+(transition<0?-1:1);
      if(target<0||target>=state.project.scenes.length)return toast('There is no scene in that direction to preview.');
      if(!state.project.scenes[target].loop)return toast('Add a background to the destination scene before previewing its transition.');
    }
    state.editor?.dispose();state.editor=null;
    clearTimeout(toastTimer);$('#toast').classList.remove('show');closeMenu();
    $('#preview-dialog').showModal();
    transitionPreview=transition;playbackError=null;
    const player=new T.Player($('#presentation-stage'),state.project,resolve);state.player=player;
    player.addEventListener('error',e=>{playbackError=e.detail.message;console.error('Traverse playback:',playbackError);});
    player.addEventListener('scene',()=>{if(transitionPreview){const backward=transitionPreview<0;transitionPreview=false;if(backward)player.previous();else player.next();}});
    playbackControls=T.bindPresentationControls({keyboardTarget:document,surface:$('#preview-dialog'),getPlayer:()=>state.player,toggleFullscreen:fullscreen});
    if(fullscreen)try{await $('#preview-dialog').requestFullscreen();}catch(error){console.warn('Traverse fullscreen is unavailable:',error);}
    if(state.player===player)player.start(state.index);
  }
  async function closePreview(){
    if(closingPreview||!state.player)return;closingPreview=true;
    playbackControls?.dispose();playbackControls=null;
    if(document.fullscreenElement)try{await document.exitFullscreen();}catch{}
    state.player.dispose();state.player=null;$('#preview-dialog').close();$('#presentation-stage').replaceChildren();mountEditor();
    closingPreview=false;if(playbackError)toast(playbackError);
  }
  async function fullscreen(){
    if(document.fullscreenElement)await document.exitFullscreen();else await $('#preview-dialog').requestFullscreen();
  }
  // Presenter view: the audience tab (player.html#audience) plays the presentation without any UI;
  // this tab becomes its remote control. Must stay synchronous until window.open so pop-ups are allowed.
  function startConsole(){
    if(presenter)return;
    if(state.project.scenes.some(s=>!s.loop))return toast('Add a background to every scene before presenting. Individual scenes can still be previewed.');
    const project=JSON.parse(JSON.stringify(state.project));
    const media=Object.fromEntries(project.assets.map(a=>[a.id,state.blobs.get(a.id)||state.urls.get(a.id)]).filter(([,value])=>value));
    const remote=T.connectAudience({url:'player.html#audience',project,media});
    remote.open();
    state.editor?.dispose();state.editor=null;
    clearTimeout(toastTimer);$('#toast').classList.remove('show');closeMenu();if($('#modal').open)$('#modal').close();
    document.querySelectorAll('body > header, body > .app-layout').forEach(el=>{el.inert=true;});
    const view=$('#console-view');view.hidden=false;
    const ui=new T.PresenterConsole(view,{project,resolve,remote,onEnd:endConsole,onReopen:()=>remote.open()});
    const controls=T.bindPresentationControls({keyboardTarget:document,getPlayer:()=>remote,onNumber:n=>ui.setNumber(n),
      toggleFullscreen:async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await view.requestFullscreen();}});
    presenter={remote,ui,controls};
  }
  async function endConsole(){
    if(!presenter)return;
    const {remote,ui,controls}=presenter;presenter=null;
    controls.dispose();ui.dispose();remote.dispose({close:true});
    if(document.fullscreenElement)try{await document.exitFullscreen();}catch{}
    $('#console-view').hidden=true;
    document.querySelectorAll('body > header, body > .app-layout').forEach(el=>{el.inert=false;});
    mountEditor();
  }
  async function action(name,button){
    if(['duplicate-scene','delete-scene','move-up','move-down'].includes(name))return mutateScenes(name,Number(button.dataset.index));
    switch(name){
      case 'new':showModal('A new beginning',`<p class="modal-copy">Create a fresh presentation. Save a .traverse copy first if you want to keep the current project.</p><label class="modal-label" for="new-name">Presentation name</label><input id="new-name" type="text" maxlength="160" value="Untitled presentation"><div class="modal-actions"><button class="button" data-action="save">Save current project</button><button class="button primary" data-action="create-project">Create presentation</button></div>`);break;
      case 'create-project':{const name=$('#new-name').value.trim()||'Untitled presentation';await installProject({version:1,id:T.uid(),name,assets:[],scenes:[T.scene('The beginning')]});$('#modal').close();break;}
      case 'open':$('#project-input').click();break;
      case 'relink-media':$('#relink-input').click();break;
      case 'save':await packageProject();break;
      case 'export':exportDialog();break;
      case 'export-playback':await packageProject(true);break;
      case 'export-json':download(new Blob([JSON.stringify(state.project,null,2)],{type:'application/json'}),`${slug()}.json`);$('#modal').close();toast('JSON exported. Keep the referenced media paths alongside your player.');break;
      case 'present':await startPreview(true);break;
      case 'present-console':startConsole();break;
      case 'preview':case 'expand':await startPreview();break;
      case 'preview-transition':await startPreview(false,1);break;
      case 'preview-backward-transition':await startPreview(false,-1);break;
      case 'close-preview':await closePreview();break;
      case 'toggle-play':state.editor?.togglePause();break;
      case 'add-scene':addScene();break;
      case 'scene-menu':sceneMenu(Number(button.dataset.index),button);break;
      case 'undo':case 'redo':await history(name);break;
      case 'scene-tab':state.tab='scene';state.overlayId=null;renderInspector();selectOverlayStyle();break;
      case 'layers-tab':state.tab='layers';renderInspector();break;
      case 'add-text':addText();break;
      case 'add-image':if(current().overlays.length>=50)return toast('A scene can have up to 50 layers.');showLibrary('image');break;
      case 'import-image':requestMedia('image');break;
      case 'replace-image':if(currentOverlay()?.type==='image')requestMedia('image',state.overlayId);break;
      case 'select-layer':state.overlayId=button.dataset.id;renderInspector();selectOverlayStyle();break;
      case 'delete-layer':checkpoint();current().overlays=current().overlays.filter(o=>o.id!==button.dataset.id);if(state.overlayId===button.dataset.id)state.overlayId=null;refreshOverlays();renderInspector();break;
      case 'duplicate-layer':{const o=currentOverlay();if(!o||current().overlays.length>=50)break;checkpoint();const copy={...o,id:T.uid(),y:Math.min(90,o.y+5)};current().overlays.push(copy);state.overlayId=copy.id;refreshOverlays();renderInspector();break;}
      case 'layer-backward':case 'layer-forward':{const overlays=current().overlays,index=overlays.indexOf(currentOverlay()),dest=index+(name==='layer-forward'?1:-1);if(index<0||dest<0||dest>=overlays.length)break;checkpoint();[overlays[index],overlays[dest]]=[overlays[dest],overlays[index]];refreshOverlays();renderInspector();break;}
      case 'align-text':if(currentOverlay()&&currentOverlay().type!=='image'){checkpoint();currentOverlay().align=button.dataset.value;refreshOverlays();renderInspector();}break;
      case 'import-loop':requestMedia('loop');break;
      case 'import-transition':requestMedia('transition');break;
      case 'import-backward-transition':requestMedia('backwardTransition');break;
      case 'import-library':requestMedia('library');break;
      case 'assets':showLibrary();break;
      case 'choose-loop':showLibrary('loop');break;
      case 'choose-transition':showLibrary('transition');break;
      case 'choose-backward-transition':showLibrary('backwardTransition');break;
      case 'assign-asset':assignAsset(button.dataset.id,button.dataset.kind);break;
      case 'remove-asset':requestRemoveAsset(button.dataset.id,button.dataset.kind);break;
      case 'confirm-remove-asset':removeAsset(button.dataset.id,button.dataset.kind);break;
      case 'cancel-remove-asset':showLibrary(button.dataset.kind);break;
      case 'remove-transition':case 'remove-backward-transition':checkpoint();current()[name==='remove-transition'?'transition':'backwardTransition']=null;renderInspector();changed();state.editor?.warm();break;
      case 'help':help();break;
      case 'close-modal':$('#modal').close();break;

    }
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b&&!b.disabled){e.stopPropagation();action(b.dataset.action,b).catch(error=>toast(error.message));return;}if(menu&&!e.target.closest('.scene-menu'))closeMenu();const card=e.target.closest('[data-scene]');if(card)selectScene(Number(card.dataset.scene));});
  $('#project-name').addEventListener('click',()=>{showModal('Name your presentation',`<label class="modal-label" for="rename-name">Presentation name</label><input id="rename-name" maxlength="160" value="${esc(state.project.name)}"><div class="modal-actions"><button class="button primary" id="rename-confirm">Save name</button></div>`);$('#rename-confirm').onclick=()=>{checkpoint();state.project.name=$('#rename-name').value.trim()||'Untitled presentation';changed();$('#modal').close();};$('#rename-name').focus();});
  $('#project-input').addEventListener('change',e=>{if(e.target.files[0])openProject(e.target.files[0]);});
  $('#relink-input').addEventListener('change',e=>relinkMedia([...e.target.files]).catch(error=>toast(error.message)));
  $('#media-input').addEventListener('change',e=>importMedia([...e.target.files],state.importKind,state.importLayerId));
  $('#scrubber').addEventListener('input',e=>state.editor?.seek(e.target.value/1000));
  $('#inspector-content').addEventListener('focusin',e=>{if(e.target.matches('[data-field],[data-layer-field]'))checkpoint();});
  $('#inspector-content').addEventListener('input',e=>{
    const el=e.target;if(el.dataset.field==='scene-name'){current().name=el.value;renderScenes();renderTop();changed();return;}
    const field=el.dataset.layerField,o=currentOverlay();if(!field||!o)return;
    const ranges={x:[0,95],y:[0,95],width:[5,100],fontSize:[12,240],opacity:[0,100],fadeIn:[0,10000],fadeOut:[0,10000],letterSpacing:[-5,20]};
    if(ranges[field]){if(el.value==='')return;o[field]=T.clamp(el.value,...ranges[field]);}else if(field==='color'){if(!/^#[\da-f]{6}$/i.test(el.value))return;o.color=el.value;}else o[field]=el.value;
    if(field==='opacity')el.nextElementSibling.textContent=`${o.opacity}%`;
    refreshOverlays();
  });
  $('#editor-stage').addEventListener('pointerdown',e=>{
    const target=e.target.closest('.scene-overlay');if(!target)return;
    const o=current().overlays.find(o=>o.id===target.dataset.id);if(!o)return;
    state.overlayId=o.id;state.tab='layers';renderInspector();selectOverlayStyle();
    const startX=e.clientX,startY=e.clientY,x=o.x,y=o.y,r=$('#editor-stage').getBoundingClientRect();let moved=false;
    const stage=$('#editor-stage');stage.setPointerCapture(e.pointerId);
    function move(ev){if(!moved&&Math.hypot(ev.clientX-startX,ev.clientY-startY)<3)return;if(!moved){checkpoint();moved=true;}o.x=Math.round(T.clamp(x+(ev.clientX-startX)/r.width*100,0,95)*10)/10;o.y=Math.round(T.clamp(y+(ev.clientY-startY)/r.height*100,0,95)*10)/10;T.styleOverlay(target,o);target.classList.add('dragging');document.body.classList.add('dragging-text');}
    function end(){stage.removeEventListener('pointermove',move);stage.removeEventListener('pointerup',end);stage.removeEventListener('pointercancel',end);target.classList.remove('dragging');document.body.classList.remove('dragging-text');if(moved){changed();renderScenes();renderInspector();}}
    stage.addEventListener('pointermove',move);stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);e.preventDefault();
  });
  let draggedScene=null;
  $('#scene-list').addEventListener('dragstart',e=>{const card=e.target.closest('[data-scene]');if(!card)return;draggedScene=Number(card.dataset.scene);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(draggedScene));card.classList.add('dragging');});
  $('#scene-list').addEventListener('dragover',e=>{if(draggedScene===null)return;e.preventDefault();const card=e.target.closest('[data-scene]');$('#scene-list').querySelectorAll('.drag-over').forEach(c=>c.classList.remove('drag-over'));card?.classList.add('drag-over');});
  $('#scene-list').addEventListener('drop',e=>{const card=e.target.closest('[data-scene]');if(draggedScene===null||!card)return;e.preventDefault();const index=Number(card.dataset.scene);checkpoint();const s=state.project.scenes.splice(draggedScene,1)[0];state.project.scenes.splice(index,0,s);draggedScene=null;selectScene(index);changed();});
  $('#scene-list').addEventListener('dragend',()=>{draggedScene=null;$('#scene-list').querySelectorAll('.dragging,.drag-over').forEach(c=>c.classList.remove('dragging','drag-over'));});
  document.addEventListener('dragover',e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();e.target.closest('[data-drop]')?.classList.add('drag-over');});
  document.addEventListener('dragleave',e=>e.target.closest('[data-drop]')?.classList.remove('drag-over'));
  document.addEventListener('drop',e=>{if(presenter){e.preventDefault();return;}if(!e.dataTransfer.files.length)return;e.preventDefault();document.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));const files=[...e.dataTransfer.files];if(/\.(traverse|zip|json)$/i.test(files[0].name))openProject(files[0]);else importMedia(files,e.target.closest('[data-drop]')?.dataset.drop||'library');});
  $('#preview-dialog').addEventListener('cancel',e=>{e.preventDefault();closePreview();});
  $('#modal').addEventListener('click',e=>{if(e.target===$('#modal')){const r=$('#modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('#modal').close();}});
  document.addEventListener('keydown',e=>{
    if(state.player||presenter)return; // The shared presentation input handler runs without drawing UI.
    const typing=e.target.matches('input,textarea,select,[contenteditable=true]');
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();packageProject();return;}
    if(typing)return;
    if($('#modal').open)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(e.shiftKey?'redo':'undo');}
    else if(e.key==='?')help();
    else if(e.key==='Escape'){state.overlayId=null;selectOverlayStyle();closeMenu();}
    else if(e.key==='Delete'||e.key==='Backspace'){if(state.overlayId){e.preventDefault();action('delete-layer',{dataset:{id:state.overlayId}});}}
    else if(['ArrowRight','PageDown'].includes(e.key)){e.preventDefault();selectScene(Math.min(state.index+1,state.project.scenes.length-1));}
    else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();selectScene(Math.max(state.index-1,0));}
    else if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-scene]')){e.preventDefault();selectScene(Number(e.target.dataset.scene));}
  });
  await openDB();
  let restored=false;
  try {const draft=await dbRequest('project','get','draft');if(draft){const media=new Map();for(const a of draft.assets){const blob=await dbRequest('media','get',a.id).catch(()=>null);if(blob)media.set(a.id,blob);}await installProject(draft,media);restored=true;}}
  catch {toast('The last draft could not be restored. Your saved .traverse projects can still be opened.');}
  if(!restored)await installProject(T.demo());
  // Expose an intentionally small inspection surface for diagnostics and offline QA.
  globalThis.TraverseStudio={get project(){return state.project;},get editor(){return state.editor;},get player(){return state.player;},get presenter(){return presenter?.remote||null;},get playbackError(){return playbackError;}};
})();
