export class SoundEngine {
  constructor(initialMuted = false) {
    this.ctx = null;
    this.muted = Boolean(initialMuted);
    this.tempPaused = false;
  }

  unlock() {
    if (this.muted || this.tempPaused) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  setAdPaused(paused) {
    this.tempPaused = Boolean(paused);
  }

  _tone({ freq = 440, endFreq = null, duration = 0.14, type = 'sine', gain = 0.14, delay = 0 }) {
    if (this.muted || this.tempPaused) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  playUi() {
    this._tone({ freq: 520, endFreq: 680, duration: 0.075, type: 'sine', gain: 0.09 });
  }

  playGrab() {
    // Crisp ceramic lift tick
    this._tone({ freq: 620, endFreq: 860, duration: 0.075, type: 'triangle', gain: 0.11 });
    this._tone({ freq: 1240, endFreq: 1480, duration: 0.045, type: 'sine', gain: 0.045, delay: 0.01 });
  }

  playReturn() {
    // Soft hollow wooden/ceramic bounce back
    this._tone({ freq: 240, endFreq: 145, duration: 0.11, type: 'sine', gain: 0.12 });
  }

  playSnap(streak = 1) {
    // Satisfying porcelain clink + ascending pentatonic koto/chime
    const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];
    const base = scale[Math.min(Math.max(0, streak - 1), scale.length - 1)];
    // Ceramic clink transient
    this._tone({ freq: 1850, endFreq: 1220, duration: 0.045, type: 'triangle', gain: 0.08 });
    // Harmonic golden chime
    this._tone({ freq: base, endFreq: base * 1.01, duration: 0.34, type: 'sine', gain: 0.16, delay: 0.01 });
    this._tone({ freq: base * 2, endFreq: base * 2.01, duration: 0.22, type: 'triangle', gain: 0.055, delay: 0.02 });
  }

  playHint() {
    const notes = [659.25, 783.99, 987.77, 1318.5];
    notes.forEach((f, i) => {
      this._tone({ freq: f, duration: 0.26, type: 'sine', gain: 0.095, delay: i * 0.055 });
    });
  }

  playRestoreBlast() {
    // Lush golden Kintsugi restoration swell + cascading harp sparkles
    this._tone({ freq: 196, endFreq: 392, duration: 0.48, type: 'triangle', gain: 0.14 });
    const chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98];
    chord.forEach((f, i) => {
      this._tone({ freq: f, duration: 0.42, type: 'sine', gain: 0.09, delay: i * 0.05 });
    });
  }

  playWin() {
    const fanfare = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    fanfare.forEach((f, i) => {
      this._tone({ freq: f, duration: 0.48, type: 'triangle', gain: 0.13, delay: i * 0.085 });
      this._tone({ freq: f * 2, duration: 0.32, type: 'sine', gain: 0.05, delay: i * 0.085 + 0.02 });
    });
  }

  playPurchase() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._tone({ freq: f, duration: 0.22, type: 'sine', gain: 0.12, delay: i * 0.06 });
    });
  }
}
