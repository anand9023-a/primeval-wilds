export class GameAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.engineOsc = null;
    this.engineGain = null;
    this.lastStep = 0;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 46;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (!flag && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  updateEngine(driving, speedRatio) {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (!this.enabled || !driving) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    this.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.06, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(44 + speedRatio * 84, now, 0.08);
  }

  playStep() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStep < 0.34) return;
    this.lastStep = now;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(98, now);
    o.frequency.exponentialRampToValueAtTime(45, now + 0.08);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(now);
    o.stop(now + 0.1);
  }
}
