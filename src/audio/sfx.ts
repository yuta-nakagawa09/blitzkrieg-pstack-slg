export class RetroSfx {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'square',
    gainPeak = 0.08,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, gainPeak = 0.09, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public cursor(): void {
    this.tone(520, 620, 0.045, 'square', 0.035);
  }

  public select(): void {
    this.tone(440, 660, 0.07, 'triangle', 0.06);
  }

  public move(): void {
    this.tone(110, 80, 0.14, 'sawtooth', 0.05);
    this.tone(95, 70, 0.14, 'sawtooth', 0.045, 0.08);
  }

  public cannon(): void {
    this.tone(160, 42, 0.24, 'sawtooth', 0.1);
    this.noise(0.28, 0.11, 0.01);
  }

  public machinegun(): void {
    for (let i = 0; i < 4; i++) {
      this.noise(0.04, 0.06, i * 0.06);
    }
  }

  public diveBomb(): void {
    this.tone(980, 260, 0.35, 'sawtooth', 0.045);
    this.noise(0.32, 0.12, 0.32);
  }

  public capture(): void {
    this.tone(392, 392, 0.09, 'square', 0.06, 0);
    this.tone(523, 523, 0.09, 'square', 0.06, 0.09);
    this.tone(659, 659, 0.18, 'square', 0.06, 0.18);
  }

  public turnStart(): void {
    this.tone(330, 330, 0.08, 'triangle', 0.06, 0);
    this.tone(440, 440, 0.08, 'triangle', 0.06, 0.09);
    this.tone(554, 554, 0.15, 'triangle', 0.06, 0.18);
  }

  public victory(): void {
    const notes = [392, 523, 659, 784, 659, 784];
    const times = [0, 0.12, 0.24, 0.36, 0.56, 0.68];
    notes.forEach((n, i) => {
      const delay = times[i] ?? 0;
      this.tone(n, n, i === notes.length - 1 ? 0.35 : 0.11, 'square', 0.065, delay);
    });
  }
}

export const sfx = new RetroSfx();
