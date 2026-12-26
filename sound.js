// Key sound modelled on a smooth linear switch (Tealios V2 style): no sharp click, a soft deep "thock"
let thockNoise = null;

playClick = (deep) => {
  if (!soundOn) return;
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();
    if (!thockNoise) {
      thockNoise = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.06), audioCtx.sampleRate);
      const data = thockNoise.getChannelData(0);
      // noise that dies away quickly, like the keycap landing
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.007));
    }
    const t = audioCtx.currentTime;
    const pitch = (0.94 + Math.random() * 0.12) * (deep ? 0.75 : 1); // space and backspace are deeper

    const burst = (type, frequency, q, volume) => {
      const source = audioCtx.createBufferSource();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      source.buffer = thockNoise;
      filter.type = type;
      filter.frequency.value = frequency * pitch;
      filter.Q.value = q;
      gain.gain.value = volume;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      source.start(t);
    };
    burst("lowpass", 900, 0.7, 0.9);    // the body of the thock
    burst("bandpass", 2200, 1.5, 0.25); // a little top end so it stays crisp

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.setValueAtTime(210 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(110 * pitch, t + 0.04);
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  } catch (error) { /* sound is optional, never break typing */ }
};