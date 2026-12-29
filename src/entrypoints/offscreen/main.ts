import type { OffscreenMessage, PauseChimeId, SoundPresetId } from '@/lib/types';

/**
 * Offscreen Document do Morary (Manifest V3) — Motor de Áudio v4 (Híbrido).
 *
 * - `rain`      → Gravação real em Domínio Público (`public/sounds/rain.ogg`).
 * - `breeze`    → Gravação real em Domínio Público (`public/sounds/breeze.ogg`)
 *                 em duas camadas defasadas + vento suave.
 * - `fireplace` → Gravação real em Domínio Público (`public/sounds/fireplace.ogg`).
 * - `ocean`     → Gravação real em Domínio Público (`public/sounds/ocean.ogg`).
 * - `brown`     → Síntese browniana estéreo verdadeira.
 * - `harmonic`  → Acorde musical quente Fmaj9/sus2 em estéreo.
 * - Chimes      → Toques curtinhos (~2s) para convite de pausa sem cortar o som ambiente.
 *
 * Todos funcionam 100% offline e continuam tocando com o painel fechado.
 */

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let activeCleanup: (() => void) | null = null;
let currentPreset: SoundPresetId | null = null;
let stopTimerId: number | null = null;
let chimeCloseTimerId: number | null = null;
let playbackToken = 0;

const decodedBufferCache = new Map<string, AudioBuffer>();

/**
 * Transforma qualquer gravação real em um loop 100% sem corte/salto.
 * Mistura os últimos `fadeSec` segundos com os primeiros `fadeSec` usando
 * curva equal-power (`sin`/`cos`) e normaliza suavemente pelo RMS.
 */
function makeBufferSeamless(
  ctx: AudioContext,
  decoded: AudioBuffer,
  fadeSec = 2.5,
  targetRms = 0.14,
): AudioBuffer {
  const numChannels = decoded.numberOfChannels;
  const sampleRate = decoded.sampleRate;
  const srcLen = decoded.length;
  const fadeSamples = Math.min(Math.floor(fadeSec * sampleRate), Math.floor(srcLen * 0.25));
  const loopLen = srcLen - fadeSamples;

  const seamless = ctx.createBuffer(numChannels, loopLen, sampleRate);

  let energySum = 0;
  let sampleCount = 0;

  for (let ch = 0; ch < numChannels; ch++) {
    const src = decoded.getChannelData(ch);
    const out = seamless.getChannelData(ch);

    // Crossfade equal-power entre o final e o início do áudio
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const gainIn = Math.sin((t * Math.PI) / 2);
      const gainOut = Math.cos((t * Math.PI) / 2);
      out[i] = src[i] * gainIn + src[loopLen + i] * gainOut;
    }

    for (let i = fadeSamples; i < loopLen; i++) {
      out[i] = src[i];
    }

    for (let i = 0; i < loopLen; i++) {
      energySum += out[i] * out[i];
    }
    sampleCount += loopLen;
  }

  // Normalização suave por RMS para equilibrar o volume percebido entre presets
  const rms = sampleCount > 0 ? Math.sqrt(energySum / sampleCount) : 0;
  if (rms > 0.0001) {
    let gainScale = targetRms / rms;
    // Evita distorção/clipping caso a gravação tenha picos altos
    let peak = 0;
    for (let ch = 0; ch < numChannels; ch++) {
      const out = seamless.getChannelData(ch);
      for (let i = 0; i < loopLen; i++) {
        const a = Math.abs(out[i]);
        if (a > peak) peak = a;
      }
    }
    if (peak * gainScale > 0.88) {
      gainScale = 0.88 / peak;
    }

    for (let ch = 0; ch < numChannels; ch++) {
      const out = seamless.getChannelData(ch);
      for (let i = 0; i < loopLen; i++) {
        out[i] *= gainScale;
      }
    }
  }

  return seamless;
}

