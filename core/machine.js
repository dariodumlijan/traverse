(function (T) {
  'use strict';
  // Media-independent state machine. Repeated clicker events never accumulate.
  class SceneMachine {
    constructor(scenes) { this.scenes = scenes; this.index = 0; this.state = 'idle'; this.target = null; }
    next() {
      if (this.state !== 'idle' || this.index >= this.scenes.length - 1) return false;
      this.target = this.index + 1; this.state = 'queued'; return true;
    }
    boundary() {
      if (this.state !== 'queued') return { type: 'loop', index: this.index };
      if (this.scenes[this.index].transition) { this.state = 'transition'; return { type: 'transition', index: this.index, target: this.target }; }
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
