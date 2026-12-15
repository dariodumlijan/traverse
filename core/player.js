(function (T) {
  'use strict';
  const event = (type, detail) => new CustomEvent(type, { detail });
  class Player extends EventTarget {
    constructor(stage, project, resolve) {
      super(); this.stage = stage; this.project = project; this.resolve = resolve;
      this.machine = new T.SceneMachine(project.scenes); this.active = -1; this.epoch = 0; this.disposed = false;
      this.assets = new Map(project.assets.map(a => [a.id, a])); this.records = [null, null]; this.paused = false; this.switching = false;
      this.overlayMedia = new Map(); this.exitTimer = null; this.exitDeadline = 0; this.exitDuration = 0; this.pending = null;
      stage.classList.add('cinema-stage');
      this.videos = [0, 1].map(i => {
        const v = document.createElement('video'); v.className = 'cinema-video';
        v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true;
        v.setAttribute('aria-hidden', 'true'); v.dataset.buffer = i;
        v.addEventListener('ended', () => { if (this.active === i && this.records[i]?.kind === 'video' && !this.disposed) this.boundary(); });
        v.addEventListener('timeupdate', () => { if (this.active === i && this.records[i]?.kind === 'video') this.tick(); });
        v.addEventListener('waiting', () => { if (this.active === i && this.records[i]?.kind === 'video') this.emit('buffering', { active: true }); });
        v.addEventListener('playing', () => { if (this.active === i && this.records[i]?.kind === 'video') this.emit('buffering', { active: false }); });
        v.addEventListener('error', () => {
          if (this.active === i && this.records[i]?.kind === 'video' && !this.disposed) this.fail(new Error('Video playback failed. Check this MP4 is supported, then select the scene to retry.'));
        });
        stage.append(v); return v;
      });
      this.images = [0, 1].map(i => {
        const image = document.createElement('img'); image.className = 'cinema-image';
        image.alt = ''; image.decoding = 'async'; image.setAttribute('aria-hidden', 'true'); image.dataset.buffer = i;
        stage.append(image); return image;
      });
      this.shade = document.createElement('div'); this.shade.className = 'cinema-shade'; stage.append(this.shade);
      this.layer = document.createElement('div'); this.layer.className = 'cinema-overlays'; stage.append(this.layer);
    }
    emit(type, detail = {}) { this.dispatchEvent(event(type, { ...detail, state: this.machine.state, index: this.machine.index })); }
    fail(error) { this.emit('error', { message: error.message || String(error) }); }
    prepareOverlays(index) {
      const scene = this.project.scenes[index];
      return Promise.all((scene?.overlays || []).filter(o => o.type === 'image').map(o => {
        const url = this.resolve(o.asset), existing = this.overlayMedia.get(o.asset);
        if (existing?.url === url && !existing.failed) return existing.promise;
        existing?.cancel?.();
        if (!url) return Promise.reject(new Error('An image layer is missing. Reimport it in the editor.'));
        const image = document.createElement('img'), record = { url, image }; this.overlayMedia.set(o.asset, record);
        record.promise = new Promise((resolve, reject) => {
          let timer;
          const cleanup = () => { clearTimeout(timer); image.removeEventListener('load', loaded); image.removeEventListener('error', error); };
          const ready = () => { if (record.failed) return; cleanup(); resolve(); };
          const error = () => { cleanup(); record.failed = true; reject(new Error('Could not decode an image layer. Use a valid JPG or PNG.')); };
          const loaded = () => { if (image.decode) image.decode().then(ready, error); else ready(); };
          record.cancel = () => { cleanup(); record.failed = true; reject(new Error('Image layer preparation cancelled.')); };
          image.addEventListener('load', loaded, { once: true }); image.addEventListener('error', error, { once: true });
          timer = setTimeout(error, 20000); image.src = url;
        });
        record.promise.catch(() => {}); return record.promise;
      }));
    }
    async prepare(slot, assetId) {
      if (!assetId) throw new Error('Add a background image or video to this scene before presenting.');
      const url = this.resolve(assetId);
      if (!url) throw new Error('A media file is missing. Reimport it in the editor.');
      const existing = this.records[slot];
      if (existing?.id === assetId && existing.url === url && !existing.failed) return existing.promise;
      existing?.cancel?.();
      const kind = this.assets.get(assetId)?.type.startsWith('image/') ? 'image' : 'video';
      const video = this.videos[slot], media = kind === 'image' ? this.images[slot] : video;
      video.pause(); video.loop = false;
      if (kind === 'image') { video.removeAttribute('src'); video.load(); }
      else this.images[slot].removeAttribute('src');
      const record = { id: assetId, url, kind, ready: false }; this.records[slot] = record;
      record.promise = new Promise((resolve, reject) => {
        let timer; const loadedEvent = kind === 'image' ? 'load' : 'loadeddata';
        const cleanup = () => { clearTimeout(timer); media.removeEventListener(loadedEvent, loaded); media.removeEventListener('error', error); };
        const ready = () => { if (record.failed) return; cleanup(); record.ready = true; resolve(media); };
        const error = () => { cleanup(); record.failed = true; reject(new Error(kind === 'image' ? 'Could not decode this image. Use a valid JPG or PNG.' : 'Could not decode this video. Use an H.264 MP4 with a yuv420p pixel format.')); };
        const loaded = () => { if (kind === 'image' && media.decode) media.decode().then(ready, error); else ready(); };
        record.cancel = () => { cleanup(); record.failed = true; reject(new Error('Preparation cancelled.')); };
        media.addEventListener(loadedEvent, loaded, { once: true }); media.addEventListener('error', error, { once: true });
        timer = setTimeout(() => { cleanup(); record.failed = true; reject(new Error('Media preparation timed out. Check that the local file is available.')); }, 20000);
        media.src = url; if (kind === 'video') media.load();
      });
      record.promise.catch(() => {}); return record.promise;
    }
    async firstFrame(v) {
      if (!v.requestVideoFrameCallback) {
        if (v.readyState < 2) throw new Error('Video has no decoded frame.');
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); return;
      }
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { v.cancelVideoFrameCallback(handle); reject(new Error('Video did not produce a frame. Try selecting the scene again.')); }, 8000);
        const handle = v.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
      });
    }
    async activate(slot, loop, epoch) {
      if (this.disposed || epoch !== this.epoch) return false;
      const image = this.records[slot].kind === 'image', media = image ? this.images[slot] : this.videos[slot];
      if (!image) {
        media.loop = loop;
        if (media.currentTime > .001) {
          await new Promise((resolve, reject) => {
            const done = () => { clearTimeout(timer); resolve(); };
            const timer = setTimeout(() => { media.removeEventListener('seeked', done); reject(new Error('Could not rewind the prepared video.')); }, 5000);
            media.addEventListener('seeked', done, { once: true }); media.currentTime = 0;
          });
        }
        if (this.disposed || epoch !== this.epoch) return false;
        await Promise.all([this.firstFrame(media), media.play()]);
      }
      // Images have already finished decode(); the old frame stays visible until this swap.
      if (this.disposed || epoch !== this.epoch) return false;
      const previous = this.active; this.active = slot;
      this.videos[slot].classList.remove('is-active'); this.images[slot].classList.remove('is-active');
      media.classList.add('is-active');
      if (previous >= 0 && previous !== slot) {
        this.videos[previous].classList.remove('is-active'); this.images[previous].classList.remove('is-active'); this.videos[previous].pause();
      }
      if (!image && this.paused) media.pause();
      return true;
    }
    renderOverlays(animate = true) {
      this.layer.replaceChildren();
      this.project.scenes[this.machine.index].overlays.forEach(o => {
        const image = o.type === 'image', el = document.createElement(image ? 'img' : 'div');
        el.className = `scene-overlay ${image ? 'image-overlay' : 'text-overlay'}${animate ? ' enter' : ''}`; el.dataset.id = o.id;
        if (image) { el.alt = ''; el.draggable = false; el.src = this.resolve(o.asset); }
        T.styleOverlay(el, o); this.layer.append(el);
      });
    }
    async start(index = 0) { return this.jump(index); }
    async jump(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.project.scenes.length || this.disposed) return;
      clearTimeout(this.exitTimer); this.exitTimer = null; this.exitDeadline = 0;
      const epoch = ++this.epoch; this.switching = true; this.pending = index; this.emit('loading');
      const slot = this.active === 0 ? 1 : 0;
      try {
        const scene = this.project.scenes[index];
        await Promise.all([this.prepare(slot, scene.loop), this.prepareOverlays(index)]);
        if (!(await this.activate(slot, true, epoch))) return;
        this.machine.jump(index); this.switching = false; this.pending = null; this.layer.classList.remove('depart');
        this.renderOverlays(); this.warm(); this.emit('scene'); this.tick();
      } catch (e) { if (epoch === this.epoch && !this.disposed) { this.switching = false; this.pending = null; this.fail(e); } }
    }
    warm() {
      const index = this.machine.index, target = this.machine.target ?? index+1;
      const id = this.machine.transition || this.project.scenes[target]?.loop;
      // Keep only nearby image decodes in memory during a long presentation.
      const used = new Set([this.project.scenes[index], this.project.scenes[target]].flatMap(s => (s?.overlays || []).filter(o => o.type === 'image').map(o => o.asset)));
      for (const [assetId, record] of this.overlayMedia) if (!used.has(assetId)) { record.cancel?.(); record.image.removeAttribute('src'); this.overlayMedia.delete(assetId); }
      if (!id) return;
      const slot = 1 - this.active, epoch = this.epoch;
      Promise.all([this.prepare(slot, id), this.prepareOverlays(target)]).then(() => { if (epoch === this.epoch && !this.disposed) this.emit('ready'); })
        .catch(e => { if (epoch === this.epoch && !this.disposed) this.fail(e); });
    }
    next() { return this.queue(1); }
    queue(direction) {
      if (this.disposed || this.active < 0 || this.switching || !this.machine.queue(direction)) return false;
      ++this.epoch; this.warm();
      // Preserve the current cycle for either navigation direction.
      const image = this.records[this.active]?.kind === 'image';
      if (!image) this.videos[this.active].loop = false;
      this.emit('queued'); this.tick();
      if (image) {
        let duration = 0;
        this.project.scenes[this.machine.index].overlays.forEach(o => {
          this.layer.querySelector(`[data-id="${CSS.escape(o.id)}"]`)?.classList.add('leave');
          duration = Math.max(duration, o.fadeOut);
        });
        this.exitDuration = duration; this.exitDeadline = Date.now() + duration;
        if (duration) this.exitTimer = setTimeout(() => { this.exitTimer = null; this.boundary(); }, duration);
        else this.boundary();
      }
      return true;
    }
    previous() {
      if (this.disposed || this.active < 0 || this.switching || this.machine.target !== null && this.machine.target < this.machine.index) return false;
      if (this.machine.state === 'idle' && this.machine.index > 0 && this.project.scenes[this.machine.index].backwardTransition) return this.queue(-1);
      if (this.machine.index > 0) return this.jump(this.machine.index - 1);
      if (this.machine.state !== 'idle') return this.jump(0);
    }
    cancelQueue() {
      if (this.machine.state !== 'queued') return;
      clearTimeout(this.exitTimer); this.exitTimer = null; this.exitDeadline = 0;
      this.machine.jump(this.machine.index); ++this.epoch; this.switching = false;
      if (this.records[this.active]?.kind !== 'image') this.videos[this.active].loop = true;
      this.layer.classList.remove('depart'); this.layer.querySelectorAll('.scene-overlay').forEach(el => el.classList.remove('leave'));
      this.warm(); this.emit('scene');
    }
    tick() {
      if (this.records[this.active]?.kind === 'image') { this.emit('time', { time: 0, duration: 0, paused: this.paused, isStatic: true }); return; }
      const v = this.videos[this.active]; if (!v) return;
      if (this.machine.state === 'queued') {
        const remaining = (v.duration - v.currentTime) * 1000;
        this.project.scenes[this.machine.index].overlays.forEach(o => {
          const el = this.layer.querySelector(`[data-id="${CSS.escape(o.id)}"]`);
          if (remaining <= o.fadeOut && el && !el.classList.contains('leave')) {
            el.style.setProperty('--fade-out', `${Math.max(0, remaining)}ms`); el.classList.add('leave');
          }
        });
      }
      this.emit('time', { time: v.currentTime, duration: v.duration || 0, paused: this.paused,
        quality: v.getVideoPlaybackQuality?.() });
    }
    async boundary() {
      if (this.switching || this.active < 0 || this.disposed) return;
      const epoch = this.epoch, state = this.machine.state;
      if (state === 'idle') return;
      const slot = 1-this.active;
      if (!this.records[slot]?.ready) {
        if (state === 'queued' && this.records[this.active]?.kind !== 'image') {
          // A slow file never produces a blank stage. Try again at the next boundary.
          const current = this.videos[this.active]; current.currentTime = 0;
          this.layer.querySelectorAll('.leave').forEach(el => el.classList.remove('leave'));
          current.play().catch(e => this.fail(e)); this.emit('waiting'); return;
        }
        this.switching = true; this.emit('waiting'); // Keep the current image / last frame until the destination is ready.
        try { await this.records[slot]?.promise; } catch (e) { if (epoch === this.epoch && !this.disposed) { this.switching = false; this.fail(e); } return; }
        if (epoch !== this.epoch || this.disposed) return;
        if (!this.records[slot]?.ready) { this.switching = false; return; }
      }
      this.switching = true;
      try {
        const idle = state === 'transition' || !this.machine.transition;
        if (idle) await this.prepareOverlays(this.machine.target);
        if (!(await this.activate(slot, idle, epoch))) return;
        if (state === 'transition') this.machine.finish(); else this.machine.boundary();
        this.switching = false;
        if (idle) { this.renderOverlays(); this.emit('scene'); this.tick(); this.warm(); }
        else {
          this.layer.replaceChildren(); this.emit('transition');
          const next = this.project.scenes[this.machine.target];
          this.prepare(1-this.active, next.loop).then(() => { if (epoch === this.epoch && !this.disposed) this.emit('ready'); })
            .catch(e => { if (epoch === this.epoch && !this.disposed) this.fail(e); });
        }
      } catch (e) { if (epoch === this.epoch && !this.disposed) { this.switching = false; this.fail(e); } }
    }
    togglePause() {
      this.paused = !this.paused;
      const v = this.records[this.active]?.kind === 'image' ? null : this.videos[this.active];
      if (v) { if (this.paused) v.pause(); else v.play().catch(e => this.fail(e)); }
      this.emit('pause', { paused: this.paused });
    }
    seek(fraction) {
      if (this.active < 0 || this.machine.state !== 'idle' || this.records[this.active]?.kind === 'image') return;
      const v = this.videos[this.active]; if (Number.isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(.999, fraction)) * v.duration;
    }
    // A serialisable snapshot for the presenter view. `remaining` is milliseconds until the next boundary at `at`.
    status() {
      const m = this.machine, image = this.records[this.active]?.kind === 'image', v = image || this.active < 0 ? null : this.videos[this.active];
      const duration = v && Number.isFinite(v.duration) ? v.duration * 1000 : 0, time = v ? v.currentTime * 1000 : 0;
      let remaining = null, total = null;
      if (m.state === 'queued' && image) { total = this.exitDuration; remaining = this.exitDeadline ? Math.max(0, this.exitDeadline - Date.now()) : 0; }
      else if (duration) { total = duration; remaining = Math.max(0, duration - time); }
      return { state: m.state, index: m.index, target: m.target, direction: m.target === null ? 0 : Math.sign(m.target - m.index),
        movement: m.target !== null && !!m.transition, kind: this.active < 0 ? null : image ? 'image' : 'video', pending: this.pending,
        paused: this.paused, standbyReady: this.active >= 0 && !!this.records[1 - this.active]?.ready, time, duration, remaining, total, at: Date.now() };
    }
    diagnostics() {
      const image = this.records[this.active]?.kind === 'image', v = image ? this.images[this.active] : this.videos[this.active], q = image ? null : v?.getVideoPlaybackQuality?.();
      return { state: this.machine.state, scene: this.machine.index + 1, activeBuffer: this.active < 0 ? '—' : this.active === 0 ? 'A' : 'B',
        standbyReady: this.active >= 0 && !!this.records[1-this.active]?.ready,
        kind: image ? 'image' : 'video', resolution: v ? `${image ? v.naturalWidth : v.videoWidth} × ${image ? v.naturalHeight : v.videoHeight}` : '—', totalFrames: q?.totalVideoFrames ?? null,
        droppedFrames: q?.droppedVideoFrames ?? null, readyState: image ? (this.records[this.active]?.ready ? 4 : 0) : v?.readyState ?? 0 };
    }
    diagnosticText() {
      const d = this.diagnostics();
      return `SCENE ${d.scene} · ${d.state.toUpperCase()}\nBuffer ${d.activeBuffer} active · standby ${d.standbyReady ? 'ready' : 'loading / unused'}\n${d.resolution} · media readiness ${d.readyState}/4\nFrames ${d.totalFrames ?? 'unavailable'} · dropped ${d.droppedFrames ?? 'unavailable'}`;
    }
    dispose() {
      this.disposed = true; ++this.epoch;
      clearTimeout(this.exitTimer);
      this.overlayMedia.forEach(record => { record.cancel?.(); record.image.removeAttribute('src'); }); this.overlayMedia.clear();
      this.records.forEach(r => r?.cancel?.());
      this.videos.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); });
      this.images.forEach(image => { image.removeAttribute('src'); image.remove(); });
      this.shade.remove(); this.layer.remove();
    }
  }
  T.Player = Player;
})(globalThis.Traverse = globalThis.Traverse || {});
