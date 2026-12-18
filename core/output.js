(function (T) {
  'use strict';
  const OUTPUT_KEY = 'traverse-output-fit-1';
  const defaultOutput = () => ({ width: 100, height: 100, x: 0, y: 0, linked: true, background: '#000000' });
  function normalizeOutput(value) {
    const defaults = defaultOutput(), source = value && typeof value === 'object' ? value : {};
    const number = (key, min, max) => {
      const n = typeof source[key] === 'number' ? source[key] : NaN;
      return Number.isFinite(n) ? Math.round(Math.max(min, Math.min(max, n)) * 10) / 10 : defaults[key];
    };
    const width = number('width', 1, 100), linked = source.linked !== false;
    return { width, height: linked ? width : number('height', 1, 100), x: number('x', -100, 100), y: number('y', -100, 100), linked,
      background: /^#[0-9a-f]{6}$/i.test(source.background) ? source.background.toLowerCase() : defaults.background };
  }
  function loadOutput(host = globalThis) {
    try { return normalizeOutput(JSON.parse(host.localStorage?.getItem(OUTPUT_KEY) || 'null')); } catch { return defaultOutput(); }
  }
  function saveOutput(value, host = globalThis) {
    try { host.localStorage?.setItem(OUTPUT_KEY, JSON.stringify(normalizeOutput(value))); } catch {} // Playback also works when storage is unavailable.
  }
  // Percent sizes are relative to the largest 16:9 picture that fits the audience viewport.
  // Offsets are percentages of that viewport, measured from the centered position.
  function outputRect(viewWidth, viewHeight, value) {
    const o = normalizeOutput(value), baseWidth = Math.min(viewWidth, viewHeight * 16 / 9);
    const width = baseWidth * o.width / 100, height = baseWidth * 9 / 16 * o.height / 100;
    return { width, height, left: (viewWidth - width) / 2 + viewWidth * o.x / 100, top: (viewHeight - height) / 2 + viewHeight * o.y / 100 };
  }
  function bindOutput(shell, stage, { host = globalThis, onResize = () => {} } = {}) {
    let output = defaultOutput();
    const viewport = () => ({ width: shell.clientWidth, height: shell.clientHeight });
    function render() {
      const { width, height } = viewport(), rect = outputRect(width, height, output);
      shell.style.backgroundColor = output.background;
      Object.assign(stage.style, { width: `${rect.width}px`, height: `${rect.height}px`, left: `${rect.left}px`, top: `${rect.top}px`, transform: 'none', maxHeight: 'none', aspectRatio: 'auto' });
    }
    const resize = () => { render(); onResize(); };
    const observer = host.ResizeObserver ? new host.ResizeObserver(resize) : null;
    if (observer) observer.observe(shell); else host.addEventListener('resize', resize);
    render();
    return { set(value) { output = normalizeOutput(value); render(); }, get output() { return { ...output }; }, viewport,
      dispose() { observer?.disconnect(); host.removeEventListener('resize', resize); } };
  }
  Object.assign(T, { defaultOutput, normalizeOutput, loadOutput, saveOutput, outputRect, bindOutput });
})(globalThis.Traverse = globalThis.Traverse || {});
