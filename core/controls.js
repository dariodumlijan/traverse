(function (T) {
  'use strict';
  // Presentation input has no rendering side effects: no HUD, notices or cursor changes.
  // The presenter view passes no surface (its clicks operate buttons) and shows typed scene numbers via onNumber.
  function bindPresentationControls({ keyboardTarget, surface = null, getPlayer, toggleFullscreen, onError = console.error, onNumber = () => {} }) {
    let number = '', numberTimer;
    function clearNumber() { clearTimeout(numberTimer); if (number) { number = ''; onNumber(''); } }
    function keydown(e) {
      const player = getPlayer(); if (!player) return;
      // Presenter settings and native keyboard focus must remain editable during playback.
      if (e.target?.closest?.('input, textarea, select, button, summary, [contenteditable]:not([contenteditable="false"])')) { clearNumber(); return; }
      const key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey || e.altKey) {
        // Saving belongs to the editor; it must not open a dialog over a presentation.
        if ((e.ctrlKey || e.metaKey) && key === 's') e.preventDefault();
        return;
      }
      if (key === 'tab') { clearNumber(); return; }
      if (e.repeat) { e.preventDefault(); return; }
      if (['arrowright', 'pagedown', ' ', 'enter'].includes(key)) {
        e.preventDefault();
        if (key === 'enter' && number) {
          const index = Number(number) - 1; clearNumber();
          if (index >= 0 && index < player.project.scenes.length) player.jump(index);
        } else { clearNumber(); player.next(); }
      } else if (['arrowleft', 'pageup'].includes(key)) {
        e.preventDefault(); clearNumber(); player.previous();
      } else if (key === 'f') {
        e.preventDefault();
        try { Promise.resolve(toggleFullscreen()).catch(onError); } catch (error) { onError(error); }
      } else if (key === 'p') {
        e.preventDefault(); player.togglePause();
      } else if (key === 'backspace') {
        e.preventDefault(); clearNumber(); player.cancelQueue();
      } else if (/^\d$/.test(key)) {
        e.preventDefault(); number = (number + key).slice(-3); onNumber(number);
        clearTimeout(numberTimer); numberTimer = setTimeout(clearNumber, 3000);
      } else if (['g', 'd', '?'].includes(key)) {
        // Former HUD shortcuts intentionally remain silent during presentation playback.
        e.preventDefault();
      }
    }
    function click(e) {
      if (e.button !== 0 || !getPlayer()) return;
      e.preventDefault(); clearNumber(); getPlayer().next();
    }
    function contextmenu(e) { if (getPlayer()) e.preventDefault(); }
    keyboardTarget.addEventListener('keydown', keydown);
    surface?.addEventListener('click', click);
    surface?.addEventListener('contextmenu', contextmenu);
    return { dispose() {
      clearNumber(); keyboardTarget.removeEventListener('keydown', keydown);
      surface?.removeEventListener('click', click); surface?.removeEventListener('contextmenu', contextmenu);
    } };
  }
  T.bindPresentationControls = bindPresentationControls;
})(globalThis.Traverse = globalThis.Traverse || {});
