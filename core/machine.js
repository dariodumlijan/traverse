(function (T) {
  'use strict';
  // Media-independent state machine. Repeated clicker events never accumulate.
  class SceneMachine {
    constructor(scenes) { this.scenes = scenes; this.index = 0; this.state = 'idle'; this.target = null; }
    next() { return this.queue(1); }
    previous() { return this.queue(-1); }
    queue(direction) {
      const target = this.index + direction;
      if (this.state !== 'idle' || ![-1, 1].includes(direction) || target < 0 || target >= this.scenes.length) return false;
      this.target = target; this.state = 'queued'; return true;
    }
    get transition() { return this.scenes[this.index][this.target !== null && this.target < this.index ? 'backwardTransition' : 'transition']; }
    boundary() {
      if (this.state !== 'queued') return { type: 'loop', index: this.index };
      if (this.transition) { this.state = 'transition'; return { type: 'transition', index: this.index, target: this.target }; }
      return this.finish();
    }
    finish() {
      if (this.target === null) return { type: 'loop', index: this.index };
      this.index = this.target; this.target = null; this.state = 'idle';
      return { type: 'idle', index: this.index };
    }
    jump(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.scenes.length) return false;
      this.index = index; this.target = null; this.state = 'idle'; return true;
    }
  }
  T.SceneMachine = SceneMachine;
})(globalThis.Traverse = globalThis.Traverse || {});
