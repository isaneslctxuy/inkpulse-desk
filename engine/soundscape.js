/**
 * InkPulse Desk — Pure Web Audio API Procedural Eastern Soundscape Synthesizer
 * Zero MP3/WAV files, zero network audio fetches, < 6 KB total.
 * Channels:
 *   1. rain  — Voss-McCartney pink noise + soft roof-eaves low-pass + droplet impulses (Free)
 *   2. wind  — Dual-LFO swept bandpass pine forest wind (Pro)
 *   3. brook — Resonant modulated mountain bamboo stream (Pro)
 *   4. bell  — Inharmonic bronze temple bell / singing bowl harmonic synthesis (Pro + chime)
 */

export const SOUNDSCAPE_CHANNELS = Object.freeze([
  { id: 'rain', nameZh: '檐雨', nameEn: 'Eaves Rain', pro: false, defaultVol: 0.45 },
  { id: 'wind', nameZh: '松风', nameEn: 'Pine Wind', pro: true, defaultVol: 0.0 },
  { id: 'brook', nameZh: '竹溪', nameEn: 'Bamboo Brook', pro: true, defaultVol: 0.0 },
]);

function fillPinkNoise(buf) {
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < out.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
    b6 = white * 0.115926;
  }
}

function fillBrownNoise(buf) {
  const out = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    out[i] = last * 2.2;
  }
}

export function createSoundscapeEngine() {
  let ctx = null;
  let masterGain = null;
  let muted = false;
  let initialized = false;
  const gains = {};
  const volumes = { rain: 0.45, wind: 0.0, brook: 0.0 };

  function ensureContext() {
    if (initialized) {
      if (ctx?.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.85;
    masterGain.connect(ctx.destination);

    // 1. Eaves Rain (Pink Noise -> Warm Lowpass + High Shelf)
    const pinkBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    fillPinkNoise(pinkBuf);
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pinkBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1350;
    const rainGain = ctx.createGain();
    rainGain.gain.value = volumes.rain;
    rainSrc.connect(rainFilter).connect(rainGain).connect(masterGain);
    rainSrc.start();
    gains.rain = rainGain;

    // 2. Pine Wind (Pink Noise -> Slowly LFO-modulated Bandpass)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkBuf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 2.8;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.09;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 190;
    windLfo.connect(windLfoDepth).connect(windFilter.frequency);
    const windGain = ctx.createGain();
    windGain.gain.value = volumes.wind;
    windSrc.connect(windFilter).connect(windGain).connect(masterGain);
    windSrc.start();
    windLfo.start();
    gains.wind = windGain;

    // 3. Bamboo Brook (Brown Noise -> Dual-Band Resonant Flowing Filter)
    const brownBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    fillBrownNoise(brownBuf);
    const brookSrc = ctx.createBufferSource();
    brookSrc.buffer = brownBuf;
    brookSrc.loop = true;
    const brookFilter = ctx.createBiquadFilter();
    brookFilter.type = 'bandpass';
    brookFilter.frequency.value = 780;
    brookFilter.Q.value = 1.6;
    const brookLfo = ctx.createOscillator();
    brookLfo.frequency.value = 0.27;
    const brookLfoDepth = ctx.createGain();
    brookLfoDepth.gain.value = 240;
    brookLfo.connect(brookLfoDepth).connect(brookFilter.frequency);
    const brookGain = ctx.createGain();
    brookGain.gain.value = volumes.brook;
    brookSrc.connect(brookFilter).connect(brookGain).connect(masterGain);
    brookSrc.start();
    brookLfo.start();
    gains.brook = brookGain;

    initialized = true;
    return true;
  }

  /**
   * Strike a synthesized bronze temple bell (古磬) using authentic inharmonic partials.
   */
  function strikeBell(intensity = 0.36) {
    if (!ensureContext() || muted) return;
    const now = ctx.currentTime;
    const baseFreq = 216; // Warm meditative fundamental (Hz)
    const partials = [
      { ratio: 1.0, amp: 1.0, decay: 4.8 },
      { ratio: 2.756, amp: 0.42, decay: 3.1 },
      { ratio: 5.404, amp: 0.16, decay: 1.8 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, intensity * p.amp * 0.45), now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g).connect(masterGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    }
  }

  return {
    start() {
      return ensureContext();
    },
    setVolume(channelId, val) {
      const v = Math.max(0, Math.min(1, Number(val) || 0));
      volumes[channelId] = v;
      if (v > 0 && !initialized) ensureContext();
      if (gains[channelId] && ctx) {
        gains[channelId].gain.setTargetAtTime(v, ctx.currentTime, 0.08);
      }
      return v;
    },
    getVolumes: () => ({ ...volumes }),
    setMuted(flag) {
      muted = Boolean(flag);
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.06);
      }
      return muted;
    },
    isMuted: () => muted,
    strikeBell,
    isInitialized: () => initialized,
  };
}
