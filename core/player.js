(function (T) {
  'use strict';
  const event = (type, detail) => new CustomEvent(type, { detail });
  class Player extends EventTarget {
    constructor(stage, project, resolve) {
      super(); this.stage = stage; this.project = project; this.resolve = resolve;
      this.machine = new T.SceneMachine(project.scenes); this.active = -1; this.epoch = 0; this.disposed = false;
      this.records = [null, null]; this.paused = false; this.switching = false;
      stage.classList.add('cinema-stage');
      this.videos = [0, 1].map(i => {
        const v = document.createElement('video'); v.className = 'cinema-video';
        v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true;
        v.setAttribute('aria-hidden', 'true'); v.dataset.buffer = i;
        v.addEventListener('ended', () => { if (this.active === i && !this.disposed) this.boundary(); });
        v.addEventListener('timeupdate', () => { if (this.active === i) this.tick(); });
        v.addEventListener('waiting', () => { if (this.active === i) this.emit('buffering', { active: true }); });
        v.addEventListener('playing', () => { if (this.active === i) this.emit('buffering', { active: false }); });
        v.addEventListener('error', () => {
          if (this.active === i && !this.disposed) this.fail(new Error('Video playback failed. Check this MP4 is supported, then select the scene to retry.'));
        });
        stage.append(v); return v;
      });
      this.shade = document.createElement('div'); this.shade.className = 'cinema-shade'; stage.append(this.shade);
      this.layer = document.createElement('div'); this.layer.className = 'cinema-overlays'; stage.append(this.layer);
    }
    emit(type, detail = {}) { this.dispatchEvent(event(type, { ...detail, state: this.machine.state, index: this.machine.index })); }
    fail(error) { this.emit('error', { message: error.message || String(error) }); }
    async prepare(slot, assetId) {
      if (!assetId) throw new Error('Add a background loop to this scene before presenting.');
      const url = this.resolve(assetId);
      if (!url) throw new Error('A media file is missing. Reimport it in the editor.');
      const existing = this.records[slot];
      if (existing?.id === assetId && existing.url === url && !existing.failed) return existing.promise;
      existing?.cancel?.();
      const v = this.videos[slot]; v.pause(); v.loop = false;
      const record = { id: assetId, url, ready: false }; this.records[slot] = record;
      record.promise = new Promise((resolve, reject) => {
        let timer;
        const cleanup = () => { clearTimeout(timer); v.removeEventListener('loadeddata', ready); v.removeEventListener('error', error); };
        const ready = () => { cleanup(); record.ready = true; resolve(v); };
        const error = () => { cleanup(); record.failed = true; reject(new Error('Could not decode this video. Use an H.264 MP4 with a yuv420p pixel format.')); };
        record.cancel = () => { cleanup(); record.failed = true; reject(new Error('Preparation cancelled.')); };
        v.addEventListener('loadeddata', ready, { once: true }); v.addEventListener('error', error, { once: true });
        timer = setTimeout(() => { cleanup(); record.failed = true; reject(new Error('Video preparation timed out. Check that the local file is available.')); }, 20000);
        v.src = url; v.load();
      });
      // Attach immediately: warm-up failures are surfaced without unhandled rejections.
      record.promise.catch(() => {});
      return record.promise;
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
      const v = this.videos[slot]; v.loop = loop;
      if (v.currentTime > .001) {
        await new Promise((resolve, reject) => {
          const done = () => { clearTimeout(timer); resolve(); };
          const timer = setTimeout(() => { v.removeEventListener('seeked', done); reject(new Error('Could not rewind the prepared video.')); }, 5000);
          v.addEventListener('seeked', done, { once: true }); v.currentTime = 0;
        });
      }
      if (this.disposed || epoch !== this.epoch) return false;
      // Register before play(), so the very first presented frame can trigger the swap.
      await Promise.all([this.firstFrame(v), v.play()]);
      if (this.disposed || epoch !== this.epoch) { v.pause(); return false; }
      const previous = this.active; this.active = slot;
      v.classList.add('is-active');
      if (previous >= 0 && previous !== slot) { this.videos[previous].classList.remove('is-active'); this.videos[previous].pause(); }
      if (this.paused) v.pause();
      return true;
    }
    renderOverlays(animate = true) {
      this.layer.replaceChildren();
      this.project.scenes[this.machine.index].overlays.forEach(o => {
        const el = document.createElement('div'); el.className = `text-overlay${animate ? ' enter' : ''}`; el.dataset.id = o.id;
        T.styleOverlay(el, o); this.layer.append(el);
      });
    }
    async start(index = 0) { return this.jump(index); }
    async jump(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.project.scenes.length || this.disposed) return;
      const epoch = ++this.epoch; this.switching = true; this.emit('loading');
      const slot = this.active === 0 ? 1 : 0;
      try {
        const scene = this.project.scenes[index];
        await this.prepare(slot, scene.loop);
        if (!(await this.activate(slot, true, epoch))) return;
        this.machine.jump(index); this.switching = false; this.layer.classList.remove('depart');
        this.renderOverlays(); this.emit('scene'); this.warm();
      } catch (e) { if (epoch === this.epoch && !this.disposed) { this.switching = false; this.fail(e); } }
    }
    warm() {
      const index = this.machine.index, s = this.project.scenes[index];
      const id = s.transition || this.project.scenes[index+1]?.loop;
      if (!id) return;
      const slot = 1 - this.active, epoch = this.epoch;
      this.prepare(slot, id).then(() => { if (epoch === this.epoch && !this.disposed) this.emit('ready'); })
        .catch(e => { if (epoch === this.epoch && !this.disposed) this.fail(e); });
    }
    next() {
      if (this.active < 0 || this.switching || !this.machine.next()) return false;
      // Native looping is disabled only for an accepted Next, preserving this cycle.
      this.videos[this.active].loop = false;
      this.emit('queued'); this.tick(); return true;
    }
    previous() {
      if (this.machine.index > 0) return this.jump(this.machine.index - 1);
      if (this.machine.state !== 'idle') return this.jump(0);
    }
    cancelQueue() {
      if (this.machine.state !== 'queued') return;
      this.machine.jump(this.machine.index); this.videos[this.active].loop = true;
      this.layer.classList.remove('depart'); this.layer.querySelectorAll('.text-overlay').forEach(el => el.classList.remove('leave'));
      this.emit('scene');
    }
    tick() {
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
        if (state === 'queued') {
          // A slow file never produces a blank stage. Try again at the next boundary.
          const current = this.videos[this.active]; current.currentTime = 0;
          this.layer.querySelectorAll('.leave').forEach(el => el.classList.remove('leave'));
          current.play().catch(e => this.fail(e)); this.emit('waiting'); return;
        }
        this.emit('waiting'); // Hold the transition's last frame while the next loop loads.
        try { await this.records[slot]?.promise; } catch (e) { if (epoch === this.epoch && !this.disposed) this.fail(e); return; }
        if (epoch !== this.epoch || this.disposed) return;
        if (!this.records[slot]?.ready) return;
      }
      this.switching = true;
      try {
        const idle = state === 'transition' || !this.project.scenes[this.machine.index].transition;
        if (!(await this.activate(slot, idle, epoch))) return;
        if (state === 'transition') this.machine.finish(); else this.machine.boundary();
        this.switching = false;
        if (idle) { this.renderOverlays(); this.emit('scene'); this.warm(); }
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
      const v = this.videos[this.active];
      if (v) { if (this.paused) v.pause(); else v.play().catch(e => this.fail(e)); }
      this.emit('pause', { paused: this.paused });
    }
    seek(fraction) {
      if (this.active < 0 || this.machine.state !== 'idle') return;
      const v = this.videos[this.active]; if (Number.isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(.999, fraction)) * v.duration;
    }
    diagnostics() {
      const v = this.videos[this.active], q = v?.getVideoPlaybackQuality?.();
      return { state: this.machine.state, scene: this.machine.index + 1, activeBuffer: this.active < 0 ? '—' : this.active === 0 ? 'A' : 'B',
        standbyReady: this.active >= 0 && !!this.records[1-this.active]?.ready,
        resolution: v ? `${v.videoWidth} × ${v.videoHeight}` : '—', totalFrames: q?.totalVideoFrames ?? null,
        droppedFrames: q?.droppedVideoFrames ?? null, readyState: v?.readyState ?? 0 };
    }
    diagnosticText() {
      const d = this.diagnostics();
      return `SCENE ${d.scene} · ${d.state.toUpperCase()}\nBuffer ${d.activeBuffer} active · standby ${d.standbyReady ? 'ready' : 'loading / unused'}\n${d.resolution} · media readiness ${d.readyState}/4\nFrames ${d.totalFrames ?? 'unavailable'} · dropped ${d.droppedFrames ?? 'unavailable'}`;
    }
    dispose() {
      this.disposed = true; ++this.epoch;
      this.records.forEach(r => r?.cancel?.());
      this.videos.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); });
      this.shade.remove(); this.layer.remove();
    }
  }
  T.Player = Player;
})(globalThis.Traverse = globalThis.Traverse || {});
