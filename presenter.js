(function (T) {
  'use strict';
  // The presenter view: shown only in the presenter's own tab. The audience tab keeps its HUD-free stage.
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
  const seconds = ms => `${(Math.max(0, ms) / 1000).toFixed(1)} s`;

  class PresenterConsole {
    constructor(root, { project, resolve, remote, onEnd, onReopen, endLabel = 'End presentation' }) {
      this.root = root; this.project = project; this.resolve = resolve; this.remote = remote; this.onEnd = onEnd; this.onReopen = onReopen;
      this.assets = new Map(project.assets.map(a => [a.id, a]));
      this.status = null; this.startedAt = 0; this.shown = { index: -1, target: undefined }; this.number = ''; this.frame = 0;
      this.output = T.normalizeOutput(remote.output);
      root.classList.add('presenter-console');
      root.innerHTML = `
        <header class="pc-top">
          <div class="pc-brand"><span class="pc-mark" aria-hidden="true">///</span><div><small>PRESENTER VIEW</small><strong>${esc(project.name)}</strong></div></div>
          <div class="pc-audience" data-ref="audience" data-link="connecting" role="status" aria-live="polite">
            <span class="pc-dot" aria-hidden="true"></span><span data-ref="audienceText">Opening the audience screen…</span>
            <button class="pc-button small" data-pc="start" hidden>Start in window</button>
            <button class="pc-button small" data-pc="focus" hidden>Show audience tab</button>
            <button class="pc-button small" data-pc="reopen" hidden>Reopen audience screen</button>
          </div>
          <div class="pc-clocks"><span><small>ELAPSED</small><strong data-ref="elapsed">00:00</strong></span><span><small>TIME</small><strong data-ref="clock">--:--</strong></span></div>
          <button class="pc-button danger" data-pc="end">${esc(endLabel)}</button>
        </header>
        <details class="pc-output">
          <summary>Screen fit <span data-ref="outputSummary"></span></summary>
          <div class="pc-output-body">
            <p class="pc-output-help">Shrink the picture to fit your canvas, then move it into place. Changes apply live to the audience screen.</p>
            <div class="pc-output-fields">
              ${[['width', 'Width', 1, 100], ['height', 'Height', 1, 100], ['x', 'X offset', -100, 100], ['y', 'Y offset', -100, 100]].map(([key, label, min, max]) => `
                <div class="pc-output-field">
                  <label for="pc-output-${key}">${label} (%)</label>
                  <div><input id="pc-output-${key}" data-output="${key}" type="number" min="${min}" max="${max}" step="0.1"><input data-output="${key}" type="range" min="${min}" max="${max}" step="0.1" aria-label="${label} (%) slider"></div>
                </div>`).join('')}
              <div class="pc-output-field pc-output-color">
                <label for="pc-output-background">Background</label>
                <div><input id="pc-output-background" data-output="background" type="color" aria-label="Background color"><input data-output="background" type="text" maxlength="7" pattern="#[0-9a-fA-F]{6}" aria-label="Background hex color" spellcheck="false"></div>
              </div>
            </div>
            <div class="pc-output-footer">
              <label class="pc-output-link"><input data-output="linked" type="checkbox"> Keep 16:9 proportions</label>
              <span data-ref="outputSize"></span>
              <button class="pc-button small" data-pc="reset-output">Reset screen fit</button>
            </div>
            <p class="pc-output-help">0% offsets center the picture. Positive X moves right; positive Y moves down. Settings are remembered in this browser.</p>
          </div>
        </details>
        <main class="pc-main">
          <section class="pc-now" aria-label="Current scene">
            <div class="pc-label"><span class="pc-tag now">NOW</span><span data-ref="nowTitle"></span></div>
            <div class="pc-frame-slot" data-ref="nowFrame"></div>
            <div class="pc-status" data-ref="status" data-state="waiting" role="status" aria-live="polite">
              <div class="pc-status-row"><strong data-ref="statusTitle">Waiting for the audience screen</strong><span class="pc-countdown" data-ref="countdown"></span></div>
              <div class="pc-meter" data-ref="meterWrap"><span data-ref="meter"></span></div>
              <p data-ref="statusNote"></p>
            </div>
          </section>
          <aside class="pc-side">
            <section class="pc-peek" data-ref="next" aria-label="Next scene">
              <div class="pc-label"><span class="pc-tag">NEXT</span><span data-ref="nextTitle"></span></div>
              <div class="pc-frame-slot" data-ref="nextFrame"></div>
              <p class="pc-how" data-ref="nextHow"></p>
            </section>
            <section class="pc-peek" data-ref="previous" aria-label="Previous scene">
              <div class="pc-label"><span class="pc-tag">PREVIOUS</span><span data-ref="previousTitle"></span></div>
              <div class="pc-frame-slot" data-ref="previousFrame"></div>
              <p class="pc-how" data-ref="previousHow"></p>
            </section>
          </aside>
        </main>
        <nav class="pc-controls" aria-label="Presentation controls">
          <button class="pc-button" data-pc="previous"><span>◀ Previous</span><span class="pc-keys"><kbd>←</kbd><kbd>PgUp</kbd></span></button>
          <button class="pc-button primary" data-pc="next"><span>Next ▶</span><span class="pc-keys"><kbd>→</kbd><kbd>Space</kbd><kbd>PgDn</kbd></span></button>
          <button class="pc-button" data-pc="cancel"><span>Cancel queued</span><span class="pc-keys"><kbd>Backspace</kbd></span></button>
          <button class="pc-button" data-pc="pause"><span data-ref="pauseLabel">Pause</span><span class="pc-keys"><kbd>P</kbd></span></button>
          <button class="pc-button" data-pc="reset" title="Jump directly to the first scene">Reset</button>
          <span class="pc-jump" data-ref="jump" hidden></span>
        </nav>
        <div class="pc-strip" data-ref="strip" aria-label="Jump directly to a scene">${project.scenes.map((s, i) => `
          <button class="pc-thumb" data-jump="${i}" title="Cut directly to scene ${i + 1}: ${esc(s.name)}">
            ${this.background(s) ? `<img alt="" draggable="false" src="${esc(this.background(s))}">` : ''}<span>${pad(i + 1)}</span></button>`).join('')}
        </div>`;
      this.ref = {}; root.querySelectorAll('[data-ref]').forEach(el => { this.ref[el.dataset.ref] = el; });
      this.click = e => {
        const button = e.target.closest('[data-pc],[data-jump]'); if (!button || button.disabled) return;
        button.blur();
        if (button.dataset.jump !== undefined) return void this.remote.jump(Number(button.dataset.jump));
        const name = button.dataset.pc;
        if (name === 'next') this.remote.next();
        else if (name === 'previous') this.remote.previous();
        else if (name === 'cancel') this.remote.cancelQueue();
        else if (name === 'pause') this.remote.togglePause();
        else if (name === 'reset') this.remote.jump(0);
        else if (name === 'start') this.remote.start();
        else if (name === 'focus') this.remote.focus();
        else if (name === 'reopen') this.onReopen?.();
        else if (name === 'reset-output') this.setOutput(T.defaultOutput());
        else if (name === 'end') this.onEnd?.();
      };
      root.addEventListener('click', this.click);
      this.editOutput = e => {
        const field = e.target, key = field.dataset.output;
        if (!key) return;
        const value = key === 'linked' ? field.checked : key === 'background' ? field.value : field.value.trim() ? Number(field.value) : NaN;
        if (key === 'background' ? !/^#[0-9a-f]{6}$/i.test(value) : key !== 'linked' && !Number.isFinite(value)) {
          if (e.type === 'change') this.renderOutput();
          return;
        }
        const next = { ...this.output, [key]: value };
        if (next.linked && (key === 'width' || key === 'height')) next.width = next.height = value;
        this.setOutput(next, e.type === 'input' ? field : null);
      };
      root.addEventListener('input', this.editOutput); root.addEventListener('change', this.editOutput);
      this.renderOutput();
      this.onStatus = e => { this.status = e.detail; if (this.status.started && !this.startedAt) this.startedAt = Date.now(); this.render(); };
      this.onLink = () => this.render();
      remote.addEventListener('status', this.onStatus); remote.addEventListener('link', this.onLink);
      this.render();
      const loop = () => { this.tick(); this.frame = requestAnimationFrame(loop); };
      this.frame = requestAnimationFrame(loop);
    }
    background(scene) {
      if (!scene) return null;
      const still = this.assets.get(scene.loop)?.type.startsWith('image/');
      return this.resolve(still ? scene.loop : scene.poster) || null;
    }
    // A still of the scene as it looks after its layers fade in, like the editor's scene cards.
    preview(index) {
      const scene = this.project.scenes[index], el = document.createElement('div');
      el.className = 'pc-frame';
      if (!scene) { el.classList.add('empty'); return el; }
      const bg = this.background(scene);
      if (bg) { const img = document.createElement('img'); img.className = 'pc-bg'; img.alt = ''; img.draggable = false; img.src = bg; el.append(img); }
      else { el.classList.add('no-poster'); el.dataset.label = 'No still available'; }
      const shade = document.createElement('div'); shade.className = 'cinema-shade'; el.append(shade);
      const layer = document.createElement('div'); layer.className = 'cinema-overlays'; el.append(layer);
      scene.overlays.forEach(o => {
        const image = o.type === 'image', item = document.createElement(image ? 'img' : 'div');
        item.className = `scene-overlay ${image ? 'image-overlay' : 'text-overlay'}`;
        if (image) { item.alt = ''; item.draggable = false; item.src = this.resolve(o.asset) || ''; }
        T.styleOverlay(item, o); layer.append(item);
      });
      return el;
    }
    sceneTitle(index) { const s = this.project.scenes[index]; return s ? `Scene ${index + 1} of ${this.project.scenes.length} · ${s.name}` : ''; }
    clipLength(id) { const d = this.assets.get(id)?.duration; return d ? ` (${d.toFixed(1)} s)` : ''; }
    isStill(index) { return !!this.assets.get(this.project.scenes[index]?.loop)?.type.startsWith('image/'); }
    exitFade(index) { return Math.max(0, ...(this.project.scenes[index]?.overlays || []).map(o => o.fadeOut)); }
    waitText(index) {
      if (!this.isStill(index)) return 'after the current loop ends';
      const fade = this.exitFade(index);
      return fade ? `after the layers fade out (${seconds(fade)})` : 'immediately';
    }
    setNumber(number) { this.number = number; this.render(); }
    setOutput(value, editing = null) {
      this.output = T.normalizeOutput(value); this.remote.setOutput(this.output); this.renderOutput(editing);
    }
    renderOutput(editing = null) {
      this.root.querySelectorAll('[data-output]').forEach(field => {
        if (field === editing) return;
        const value = this.output[field.dataset.output];
        if (field.type === 'checkbox') field.checked = value; else field.value = value;
      });
      const o = this.output;
      this.ref.outputSummary.textContent = `${o.width}% × ${o.height}% · X ${o.x}% · Y ${o.y}% · ${o.background}`;
      this.renderOutputSize();
    }
    renderOutputSize() {
      const view = this.status?.viewport;
      if (!view?.width || !view?.height) { this.ref.outputSize.textContent = 'Waiting for audience dimensions'; return; }
      const rect = T.outputRect(view.width, view.height, this.output);
      this.ref.outputSize.textContent = `Picture ${Math.round(rect.width)} × ${Math.round(rect.height)} px · Screen ${view.width} × ${view.height} px`;
    }
    // Structural updates: scene previews, labels, buttons and the audience link.
    render() {
      const s = this.status, link = this.remote.link, started = link === 'connected' && !!s?.started, r = this.ref;
      const index = s?.started ? (s.pending ?? s.index) : 0, scenes = this.project.scenes, last = scenes.length - 1;
      this.renderOutputSize();
      // Audience link
      r.audience.dataset.link = link === 'connected' ? (started ? (s.fullscreen ? 'live' : 'windowed') : 'ready') : link;
      r.audienceText.textContent = {
        connecting: 'Opening the audience screen…',
        blocked: 'The browser blocked the audience tab. Allow pop-ups for this page, then reopen it.',
        closed: 'The audience screen was closed.',
        ready: 'Audience screen ready. Move it to the projector and click it to go fullscreen.',
        live: 'Audience screen live · fullscreen',
        windowed: 'Audience screen live · in a window. Press F on it for fullscreen.'
      }[r.audience.dataset.link] || '';
      this.root.querySelector('[data-pc="start"]').hidden = r.audience.dataset.link !== 'ready';
      this.root.querySelector('[data-pc="focus"]').hidden = !['ready', 'windowed'].includes(r.audience.dataset.link);
      this.root.querySelector('[data-pc="reopen"]').hidden = !['blocked', 'closed'].includes(link);
      // Scene previews: rebuilt only when the scene or its destination changes.
      const target = started ? s.target : null;
      if (this.shown.index !== index || this.shown.target !== target) {
        this.shown = { index, target };
        const prevIndex = index - 1;
        r.nowFrame.replaceChildren(this.preview(index)); r.nowTitle.textContent = this.sceneTitle(index);
        r.nextFrame.replaceChildren(this.preview(index + 1));
        r.previousFrame.replaceChildren(this.preview(prevIndex));
        r.nextTitle.textContent = index < last ? this.sceneTitle(index + 1) : 'End of the presentation';
        r.previousTitle.textContent = index > 0 ? this.sceneTitle(prevIndex) : 'This is the first scene';
        const scene = scenes[index];
        r.nextHow.innerHTML = index < last
          ? `${scene.transition ? `<strong>Camera movement</strong>${this.clipLength(scene.transition)}` : '<strong>Direct cut</strong>'} · starts ${this.waitText(index)}`
          : 'The final scene keeps looping until you end the presentation.';
        r.previousHow.innerHTML = index > 0
          ? (scene.backwardTransition ? `<strong>Backward movement</strong>${this.clipLength(scene.backwardTransition)} · starts ${this.waitText(index)}` : '<strong>Direct cut</strong> · immediately')
          : '';
        r.next.classList.toggle('is-end', index >= last); r.previous.classList.toggle('is-end', index <= 0);
        this.root.querySelectorAll('[data-jump]').forEach((b, i) => { b.classList.toggle('current', i === index); b.setAttribute('aria-current', i === index ? 'true' : 'false'); });
        this.root.querySelector('.pc-thumb.current')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
      this.root.querySelectorAll('[data-jump]').forEach((b, i) => { b.classList.toggle('target', target === i); b.disabled = !started; });
      // Controls mirror what the audience player would accept; ignored inputs show as disabled.
      const idle = started && s.state === 'idle' && s.pending === null, queued = started && s.state === 'queued';
      const btn = name => this.root.querySelector(`[data-pc="${name}"]`);
      btn('next').disabled = !idle || index >= last;
      btn('previous').disabled = !started || s.pending !== null || (index === 0 && s.state === 'idle') || (queued && s.direction < 0);
      btn('cancel').disabled = !queued;
      btn('pause').disabled = !started;
      btn('reset').disabled = !started;
      r.pauseLabel.textContent = s?.paused ? 'Resume' : 'Pause';
      btn('pause').classList.toggle('active', !!s?.paused);
      r.jump.hidden = !this.number;
      r.jump.textContent = this.number ? `Go to scene ${this.number} — press Enter` : '';
      this.tick();
    }
    // Per-frame updates: the countdown between status messages is interpolated from their timestamp.
    tick() {
      const s = this.status, r = this.ref, started = this.remote.link === 'connected' && !!s?.started, now = Date.now();
      const time = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), elapsed = this.startedAt ? clock(now - this.startedAt) : '00:00';
      if (r.clock.textContent !== time) r.clock.textContent = time;
      if (r.elapsed.textContent !== elapsed) r.elapsed.textContent = elapsed;
      let state = 'waiting', title = '', countdown = '', note = '', meter = null;
      if (!started) {
        title = this.remote.link === 'connected' ? 'Ready when you are' : 'Waiting for the audience screen';
        note = this.remote.link === 'connected' ? 'Click the audience screen to start it fullscreen, or use Start in window above.' : '';
      } else {
        const frozen = s.paused && s.kind === 'video';
        const remaining = s.remaining === null ? null : Math.max(0, s.remaining - (frozen ? 0 : now - s.at));
        const toward = s.target !== null ? `Scene ${s.target + 1}` : '';
        if (s.pending !== null) { state = 'loading'; title = `Loading scene ${s.pending + 1}…`; note = 'A direct jump cuts as soon as the scene is ready.'; }
        else if (s.state === 'queued') {
          state = 'queued';
          title = `${s.direction < 0 ? 'Previous' : 'Next'} queued → ${toward}`;
          const what = s.movement ? (s.direction < 0 ? 'Backward movement' : 'Camera movement') : 'Cut';
          countdown = remaining === null ? '' : `${what} starts in ${seconds(remaining)}`;
          meter = s.total ? remaining / s.total : 0;
          note = !s.standbyReady
            ? (s.kind === 'image' ? 'The destination is still loading. The picture holds until it is ready.' : 'The destination is still loading. If it is not ready when this loop ends, the loop plays once more.')
            : s.kind === 'image' ? 'Layers are fading out. Backspace cancels.' : 'Waiting for the current loop to finish. Backspace cancels.';
        } else if (s.state === 'transition') {
          state = 'transition'; title = `Moving → ${toward}`;
          countdown = remaining === null ? '' : `Arrives in ${seconds(remaining)}`;
          meter = s.total ? 1 - remaining / s.total : 0;
          note = 'Further presses are ignored until the movement ends.';
        } else if (s.kind === 'image') {
          state = 'idle'; title = 'Holding'; meter = 1;
          note = s.index < this.project.scenes.length - 1 ? `Static background. Next starts ${this.waitText(s.index)}.` : 'Final scene. It stays on screen until you end the presentation.';
        } else {
          state = 'idle'; title = 'Looping';
          countdown = remaining === null ? '' : `Loop ends in ${seconds(remaining)}`;
          meter = s.total ? 1 - remaining / s.total : 0;
          note = s.index < this.project.scenes.length - 1 ? 'Next waits for the end of this loop, so press it a little early.' : 'Final scene. It loops until you end the presentation.';
        }
        if (s.paused) { title += ' · Paused'; note = 'Paused. Press P to resume.'; state += ' paused'; }
        if (s.error) { note = `Playback problem: ${s.error}`; state += ' error'; }
      }
      if (r.status.dataset.state !== state) r.status.dataset.state = state;
      if (r.statusTitle.textContent !== title) r.statusTitle.textContent = title;
      if (r.countdown.textContent !== countdown) r.countdown.textContent = countdown;
      if (r.statusNote.textContent !== note) r.statusNote.textContent = note;
      r.meterWrap.hidden = meter === null;
      if (meter !== null) r.meter.style.transform = `scaleX(${Math.max(0, Math.min(1, meter))})`;
    }
    dispose() {
      cancelAnimationFrame(this.frame);
      this.remote.removeEventListener('status', this.onStatus); this.remote.removeEventListener('link', this.onLink);
      this.root.removeEventListener('click', this.click); this.root.replaceChildren(); this.root.classList.remove('presenter-console');
      this.root.removeEventListener('input', this.editOutput); this.root.removeEventListener('change', this.editOutput);
    }
  }
  T.PresenterConsole = PresenterConsole;
})(globalThis.Traverse = globalThis.Traverse || {});
