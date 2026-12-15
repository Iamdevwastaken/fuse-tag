// Small synthesized sound effects, so there are no audio files to load.
(function () {
  const Tag = (globalThis.Tag = globalThis.Tag || {});
  let ac = null;
  Tag.muted = false;
  Tag.unlockAudio = () => { try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch { /* no sound available */ } };

  function tone(from, to, dur, type = 'square', vol = 0.05, delay = 0) {
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol, freq) {
    const n = ac.sampleRate * dur, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start();
  }
  const FX = {
    jump: () => tone(280, 520, 0.1, 'triangle', 0.06), jump2: () => tone(420, 760, 0.1, 'triangle', 0.06), walljump: () => tone(340, 620, 0.1, 'triangle', 0.06),
    dash: () => noise(0.16, 0.12, 2600), bounce: () => tone(200, 900, 0.22, 'sine', 0.1), teleport: () => tone(900, 250, 0.22, 'sine', 0.08),
    burn: () => { noise(0.3, 0.2, 1400); tone(500, 160, 0.2, 'sawtooth', 0.04); }, crumble: () => noise(0.25, 0.14, 500),
    tag: () => { tone(220, 110, 0.18, 'square', 0.08); tone(660, 880, 0.12, 'square', 0.05, 0.06); }, block: () => tone(1200, 700, 0.2, 'triangle', 0.1),
    power: () => [520, 660, 880].forEach((f, i) => tone(f, f, 0.09, 'square', 0.04, i * 0.06)), switch: () => tone(300, 600, 0.15, 'square', 0.05),
    pop: () => tone(900, 1500, 0.09, 'sine', 0.1),
    tick: () => tone(1000, 1000, 0.05, 'square', 0.05), go: () => tone(700, 1000, 0.25, 'square', 0.05),
    boom: () => { noise(0.8, 0.5, 900); tone(160, 35, 0.7, 'sine', 0.3); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, 'square', 0.05, i * 0.12)),
  };
  Tag.sound = (type) => { if (ac && ac.state === 'running' && !Tag.muted && FX[type]) FX[type](); };
})();
