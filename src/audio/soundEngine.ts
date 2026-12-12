import { InstrumentTimbre } from "../types/music";
import { midiToFreq } from "./musicTheory";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private droneGain: GainNode | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.2;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createImpulseResponse(this.ctx, 2.0, 2.6);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.32;

      this.masterGain.connect(compressor);
      this.masterGain.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createImpulseResponse(
    ctx: AudioContext,
    duration: number,
    decay: number
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      }
    }
    return impulse;
  }

  public playNote(
    midi: number,
    timbre: InstrumentTimbre,
    velocity = 0.75,
    durationSec = 1.3
  ): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const now = ctx.currentTime;
    const freq = midiToFreq(midi);
    const vel = Math.max(0.15, Math.min(1, velocity));

    if (timbre === "musicbox") {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(freq, now);

      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(freq * 2, now);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.22 * vel, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32 * vel, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

      osc1.connect(gain);
      osc2.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + durationSec + 0.05);
      osc2.stop(now + durationSec + 0.05);
      return;
    }

    if (timbre === "piano") {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(freq, now);

      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(freq * 2, now);

      const tineGain = ctx.createGain();
      tineGain.gain.setValueAtTime(0.25 * vel, now);
      tineGain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(750, now + 0.9);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.34 * vel, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec * 1.15);

      osc1.connect(filter);
      osc2.connect(tineGain);
      tineGain.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + durationSec * 1.2);
      osc2.stop(now + durationSec * 1.2);
      return;
    }

    if (timbre === "harp") {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(3400, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 1.1);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.36 * vel, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec * 1.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + durationSec * 1.3);
      return;
    }

    // Soft Glow Pad
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(freq, now);
    osc1.detune.value = -7;

    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq, now);
    osc2.detune.value = 7;

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1100, now);

    const padLen = Math.max(durationSec, 1.8);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 * vel, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + padLen);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + padLen + 0.05);
    osc2.stop(now + padLen + 0.05);
  }

  public playChord(
    midis: number[],
    timbre: InstrumentTimbre,
    velocity = 0.72
  ): void {
    midis.forEach((midi, index) => {
      window.setTimeout(() => {
        this.playNote(midi, timbre, velocity * 0.78, 1.8);
      }, index * 28);
    });
  }

  public playBubblePop(pitchBoost = 0): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const base = 420 + pitchBoost * 45;
    osc.type = "sine";
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.1, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playStarChime(combo = 1): void {
    const scaleSteps = [72, 74, 76, 79, 81, 84, 86, 88];
    const midi = scaleSteps[(combo - 1) % scaleSteps.length];
    this.playNote(midi, "musicbox", 0.72, 0.9);
  }

  public startDrone(freq: number): void {
    this.stopDrone();
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 720;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.5);

    const freqs = [freq, freq * 1.5, freq * 0.5];
    const oscs = freqs.map((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f, now);
      const subGain = ctx.createGain();
      subGain.gain.value = i === 0 ? 0.65 : i === 1 ? 0.25 : 0.35;
      osc.connect(subGain);
      subGain.connect(filter);
      osc.start(now);
      return osc;
    });

    filter.connect(gain);
    gain.connect(this.masterGain);

    this.droneOscs = oscs;
    this.droneGain = gain;
  }

  public stopDrone(): void {
    if (!this.ctx || !this.droneGain) {
      this.droneOscs = [];
      return;
    }
    const now = this.ctx.currentTime;
    const gain = this.droneGain;
    const oscs = this.droneOscs;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

    window.setTimeout(() => {
      oscs.forEach((o) => {
        try {
          o.stop();
          o.disconnect();
        } catch {
          // ignore
        }
      });
    }, 280);

    this.droneOscs = [];
    this.droneGain = null;
  }

  public playClick(accent = false): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(accent ? 1040 : 760, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 520 : 380, now + 0.04);

    gain.gain.setValueAtTime(accent ? 0.25 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const soundEngine = new SoundEngine();
