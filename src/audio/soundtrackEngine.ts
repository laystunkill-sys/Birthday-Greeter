import { SongPresetId } from '../types/birthday';

type NoteEvent = {
  /** Start time in beats */
  beat: number;
  /** Duration in beats */
  dur: number;
  /** MIDI note numbers (melody + harmony) */
  notes: number[];
  /** Relative velocity 0..1 */
  vel: number;
};

type SongComposition = {
  bpm: number;
  totalBeats: number;
  instrument: 'felt-piano' | 'rhodes' | 'music-box' | 'marimba';
  events: NoteEvent[];
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 1. Tender warm felt-piano jazz arrangement of Happy Birthday in F Major
const HAPPY_BIRTHDAY_PIANO: SongComposition = {
  bpm: 76,
  totalBeats: 24,
  instrument: 'felt-piano',
  events: [
    // Pickup: C4 - C4
    { beat: 0, dur: 0.75, notes: [60], vel: 0.62 },
    { beat: 0.75, dur: 0.25, notes: [60], vel: 0.58 },
    // Bar 1: D4 (Fmaj7) - C4 - F4
    { beat: 1, dur: 1, notes: [62, 53, 57, 60], vel: 0.76 },
    { beat: 2, dur: 1, notes: [60], vel: 0.64 },
    { beat: 3, dur: 1, notes: [65, 57], vel: 0.72 },
    // Bar 2: E4 (C9/E)
    { beat: 4, dur: 2, notes: [64, 52, 58, 60], vel: 0.7 },
    // Pickup 2: C4 - C4
    { beat: 6, dur: 0.75, notes: [60], vel: 0.6 },
    { beat: 6.75, dur: 0.25, notes: [60], vel: 0.56 },
    // Bar 3: D4 (Gm7) - C4 - G4 (C7)
    { beat: 7, dur: 1, notes: [62, 55, 58, 60], vel: 0.74 },
    { beat: 8, dur: 1, notes: [60], vel: 0.62 },
    { beat: 9, dur: 1, notes: [67, 58], vel: 0.75 },
    // Bar 4: F4 (Fmaj7)
    { beat: 10, dur: 2, notes: [65, 53, 57, 60], vel: 0.72 },
    // Pickup 3: C4 - C4
    { beat: 12, dur: 0.75, notes: [60], vel: 0.64 },
    { beat: 12.75, dur: 0.25, notes: [60], vel: 0.62 },
    // Bar 5: C5 (F7/A) - A4 - F4 (Bbmaj7)
    { beat: 13, dur: 1, notes: [72, 57, 63, 65], vel: 0.84 },
    { beat: 14, dur: 1, notes: [69, 60], vel: 0.72 },
    { beat: 15, dur: 1, notes: [65, 58, 62], vel: 0.76 },
    // Bar 6: E4 (Gm7) - D4
    { beat: 16, dur: 1, notes: [64, 55, 58], vel: 0.72 },
    { beat: 17, dur: 1.5, notes: [62, 55, 58], vel: 0.68 },
    // Pickup 4: Bb4 - Bb4
    { beat: 18.5, dur: 0.5, notes: [70], vel: 0.72 },
    { beat: 19, dur: 0.5, notes: [70], vel: 0.68 },
    // Bar 7: A4 (F/C) - F4 - G4 (C9)
    { beat: 19.5, dur: 1, notes: [69, 60, 65], vel: 0.78 },
    { beat: 20.5, dur: 1, notes: [65, 57], vel: 0.7 },
    { beat: 21.5, dur: 1, notes: [67, 58, 62], vel: 0.76 },
    // Bar 8: F4 (Fmaj9 resolve)
    { beat: 22.5, dur: 1.5, notes: [65, 53, 57, 60, 62], vel: 0.78 },
  ],
};

// 2. Golden Hour Acoustic — warm Rhodes chords + wistful top melody
const GOLDEN_HOUR: SongComposition = {
  bpm: 84,
  totalBeats: 16,
  instrument: 'rhodes',
  events: [
    // Cmaj9
    { beat: 0, dur: 3.5, notes: [48, 55, 59, 62, 64], vel: 0.66 },
    { beat: 0.5, dur: 1, notes: [71], vel: 0.55 },
    { beat: 1.5, dur: 1, notes: [72], vel: 0.62 },
    { beat: 2.5, dur: 1.2, notes: [76], vel: 0.68 },
    // Am9
    { beat: 4, dur: 3.5, notes: [45, 52, 55, 59, 64], vel: 0.64 },
    { beat: 4.5, dur: 1, notes: [74], vel: 0.58 },
    { beat: 5.5, dur: 1, notes: [72], vel: 0.62 },
    { beat: 6.5, dur: 1.2, notes: [69], vel: 0.6 },
    // Fmaj7
    { beat: 8, dur: 3.5, notes: [41, 53, 57, 60, 64], vel: 0.66 },
    { beat: 8.5, dur: 1, notes: [67], vel: 0.56 },
    { beat: 9.5, dur: 1, notes: [69], vel: 0.62 },
    { beat: 10.5, dur: 1.2, notes: [72], vel: 0.68 },
    // G6 -> G9
    { beat: 12, dur: 3.5, notes: [43, 55, 59, 62, 64], vel: 0.65 },
    { beat: 12.5, dur: 1, notes: [74], vel: 0.64 },
    { beat: 13.5, dur: 1, notes: [71], vel: 0.58 },
    { beat: 14.5, dur: 1.2, notes: [67], vel: 0.54 },
  ],
};

// 3. Midnight Music Box — delicate 3/4 waltz in D Major
const MUSIC_BOX: SongComposition = {
  bpm: 94,
  totalBeats: 12,
  instrument: 'music-box',
  events: [
    // Bar 1 (Dmaj7)
    { beat: 0, dur: 1.2, notes: [62, 74], vel: 0.66 },
    { beat: 1, dur: 1, notes: [66, 78], vel: 0.55 },
    { beat: 2, dur: 1, notes: [69, 81], vel: 0.62 },
    // Bar 2 (Bm7)
    { beat: 3, dur: 1.2, notes: [59, 78], vel: 0.64 },
    { beat: 4, dur: 1, notes: [66, 74], vel: 0.52 },
    { beat: 5, dur: 1, notes: [71, 76], vel: 0.6 },
    // Bar 3 (Gmaj7)
    { beat: 6, dur: 1.2, notes: [55, 74], vel: 0.65 },
    { beat: 7, dur: 1, notes: [62, 71], vel: 0.55 },
    { beat: 8, dur: 1, notes: [67, 78], vel: 0.62 },
    // Bar 4 (A7sus4 -> A7)
    { beat: 9, dur: 1.2, notes: [57, 76], vel: 0.64 },
    { beat: 10, dur: 1, notes: [64, 73], vel: 0.54 },
    { beat: 11, dur: 1, notes: [69, 76], vel: 0.56 },
  ],
};

// 4. Sunny Day Celebration — upbeat joyful marimba & bell groove in G Major
const SUNNY_CELEBRATION: SongComposition = {
  bpm: 108,
  totalBeats: 16,
  instrument: 'marimba',
  events: [
    // G
    { beat: 0, dur: 0.8, notes: [55, 67, 71], vel: 0.72 },
    { beat: 1, dur: 0.6, notes: [74], vel: 0.62 },
    { beat: 1.5, dur: 0.8, notes: [76], vel: 0.68 },
    { beat: 2.5, dur: 0.8, notes: [74, 62], vel: 0.64 },
    { beat: 3.5, dur: 0.5, notes: [71], vel: 0.58 },
    // D/F#
    { beat: 4, dur: 0.8, notes: [54, 66, 69], vel: 0.7 },
    { beat: 5, dur: 0.6, notes: [74], vel: 0.64 },
    { beat: 5.5, dur: 0.8, notes: [78], vel: 0.7 },
    { beat: 6.5, dur: 0.8, notes: [74, 62], vel: 0.62 },
    { beat: 7.5, dur: 0.5, notes: [69], vel: 0.56 },
    // Em7
    { beat: 8, dur: 0.8, notes: [52, 64, 67], vel: 0.7 },
    { beat: 9, dur: 0.6, notes: [71], vel: 0.64 },
    { beat: 9.5, dur: 0.8, notes: [74], vel: 0.68 },
    { beat: 10.5, dur: 0.8, notes: [76, 64], vel: 0.66 },
    { beat: 11.5, dur: 0.5, notes: [74], vel: 0.6 },
    // Cadd9 -> D6
    { beat: 12, dur: 0.8, notes: [48, 60, 64, 67], vel: 0.72 },
    { beat: 13, dur: 0.8, notes: [72], vel: 0.66 },
    { beat: 14, dur: 0.8, notes: [50, 62, 66, 74], vel: 0.72 },
    { beat: 15, dur: 0.8, notes: [71], vel: 0.64 },
  ],
};

const COMPOSITIONS: Record<Exclude<SongPresetId, 'custom'>, SongComposition> = {
  'happy-birthday-piano': HAPPY_BIRTHDAY_PIANO,
  'golden-hour': GOLDEN_HOUR,
  'music-box': MUSIC_BOX,
  'sunny-celebration': SUNNY_CELEBRATION,
};

type EngineStateListener = () => void;
type BuiltInTrackId = Exclude<SongPresetId, 'custom'>;

/**
 * Renders a single voice into any BaseAudioContext (OfflineAudioContext or live AudioContext).
 */
function scheduleInstrumentNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  instrument: SongComposition['instrument'],
  midi: number,
  startTime: number,
  durationSec: number,
  velocity: number,
  isMelodyVoice: boolean
) {
  const freq = midiToFreq(midi);
  const noteGain = ctx.createGain();
  const osc1 = ctx.createOscillator();

  // Only add a gentle overtone oscillator on melody notes to keep audio light & clean
  const useOvertone = isMelodyVoice;
  const osc2 = useOvertone ? ctx.createOscillator() : null;
  const g2 = useOvertone ? ctx.createGain() : null;

  if (instrument === 'felt-piano') {
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);
    if (osc2 && g2) {
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      g2.gain.value = 0.14;
      osc2.connect(g2);
      g2.connect(noteGain);
    }
    const peak = velocity * 0.18;
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peak, startTime + 0.018);
    noteGain.gain.exponentialRampToValueAtTime(
      peak * 0.42,
      startTime + Math.max(0.15, durationSec * 0.65)
    );
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec + 0.72);
  } else if (instrument === 'rhodes') {
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    if (osc2 && g2) {
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      g2.gain.value = 0.08;
      osc2.connect(g2);
      g2.connect(noteGain);
    }
    const peak = velocity * 0.16;
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peak, startTime + 0.028);
    noteGain.gain.exponentialRampToValueAtTime(peak * 0.55, startTime + durationSec * 0.8);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec + 0.55);
  } else if (instrument === 'music-box') {
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    if (osc2 && g2) {
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 3, startTime);
      g2.gain.value = 0.11;
      osc2.connect(g2);
      g2.connect(noteGain);
    }
    const peak = velocity * 0.17;
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peak, startTime + 0.006);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec + 0.9);
  } else {
    // Marimba
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    if (osc2 && g2) {
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 4, startTime);
      g2.gain.value = 0.07;
      osc2.connect(g2);
      g2.connect(noteGain);
    }
    const peak = velocity * 0.2;
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    noteGain.gain.exponentialRampToValueAtTime(
      0.0001,
      startTime + Math.min(0.6, durationSec + 0.22)
    );
  }

  osc1.connect(noteGain);
  noteGain.connect(destination);

  const stopAt = startTime + durationSec + 0.95;
  osc1.start(startTime);
  osc1.stop(stopAt);
  if (osc2) {
    osc2.start(startTime);
    osc2.stop(stopAt);
  }
}