async function loadRealSoundBuffer(
  ctx: AudioContext,
  relativePath: string,
  targetRms: number,
): Promise<AudioBuffer> {
  const cached = decodedBufferCache.get(relativePath);
  if (cached) return cached;

  const url = chrome.runtime.getURL(relativePath);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Falha ao carregar ${relativePath}: HTTP ${response.status}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuffer);
  const seamless = makeBufferSeamless(ctx, decoded, 2.5, targetRms);
  decodedBufferCache.set(relativePath, seamless);
  return seamless;
}

/** Cria buffer estéreo de ruído macio (brown ou warm) sem emendas para loop infinito. */
function createSeamlessBrownBuffer(
  ctx: AudioContext,
  durationSeconds = 10,
  warmMix = 0,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const fadeSamples = Math.floor(sampleRate * 0.6);
  const loopLength = Math.floor(sampleRate * durationSeconds);
  const totalLength = loopLength + fadeSamples;

  const buffer = ctx.createBuffer(2, loopLength, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(totalLength);
    let lastOut = 0;
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < totalLength; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      if (warmMix > 0) {
        b0 = 0.996 * b0 + white * 0.03;
        b1 = 0.98 * b1 + white * 0.04;
        const pink = (b0 + b1) * 0.45;
        raw[i] = lastOut * (1 - warmMix) + pink * warmMix;
      } else {
        raw[i] = lastOut;
      }
    }

    const out = buffer.getChannelData(ch);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      out[i] = raw[i] * Math.sin((t * Math.PI) / 2) + raw[loopLength + i] * Math.cos((t * Math.PI) / 2);
    }
    for (let i = fadeSamples; i < loopLength; i++) {
      out[i] = raw[i];
    }

    let mean = 0;
    for (let i = 0; i < loopLength; i++) mean += out[i];
    mean /= loopLength;

    let maxAbs = 0;
    for (let i = 0; i < loopLength; i++) {
      out[i] -= mean;
      const a = Math.abs(out[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = maxAbs > 0.0001 ? 0.72 / maxAbs : 1;
    for (let i = 0; i < loopLength; i++) out[i] *= scale;
  }

  return buffer;
}

async function buildPresetGraph(
  ctx: AudioContext,
  preset: SoundPresetId,
  destination: AudioNode,
  token: number,
): Promise<(() => void) | null> {
  const stoppers: Array<() => void> = [];
  const nodesToDisconnect: AudioNode[] = [];

  const track = <T extends AudioNode>(node: T): T => {
    nodesToDisconnect.push(node);
    return node;
  };

  if (preset === 'rain') {
    const buffer = await loadRealSoundBuffer(ctx, 'sounds/rain.ogg', 0.16);
    if (token !== playbackToken || ctx.state === 'closed') return null;

    const src = track(ctx.createBufferSource());
    src.buffer = buffer;
    src.loop = true;

    // Suaviza só o extremo agudo para máximo conforto em uso prolongado
    const gentleLp = track(ctx.createBiquadFilter());
    gentleLp.type = 'lowpass';
    gentleLp.frequency.value = 9500;

    const gain = track(ctx.createGain());
    gain.gain.value = 0.95;

    src.connect(gentleLp);
    gentleLp.connect(gain);
    gain.connect(destination);

    src.start();
    stoppers.push(() => src.stop());
  } else if (preset === 'breeze') {
    // Duas camadas defasadas da gravação real (`breeze.ogg`) para que o canto dos
    // passarinhos fique mais frequente (~a cada 14s em vez de ~30s) e com largura estéreo.
    const buffer = await loadRealSoundBuffer(ctx, 'sounds/breeze.ogg', 0.22);
    if (token !== playbackToken || ctx.state === 'closed') return null;

    // Barramento compartilhado para modelar o timbre dos passarinhos com conforto
    const birdPresence = track(ctx.createBiquadFilter());
    birdPresence.type = 'peaking';
    birdPresence.frequency.value = 3200;
    birdPresence.Q.value = 0.85;
    birdPresence.gain.value = 4.0;

    const birdLp = track(ctx.createBiquadFilter());
    birdLp.type = 'lowpass';
    birdLp.frequency.value = 6800;
    birdLp.Q.value = 0.5;

    const birdMasterGain = track(ctx.createGain());
    birdMasterGain.gain.value = 1.12;

    birdPresence.connect(birdLp);
    birdLp.connect(birdMasterGain);
    birdMasterGain.connect(destination);

    // Camada A: gravação principal à esquerda, cortando o ronco grave do microfone
    const birdSrcA = track(ctx.createBufferSource());
    birdSrcA.buffer = buffer;
    birdSrcA.loop = true;
    birdSrcA.loopStart = 0;
    birdSrcA.loopEnd = buffer.duration;

    const birdHpA = track(ctx.createBiquadFilter());
    birdHpA.type = 'highpass';
    birdHpA.frequency.value = 520;
    birdHpA.Q.value = 0.6;

    const birdGainA = track(ctx.createGain());
    birdGainA.gain.value = 1.15;

    const birdPanA = track(ctx.createStereoPanner());
    birdPanA.pan.value = -0.22;

    birdSrcA.connect(birdHpA);
    birdHpA.connect(birdGainA);
    birdGainA.connect(birdPanA);
    birdPanA.connect(birdPresence);

    // Camada B: mesma gravação defasada em ~54% do loop, à direita e bem filtrada
    // para trazer os passarinhos sem dobrar o ruído grave/médio do ambiente
    const birdSrcB = track(ctx.createBufferSource());
    birdSrcB.buffer = buffer;
    birdSrcB.loop = true;
    birdSrcB.loopStart = 0;
    birdSrcB.loopEnd = buffer.duration;

    const birdHpB = track(ctx.createBiquadFilter());
    birdHpB.type = 'highpass';
    birdHpB.frequency.value = 1150;
    birdHpB.Q.value = 0.7;

    const birdGainB = track(ctx.createGain());
    birdGainB.gain.value = 1.05;

    const birdPanB = track(ctx.createStereoPanner());
    birdPanB.pan.value = 0.26;

    birdSrcB.connect(birdHpB);
    birdHpB.connect(birdGainB);
    birdGainB.connect(birdPanB);
    birdPanB.connect(birdPresence);

    // Camada de vento bem mais suave e delicada (~9 dB abaixo da versão anterior)
    const windSrc = track(ctx.createBufferSource());
    windSrc.buffer = createSeamlessBrownBuffer(ctx, 12, 0.12);
    windSrc.loop = true;

    const windHp = track(ctx.createBiquadFilter());
    windHp.type = 'highpass';
    windHp.frequency.value = 110;

    const windBp = track(ctx.createBiquadFilter());
    windBp.type = 'bandpass';
    windBp.frequency.value = 230;
    windBp.Q.value = 0.55;

    const windLp = track(ctx.createBiquadFilter());
    windLp.type = 'lowpass';
    windLp.frequency.value = 390;

    // Oscilação bem leve (entre 0.06 e 0.14) para não abafar os passarinhos
    const windGain = track(ctx.createGain());
    windGain.gain.value = 0.1;

    const lfoVol = track(ctx.createOscillator());
    const lfoVolDepth = track(ctx.createGain());
    lfoVol.frequency.value = 0.042;
    lfoVolDepth.gain.value = 0.04;
    lfoVol.connect(lfoVolDepth);
    lfoVolDepth.connect(windGain.gain);

    const lfoFreq = track(ctx.createOscillator());
    const lfoFreqDepth = track(ctx.createGain());
    lfoFreq.frequency.value = 0.03;
    lfoFreqDepth.gain.value = 50;
    lfoFreq.connect(lfoFreqDepth);
    lfoFreqDepth.connect(windBp.frequency);

    windSrc.connect(windHp);
    windHp.connect(windBp);
    windBp.connect(windLp);
    windLp.connect(windGain);
    windGain.connect(destination);

    const offsetB = buffer.duration > 2 ? buffer.duration * 0.54 : 0;
    birdSrcA.start(0, 0);
    birdSrcB.start(0, offsetB);
    windSrc.start();
    lfoVol.start();
    lfoFreq.start();
    stoppers.push(() => {
      birdSrcA.stop();
      birdSrcB.stop();
      windSrc.stop();
      lfoVol.stop();
      lfoFreq.stop();
    });
  } else if (preset === 'fireplace') {
    const buffer = await loadRealSoundBuffer(ctx, 'sounds/fireplace.ogg', 0.16);
    if (token !== playbackToken || ctx.state === 'closed') return null;

    const src = track(ctx.createBufferSource());
    src.buffer = buffer;
    src.loop = true;

    const hp = track(ctx.createBiquadFilter());
    hp.type = 'highpass';
    hp.frequency.value = 75;

    const lp = track(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.value = 7200;

    const gain = track(ctx.createGain());
    gain.gain.value = 0.95;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(destination);

    src.start();
    stoppers.push(() => src.stop());
  } else if (preset === 'ocean') {
    const buffer = await loadRealSoundBuffer(ctx, 'sounds/ocean.ogg', 0.16);
    if (token !== playbackToken || ctx.state === 'closed') return null;

    const src = track(ctx.createBufferSource());
    src.buffer = buffer;
    src.loop = true;

    const hp = track(ctx.createBiquadFilter());
    hp.type = 'highpass';
    hp.frequency.value = 95;

    const lp = track(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.value = 5800;

    const gain = track(ctx.createGain());
    gain.gain.value = 0.95;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(destination);

    src.start();
    stoppers.push(() => src.stop());
  } else if (preset === 'brown') {
    // Ruído marrom estéreo verdadeiro: bem grave, macio e aveludado
    const src = track(ctx.createBufferSource());
    src.buffer = createSeamlessBrownBuffer(ctx, 10);
    src.loop = true;

    const hp = track(ctx.createBiquadFilter());
    hp.type = 'highpass';
    hp.frequency.value = 35;

    const lp = track(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.5;

    const warmth = track(ctx.createBiquadFilter());
    warmth.type = 'lowshelf';
    warmth.frequency.value = 130;
    warmth.gain.value = 3;

    const gain = track(ctx.createGain());
    gain.gain.value = 0.9;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(warmth);
    warmth.connect(gain);
    gain.connect(destination);

    src.start();
    stoppers.push(() => src.stop());
  } else {
    // Acorde quente Fmaj9/sus2 estéreo com leve detune e respiração bem lenta
    const voices: Array<{ freq: number; pan: number; gain: number; type: OscillatorType }> = [
      { freq: 87.31, pan: 0, gain: 0.42, type: 'sine' },
      { freq: 130.81, pan: -0.35, gain: 0.24, type: 'triangle' },
      { freq: 131.12, pan: 0.35, gain: 0.18, type: 'sine' },
      { freq: 196.0, pan: -0.5, gain: 0.18, type: 'triangle' },
      { freq: 220.0, pan: 0.5, gain: 0.16, type: 'sine' },
    ];

    const lp = track(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.value = 360;
    lp.Q.value = 0.6;

    const lfo = track(ctx.createOscillator());
    const lfoDepth = track(ctx.createGain());
    lfo.frequency.value = 0.045;
    lfoDepth.gain.value = 110;
    lfo.connect(lfoDepth);
    lfoDepth.connect(lp.frequency);

    const chordGain = track(ctx.createGain());
    chordGain.gain.value = 0.32;
    lp.connect(chordGain);
    chordGain.connect(destination);

    const oscs = voices.map((voice) => {
      const osc = track(ctx.createOscillator());
      osc.type = voice.type;
      osc.frequency.value = voice.freq;

      const g = track(ctx.createGain());
      g.gain.value = voice.gain;

      const pan = track(ctx.createStereoPanner());
      pan.pan.value = voice.pan;

      osc.connect(g);
      g.connect(pan);
      pan.connect(lp);
      osc.start();
      return osc;
    });

    lfo.start();
    stoppers.push(() => {
      oscs.forEach((o) => o.stop());
      lfo.stop();
    });
  }

  return () => {
    for (const stop of stoppers) {
      try {
        stop();
      } catch {
        // Já encerrado
      }
    }
    for (const node of nodesToDisconnect) {
      try {
        node.disconnect();
      } catch {
        // Já desconectado
      }
    }
  };
}

function clampVolume(value: number): number {
  return Math.max(0, Math.min(1, value));
}

async function startPlayback(preset: SoundPresetId, volume: number): Promise<void> {
  const token = ++playbackToken;

  if (stopTimerId !== null) {
    window.clearTimeout(stopTimerId);
    stopTimerId = null;
  }
  if (chimeCloseTimerId !== null) {
    window.clearTimeout(chimeCloseTimerId);
    chimeCloseTimerId = null;
  }

  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(audioCtx.destination);
  }

  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  if (token !== playbackToken) return;

  const targetGain = clampVolume(volume) * 0.8;

  if (currentPreset === preset && activeCleanup && masterGain) {
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(Math.max(0.0001, targetGain), now, 0.2);
    return;
  }

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  if (!masterGain) return;

  const cleanup = await buildPresetGraph(audioCtx, preset, masterGain, token);
  if (!cleanup || token !== playbackToken || !audioCtx || !masterGain) {
    cleanup?.();
    return;
  }

  activeCleanup = cleanup;
  currentPreset = preset;

  const now = audioCtx.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(0.0001, now);
  // Fade-in acolhedor (0.9s)
  masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 0.9);
}

function setVolume(volume: number): void {
  if (!audioCtx || !masterGain || audioCtx.state === 'closed') return;
  const targetGain = clampVolume(volume) * 0.8;
  const now = audioCtx.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setTargetAtTime(Math.max(0.0001, targetGain), now, 0.15);
}

function stopWithFadeAndClose(): void {
  playbackToken++;

  if (!audioCtx || !masterGain || audioCtx.state === 'closed') {
    window.close();
    return;
  }

  const now = audioCtx.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
  masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

  if (stopTimerId !== null) window.clearTimeout(stopTimerId);
  stopTimerId = window.setTimeout(() => {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
    currentPreset = null;
    if (audioCtx && audioCtx.state !== 'closed') {
      void audioCtx.close().finally(() => window.close());
    } else {
      window.close();
    }
  }, 1500);
}

async function playChime(
  chime: Exclude<PauseChimeId, 'none'>,
  volume: number,
): Promise<void> {
  if (chimeCloseTimerId !== null) {
    window.clearTimeout(chimeCloseTimerId);
    chimeCloseTimerId = null;
  }
  if (stopTimerId !== null) {
    window.clearTimeout(stopTimerId);
    stopTimerId = null;
  }

  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(audioCtx.destination);
  }

  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const ctx = audioCtx;
  if (ctx.state === 'closed') return;

  // Canal separado do masterGain para nunca interromper um som ambiente ativo
  const chimeGain = ctx.createGain();
  chimeGain.gain.value = clampVolume(volume);
  chimeGain.connect(ctx.destination);

  const now = ctx.currentTime;
  let durationMs = 2400;

  if (chime === 'bell') {
    const partials: Array<{ freq: number; amp: number; decay: number }> = [
      { freq: 528.0, amp: 0.72, decay: 2.2 },
      { freq: 1056.0, amp: 0.25, decay: 1.5 },
      { freq: 1584.0, amp: 0.08, decay: 1.0 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(chimeGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    }
    durationMs = 2400;
  } else if (chime === 'kalimba') {
    const notes = [587.33, 739.99, 880.0];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    lp.connect(chimeGain);

    notes.forEach((freq, idx) => {
      const startAt = now + idx * 0.15;
      const sine = ctx.createOscillator();
      const tri = ctx.createOscillator();
      const g = ctx.createGain();
      const triG = ctx.createGain();
      sine.type = 'sine';
      tri.type = 'triangle';
      sine.frequency.setValueAtTime(freq, startAt);
      tri.frequency.setValueAtTime(freq, startAt);
      triG.gain.value = 0.25;
      g.gain.setValueAtTime(0.0001, startAt);
      g.gain.linearRampToValueAtTime(0.65, startAt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.65);
      sine.connect(g);
      tri.connect(triG);
      triG.connect(g);
      g.connect(lp);
      sine.start(startAt);
      tri.start(startAt);
      sine.stop(startAt + 0.72);
      tri.stop(startAt + 0.72);
    });
    durationMs = 1500;
  } else if (chime === 'harp') {
    const notes = [349.23, 440.0, 523.25, 783.99];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    lp.connect(chimeGain);

    notes.forEach((freq, idx) => {
      const startAt = now + idx * 0.11;
      const sine = ctx.createOscillator();
      const tri = ctx.createOscillator();
      const g = ctx.createGain();
      const triG = ctx.createGain();
      sine.type = 'sine';
      tri.type = 'triangle';
      sine.frequency.setValueAtTime(freq, startAt);
      tri.frequency.setValueAtTime(freq, startAt);
      triG.gain.value = 0.28;
      g.gain.setValueAtTime(0.0001, startAt);
      g.gain.linearRampToValueAtTime(0.45, startAt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, startAt + 1.4);
      sine.connect(g);
      tri.connect(triG);
      triG.connect(g);
      g.connect(lp);
      sine.start(startAt);
      tri.start(startAt);
      sine.stop(startAt + 1.48);
      tri.stop(startAt + 1.48);
    });
    durationMs = 2100;
  } else if (chime === 'bird') {
    const buffer = await loadRealSoundBuffer(ctx, 'sounds/breeze.ogg', 0.22);
    if (!audioCtx || audioCtx.state === 'closed') return;
    const t0 = audioCtx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 950;
    hp.Q.value = 0.7;

    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3200;
    presence.Q.value = 0.85;
    presence.gain.value = 4.0;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6800;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(1.4, t0 + 0.15);
    env.gain.setValueAtTime(1.4, t0 + 1.75);
    env.gain.linearRampToValueAtTime(0.0001, t0 + 2.2);

    src.connect(hp);
    hp.connect(presence);
    presence.connect(lp);
    lp.connect(env);
    env.connect(chimeGain);

    src.start(t0, Math.min(0.2, Math.max(0, buffer.duration - 2.3)), 2.2);
    durationMs = 2500;
  }

  // Fecha o offscreen automaticamente se não houver som ambiente tocando
  if (!activeCleanup && currentPreset === null) {
    chimeCloseTimerId = window.setTimeout(() => {
      chimeCloseTimerId = null;
      if (!activeCleanup && currentPreset === null) {
        if (audioCtx && audioCtx.state !== 'closed') {
          void audioCtx.close().finally(() => window.close());
        } else {
          window.close();
        }
      }
    }, durationMs + 700);
  }
}

chrome.runtime.onMessage.addListener((message: unknown) => {
  if (!message || typeof message !== 'object') return;
  const msg = message as OffscreenMessage;
  if (msg.target !== 'offscreen') return;

  if (msg.type === 'OFFSCREEN_PLAY') {
    void startPlayback(msg.preset, msg.volume);
  } else if (msg.type === 'OFFSCREEN_VOLUME') {
    setVolume(msg.volume);
  } else if (msg.type === 'OFFSCREEN_STOP') {
    stopWithFadeAndClose();
  } else if (msg.type === 'OFFSCREEN_CHIME') {
    void playChime(msg.chime, msg.volume);
  }
});

// Avisa o Service Worker que o offscreen está pronto para receber áudio.
// (No Manifest V3, Offscreen Documents só têm acesso a `chrome.runtime`, não a `chrome.storage`.)
void chrome.runtime.sendMessage({ type: 'OFFSCREEN_READY' }).catch(() => {});
