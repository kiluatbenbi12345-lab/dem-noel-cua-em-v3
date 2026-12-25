import { GIFT_CONFIG } from "./config.js";

export class AudioManager {
  constructor(config = GIFT_CONFIG) {
    this.config = config;
    this.ctx = null;
    this.masterGain = null;
    this.isMuted = false;
    this.unlocked = false;
    this.currentTrack = null; // 'noel' | 'serenade' | null
    this._fadeRaf = null;
    this._tracks = {};
    this._targetVolumes = {
      noel: 0.45,
      serenade: 0.5,
    };

    this._initAudioElements();
  }

  _initAudioElements() {
    const createTrack = (src) => {
      const el = new Audio();
      el.src = src;
      el.loop = true;
      el.preload = "auto";
      el.crossOrigin = "anonymous";
      el.volume = 0;
      return el;
    };

    const assets = this.config?.assets || GIFT_CONFIG.assets;
    this._tracks.noel = createTrack(assets.bgmNoel);
    this._tracks.serenade = createTrack(assets.bgmSerenade);
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.isMuted ? 0 : 0.85;
          this.masterGain.connect(this.ctx.destination);
        } catch {
          this.ctx = null;
        }
      }
    }

    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      this.unlocked = true;
      for (const [key, el] of Object.entries(this._tracks)) {
        if (key !== this.currentTrack && el.paused) {
          el.volume = 0;
          const p = el.play();
          if (p && typeof p.then === "function") {
            p.then(() => {
              if (this.currentTrack !== key) {
                el.pause();
                el.currentTime = 0;
              }
            }).catch(() => {});
          }
        }
      }
    }
  }

  playNoel() {
    this._crossfadeTo("noel", 1300, false);
  }

  playSerenade() {
    this._crossfadeTo("serenade", 1400, true);
  }

  _crossfadeTo(targetKey, durationMs = 1300, resetStart = false) {
    if (this.currentTrack === targetKey) {
      const active = this._tracks[targetKey];
      if (active && active.paused && !this.isMuted) {
        active.play().catch(() => {});
      }
      return;
    }

    this.currentTrack = targetKey;
    const incoming = this._tracks[targetKey];
    const outgoingKey = targetKey === "noel" ? "serenade" : "noel";
    const outgoing = this._tracks[outgoingKey];

    if (incoming) {
      if (resetStart) {
        try {
          incoming.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      if (incoming.paused) {
        incoming.play().catch(() => {});
      }
    }

    if (this._fadeRaf) {
      cancelAnimationFrame(this._fadeRaf);
      this._fadeRaf = null;
    }

    const startTime = performance.now();
    const startInVol = incoming ? incoming.volume : 0;
    const startOutVol = outgoing ? outgoing.volume : 0;
    const endInVol = this.isMuted ? 0 : this._targetVolumes[targetKey];

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const ease = t * t * (3 - 2 * t);

      if (incoming) {
        incoming.volume = this.isMuted
          ? 0
          : Math.max(
              0,
              Math.min(1, startInVol + (endInVol - startInVol) * ease)
            );
      }
      if (outgoing) {
        outgoing.volume = Math.max(0, Math.min(1, startOutVol * (1 - ease)));
        if (t >= 1 && !outgoing.paused) {
          outgoing.pause();
        }
      }

      if (t < 1) {
        this._fadeRaf = requestAnimationFrame(step);
      } else {
        this._fadeRaf = null;
      }
    };

    this._fadeRaf = requestAnimationFrame(step);
  }

  toggleMute() {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  setMuted(muted) {
    this.isMuted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.isMuted ? 0 : 0.85,
        this.ctx.currentTime,
        0.04
      );
    }

    for (const [key, el] of Object.entries(this._tracks)) {
      if (this.isMuted) {
        el.volume = 0;
      } else if (key === this.currentTrack) {
        el.volume = this._targetVolumes[key];
        if (el.paused) {
          el.play().catch(() => {});
        }
      } else {
        el.volume = 0;
      }
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("noel:mute-changed"));
    }
  }

  playSfx(name) {
    if (this.isMuted) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;

    const now = this.ctx.currentTime;
    switch (name) {
      case "click":
        this._tone(780, 520, 0.06, "sine", 0.14, now);
        break;
      case "page":
        this._noiseBurst(0.09, 1800, 0.06, now);
        this._tone(660, 880, 0.08, "triangle", 0.07, now + 0.02);
        break;
      case "error":
        this._tone(240, 190, 0.16, "triangle", 0.15, now);
        this._tone(185, 145, 0.18, "triangle", 0.12, now + 0.11);
        break;
      case "star":
        this._bell(880, 0.45, 0.14, now);
        this._bell(1318.5, 0.55, 0.14, now + 0.07);
        this._bell(1760, 0.7, 0.11, now + 0.14);
        break;
      case "chime":
        [1046.5, 1318.5, 1568, 2093].forEach((freq, idx) => {
          this._bell(freq, 0.5, 0.1, now + idx * 0.055);
        });
        break;
      case "unlock":
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
          this._bell(freq, 0.65, 0.13, now + idx * 0.065);
        });
        break;
      case "whoosh":
        this._noiseBurst(0.32, 950, 0.12, now);
        this._tone(320, 720, 0.28, "sine", 0.06, now);
        break;
      case "heart":
        this._bell(659.25, 0.35, 0.12, now);
        this._bell(987.77, 0.48, 0.13, now + 0.08);
        break;
      case "fanfare":
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this._tone(freq, freq * 1.005, 0.38, "triangle", 0.12, now + idx * 0.09);
        });
        this._bell(1567.98, 0.9, 0.14, now + 0.36);
        break;
      default:
        this._tone(660, 660, 0.08, "sine", 0.1, now);
        break;
    }
  }

  _tone(startFreq, endFreq, duration, type, volume, startTime) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startTime + duration
    );

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _bell(freq, duration, volume, startTime) {
    if (!this.ctx || !this.masterGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.25;

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.02);
    osc2.stop(startTime + duration + 0.02);
  }

  _noiseBurst(duration, centerFreq, volume, startTime) {
    if (!this.ctx || !this.masterGain) return;
    const sampleRate = this.ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  dispose() {
    if (this._fadeRaf) cancelAnimationFrame(this._fadeRaf);
    for (const el of Object.values(this._tracks)) {
      el.pause();
      el.src = "";
    }
    if (this.ctx && this.ctx.state !== "closed") {
      this.ctx.close().catch(() => {});
    }
  }
}
