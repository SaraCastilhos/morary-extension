export type BreathingCuePhase = 'inhale' | 'hold' | 'exhale' | 'rest';

/**
 * Guia sonoro bem sutil para o exercício de respiração (Web Audio API local).
 * Permite fazer a pausa de olhos fechados, longe da tela.
 */
export class BreathingSoundCue {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioContext();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  playPhase(phase: BreathingCuePhase): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    lp.type = 'lowpass';
    lp.frequency.value = 1400;

    osc.type = 'sine';
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);

    if (phase === 'inhale') {
      osc.frequency.setValueAtTime(261.63, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.45);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      osc.start(now);
      osc.stop(now + 0.7);
    } else if (phase === 'hold') {
      osc.frequency.setValueAtTime(392.0, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.46);
    } else if (phase === 'exhale') {
      osc.frequency.setValueAtTime(329.63, now);
      osc.frequency.exponentialRampToValueAtTime(220.0, now + 0.55);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      osc.start(now);
      osc.stop(now + 0.8);
    } else {
      osc.frequency.setValueAtTime(220.0, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.46);
    }
  }

  playComplete(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [349.23, 440.0, 523.25];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.connect(ctx.destination);

    notes.forEach((freq, idx) => {
      const startAt = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(0.065, startAt + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 1.9);
      osc.connect(gain);
      gain.connect(lp);
      osc.start(startAt);
      osc.stop(startAt + 2.0);
    });
  }

  dispose(): void {
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}
