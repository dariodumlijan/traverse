(function () {
  'use strict';
  const T=globalThis.Traverse,$=s=>document.querySelector(s);
  let project,player,playbackError=null;
  try {project=T.validate(globalThis.TRAVERSE_PROJECT);document.title=`${project.name} — Traverse`;$('#start-name').textContent=project.name;}
  catch(e){$('#start-name').textContent='The project could not be opened.';$('#start-copy').textContent=`${e.message} Extract every file from the ZIP into the same folder and try again.`;$('#start').disabled=true;return;}
  const assets=new Map(project.assets.map(a=>[a.id,a.path]));
  async function fullscreen(){
    if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();
  }
  $('#start').onclick=async e=>{
    e?.stopPropagation();if(player)return;
    $('#start-screen').hidden=true;$('#shell').classList.add('is-presenting');
    player=new T.Player($('#presentation-stage'),project,id=>assets.get(id));
    player.addEventListener('error',e=>{playbackError=e.detail.message;console.error('Traverse playback:',playbackError);});
    T.bindPresentationControls({keyboardTarget:document,surface:$('#shell'),getPlayer:()=>player,toggleFullscreen:fullscreen});
    await player.start();
  };
  document.addEventListener('keydown',e=>{
    if(!player&&!$('#start').disabled&&(e.key===' '||e.key==='Enter')){e.preventDefault();$('#start').click();}
  });
  globalThis.TraversePlayback={get player(){return player;},get error(){return playbackError;}};
})();
