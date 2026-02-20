type Track = 'menu' | 'ingame';

const TRACKS: Record<Track, string> = {
  menu: '/audio/menu.mp3',
  ingame: '/audio/ingame.mp3',
};

export type SfxName =
  | 'toss' | 'catch' | 'drop' | 'pick' | 'success'
  | 'fail' | 'countdown' | 'click' | 'augment' | 'powerbar';

const SFX_FILES: Record<SfxName, string> = {
  toss: '/audio/sfx/toss.mp3',
  catch: '/audio/sfx/catch.mp3',
  drop: '/audio/sfx/drop.mp3',
  pick: '/audio/sfx/pick.mp3',
  success: '/audio/sfx/success.mp3',
  fail: '/audio/sfx/fail.mp3',
  countdown: '/audio/sfx/countdown.mp3',
  click: '/audio/sfx/click.mp3',
  augment: '/audio/sfx/augment.mp3',
  powerbar: '/audio/sfx/powerbar.mp3',
};

class AudioManager {
  private audios: Map<Track, HTMLAudioElement> = new Map();
  private currentTrack: Track | null = null;
  private _muted = false;

  // Web Audio API for low-latency SFX
  private ctx: AudioContext | null = null;
  private sfxBuffers: Map<SfxName, AudioBuffer> = new Map();
  private sfxGain: GainNode | null = null;

  // Fallback: HTMLAudioElement pool for SFX (works everywhere)
  private sfxPool: Map<SfxName, HTMLAudioElement[]> = new Map();

  constructor() {
    // Preload both tracks
    for (const [key, src] of Object.entries(TRACKS)) {
      const audio = new Audio(src);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.4;
      this.audios.set(key as Track, audio);
    }

    // Preload SFX as HTMLAudioElement (always works, slightly higher latency)
    for (const [name, url] of Object.entries(SFX_FILES)) {
      const pool: HTMLAudioElement[] = [];
      for (let i = 0; i < 3; i++) {
        const a = new Audio(url);
        a.preload = 'auto';
        a.volume = 0.5;
        pool.push(a);
      }
      this.sfxPool.set(name as SfxName, pool);
    }

    // Restore mute preference
    this._muted = localStorage.getItem('dc_muted') === '1';
  }

  get muted() {
    return this._muted;
  }

  /** Initialize AudioContext + preload SFX buffers. Call on first user interaction. */
  private initAudioContext(): void {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this._muted ? 0 : 0.5;
      this.sfxGain.connect(this.ctx.destination);

      // Preload all SFX into AudioBuffers
      for (const [name, url] of Object.entries(SFX_FILES)) {
        fetch(url)
          .then(r => r.arrayBuffer())
          .then(buf => this.ctx!.decodeAudioData(buf))
          .then(decoded => this.sfxBuffers.set(name as SfxName, decoded))
          .catch(() => { /* Fall back to HTMLAudioElement pool */ });
      }
    } catch {
      // AudioContext not supported — sfxPool fallback handles playback
    }
  }

  /** Play a one-shot SFX */
  sfx(name: SfxName): void {
    if (this._muted) return;

    // Try Web Audio API first (low latency)
    if (this.ctx && this.ctx.state === 'running') {
      const buffer = this.sfxBuffers.get(name);
      if (buffer) {
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.sfxGain!);
        source.start(0);
        return;
      }
    }

    // Resume suspended context for next time
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Fallback: HTMLAudioElement pool
    const pool = this.sfxPool.get(name);
    if (pool) {
      // Find a finished or ready element
      const el = pool.find(a => a.paused || a.ended) || pool[0];
      el.currentTime = 0;
      el.play().catch(() => {});
    }
  }

  play(track: Track): void {
    if (this.currentTrack === track) return;

    // Fade out current
    this.stopAll();

    this.currentTrack = track;
    const audio = this.audios.get(track);
    if (!audio) return;

    audio.currentTime = 0;
    if (!this._muted) {
      audio.play().catch(() => {
        // Autoplay blocked — will retry on user interaction
      });
    }
  }

  private stopAll(): void {
    for (const audio of this.audios.values()) {
      audio.pause();
      audio.currentTime = 0;
    }
    this.currentTrack = null;
  }

  toggle(): boolean {
    this._muted = !this._muted;
    localStorage.setItem('dc_muted', this._muted ? '1' : '0');

    if (this._muted) {
      for (const audio of this.audios.values()) {
        audio.pause();
      }
      if (this.sfxGain) this.sfxGain.gain.value = 0;
    } else {
      if (this.sfxGain) this.sfxGain.gain.value = 0.5;
      if (this.currentTrack) {
        const audio = this.audios.get(this.currentTrack);
        if (audio) {
          audio.play().catch(() => {});
        }
      }
    }

    return !this._muted;
  }

  /** Call on first user interaction to unlock autoplay + init SFX */
  unlock(): void {
    this.initAudioContext();
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this._muted) return;
    if (this.currentTrack) {
      const audio = this.audios.get(this.currentTrack);
      if (audio && audio.paused) {
        audio.play().catch(() => {});
      }
    }
  }
}

export const audioManager = new AudioManager();
