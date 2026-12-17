// Motor de diseño sonoro corporativo sintetizado en alta resolución (Web Audio API)
// Sincronizado cuadro a cuadro con la animación del logo Arco Iris Maquiservicios

function createImpulseResponse(ctx: AudioContext, duration = 2.4, decay = 2.6): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let prev = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      // Ruido blanco suavizado con filtro paso-bajo progresivo (emula absorción acústica cálida)
      const white = Math.random() * 2 - 1;
      const damp = 0.28 + 0.55 * (1 - t);
      prev = prev + damp * (white - prev);
      data[i] = prev * env * 0.5;
    }
  }
  return impulse;
}

export function playIntroSound(): () => void {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  const ctx = new AudioCtx();
  let disposed = false;

  const schedule = () => {
    if (disposed) return;
    const now = ctx.currentTime + 0.04;

    // Cadena maestra: Compresor suave + ganancia maestra + reverb estéreo cálida
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.72, now);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(3, now);
    compressor.attack.setValueAtTime(0.008, now);
    compressor.release.setValueAtTime(0.22, now);

    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 2.5, 2.7);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.36, now);

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.82, now);

    dryGain.connect(compressor);
    convolver.connect(wetGain);
    wetGain.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);

    const connectBus = (node: AudioNode, reverbSend = 0.65) => {
      node.connect(dryGain);
      const send = ctx.createGain();
      send.gain.value = reverbSend;
      node.connect(send);
      send.connect(convolver);
    };

    // 1. Fase 1 (0.18s, 0.29s, 0.40s): 3 pulsos armónicos cálidos sincronizados con las 3 barras grises
    const chevronNotes = [
      { freq: 293.66, time: 0.18, pan: -0.28, vol: 0.11 }, // D4
      { freq: 369.99, time: 0.29, pan: -0.17, vol: 0.12 }, // F#4
      { freq: 440.00, time: 0.40, pan: -0.06, vol: 0.13 }, // A4
    ];

    for (const n of chevronNotes) {
      const t0 = now + n.time;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      const panner = ctx.createStereoPanner();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t0);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(n.freq * 2, t0);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.18, t0);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, t0);
      filter.frequency.exponentialRampToValueAtTime(650, t0 + 0.35);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(n.vol, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);

      panner.pan.setValueAtTime(n.pan, t0);

      osc.connect(filter);
      overtone.connect(overtoneGain);
      overtoneGain.connect(filter);
      filter.connect(env);
      env.connect(panner);
      connectBus(panner, 0.45);

      osc.start(t0);
      overtone.start(t0);
      osc.stop(t0 + 0.46);
      overtone.stop(t0 + 0.46);
    }

    // 2. Fase 2 (0.54s - 1.72s): Brisa espacial estéreo siguiendo el trazo del arco iris de izquierda a derecha
    {
      const tStart = now + 0.52;
      const dur = 1.22;
      const noiseLen = Math.floor(ctx.sampleRate * dur);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < noiseLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        ch[i] = (b0 + b1 + b2 + w * 0.018) * 1.4;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(3.0, tStart);
      bp.frequency.setValueAtTime(360, tStart);
      bp.frequency.exponentialRampToValueAtTime(1650, tStart + 0.58);
      bp.frequency.exponentialRampToValueAtTime(680, tStart + dur);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, tStart);
      env.gain.linearRampToValueAtTime(0.055, tStart + 0.42);
      env.gain.exponentialRampToValueAtTime(0.0001, tStart + dur);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(-0.32, tStart);
      panner.pan.linearRampToValueAtTime(0.36, tStart + dur);

      noiseSrc.connect(bp);
      bp.connect(env);
      env.connect(panner);
      connectBus(panner, 0.75);

      noiseSrc.start(tStart);
      noiseSrc.stop(tStart + dur + 0.05);
    }

    // 3. Fase 2 y 3 (0.58s - 3.20s): Pad cálido Dmaj9 + arpegio cristalino luminoso
    const padFreqs = [
      { freq: 146.83, detune: -4, pan: -0.2, vol: 0.12 }, // D3
      { freq: 220.00, detune: 4,  pan: 0.2,  vol: 0.09 }, // A3
      { freq: 293.66, detune: -2, pan: 0.0,  vol: 0.08 }, // D4
    ];

    for (const p of padFreqs) {
      const t0 = now + 0.58;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.freq, t0);
      osc.detune.setValueAtTime(p.detune, t0);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, t0);
      lp.frequency.exponentialRampToValueAtTime(1050, t0 + 0.75);
      lp.frequency.exponentialRampToValueAtTime(420, t0 + 2.65);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(p.vol, t0 + 0.62);
      env.gain.setValueAtTime(p.vol * 0.92, t0 + 1.25);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.85);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(p.pan, t0);

      osc.connect(lp);
      lp.connect(env);
      env.connect(panner);
      connectBus(panner, 0.85);

      osc.start(t0);
      osc.stop(t0 + 2.9);
    }

    // Acorde cristalino luminoso sincronizado con el despliegue del arco y aparición de ARCO IRIS
    const bellNotes = [
      { freq: 440.00, time: 0.64, pan: -0.15, vol: 0.095, dur: 1.9 }, // A4
      { freq: 554.37, time: 0.78, pan: 0.05,  vol: 0.090, dur: 1.9 }, // C#5
      { freq: 659.25, time: 0.94, pan: 0.18,  vol: 0.088, dur: 2.0 }, // E5
      { freq: 739.99, time: 1.12, pan: -0.10, vol: 0.082, dur: 2.0 }, // F#5
      { freq: 880.00, time: 1.32, pan: 0.14,  vol: 0.075, dur: 2.1 }, // A5 (ARCO IRIS entra)
      { freq: 1174.66, time: 1.62, pan: 0.0,  vol: 0.058, dur: 2.2 }, // D6 (MAQUISERVICIOS resuelve)
    ];

    for (const b of bellNotes) {
      const t0 = now + b.time;
      const fundamental = ctx.createOscillator();
      const shimmer = ctx.createOscillator();

      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(b.freq, t0);

      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(b.freq * 2, t0);

      const shimmerEnv = ctx.createGain();
      shimmerEnv.gain.setValueAtTime(0.0001, t0);
      shimmerEnv.gain.linearRampToValueAtTime(b.vol * 0.22, t0 + 0.01);
      shimmerEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(b.vol, t0 + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + b.dur);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(b.pan, t0);

      fundamental.connect(env);
      shimmer.connect(shimmerEnv);
      shimmerEnv.connect(panner);
      env.connect(panner);
      connectBus(panner, 0.9);

      fundamental.start(t0);
      shimmer.start(t0);
      fundamental.stop(t0 + b.dur + 0.05);
      shimmer.stop(t0 + 0.35);
    }
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(schedule).catch(() => {});
  } else {
    schedule();
  }

  return () => {
    disposed = true;
    if (ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
  };
}
