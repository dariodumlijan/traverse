(function () {
  'use strict';
  const T=globalThis.Traverse,$=s=>document.querySelector(s);
  // Roles: a single tab presents as before; "Presenter view" turns this tab into the presenter's console and
  // opens #audience in a new tab, which plays without any UI and takes its commands from this one.
  const audienceMode=globalThis.location?.hash==='#audience'&&!!globalThis.opener&&!!T.serveAudience;
  let project,player,playbackError=null,controls=null,presenter=null,link=null,resolver=null,lastInit=null;
  try {project=T.validate(globalThis.TRAVERSE_PROJECT);document.title=`${project.name} — Traverse`;$('#start-name').textContent=project.name;}
  catch(e){
    if(!audienceMode){$('#start-name').textContent='The project could not be opened.';$('#start-copy').textContent=`${e.message} Extract every file from the ZIP into the same folder and try again.`;$('#start').disabled=true;return;}
  }
  const assets=new Map((project?.assets||[]).map(a=>[a.id,a.path]));
  let resolve=id=>assets.get(id);
  async function fullscreen(){
    if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();
  }
  function begin(){
    if(player||!project)return;
    $('#start-screen').hidden=true;$('#shell').classList.add('is-presenting');
    player=new T.Player($('#presentation-stage'),project,resolve);
    player.addEventListener('error',e=>{playbackError=e.detail.message;console.error('Traverse playback:',playbackError);});
    controls=T.bindPresentationControls({keyboardTarget:document,surface:$('#shell'),getPlayer:()=>player,toggleFullscreen:fullscreen});
    link?.attach(player);
    return player.start();
  }
  function stop(){
    if(!player)return;
    link?.attach(null);controls.dispose();controls=null;player.dispose();player=null;
    $('#presentation-stage').replaceChildren();$('#shell').classList.remove('is-presenting');$('#start-screen').hidden=false;
  }
  $('#start').onclick=async e=>{
    e?.stopPropagation();if(player||presenter)return;
    // The audience tab needs its own click for fullscreen; the presenter tab cannot request it for another tab.
    if(audienceMode&&!document.fullscreenElement)fullscreen().catch(error=>console.warn('Traverse fullscreen is unavailable:',error));
    await begin();
  };
  document.addEventListener('keydown',e=>{
    if(!player&&!presenter&&!$('#start').disabled&&(e.key===' '||e.key==='Enter')){e.preventDefault();$('#start').click();}
  });
  if(audienceMode){
    const output=T.bindOutput($('#shell'),$('#presentation-stage'),{host:globalThis,onResize:()=>link?.send()});
    $('#start-screen').classList.add('is-audience');$('#start-label').textContent='AUDIENCE SCREEN';
    $('#start-copy').textContent='Move this tab to the projector or the screen you share. Then click anywhere here to go fullscreen. The presenter view controls everything else.';
    $('#start').textContent='Go fullscreen';$('#start').disabled=true;$('#start-presenter').hidden=true;
    $('#start-hint').textContent='Connecting to the presenter view…';
    $('#start-screen').addEventListener('click',e=>{if(!player&&!$('#start').disabled){e.stopPropagation();$('#start').onclick(e);}});
    link=T.serveAudience({
      host:globalThis,opener:globalThis.opener,getPlayer:()=>player,
      extra:()=>({fullscreen:!!document.fullscreenElement,viewport:output.viewport(),output:output.output}),
      onOutput:value=>output.set(value),
      onInit(raw,media){
        const key=JSON.stringify(raw);
        if(key===lastInit)return; // A repeated offer, or the presenter view reconnected: keep playing undisturbed.
        let next;try{next=T.validate(raw);}catch(error){$('#start-copy').textContent=error.message;return;}
        const wasPlaying=!!player;stop();lastInit=key;
        resolver?.revoke();resolver=T.audienceResolver(media);resolve=resolver.resolve;project=next;
        document.title=`${project.name} — Traverse audience`;$('#start-name').textContent=project.name;
        $('#start').disabled=false;$('#start-hint').textContent='Connected to the presenter view · F toggles fullscreen at any time';
        if(wasPlaying)begin();
      },
      onStart:()=>begin(),
      onEnd:()=>{stop();try{globalThis.close();}catch{}}
    });
    document.addEventListener('fullscreenchange',()=>link.send());
  } else {
    $('#start-presenter').onclick=e=>{
      e?.stopPropagation();if(player||presenter)return;
      // window.open must run synchronously inside this click so that browsers allow the new tab.
      const remote=T.connectAudience({host:globalThis,url:`${String(globalThis.location.href).split('#')[0]}#audience`,project,media:Object.fromEntries(assets)});
      remote.open();
      const view=$('#presenter-console');$('#start-screen').hidden=true;view.hidden=false;
      const ui=new T.PresenterConsole(view,{project,resolve,remote,onReopen:()=>remote.open(),onEnd:()=>{
        keys.dispose();ui.dispose();remote.dispose({close:true});presenter=null;
        if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
        view.hidden=true;$('#start-screen').hidden=false;
      }});
      const keys=T.bindPresentationControls({keyboardTarget:document,getPlayer:()=>remote,toggleFullscreen:fullscreen,onNumber:n=>ui.setNumber(n)});
      presenter={remote,ui,keys};
    };
  }
  globalThis.TraversePlayback={get player(){return player;},get presenter(){return presenter?.remote||null;},get error(){return playbackError;}};
})();
