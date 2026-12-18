(function (T) {
  'use strict';
  // Two-tab presenting. The audience tab owns the Player and draws no UI; the presenter tab is a remote
  // control and monitor. window.postMessage between an opener and its tab works from file:// and from a
  // local server alike. Media travels as Blob references or relative paths, never as copied bytes.
  const CHANNEL = 'traverse-presenter-1';
  const COMMANDS = ['next', 'previous', 'jump', 'togglePause', 'cancelQueue', 'start'];
  const PLAYER_EVENTS = ['loading', 'scene', 'queued', 'transition', 'waiting', 'ready', 'time', 'pause', 'error', 'buffering'];
  const post = (target, type, data = {}) => {
    if (!target || target.closed) return false;
    try { target.postMessage({ channel: CHANNEL, type, ...data }, '*'); return true; } catch (error) { console.warn('Traverse presenter link:', error); return false; }
  };
  const isOurs = e => e.data && typeof e.data === 'object' && e.data.channel === CHANNEL;

  // Presenter side. open() must run inside a user gesture so the browser allows the new tab.
  function connectAudience({ url, name = 'traverse-audience', project, media = {}, host = globalThis, retry = 400 }) {
    const remote = new EventTarget();
    let win = null, timer = null, disposed = false;
    remote.project = project; remote.status = null; remote.link = 'idle'; remote.output = T.loadOutput(host);
    const set = link => { if (remote.link === link) return; remote.link = link; remote.dispatchEvent(new CustomEvent('link', { detail: { link } })); };
    const init = () => post(win, 'init', { project, media, output: remote.output });
    function receive(e) {
      if (disposed || !win || e.source !== win || !isOurs(e)) return;
      if (e.data.type === 'hello') init();
      else if (e.data.type === 'status') {
        remote.status = e.data.status; set('connected');
        remote.dispatchEvent(new CustomEvent('status', { detail: remote.status }));
      } else if (e.data.type === 'bye') { remote.status = null; set('connecting'); }
    }
    function watch() {
      if (!win || win.closed) { clearInterval(timer); timer = null; remote.status = null; set('closed'); return; }
      // Until the audience answers (it may still be loading, or reloaded), keep offering the project.
      // A running audience that receives the same project keeps playing, so this also reconnects.
      if (remote.link !== 'connected') init();
    }
    host.addEventListener('message', receive);
    remote.open = () => {
      if (disposed) return false;
      try { win = host.open(url, name); } catch { win = null; }
      if (!win) { set('blocked'); return false; }
      remote.status = null; set('connecting'); init();
      clearInterval(timer); timer = setInterval(watch, retry);
      return true;
    };
    const command = (name, ...args) => remote.link === 'connected' && post(win, 'command', { name, args });
    remote.next = () => command('next');
    remote.previous = () => command('previous');
    remote.jump = index => command('jump', index);
    remote.togglePause = () => command('togglePause');
    remote.cancelQueue = () => command('cancelQueue');
    remote.start = () => command('start');
    remote.setOutput = value => {
      remote.output = T.normalizeOutput(value); T.saveOutput(remote.output, host);
      post(win, 'output', { output: remote.output });
    };
    remote.focus = () => { try { win?.focus(); } catch {} };
    remote.dispose = ({ close = false } = {}) => {
      if (disposed) return; disposed = true;
      clearInterval(timer); host.removeEventListener('message', receive);
      if (close && win && !win.closed) { post(win, 'end'); try { win.close(); } catch {} }
    };
    return remote;
  }

  // Audience side. Commands are accepted only from the tab that opened this one.
  function serveAudience({ opener = globalThis.opener, host = globalThis, onInit, onStart, onEnd = () => {}, onOutput = () => {}, getPlayer, extra = () => ({}) }) {
    let player = null, error = null;
    const listeners = PLAYER_EVENTS.map(type => [type, e => {
      if (type === 'error') error = e.detail.message;
      else if (type === 'scene') error = null;
      send();
    }]);
    function send() {
      const p = getPlayer();
      post(opener, 'status', { status: { started: !!p, error, ...extra(), ...(p ? p.status() : {}) } });
    }
    function receive(e) {
      if (!opener || e.source !== opener || !isOurs(e)) return;
      const { type } = e.data;
      if (type === 'init') { onOutput(T.normalizeOutput(e.data.output)); onInit(e.data.project, e.data.media || {}); send(); }
      else if (type === 'output') { onOutput(T.normalizeOutput(e.data.output)); send(); }
      else if (type === 'end') onEnd();
      else if (type === 'command' && COMMANDS.includes(e.data.name)) {
        if (e.data.name === 'start') { onStart(); return; }
        const p = getPlayer(), args = Array.isArray(e.data.args) ? e.data.args : [];
        if (!p) return;
        if (e.data.name === 'jump') { const index = Number(args[0]); if (Number.isInteger(index)) p.jump(index); }
        else p[e.data.name]();
        send();
      }
    }
    const bye = () => post(opener, 'bye');
    host.addEventListener('message', receive);
    host.addEventListener('pagehide', bye);
    post(opener, 'hello');
    return {
      attach(next) {
        if (player) listeners.forEach(([type, fn]) => player.removeEventListener(type, fn));
        player = next; error = null;
        if (player) listeners.forEach(([type, fn]) => player.addEventListener(type, fn));
        send();
      },
      send,
      dispose() { this.attach(null); host.removeEventListener('message', receive); host.removeEventListener('pagehide', bye); }
    };
  }

  // Media for the audience: imported Blobs are passed by reference; bundled files by relative path.
  function audienceResolver(media) {
    const urls = new Map();
    for (const [id, value] of Object.entries(media || {})) {
      if (typeof Blob !== 'undefined' && value instanceof Blob) urls.set(id, URL.createObjectURL(value));
      else if (typeof value === 'string') urls.set(id, value);
    }
    return { resolve: id => urls.get(id) || null, revoke() { urls.forEach(url => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); }); urls.clear(); } };
  }

  Object.assign(T, { connectAudience, serveAudience, audienceResolver, presenterChannel: CHANNEL });
})(globalThis.Traverse = globalThis.Traverse || {});
