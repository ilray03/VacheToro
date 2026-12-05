class SoundFX {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.06, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  tap() {
    this.tone(520, 0.045, 'triangle', 0.04);
  }

  erase() {
    this.tone(320, 0.045, 'triangle', 0.035);
  }

  error() {
    this.tone(180, 0.14, 'sawtooth', 0.05);
  }

  guessResult(toros: number, vaches: number, isWin: boolean) {
    if (isWin) {
      this.win();
      return;
    }
    if (toros > 0) {
      this.tone(587.33, 0.11, 'sine', 0.07, 0);
      this.tone(880, 0.14, 'sine', 0.07, 0.07);
    } else if (vaches > 0) {
      this.tone(440, 0.1, 'triangle', 0.06, 0);
      this.tone(554.37, 0.11, 'triangle', 0.05, 0.06);
    } else {
      this.tone(240, 0.12, 'sine', 0.045, 0);
    }
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.22, 'triangle', 0.08, i * 0.085));
  }
}

export const sfx = new SoundFX();
