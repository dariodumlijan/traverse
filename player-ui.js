(function () {
  'use strict';
  const T=globalThis.Traverse,$=s=>document.querySelector(s);
  let project,player,number='',numberTimer,controlsTimer,noticeTimer;
  const notice=message=>{$('#notice').textContent=message;$('#notice').classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').classList.remove('show'),2500);};
  try {project=T.validate(globalThis.TRAVERSE_PROJECT);document.title=`${project.name} — Traverse`;$('#project-name').textContent=project.name;$('#start-name').textContent=project.name;}
  catch(e){$('#start-name').textContent='The project could not be opened.';$('#start-copy').textContent=`${e.message} Extract every file from the ZIP into the same folder and try again.`;$('#start').disabled=true;return;}
  const assets=new Map(project.assets.map(a=>[a.id,a.path]));
  const diagnostics=document.createElement('pre');diagnostics.className='playback-diagnostics';diagnostics.hidden=true;$('#shell').append(diagnostics);
  function controls(){ $('#shell').classList.remove('hide-controls');clearTimeout(controlsTimer);if($('#picker').hidden&&!$('#help-dialog').open)controlsTimer=setTimeout(()=>$('#shell').classList.add('hide-controls'),3500); }
  function update(e){
    const m=player.machine;$('#index').textContent=`${String(m.index+1).padStart(2,'0')} / ${String(project.scenes.length).padStart(2,'0')}`;$('#scene-name').textContent=project.scenes[m.index].name;
    $('#state').textContent=e?.type==='waiting'?'Preparing next clip…':{idle:'Idle loop',queued:'Queued · waiting for loop',transition:'Camera moving'}[m.state];
    $('#next').disabled=m.state!=='idle'||m.index===project.scenes.length-1;
    $('#next').textContent=m.state==='queued'?'Transition queued':m.state==='transition'?'Moving to next scene':m.index===project.scenes.length-1?'Final scene':'Next scene';
    $('#previous').disabled=m.index===0;
    $('#picker').querySelectorAll('button').forEach((b,i)=>b.classList.toggle('current',i===m.index));
  }
  async function fullscreen(){try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen();}catch{notice('Fullscreen is unavailable in this browser window.');}}
  $('#start').onclick=async()=>{
    $('#start-screen').hidden=true;player=new T.Player($('#presentation-stage'),project,id=>assets.get(id));
    for(const type of ['scene','queued','transition','ready','waiting'])player.addEventListener(type,update);
    player.addEventListener('time',e=>{$('#progress').style.width=`${e.detail.duration?e.detail.time/e.detail.duration*100:0}%`;if(!diagnostics.hidden)diagnostics.textContent=player.diagnosticText();});
    player.addEventListener('scene',()=>$('#error').hidden=true);
    player.addEventListener('error',e=>{$('#error').textContent=e.detail.message;$('#error').hidden=false;controls();});
    update();await player.start();controls();
  };
  $('#next').onclick=()=>{player?.next();controls();};$('#previous').onclick=()=>{player?.previous();controls();};$('#fullscreen').onclick=fullscreen;
  $('#choose').onclick=()=>{$('#picker').hidden=!$('#picker').hidden;controls();};
  project.scenes.forEach((s,i)=>{const b=document.createElement('button');const n=document.createElement('span');n.textContent=String(i+1).padStart(2,'0');b.append(n,document.createTextNode(s.name));b.onclick=()=>{player?.jump(i);$('#picker').hidden=true;controls();};$('#picker').append(b);});
  $('#help').onclick=()=>{$('#help-dialog').showModal();controls();};$('#close-help').onclick=()=>{$('#help-dialog').close();controls();};
  document.addEventListener('pointermove',controls);document.addEventListener('pointerdown',controls);
  document.addEventListener('keydown',e=>{
    if($('#help-dialog').open)return;
    if(!player){if(e.key===' '||e.key==='Enter'){e.preventDefault();$('#start').click();}return;}
    if((e.key===' '||e.key==='Enter')&&e.target.closest('button')&&!number)return;
    if(['ArrowRight','PageDown',' ','Enter'].includes(e.key)){e.preventDefault();if(e.key==='Enter'&&number){const i=Number(number)-1;if(i>=0&&i<project.scenes.length)player.jump(i);else notice('That scene is not in this presentation.');number='';}else player.next();controls();}
    else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();player.previous();controls();}
    else if(e.key.toLowerCase()==='f'){e.preventDefault();fullscreen();}
    else if(e.key.toLowerCase()==='g'){e.preventDefault();$('#picker').hidden=!$('#picker').hidden;controls();}
    else if(e.key.toLowerCase()==='p'){e.preventDefault();player.togglePause();notice(player.paused?'Playback paused':'Playback resumed');}
    else if(e.key.toLowerCase()==='d'){e.preventDefault();diagnostics.hidden=!diagnostics.hidden;diagnostics.textContent=player.diagnosticText();}
    else if(e.key==='Backspace'){e.preventDefault();player.cancelQueue();controls();}
    else if(/^\d$/.test(e.key)){number=(number+e.key).slice(-3);clearTimeout(numberTimer);numberTimer=setTimeout(()=>number='',3000);notice(`Scene ${number} · press Enter`);}
    else if(e.key==='?'){$('#help-dialog').showModal();controls();}
  });
  globalThis.TraversePlayback={get player(){return player;}};
})();
