(function (T) {
  'use strict';
  const uid = () => globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const clamp = (n, min, max, fallback = min) => Number.isFinite(Number(n)) ? Math.min(max, Math.max(min, Number(n))) : fallback;
  const fonts = ['Georgia', 'Arial', 'Verdana', 'Trebuchet MS', 'Courier New'];
  function overlay(text = 'Your story starts here', extra = {}) {
    return { id: uid(), text, x: 10, y: 38, width: 78, fontFamily: 'Georgia', fontSize: 88,
      fontWeight: '400', color: '#ffffff', align: 'left', opacity: 100, fadeIn: 600, fadeOut: 400,
      letterSpacing: 0, ...extra };
  }
  function imageOverlay(asset, extra = {}) {
    return { id: uid(), type: 'image', asset, x: 10, y: 10, width: 30, opacity: 100, fadeIn: 600, fadeOut: 400, ...extra };
  }
  function scene(name = 'Untitled scene') {
    return { id: uid(), name, loop: null, transition: null, backwardTransition: null, poster: null, overlays: [overlay()] };
  }
  function demo() {
    const names = ['The beginning', 'Into the valley', 'A wider perspective', 'The way forward'];
    const headlines = ['Every journey begins\nwith a new perspective.', 'Make room for\nsomething remarkable.', 'Step back.\nSee what is possible.', 'The next chapter\nis yours to create.'];
    const captions = ['A story worth stepping into.', 'Follow your curiosity.', 'A little distance changes everything.', 'Let’s see where it takes us.'];
    const assets = [];
    const scenes = names.map((name, i) => {
      assets.push({ id: `idle-${i+1}`, name: `alpine_loop_0${i+1}.mp4`, path: `assets/idle-${i+1}.mp4`, type: 'video/mp4', duration: 8, width: 1920, height: 1080 });
      assets.push({ id: `poster-${i+1}`, name: `poster-${i+1}.jpg`, path: `assets/poster-${i+1}.jpg`, type: 'image/jpeg' });
      if (i < 3) assets.push({ id: `transition-${i+1}`, name: `alpine_move_0${i+1}.mp4`, path: `assets/transition-${i+1}.mp4`, type: 'video/mp4', duration: 2, width: 1920, height: 1080 });
      return { id: `scene-${i+1}`, name, loop: `idle-${i+1}`, transition: i < 3 ? `transition-${i+1}` : null, poster: `poster-${i+1}`, overlays: [
        overlay('THE ALPINE PASSAGE', { id: `eyebrow-${i}`, y: 25, fontFamily: 'Arial', fontSize: 23, letterSpacing: 5, opacity: 85 }),
        overlay(headlines[i], { id: `heading-${i}`, y: 34, fontSize: 96 }),
        overlay(captions[i], { id: `caption-${i}`, y: 65, fontFamily: 'Arial', fontSize: 29, opacity: 80 })
      ] };
    });
    return { version: 1, id: uid(), name: 'The Alpine Passage', sample: true, scenes, assets };
  }
  function validate(raw) {
    if (!raw || raw.version !== 1 || !Array.isArray(raw.scenes) || !Array.isArray(raw.assets)) throw new Error('This is not a supported Traverse project (version 1).');
    if (!raw.scenes.length || raw.scenes.length > 200) throw new Error('A project needs between 1 and 200 scenes.');
    if (raw.assets.length > 2000) throw new Error('A project can contain up to 2,000 local media assets.');
    const seen = new Set(), paths = new Set();
    const assets = raw.assets.map(a => {
      if (!a || typeof a.id !== 'string' || seen.has(a.id) || typeof a.path !== 'string' || paths.has(a.path) || !/^[a-z\d_./ -]+$/i.test(a.path) || /(^\/|(^|\/)\.{1,2}(\/|$)|\/\/)/.test(a.path) || !/\.(mp4|jpe?g|png)$/i.test(a.path)) throw new Error('Invalid or duplicate media path in project.');
      if (!['video/mp4', 'image/jpeg', 'image/png'].includes(a.type)) throw new Error('Only local MP4, JPEG and PNG assets are supported.');
      seen.add(a.id); paths.add(a.path);
      return { id: a.id, name: String(a.name || 'Video').slice(0, 200), path: a.path, type: String(a.type || 'video/mp4'), duration: clamp(a.duration, 0, 86400), width: clamp(a.width, 0, 16384), height: clamp(a.height, 0, 16384) };
    });
    const assetById = new Map(assets.map(a => [a.id, a]));
    const ids = new Set();
    const scenes = raw.scenes.map(s => {
      if (!s || typeof s.id !== 'string' || ids.has(s.id)) throw new Error('Each scene needs a unique ID.');
      ids.add(s.id);
      for (const key of ['loop', 'transition', 'backwardTransition', 'poster']) if (s[key] && !seen.has(s[key])) throw new Error(`Missing asset for ${s.name || 'scene'}: ${key}.`);
      for (const key of ['transition', 'backwardTransition']) if (s[key] && assetById.get(s[key]).type !== 'video/mp4') throw new Error('Camera transitions must be MP4 videos.');
      if (s.poster && !assetById.get(s.poster).type.startsWith('image/')) throw new Error('Scene posters must be images.');
      const overlayIds = new Set();
      return { id: s.id, name: String(s.name || 'Untitled scene').slice(0, 160), loop: s.loop || null, transition: s.transition || null, backwardTransition: s.backwardTransition || null, poster: s.poster || null,
        overlays: (Array.isArray(s.overlays) ? s.overlays : []).slice(0, 50).map(o => {
          if (!o || (o.type && !['text', 'image'].includes(o.type))) throw new Error('Unsupported layer type in project.');
          const id = typeof o.id === 'string' && !overlayIds.has(o.id) ? o.id : uid(); overlayIds.add(id);
          const common = { id, x: clamp(o.x, 0, 95), y: clamp(o.y, 0, 95), width: clamp(o.width, 5, 100, o.type === 'image' ? 30 : 78),
            opacity: clamp(o.opacity, 0, 100, 100), fadeIn: clamp(o.fadeIn, 0, 10000, 600), fadeOut: clamp(o.fadeOut, 0, 10000, 400) };
          if (o.type === 'image') {
            if (!assetById.get(o.asset)?.type.startsWith('image/')) throw new Error('Image layers must reference a local JPG or PNG asset.');
            return imageOverlay(o.asset, common);
          }
          return overlay(String(o.text || '').slice(0, 10000), { ...common,
            fontFamily: fonts.includes(o.fontFamily) ? o.fontFamily : 'Arial', fontSize: clamp(o.fontSize, 12, 240, 72),
            fontWeight: o.fontWeight === '700' ? '700' : '400', color: /^#[\da-f]{6}$/i.test(o.color) ? o.color : '#ffffff',
            align: ['left', 'center', 'right'].includes(o.align) ? o.align : 'left', letterSpacing: clamp(o.letterSpacing, -5, 20, 0) });
        }) };
    });
    return { version: 1, id: String(raw.id || uid()), name: String(raw.name || 'Untitled presentation').slice(0, 160), sample: !!raw.sample, scenes, assets };
  }
  function styleOverlay(el, o) {
    Object.assign(el.style, { left: `${o.x}%`, top: `${o.y}%`, width: `${Math.min(o.width, 100-o.x)}%`,
      opacity: o.opacity / 100 });
    el.style.setProperty('--text-opacity', o.opacity / 100);
    el.style.setProperty('--fade-in', `${o.fadeIn}ms`); el.style.setProperty('--fade-out', `${o.fadeOut}ms`);
    if (o.type === 'image') return;
    Object.assign(el.style, { fontFamily: o.fontFamily,
      fontSize: `${o.fontSize / 19.2}cqw`, fontWeight: o.fontWeight, color: o.color, textAlign: o.align,
      letterSpacing: `${o.letterSpacing / 19.2}cqw` });
    el.textContent = o.text;
  }
  Object.assign(T, { uid, clamp, fonts, overlay, imageOverlay, scene, demo, validate, styleOverlay });
})(globalThis.Traverse = globalThis.Traverse || {});
