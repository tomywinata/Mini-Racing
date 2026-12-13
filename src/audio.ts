/**
 * audio.ts — tiny WebAudio synth for TURBO CIRCUIT (engine, skid, effects).
 * All sounds are generated; no assets. Mute state persists via safe storage.
 */
import { loadVal, saveVal } from './storage';

const MUTE_KEY = 'tc_mute';

export class RacerAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private skidSrc: AudioBufferSourceNode | null = null;
  private skidGain: GainNode | null = null;
  muted = false;

  constructor() {
    this.muted = loadVal(MUTE_KEY) === '1';
  }

  setMuted(m: boolean): void {
    this.muted = m;
    saveVal(MUTE_KEY, m ? '1' : '0');
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** lazily create the context (must happen after a user gesture) */
  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  resume(): void {
    const ctx = this.ensure();
    // handle rejection: browsers may refuse resume (autoplay policy) — an
    // unhandled rejection would pop the error overlay for nothing
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => undefined);
  }

  /** continuous engine loop; speed01 0..1 (0.5 = idle cruising) */
  startEngine(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.engineOsc) return;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 850;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 35;
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(g2);
    g2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  updateEngine(speed01: number, boosting: boolean, running: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineOsc2 || !this.engineGain || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    const f = 58 + speed01 * 150 + (boosting ? 34 : 0);
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(f / 2, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(600 + speed01 * 1400, t, 0.1);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + speed01 * 0.05 : 0.0, t, 0.12);
  }

  stopEngine(): void {
    if (!this.ctx) return;
    try {
      this.engineOsc?.stop();
      this.engineOsc2?.stop();
    } catch {
      /* already stopped */
    }
    this.engineOsc = null;
    this.engineOsc2 = null;
  }

  /** continuous skid noise while off-road / hard cornering */
  setSkid(on: boolean): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (on && !this.skidSrc) {
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.skidSrc = ctx.createBufferSource();
      this.skidSrc.buffer = buf;
      this.skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 0.9;
      this.skidGain = ctx.createGain();
      this.skidGain.gain.value = 0.0;
      this.skidSrc.connect(bp);
      bp.connect(this.skidGain);
      this.skidGain.connect(this.master);
      this.skidSrc.start();
      this.skidGain.gain.setTargetAtTime(0.07, ctx.currentTime, 0.05);
    } else if (!on && this.skidSrc) {
      const src = this.skidSrc;
      this.skidGain?.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
      setTimeout(() => {
        try {
          src.stop();
        } catch {
          /* ok */
        }
      }, 200);
      this.skidSrc = null;
    }
  }

  beep(freq: number, dur = 0.12, type: OscillatorType = 'square', gain = 0.16): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(this.master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  thud(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(120, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.16);
    g.gain.setValueAtTime(0.3, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    o.connect(g);
    g.connect(this.master);
    o.start();
    o.stop(ctx.currentTime + 0.2);
  }

  boom(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    // noise burst
    const len = ctx.sampleRate * 0.4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 0.34;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start();
    this.beep(90, 0.3, 'sawtooth', 0.18);
  }

  pickup(): void {
    this.beep(660, 0.08, 'square', 0.14);
    setTimeout(() => this.beep(990, 0.12, 'square', 0.14), 70);
  }

  chime(): void {
    this.beep(880, 0.1, 'square', 0.14);
    setTimeout(() => this.beep(1175, 0.16, 'square', 0.14), 90);
  }

  fanfare(): void {
    const seq = [523, 659, 784, 1047];
    seq.forEach((f, i) => setTimeout(() => this.beep(f, 0.18, 'square', 0.16), i * 140));
    setTimeout(() => this.beep(1319, 0.4, 'square', 0.14), 560);
  }
}