/**
 * Lightweight warm room echo (feedback DelayNode + lowpass) — sounds dreamy
 * with a fraction of the CPU cost of a stereo ConvolverNode on mobile phones.
 */
function createWarmBus(ctx: BaseAudioContext): { input: GainNode; output: GainNode } {
  const input = ctx.createGain();
  const output = ctx.createGain();

  const warmFilter = ctx.createBiquadFilter();
  warmFilter.type = 'lowpass';
  warmFilter.frequency.value = 2800;

  const delay = ctx.createDelay(0.6);
  delay.delayTime.value = 0.28;

  const feedback = ctx.createGain();
  feedback.gain.value = 0.26;

  const wetFilter = ctx.createBiquadFilter();
  wetFilter.type = 'lowpass';
  wetFilter.frequency.value = 1750;

  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.24;

  input.connect(warmFilter);
  warmFilter.connect(output);

  warmFilter.connect(delay);
  delay.connect(wetFilter);
  wetFilter.connect(feedback);
  feedback.connect(delay);
  wetFilter.connect(wetGain);
  wetGain.connect(output);

  return { input, output };
}

// Tiny valid 1-sample silent WAV used solely to bless the HTMLAudioElement during the first user tap on iOS/mobile
const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class SoundtrackEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private liveBusInput: GainNode | null = null;
  private bufferSource: AudioBufferSourceNode | null = null;
  private renderedBuffers = new Map<BuiltInTrackId, AudioBuffer>();
  private renderingPromises = new Map<BuiltInTrackId, Promise<AudioBuffer | null>>();

  private schedulerTimer: number | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private customAudioUrl: string | null = null;
  private customAudioBuffer: AudioBuffer | null = null;
  private customRawBuffer: ArrayBuffer | null = null;
  private usingCustomBufferFallback = false;
  private customElementUnlocked = false;
  private autoplayBlocked = false;

  private isPlaying = false;
  private wantPlaying = false;
  private volume = 0.65;
  private muted = false;
  private trackId: SongPresetId = 'happy-birthday-piano';
  private loopStartTime = 0;
  private scheduledUntilBeat = -1;
  private playGeneration = 0;
  private listeners = new Set<EngineStateListener>();

  private ensureAudioContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      // 'playback' latencyHint uses a larger, glitch-free buffer ideal for mobile phones
      try {
        this.ctx = new AudioCtx({ latencyHint: 'playback' });
      } catch {
        this.ctx = new AudioCtx();
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.ctx.addEventListener('statechange', () => {
        if (!this.ctx) return;
        const activeWebAudio =
          this.wantPlaying && (this.trackId !== 'custom' || this.usingCustomBufferFallback);
        if (activeWebAudio && this.ctx.state === 'running') {
          this.isPlaying = true;
          this.autoplayBlocked = false;
          this.notify();
        }
      });
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureLiveBus(ctx: AudioContext): GainNode {
    if (!this.liveBusInput && this.masterGain) {
      const bus = createWarmBus(ctx);
      bus.output.connect(this.masterGain);
      this.liveBusInput = bus.input;
    }
    return this.liveBusInput ?? this.masterGain!;
  }

  /**
   * Pre-renders a built-in song into a seamless cached AudioBuffer via OfflineAudioContext.
   * Playback then uses a single AudioBufferSourceNode(loop=true) — virtually 0% CPU on phones.
   */
  private getOrRenderBuffer(trackId: BuiltInTrackId): Promise<AudioBuffer | null> {
    const cached = this.renderedBuffers.get(trackId);
    if (cached) return Promise.resolve(cached);

    const inflight = this.renderingPromises.get(trackId);
    if (inflight) return inflight;

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;

    if (!OfflineCtx) {
      return Promise.resolve(null);
    }

    const comp = COMPOSITIONS[trackId];
    const secPerBeat = 60 / comp.bpm;
    const loopDurSec = comp.totalBeats * secPerBeat;
    const tailSec = 1.05;
    const sampleRate = 44100;
    const totalFrames = Math.ceil((loopDurSec + tailSec) * sampleRate);

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const offline = new OfflineCtx(1, totalFrames, sampleRate);
        const bus = createWarmBus(offline);
        bus.output.connect(offline.destination);

        for (const ev of comp.events) {
          const when = ev.beat * secPerBeat;
          const dur = ev.dur * secPerBeat;
          ev.notes.forEach((midi, idx) => {
            scheduleInstrumentNote(
              offline,
              bus.input,
              comp.instrument,
              midi,
              when,
              dur,
              ev.vel,
              idx === 0
            );
          });
        }

        const rendered = await offline.startRendering();

        // Seamlessly fold the release tail back onto the start of the loop for zero-click looping
        const loopFrames = Math.floor(loopDurSec * sampleRate);
        const channel = rendered.getChannelData(0);
        const loopBuffer = this.ensureAudioContext().createBuffer(1, loopFrames, sampleRate);
        const out = loopBuffer.getChannelData(0);
        for (let i = 0; i < loopFrames; i += 1) {
          out[i] = channel[i];
        }
        const tailLen = Math.min(loopFrames, channel.length - loopFrames);
        for (let i = 0; i < tailLen; i += 1) {
          const fadeOut = 1 - i / tailLen;
          out[i] = Math.max(-0.98, Math.min(0.98, out[i] + channel[loopFrames + i] * fadeOut));
        }

        this.renderedBuffers.set(trackId, loopBuffer);
        return loopBuffer;
      } catch {
        return null;
      } finally {
        this.renderingPromises.delete(trackId);
      }
    })();

    this.renderingPromises.set(trackId, promise);
    return promise;
  }

  private startBufferPlayback(ctx: AudioContext, buffer: AudioBuffer) {
    this.stopBufferSource();
    this.stopSynthScheduler();
    if (!this.masterGain) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.masterGain);
    src.start(0);
    this.bufferSource = src;
  }

  private stopBufferSource() {
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {
        // Already stopped
      }
      this.bufferSource = null;
    }
  }

  private scheduleSynthLoop() {
    if (!this.wantPlaying || this.trackId === 'custom' || !this.ctx || this.bufferSource) return;
    const comp = COMPOSITIONS[this.trackId];
    const secPerBeat = 60 / comp.bpm;
    const loopDurSec = comp.totalBeats * secPerBeat;
    const now = this.ctx.currentTime;
    const lookAheadSec = 1.2;

    if (now - this.loopStartTime >= loopDurSec) {
      this.loopStartTime += loopDurSec;
      this.scheduledUntilBeat = -1;
    }

    const currentBeat = (now - this.loopStartTime) / secPerBeat;
    const targetBeat = (now + lookAheadSec - this.loopStartTime) / secPerBeat;
    const bus = this.ensureLiveBus(this.ctx);

    for (const ev of comp.events) {
      if (ev.beat > this.scheduledUntilBeat && ev.beat <= targetBeat) {
        const when = this.loopStartTime + ev.beat * secPerBeat;
        if (when >= now - 0.05) {
          ev.notes.forEach((midi, idx) => {
            scheduleInstrumentNote(
              this.ctx!,
              bus,
              comp.instrument,
              midi,
              Math.max(now, when),
              ev.dur * secPerBeat,
              ev.vel,
              idx === 0
            );
          });
        }
      }
    }

    if (targetBeat > comp.totalBeats) {
      const nextLoopStart = this.loopStartTime + loopDurSec;
      const overflowBeats = targetBeat - comp.totalBeats;
      for (const ev of comp.events) {
        if (ev.beat <= overflowBeats) {
          const when = nextLoopStart + ev.beat * secPerBeat;
          ev.notes.forEach((midi, idx) => {
            scheduleInstrumentNote(
              this.ctx!,
              bus,
              comp.instrument,
              midi,
              when,
              ev.dur * secPerBeat,
              ev.vel,
              idx === 0
            );
          });
        }
      }
      this.loopStartTime = nextLoopStart;
      this.scheduledUntilBeat = overflowBeats;
    } else {
      this.scheduledUntilBeat = Math.max(this.scheduledUntilBeat, currentBeat, targetBeat);
    }
  }

  private ensureCustomAudioEl(url?: string): HTMLAudioElement {
    if (!this.customAudioEl) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      el.addEventListener('playing', () => {
        if (this.trackId === 'custom') {
          this.isPlaying = true;
          this.autoplayBlocked = false;
          this.notify();
        }
      });
      el.addEventListener('pause', () => {
        if (this.trackId === 'custom' && !this.usingCustomBufferFallback) {
          this.isPlaying = false;
          this.notify();
        }
      });
      this.customAudioEl = el;
    }
    if (url && this.customAudioEl.src !== url) {
      this.customAudioEl.src = url;
    }
    return this.customAudioEl;
  }

  /**
   * Plays custom uploaded song via Web Audio API if HTMLAudioElement hits a mobile decode error.
   */
  private async tryPlayCustomViaWebAudio(gen: number): Promise<boolean> {
    if (!this.customRawBuffer && !this.customAudioBuffer) return false;
    try {
      const ctx = this.ensureAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      if (!this.customAudioBuffer && this.customRawBuffer) {
        const cloned = this.customRawBuffer.slice(0);
        this.customAudioBuffer = await ctx.decodeAudioData(cloned);
      }
      if (!this.customAudioBuffer || gen !== this.playGeneration || !this.wantPlaying) {
        return false;
      }
      this.stopCustomAudio();
      this.usingCustomBufferFallback = true;
      this.startBufferPlayback(ctx, this.customAudioBuffer);
      this.isPlaying = ctx.state === 'running';
      this.autoplayBlocked = ctx.state !== 'running';
      this.notify();
      return true;
    } catch {
      return false;
    }
  }

  private playCustomElementNow(gen: number) {
    if (!this.customAudioUrl) {
      // Still downloading from Firestore — wait cleanly, never fake isPlaying or fall back to piano
      this.isPlaying = false;
      this.notify();
      return;
    }

    const el = this.ensureCustomAudioEl(this.customAudioUrl);
    el.muted = false;
    el.volume = this.muted ? 0 : this.volume;
    this.usingCustomBufferFallback = false;

    const promise = el.play();
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => {
          if (gen !== this.playGeneration || !this.wantPlaying) {
            el.pause();
            return;
          }
          this.customElementUnlocked = true;
          this.isPlaying = true;
          this.autoplayBlocked = false;
          this.notify();
        })
        .catch((err: unknown) => {
          if (gen !== this.playGeneration) return;
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError') {
            this.isPlaying = false;
            this.autoplayBlocked = true;
            this.notify();
            return;
          }
          // Format/decode error on mobile Safari or Chrome — fall back seamlessly to Web Audio decoding
          void this.tryPlayCustomViaWebAudio(gen).then((ok) => {
            if (!ok && gen === this.playGeneration) {
              this.isPlaying = false;
              this.autoplayBlocked = true;
              this.notify();
            }
          });
        });
    }
  }

  /**
   * Unlocks BOTH Web Audio and HTMLAudioElement inside a direct user tap/click gesture.
   * Safe to call BEFORE the cloud song finishes downloading!
   */
  public startFromUserGesture(): boolean {
    this.wantPlaying = true;
    this.autoplayBlocked = false;
    return this.unlock();
  }

  public unlock(): boolean {
    if (!this.wantPlaying && !this.autoplayBlocked) {
      return false;
    }

    // 1. Always unlock Web AudioContext inside the tap gesture
    const ctx = this.ensureAudioContext();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    // 2. Always bless the persistent HTMLAudioElement on mobile Safari even before cloud MP3 arrives
    if (this.trackId === 'custom') {
      if (this.customAudioUrl) {
        this.wantPlaying = true;
        this.playGeneration += 1;
        this.playCustomElementNow(this.playGeneration);
        return true;
      }
      if (!this.customElementUnlocked) {
        const el = this.ensureCustomAudioEl();
        if (!el.src) {
          el.src = SILENT_WAV_DATA_URL;
        }
        el.muted = false;
        el.volume = 0;
        const p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.customElementUnlocked = true;
            // CRITICAL: Never pause if the real cloud song arrived while the silent prime was resolving!
            if (!this.customAudioUrl) {
              el.pause();
              el.volume = this.muted ? 0 : this.volume;
            }
          }).catch(() => {
            // Will retry on next user gesture
          });
        }
      }
      this.wantPlaying = true;
      return false;
    }

    if (!this.isPlaying) {
      this.play();
    }
    return this.isPlaying;
  }

  public play() {
    this.playGeneration += 1;
    const gen = this.playGeneration;
    this.wantPlaying = true;

    if (this.trackId === 'custom') {
      this.stopBufferSource();
      this.stopSynthScheduler();
      this.playCustomElementNow(gen);
      return;
    }

    this.stopCustomAudio();
    this.usingCustomBufferFallback = false;
    const ctx = this.ensureAudioContext();
    const builtInId = this.trackId;

    const cached = this.renderedBuffers.get(builtInId);
    if (cached) {
      this.startBufferPlayback(ctx, cached);
      this.isPlaying = ctx.state === 'running';
      this.autoplayBlocked = ctx.state !== 'running';
      this.notify();
      return;
    }

    this.notify();
    void this.getOrRenderBuffer(builtInId).then((buffer) => {
      if (!this.wantPlaying || gen !== this.playGeneration) return;
      if (buffer) {
        this.startBufferPlayback(ctx, buffer);
        this.isPlaying = ctx.state === 'running';
        this.autoplayBlocked = ctx.state !== 'running';
      } else {
        this.loopStartTime = ctx.currentTime + 0.05;
        this.scheduledUntilBeat = -1;
        this.scheduleSynthLoop();
        if (this.schedulerTimer === null) {
          this.schedulerTimer = window.setInterval(() => this.scheduleSynthLoop(), 250);
        }
        this.isPlaying = ctx.state === 'running';
        this.autoplayBlocked = ctx.state !== 'running';
      }
      this.notify();
    });
  }

  public setCustomAudioUrl(
    url: string,
    autoPlayIfActive = true,
    rawBuffer?: ArrayBuffer
  ) {
    if (
      this.customAudioUrl &&
      this.customAudioUrl !== url &&
      this.customAudioUrl.startsWith('blob:')
    ) {
      URL.revokeObjectURL(this.customAudioUrl);
    }
    this.customAudioUrl = url;
    this.customRawBuffer = rawBuffer ?? null;
    this.customAudioBuffer = null;
    this.usingCustomBufferFallback = false;

    const el = this.ensureCustomAudioEl(url);
    el.volume = this.muted ? 0 : this.volume;

    if (this.trackId === 'custom' && (this.wantPlaying || autoPlayIfActive)) {
      this.stopBufferSource();
      this.stopSynthScheduler();
      this.wantPlaying = true;
      this.playGeneration += 1;
      this.playCustomElementNow(this.playGeneration);
      return;
    }
    this.notify();
  }

  public pause() {
    this.playGeneration += 1;
    this.wantPlaying = false;
    this.isPlaying = false;
    this.autoplayBlocked = false;
    this.stopBufferSource();
    this.stopSynthScheduler();
    this.stopCustomAudio();
    this.usingCustomBufferFallback = false;
    this.notify();
  }

  public toggle() {
    if (this.isPlaying && !this.autoplayBlocked) {
      this.pause();
    } else {
      this.play();
    }
  }

  public setTrack(id: SongPresetId) {
    if (id === this.trackId) return;
    const shouldResume = this.wantPlaying || this.isPlaying;
    this.trackId = id;
    if (shouldResume) {
      this.pause();
      this.play();
    } else {
      this.notify();
    }
  }

  public setCustomAudioFile(file: File): string {
    const url = URL.createObjectURL(file);
    this.trackId = 'custom';
    void file.arrayBuffer().then((buf) => {
      this.customRawBuffer = buf;
      this.customAudioBuffer = null;
    }).catch(() => {});
    this.setCustomAudioUrl(url, true);
    return file.name;
  }

  public clearCustomAudio() {
    this.stopCustomAudio();
    this.stopBufferSource();
    this.stopSynthScheduler();
    if (this.customAudioUrl && this.customAudioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.customAudioUrl);
    }
    this.customAudioUrl = null;
    this.customRawBuffer = null;
    this.customAudioBuffer = null;
    this.usingCustomBufferFallback = false;
    if (this.customAudioEl) {
      this.customAudioEl.removeAttribute('src');
    }
    this.notify();
  }

  public hasCustomAudio(): boolean {
    return Boolean(this.customAudioUrl);
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    this.applyVolume();
    this.notify();
  }

  public toggleMute() {
    this.muted = !this.muted;
    this.applyVolume();
    this.notify();
  }

  private applyVolume() {
    const effective = this.muted ? 0 : this.volume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.03);
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = effective;
    }
  }

  private stopSynthScheduler() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private stopCustomAudio() {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
    }
  }

  public getState() {
    return {
      isPlaying: this.isPlaying,
      autoplayBlocked: this.autoplayBlocked,
      volume: this.volume,
      muted: this.muted,
      trackId: this.trackId,
      hasCustomAudio: this.hasCustomAudio(),
    };
  }

  public getVisualizerBars(barCount = 12): number[] {
    if (!this.isPlaying || this.muted) {
      return Array.from({ length: barCount }, () => 0.14);
    }
    const t = performance.now() / 240;
    return Array.from({ length: barCount }, (_, i) => {
      const wave = 0.45 + 0.35 * Math.sin(t + i * 0.72) * Math.cos(t * 0.5 + i * 0.3);
      return Math.max(0.18, Math.min(0.95, wave));
    });
  }

  public subscribe(listener: EngineStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const soundtrackEngine = new SoundtrackEngine();
