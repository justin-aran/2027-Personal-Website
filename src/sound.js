// Every sound is synthesised here; there are no audio files.
// Nothing plays until the visitor presses the sound button, and the choice is remembered.
const NOTES = [0, 2, 4, 7, 9]; // pentatonic, so any two stops sound right together
const hz = (n) => 220 * 2 ** (n / 12);
const ROOMS = { // two low tones each, and how bright they are
  day: [98, 146.8, 500], laser: [63.3, 95, 300], dark: [55, 58.3, 220], end: [110, 164.8, 620],
};

export function sound(button) {
  let ctx, out, hall, wind, windTone, windPan, drones, on = false, room = '', last = 0;
  const label = button.querySelector('span');

  function build() {
    ctx = new AudioContext();
    const limit = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 8 });
    out = new GainNode(ctx, { gain: 0 }); out.connect(limit).connect(ctx.destination);
    // A stone gallery: three seconds of decaying noise
    const len = ctx.sampleRate * 3, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    hall = new GainNode(ctx, { gain: .5 }); hall.connect(new ConvolverNode(ctx, { buffer: ir })).connect(out); hall.connect(out);
    // Wind: noise that opens up with speed
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), n = noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const src = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
    windTone = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 200, Q: .9 });
    wind = new GainNode(ctx, { gain: 0 }); windPan = new StereoPannerNode(ctx);
    src.connect(windTone).connect(wind).connect(windPan).connect(out); src.start();
    drones = [0, 1].map((i) => {
      const o = new OscillatorNode(ctx, { type: 'triangle', frequency: 98 }), f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 400 }), g = new GainNode(ctx, { gain: i ? .035 : .06 });
      o.connect(f).connect(g).connect(hall); o.start();
      return { o, f };
    });
  }

  const ready = () => on && ctx?.state === 'running';
  function tone(freq, { type = 'sine', gain = .1, time = 0, decay = .5, to = freq, wet = true } = {}) {
    const t = ctx.currentTime + time, o = new OscillatorNode(ctx, { type, frequency: freq }), g = new GainNode(ctx, { gain: 0 });
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + decay);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + decay);
    o.connect(g).connect(wet ? hall : out); o.start(t); o.stop(t + decay + .05);
  }
  const bell = (f, gain = .07, time = 0) => [[1, 1, 1.8], [2.76, .45, .9], [5.4, .22, .45]].forEach(([m, k, d]) => tone(f * m, { gain: gain * k, decay: d, time }));

  const cues = {
    arrive: (stop) => bell(hz(12 + NOTES[stop % 5] + 12 * (Math.floor(stop / 5) % 2)), .05),
    glass: () => [2093, 2637, 3520, 4186].forEach((f, i) => bell(f * (1 + Math.random() * .03), .035, i * .035)), // breaking through a sheet
    dial() { // a modem handshake, for going in through the network port
      [941, 697, 852, 770, 1336].forEach((f, i) => { tone(f, { type: 'square', gain: .018, decay: .09, time: i * .07 }); tone(f * 1.6, { gain: .03, decay: .09, time: i * .07 }); });
      tone(2100, { type: 'sawtooth', gain: .02, time: .4, decay: .5, to: 1200 }); tone(300, { gain: .1, time: .35, decay: 1.4, to: 45 });
    },
    settle: () => [0, 4, 7, 12, 16].forEach((n, i) => bell(hz(12 + n), .05, i * .08)), // the last word falls into place
    hover: () => tone(1500, { gain: .025, decay: .05, to: 1900, wet: false }),
    press: () => { tone(190, { type: 'square', gain: .05, decay: .05, to: 90, wet: false }); tone(2600, { gain: .03, decay: .03, time: .012, wet: false }); }, // a key going down
  };
  const play = (name, arg) => { if (ready()) cues[name](arg); };

  async function set(next) {
    on = next;
    if (on && !ctx) build();
    if (on) { try { await ctx.resume(); } catch { on = false; } }
    if (ctx) out.gain.setTargetAtTime(on ? .8 : 0, ctx.currentTime, .12);
    button.setAttribute('aria-pressed', on); label.textContent = on ? 'Sound on' : 'Sound off';
    try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* private window */ }
    if (on) cues.settle();
  }
  button.hidden = false;
  button.addEventListener('click', () => set(!on));
  // Browsers only allow sound after a click or key press, so a returning visitor's choice waits for one
  let wanted = false; try { wanted = localStorage.getItem('sound') === 'on'; } catch { /* private window */ }
  if (wanted) for (const type of ['pointerup', 'keydown']) addEventListener(type, (e) => { if (!on && wanted && !button.contains(e.target)) set(true); wanted = false; }, { once: true });

  addEventListener('visibilitychange', () => { if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume(); });
  addEventListener('pointerover', (e) => {
    const a = e.pointerType === 'mouse' && e.target.closest?.('a, button, summary');
    if (a && !a.contains(e.relatedTarget) && performance.now() - last > 60) { last = performance.now(); play('hover'); }
  });
  addEventListener('click', (e) => { if (e.target.closest?.('a, summary')) play('press'); });

  return {
    play,
    hush() { if (on) set(false); },
    // speed 0..1, turn -1..1, name of the room
    update(speed, turn, name) {
      if (!ready()) return;
      const t = ctx.currentTime, s = Math.min(1, speed);
      wind.gain.setTargetAtTime(s ** 1.4 * .42, t, .06); windTone.frequency.setTargetAtTime(170 + s * 1500, t, .08); windPan.pan.setTargetAtTime(Math.max(-.8, Math.min(.8, turn)), t, .1);
      drones.forEach(({ o }) => o.detune.setTargetAtTime(s * 500, t, .15)); // the room bends upwards as you accelerate
      if (name !== room) {
        room = name; const r = ROOMS[name];
        drones.forEach(({ o, f }, i) => { o.frequency.setTargetAtTime(r[i], t, .5); f.frequency.setTargetAtTime(r[2], t, .5); });
      }
    },
  };
}
