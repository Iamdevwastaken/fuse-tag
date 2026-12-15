// All canvas drawing. Reads the world, never changes it.
(function () {
  const Tag = (globalThis.Tag = globalThis.Tag || {});
  const TAU = Math.PI * 2, HUD = 60, VW = 1280, VH = 720, { W, H } = Tag.C; // view size, arena size

  Tag.PLAYERS = [
    { name: 'Red', color: '#ff5f5f', dark: '#b8323f', keys: 'WASD' },
    { name: 'Blue', color: '#4c9dff', dark: '#2463c0', keys: 'Arrows' },
    { name: 'Green', color: '#46cf7c', dark: '#1f8a50', keys: 'TFGH' },
    { name: 'Yellow', color: '#ffc93c', dark: '#c48a0c', keys: 'IJKL' },
  ];
  const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Segoe UI', system-ui, sans-serif";

  const THEMES = {
    space: { body: '#7d8fb8', top: '#c9d7f5', floor: '#55648c', ink: '#fff' },
    volcano: { body: '#54404f', top: '#a0808a', floor: '#54404f', ink: '#fff' },
    ice: { body: '#6fa9cc', top: '#b5d9ec', floor: '#6fa9cc', ink: '#17395a' },
    neon: { body: '#3d3670', top: '#8f7bff', floor: '#2c2654', ink: '#fff' },
  };
  const SURF = { ice: ['#7cc4e6', '#d8f5ff'], snow: ['#b9cfdf', '#ffffff'], speed: ['#1f6f86', '#39e6e0'] };

  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const circle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
  const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

  // ---------- Backgrounds ----------
  // Painted at view size, then stretched to fill the arena.
  function background(c, theme) {
    c.save(); c.scale(W / VW, H / VH);
    const grad = (a, b) => { const g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, VW, VH); };
    const ridge = (base, amp, step, seed, color) => {
      c.fillStyle = color; c.beginPath(); c.moveTo(0, VH);
      for (let x = 0, i = 0; x <= VW + step; x += step, i++) c.lineTo(x, base - (i % 2 ? amp * (0.5 + hash(i + seed) * 0.5) : amp * 0.15 * hash(i + seed)));
      c.lineTo(VW, VH); c.fill();
    };
    if (theme === 'space') {
      grad('#12172f', '#2b2653');
      for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(255,255,255,${0.15 + hash(i) * 0.5})`; circle(c, hash(i + 200) * VW, hash(i + 400) * VH, 0.6 + hash(i + 600) * 1.3); c.fill(); }
      const ring = (from, to) => { c.strokeStyle = '#5b589b'; c.lineWidth = 9; c.beginPath(); c.ellipse(1010, 190, 190, 34, -0.3, from, to); c.stroke(); };
      ring(Math.PI, TAU);
      c.fillStyle = '#3d3a72'; circle(c, 1010, 190, 120); c.fill();
      c.save(); circle(c, 1010, 190, 120); c.clip(); c.fillStyle = '#4a4785'; c.fillRect(880, 130, 260, 26); c.fillRect(880, 200, 260, 44); c.restore();
      ring(0, Math.PI);
      c.fillStyle = '#383564'; circle(c, 190, 120, 34); c.fill();
    } else if (theme === 'volcano') {
      grad('#24142a', '#6a2a35');
      ridge(560, 190, 150, 3, '#3a1d31');
      c.fillStyle = '#48222f'; c.beginPath(); c.moveTo(330, VH); c.lineTo(570, 250); c.lineTo(710, 250); c.lineTo(950, VH); c.fill();
      c.fillStyle = '#c9502f'; c.beginPath(); c.moveTo(570, 250); c.lineTo(710, 250); c.lineTo(690, 290); c.lineTo(665, 270); c.lineTo(640, 330); c.lineTo(615, 272); c.lineTo(592, 288); c.fill();
      ridge(700, 130, 110, 11, '#2e1726');
    } else if (theme === 'ice') {
      grad('#9fcfea', '#e3f3fa');
      c.fillStyle = 'rgba(255,255,255,.75)'; circle(c, 1060, 120, 46); c.fill();
      ridge(600, 330, 170, 5, '#b4d6ea'); ridge(660, 230, 130, 21, '#c9e3f1'); ridge(710, 130, 95, 33, '#dceef7');
    } else {
      grad('#140f2b', '#48205f');
      c.fillStyle = '#e65aa0'; c.globalAlpha = 0.35; circle(c, 640, 470, 190); c.fill(); c.globalAlpha = 1;
      for (const [layer, col] of [[0, '#2b1c4e'], [1, '#211740']])
        for (let i = 0, x = -20; x < VW; i++) {
          const bw = 60 + hash(i + layer * 50) * 70, bh = 180 + hash(i * 3 + layer * 90) * (layer ? 190 : 330);
          c.fillStyle = col; c.fillRect(x, VH - bh, bw, bh);
          for (let wy = VH - bh + 16; wy < VH - 50; wy += 24) for (let wx = x + 12; wx < x + bw - 12; wx += 18)
            if (hash(wx * 1.3 + wy * 2.7) > 0.72) { c.fillStyle = layer ? '#5b4a80' : '#4b3a72'; c.fillRect(wx, wy, 7, 10); }
          x += bw + 6;
        }
    }
    c.restore();
  }

  // ---------- Platforms ----------
  function platform(c, w, pl, t) {
    const th = THEMES[w.theme], [body, top] = SURF[pl.surf] || (pl.hard ? [th.floor, th.top] : [th.body, th.top]);
    let { x, y } = pl;
    if (pl.wall) { c.fillStyle = th.floor; c.fillRect(x, 0, pl.w, H); c.fillStyle = th.top; c.fillRect(x < 0 ? 13 : W - 16, 0, 3, H); return; }
    c.save();
    if (pl.phase) {
      const col = pl.phase === 'A' ? '#ff5fb0' : '#38e1ff', flick = pl.on && w.sideT < 0.9 && Math.floor(t * 12) % 2;
      if (pl.on && !flick) { c.fillStyle = col; c.globalAlpha = 0.85; rr(c, x, y, pl.w, pl.h, 5); c.fill(); }
      c.globalAlpha = pl.on ? 1 : 0.4; c.strokeStyle = col; c.lineWidth = 2; if (!pl.on) c.setLineDash([6, 6]);
      rr(c, x + 1, y + 1, pl.w - 2, pl.h - 2, 5); c.stroke(); c.restore(); return;
    }
    if (!pl.on) { c.globalAlpha = 0.25; c.strokeStyle = top; c.setLineDash([5, 6]); rr(c, x, y, pl.w, pl.h, 6); c.stroke(); c.restore(); return; }
    if (pl.crumble && pl.cr) { x += Math.sin(t * 90) * 2; y += Math.cos(t * 70) * 1.5; }
    const r = pl.hard ? 0 : 7;
    c.fillStyle = body; rr(c, x, y, pl.w, pl.h, r); c.fill();
    c.fillStyle = top; rr(c, x, y, pl.w, pl.surf === 'snow' ? 8 : 5, pl.hard ? 0 : [r, r, 2, 2]); c.fill();
    if (pl.surf === 'speed') {
      c.fillStyle = 'rgba(255,255,255,.55)'; c.save(); rr(c, x, y + 5, pl.w, 11, 3); c.clip();
      for (let i = x - 30 + ((t * 60) % 30); i < x + pl.w; i += 30) { c.beginPath(); c.moveTo(i, y + 7); c.lineTo(i + 5, y + 10.5); c.lineTo(i, y + 14); c.lineTo(i + 4, y + 14); c.lineTo(i + 9, y + 10.5); c.lineTo(i + 4, y + 7); c.fill(); }
      c.restore();
    }
    if (pl.surf === 'ice') { c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; for (let i = x + 22; i < x + pl.w - 14; i += 64) { c.beginPath(); c.moveTo(i, y + 13); c.lineTo(i + 8, y + 7); c.stroke(); } }
    if (pl.crumble) { c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 2; for (let i = x + 25; i < x + pl.w - 10; i += 42) { c.beginPath(); c.moveTo(i, y + 3); c.lineTo(i + 5, y + 9); c.lineTo(i, y + 15); c.stroke(); } }
    if (pl.move) { c.fillStyle = '#ffe27a'; circle(c, x + 12, y + 10, 2.5); c.fill(); circle(c, x + pl.w - 12, y + 10, 2.5); c.fill(); }
    c.restore();
  }

  function gadgets(c, w, t) {
    for (const z of w.zones) {
      if (z.type === 'lowg') {
        const g = c.createLinearGradient(z.x, 0, z.x + z.w, 0);
        g.addColorStop(0, 'rgba(150,130,255,0)'); g.addColorStop(0.5, 'rgba(150,130,255,.17)'); g.addColorStop(1, 'rgba(150,130,255,0)');
        c.fillStyle = g; c.fillRect(z.x, z.y, z.w, z.h);
        c.fillStyle = 'rgba(205,195,255,.5)';
        for (let i = 0; i < 22; i++) { circle(c, z.x + 20 + hash(i) * (z.w - 40), z.y + z.h - ((hash(i + 9) * z.h + t * (18 + hash(i + 5) * 22)) % z.h), 1.5 + hash(i + 3) * 1.5); c.fill(); }
      } else if (z.type === 'wind' && (z.active || z.warn)) {
        const v = z.vx * z.dir, n = z.h > 200 ? 70 : 18;
        c.strokeStyle = w.theme === 'ice' ? `rgba(255,255,255,${z.active ? 0.9 : 0.4})` : `rgba(160,220,255,${z.active ? 0.6 : 0.2})`;
        c.lineWidth = 2.5; c.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const sp = v * (z.active ? 3 : 0.7), span = z.w + 100, x = z.x - 50 + ((((hash(i) * span + t * sp) % span) + span) % span), y = z.y + hash(i + 40) * z.h;
          if (x < z.x || x > z.x + z.w) continue;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.sign(v) * (z.active ? 42 : 14), y); c.stroke();
        }
      } else if (z.type === 'vent') {
        const a = z.active ? 0.85 : z.warn ? 0.4 : 0.12, rise = z.active ? z.h : z.warn ? 120 : 50;
        for (let i = 0; i < 16; i++) {
          const k = (hash(i) + t * (z.active ? 1.5 : 0.5)) % 1;
          c.fillStyle = `rgba(255,${170 - k * 90 | 0},90,${a * (1 - k)})`;
          circle(c, z.x + z.w / 2 + (hash(i + 7) - 0.5) * z.w * 0.8, z.y + z.h - k * rise, 4 + k * 9); c.fill();
        }
      }
    }
    for (const p of w.pads) {
      const k = Math.max(0, 1 - (w.t - (p.hit ?? -9)) * 5);
      c.fillStyle = '#ff5fb0'; rr(c, p.x, p.y - k * 10, p.w, 7, 4); c.fill();
      c.strokeStyle = '#ffd0e8'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 6; i++) c.lineTo(p.x + 8 + (i * (p.w - 16)) / 6, i % 2 ? p.y + 12 : p.y + 7 - k * 10); c.stroke();
    }
    for (const tp of w.teles) for (const e of [tp.a, tp.b]) {
      c.save(); c.translate(e.x, e.y - 26); c.strokeStyle = tp.color; c.lineWidth = 4; c.beginPath(); c.ellipse(0, 0, 17, 26, 0, 0, TAU); c.stroke();
      c.globalAlpha = 0.25; c.fillStyle = tp.color; c.fill(); c.globalAlpha = 0.8; c.lineWidth = 2;
      const k = (t * 0.8) % 1; c.beginPath(); c.ellipse(0, 0, 17 * (1 - k), 26 * (1 - k), 0, 0, TAU); c.stroke(); c.restore();
    }
    for (const s of w.switches) {
      const ready = !s.cd;
      c.fillStyle = 'rgba(0,0,0,.45)'; rr(c, s.x - 18, s.y - 5, 36, 5, 2); c.fill();
      c.fillStyle = ready ? '#ffe04f' : '#8b8794'; rr(c, s.x - 13, s.y - (ready ? 11 : 7), 26, ready ? 7 : 3, [4, 4, 0, 0]); c.fill();
    }
  }

  function lava(c, w, t) {
    if (!w.lava) return;
    const y = w.lavaY, wave = (x, o) => y + o + Math.sin(x * 0.02 + t * 2 + o) * 4 + Math.sin(x * 0.043 - t * 1.4) * 2;
    for (const [o, col] of [[0, '#ffb347'], [7, '#ff7a2f'], [26, '#e2472b']]) {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 20) c.lineTo(x, wave(x, o)); c.lineTo(W, H); c.fill();
    }
    if (w.lavaRising) {
      c.fillStyle = `rgba(255,190,80,${0.5 + Math.sin(t * 10) * 0.4})`; c.font = `800 18px ${FONT}`; c.textAlign = 'center';
      for (const x of [W * 0.12, W / 2, W * 0.88]) c.fillText('▲ Lava rising ▲', x, y - 18);
    }
  }

  // ---------- Powerup icons (drawn around 0,0, about 20px) ----------
  const ICON = {
    speed(c) { c.beginPath(); c.moveTo(3, -10); c.lineTo(-7, 2); c.lineTo(-1, 2); c.lineTo(-3, 10); c.lineTo(7, -2); c.lineTo(1, -2); c.closePath(); c.fill(); },
    jump(c) { c.lineWidth = 3.5; for (const y of [-5, 3]) { c.beginPath(); c.moveTo(-7, y + 4); c.lineTo(0, y - 3); c.lineTo(7, y + 4); c.stroke(); } },
    jetpack(c) { rr(c, -6, -9, 5, 11, 2.5); c.fill(); rr(c, 1, -9, 5, 11, 2.5); c.fill(); for (const x of [-3.5, 3.5]) { c.beginPath(); c.moveTo(x - 2.5, 4); c.lineTo(x, 10); c.lineTo(x + 2.5, 4); c.fill(); } },
    shield(c) { c.beginPath(); c.moveTo(0, -10); c.lineTo(8, -6); c.quadraticCurveTo(8, 5, 0, 10); c.quadraticCurveTo(-8, 5, -8, -6); c.closePath(); c.fill(); },
    invisible(c) { c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 0, 10, 6, 0, 0, TAU); c.stroke(); circle(c, 0, 0, 2.8); c.fill(); c.beginPath(); c.moveTo(-8, 8); c.lineTo(8, -8); c.stroke(); },
    ghost(c) { c.beginPath(); c.arc(0, -2, 7.5, Math.PI, 0); c.lineTo(7.5, 9); c.lineTo(3.8, 6); c.lineTo(0, 9); c.lineTo(-3.8, 6); c.lineTo(-7.5, 9); c.closePath(); c.moveTo(-1, -2); c.arc(-3, -2, 1.8, 0, TAU); c.moveTo(4.8, -2); c.arc(3, -2, 1.8, 0, TAU); c.fill('evenodd'); },
    freeze(c) { c.lineWidth = 2.5; for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI) / 3); c.beginPath(); c.moveTo(0, -10); c.lineTo(0, 10); c.moveTo(-3, -8); c.lineTo(0, -5); c.lineTo(3, -8); c.moveTo(-3, 8); c.lineTo(0, 5); c.lineTo(3, 8); c.stroke(); c.restore(); } },
    reverse(c) { c.lineWidth = 2.8; for (const s of [1, -1]) { c.beginPath(); c.moveTo(-8 * s, -4 * s); c.lineTo(8 * s, -4 * s); c.moveTo(4 * s, -8 * s); c.lineTo(8 * s, -4 * s); c.lineTo(4 * s, 0); c.stroke(); } },
    blink(c) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, d = i % 2 ? 3.5 : 11; c.lineTo(Math.sin(a) * d, -Math.cos(a) * d); } c.closePath(); c.fill(); },
    magnet(c) { c.lineWidth = 5; c.lineCap = 'butt'; c.beginPath(); c.moveTo(-6, 9); c.lineTo(-6, -1); c.arc(0, -1, 6, Math.PI, 0); c.lineTo(6, 9); c.stroke(); c.fillStyle = '#fff'; c.fillRect(-8.5, 5, 5, 4); c.fillRect(3.5, 5, 5, 4); },
    goo(c) { c.beginPath(); c.moveTo(0, -11); c.quadraticCurveTo(8, -1, 7, 4); c.arc(0, 4, 7, 0, Math.PI); c.quadraticCurveTo(-8, -1, 0, -11); c.fill(); },
    decoy(c) { c.globalAlpha *= 0.5; rr(c, -10, -8, 11, 14, 4); c.fill(); c.globalAlpha *= 2; rr(c, -2, -5, 12, 14, 4); c.fill(); c.fillStyle = '#1d1a33'; circle(c, 2, 1, 1.6); c.fill(); circle(c, 6.5, 1, 1.6); c.fill(); },
    slow(c) { c.beginPath(); c.moveTo(-7, -9); c.lineTo(7, -9); c.lineTo(1, 0); c.lineTo(7, 9); c.lineTo(-7, 9); c.lineTo(-1, 0); c.closePath(); c.fill(); },
  };
  function icon(c, id, x, y, size = 1) {
    c.save(); c.translate(x, y); c.scale(size, size);
    c.fillStyle = '#1d1a33'; circle(c, 0, 0, 17); c.fill();
    c.strokeStyle = Tag.POWERS[id].color; c.lineWidth = 3; circle(c, 0, 0, 16); c.stroke();
    c.fillStyle = Tag.POWERS[id].color; c.lineCap = c.lineJoin = 'round'; ICON[id](c); c.restore();
  }
  Tag.drawIcon = icon;

  // ---------- Characters ----------
  // o: {look, squash, eyes:'open'|'shut'|'x', face}
  function character(c, id, x, feet, o = {}) {
    const P = Tag.PLAYERS[id], s = o.squash || 0, f = o.face || 1;
    c.save(); c.translate(x, feet); c.rotate(o.tilt || 0); c.scale((1 + s) * 1, 1 - s);
    c.fillStyle = P.dark; c.strokeStyle = P.dark; c.lineWidth = 3; c.lineCap = 'round';
    // Each player has their own headgear, so color is never the only clue
    if (id === 0) { c.beginPath(); c.moveTo(0, -33); c.quadraticCurveTo(-f * 2, -40, -f * 5, -43); c.stroke(); circle(c, -f * 5, -44, 3.5); c.fill(); }
    if (id === 1) for (const e of [-1, 1]) { c.beginPath(); c.moveTo(e * 13, -26); c.lineTo(e * 12, -42); c.lineTo(e * 3, -33); c.fill(); }
    if (id === 2) for (const e of [-1, 1]) { c.beginPath(); c.moveTo(0, -32); c.quadraticCurveTo(e * 3, -44, e * 12, -42); c.quadraticCurveTo(e * 10, -34, 0, -32); c.fill(); }
    if (id === 3) { c.beginPath(); c.moveTo(-9, -32); c.lineTo(-10, -42); c.lineTo(-4, -37); c.lineTo(0, -44); c.lineTo(4, -37); c.lineTo(10, -42); c.lineTo(9, -32); c.fill(); }
    c.fillStyle = P.color; rr(c, -15, -34, 30, 34, 10); c.fill();
    c.fillStyle = 'rgba(0,0,0,.13)'; rr(c, -15, -9, 30, 9, [0, 0, 10, 10]); c.fill();
    const ex = f * 4 + (o.look || 0) * 2;
    for (const e of [-1, 1]) {
      const px = ex + e * 6;
      c.strokeStyle = '#1d1a33'; c.lineWidth = 2.5;
      if (o.eyes === 'x') { c.beginPath(); c.moveTo(px - 3, -23); c.lineTo(px + 3, -17); c.moveTo(px + 3, -23); c.lineTo(px - 3, -17); c.stroke(); }
      else if (o.eyes === 'shut') { c.beginPath(); c.moveTo(px - 3.5, -20); c.lineTo(px + 3.5, -20); c.stroke(); }
      else { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(px, -20, 4.8, 5.8, 0, 0, TAU); c.fill(); c.fillStyle = '#1d1a33'; circle(c, px + f * 1.6, -19.5 + (o.lookY || 0) * 2, 2.6); c.fill(); }
    }
    if (o.angry) { c.strokeStyle = '#1d1a33'; c.lineWidth = 3; for (const e of [-1, 1]) { c.beginPath(); c.moveTo(ex + e * 11, -29); c.lineTo(ex + e * 3, -25.5); c.stroke(); } }
    c.restore();
  }
  Tag.drawCharacter = character;

  function bomb(c, x, y, r, k, t) {
    c.fillStyle = k < 0.25 && Math.floor(t * 10) % 2 ? '#fff' : '#e8382d'; circle(c, x, y, r); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#e8d6b0'; c.lineWidth = 3; c.lineCap = 'round';
    const a = -0.9 + 0.5 * k, tx = x + r * 0.5 + 4 + 8 * k, ty = y + a * r - 3 - 4 * k;
    c.beginPath(); c.moveTo(x + r * 0.5, y - r * 0.8); c.quadraticCurveTo(x + r * 0.8, y - r * 1.5, tx, ty); c.stroke();
    c.fillStyle = '#ffd23f'; circle(c, tx, ty, 3.5 + Math.sin(t * 40) * 1.5); c.fill(); c.fillStyle = '#fff'; circle(c, tx, ty, 1.6); c.fill();
  }

  // ---------- Live renderer ----------
  let bg = null, parts = [], texts = [], vis = {}, shake = 0, last = 0, cam = null;
  Tag.resetRender = () => { parts = []; texts = []; vis = {}; shake = 0; cam = null; };

  // Where the camera should be: close enough to see well, wide enough to hold every living player.
  Tag.cameraTarget = function (w, whole) {
    const ps = w.players.filter((p) => p.alive);
    if (whole || !ps.length) return { x: W / 2, y: H / 2, w: W };
    const xs = ps.map((p) => p.x + p.w / 2), ys = ps.map((p) => p.y + p.h / 2);
    const x1 = Math.min(...xs) - 230, x2 = Math.max(...xs) + 230, y1 = Math.min(...ys) - 190, y2 = Math.max(...ys) + 150;
    const vw = Math.max(VW, Math.min(W, Math.max(x2 - x1, ((y2 - y1) * VW) / VH))), vh = (vw * VH) / VW;
    return { x: Math.max(vw / 2, Math.min(W - vw / 2, (x1 + x2) / 2)), y: Math.max(vh / 2, Math.min(H - vh / 2, (y1 + y2) / 2)), w: vw };
  };
  function moveCamera(w, dt) {
    const to = Tag.cameraTarget(w, Tag.wholeMap || Tag.reducedMotion);
    if (!cam) cam = to;
    const pan = 1 - Math.exp(-5 * dt), zoom = 1 - Math.exp(-(to.w > cam.w ? 7 : 1.1) * dt); // out fast, in gently
    cam.w += (to.w - cam.w) * zoom; cam.x += (to.x - cam.x) * pan; cam.y += (to.y - cam.y) * pan;
    const vw = cam.w, vh = (vw * VH) / VW;
    cam.x = Math.max(vw / 2, Math.min(W - vw / 2, cam.x)); cam.y = Math.max(vh / 2, Math.min(H - vh / 2, cam.y));
  }

  const burst = (x, y, color, n, speed, o = {}) => {
    for (let i = 0; i < n; i++) {
      const a = o.up ? -Math.PI * Math.random() : Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (o.r || 4) * (0.5 + Math.random()), life: o.life || 0.5, max: o.life || 0.5, color, g: o.g ?? 500 });
    }
  };
  const say = (text, x, y, color, size = 18, life = 1.3) => texts.push({ text, x: Math.max(130, Math.min(W - 130, x)), y: Math.max(26, y), color, size, life, max: life });

  Tag.renderEvent = function (w, e) {
    const p = e.p, x = p ? p.x + 15 : 0, y = p ? p.y + 34 : 0, col = p ? Tag.PLAYERS[p.id].color : '#fff';
    if (p && p.fx.invisible && ['jump', 'jump2', 'walljump', 'land', 'dash'].includes(e.type)) return; // leave no trace
    const v = p && (vis[p.key] ||= { s: 0, sv: 0 });
    switch (e.type) {
      case 'jump': case 'jump2': case 'walljump': v.s = -0.28; burst(x, y, 'rgba(255,255,255,.7)', e.type === 'jump2' ? 9 : 5, 120, { up: e.type !== 'jump2', r: 3, life: 0.35 }); break;
      case 'land': v.s = Math.min(0.35, e.v / 2200); burst(x, y, 'rgba(255,255,255,.6)', 5, 110, { up: true, r: 3, life: 0.3 }); break;
      case 'dash': burst(x, y - 17, col, 8, 180, { g: 0, life: 0.3 }); break;
      case 'bounce': v.s = -0.4; burst(x, y, '#ff5fb0', 12, 260, { up: true }); break;
      case 'teleport': burst(e.x, e.y, e.color, 16, 220, { g: 0 }); burst(e.x2, e.y2, e.color, 16, 220, { g: 0 }); break;
      case 'burn': v.s = -0.35; burst(x, y, '#ff9a3d', 18, 380, { up: true }); break;
      case 'crumble': burst(e.pl.x + e.pl.w / 2, e.pl.y, '#a0808a', 14, 180); break;
      case 'tag': shake = 7; burst(x, y - 17, col, 24, 380); say(`${Tag.PLAYERS[p.id].name} is it!`, x, y - 70, '#fff', 26); break;
      case 'block': burst(x, y - 17, '#5cc8ff', 20, 320, { g: 0 }); say('Blocked!', x, y - 60, '#9fe0ff', 22); break;
      case 'boom': shake = 20; burst(x, y - 17, '#ffb13d', 50, 620, { life: 0.8, r: 8 }); burst(x, y - 17, col, 40, 460, { life: 1.1, r: 6 }); say(`${Tag.PLAYERS[p.id].name} is out!`, x, y - 60, '#fff', 30, 1.6); break;
      case 'power': burst(x, y - 17, Tag.POWERS[e.id].color, 16, 260, { g: 0 }); say(Tag.POWERS[e.id].name, x, y - 56, Tag.POWERS[e.id].color); if (e.id === 'freeze') parts.push({ ring: true, x, y: y - 17, r: 240, life: 0.4, max: 0.4, color: '#8fe7ff' }); break;
      case 'pop': burst(x, y - 17, '#ffb3de', 22, 260, { g: 0 }); break;
      case 'switch': burst(e.s.x, e.s.y - 8, '#ffe04f', 12, 200, { up: true }); say(e.s.label, e.s.x, e.s.y - 60, '#ffe04f', 20); break;
      case 'win': for (let i = 0; i < 4; i++) burst(W * (0.14 + i * 0.24), H * 0.25, Tag.PLAYERS[i].color, 35, 420, { life: 1.8, r: 5, g: 260 }); break;
    }
  };

  function drawPlayer(c, w, p, t, dt) {
    const v = (vis[p.key] ||= { s: 0, sv: 0 }), x = p.x + 15, feet = p.y + 34, fx = p.fx, isIt = w.it === (p.of || p), ink = THEMES[w.theme].ink;
    v.sv += (-v.s * 420 - v.sv * 22) * dt; v.s += v.sv * dt; // springy squash and stretch
    const moving = Math.hypot(p.vx, p.vy) > 60;
    if (moving && !fx.invisible && (p.dashT > 0 || p.strip || fx.speed) && Math.random() < dt * 60) parts.push({ x, y: feet - 17, vx: 0, vy: 0, r: 11, life: 0.22, max: 0.22, color: Tag.PLAYERS[p.id].color, g: 0, fade: 0.4 });
    if (fx.jetpack && p.prev.U) burst(x, feet, '#ff9a3d', 1, 120, { life: 0.3 });
    if (p.sliding && !fx.invisible && Math.random() < dt * 20) burst(x + p.wall * 14, feet - 8, 'rgba(255,255,255,.6)', 1, 40, { r: 2.5, life: 0.3 });

    c.save();
    c.globalAlpha = fx.invisible ? ((t + p.id) % 1.8 < 0.2 ? 0.22 : 0.05) : fx.ghost ? 0.5 + Math.sin(t * 8) * 0.12 : p.immune && Math.floor(t * 14) % 2 ? 0.55 : 1;
    if (isIt) { c.strokeStyle = '#ff4b3e'; c.lineWidth = 3; const k = (t * 1.6) % 1, a = c.globalAlpha; c.globalAlpha = a * (1 - k) * 0.9; circle(c, x, feet - 17, 22 + k * 20); c.stroke(); c.globalAlpha = a; }
    const blink = (t + p.id * 1.7) % 3.4 < 0.12;
    character(c, p.id, x, feet, {
      face: p.face, squash: v.s + (p.ground && Math.abs(p.vx) > 40 ? Math.sin(t * 26) * 0.05 : 0), tilt: Math.max(-0.2, Math.min(0.2, p.vx / 2600)),
      eyes: p.stun ? 'x' : blink ? 'shut' : 'open', lookY: Math.max(-1, Math.min(1, p.vy / 400)), angry: isIt,
    });
    if (fx.shield) { c.strokeStyle = '#5cc8ff'; c.lineWidth = 3; c.globalAlpha *= fx.shield < 2 && Math.floor(t * 8) % 2 ? 0.3 : 0.9; circle(c, x, feet - 18, 28); c.stroke(); c.globalAlpha *= 0.2; c.fillStyle = '#5cc8ff'; c.fill(); }
    if (fx.magnet) {
      c.strokeStyle = Tag.POWERS.magnet.color; c.lineWidth = 2.5;
      const k = (t * 0.9) % 1, r = Tag.POWERS.magnet.radius * (isIt ? 1 - k : k); // rings pull in or push out
      c.globalAlpha *= 0.5 * (1 - r / 310); circle(c, x, feet - 17, Math.max(1, r)); c.stroke(); c.globalAlpha = 1;
    }
    if (p.frozen) { c.globalAlpha = 0.65; c.fillStyle = '#aeeaff'; rr(c, x - 21, feet - 42, 42, 44, 6); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
    c.restore();
    c.globalAlpha = fx.invisible ? 0.1 : 1;
    if (isIt) bomb(c, x, feet - 62 + Math.sin(t * 6) * 2, 11, w.fuse / w.fuseMax, t);
    else { c.fillStyle = ink; c.globalAlpha *= 0.85; c.font = `800 12px ${FONT}`; c.textAlign = 'center'; if (!fx.invisible) c.fillText((p.of || p).bot ? 'BOT' : `P${p.id + 1}`, x, feet - 50); }
    const bad = fx.reverse ? 'reverse' : fx.slow ? 'slow' : null;
    if (bad) icon(c, bad, x + 24, feet - 42, 0.5);
    c.globalAlpha = 1;
  }

  function text(c, str, x, y, size, color, align = 'center', weight = 800) {
    c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.lineJoin = 'round'; c.lineWidth = size / 5; c.strokeStyle = 'rgba(20,16,38,.8)';
    c.strokeText(str, x, y); c.fillStyle = color; c.fillText(str, x, y);
  }

  function hud(c, w, m, t) {
    c.fillStyle = '#1b1830'; c.fillRect(0, 0, VW, HUD);
    const slots = [20, 290, 750, 1020];
    for (const p of w.players) {
      const P = Tag.PLAYERS[p.id], x = slots[p.id];
      c.globalAlpha = p.alive ? 1 : 0.35;
      c.fillStyle = w.it === p ? '#5a2436' : '#2a2646'; rr(c, x, 7, 240, 46, 12); c.fill();
      character(c, p.id, x + 26, 48, { eyes: p.alive ? 'open' : 'x', face: 1 });
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `800 16px ${FONT}`; c.fillText(P.name, x + 52, 27);
      for (let i = 0; i < m.target; i++) { c.fillStyle = i < m.scores[p.id] ? P.color : '#4a4570'; circle(c, x + 57 + i * 15, 40, 5); c.fill(); }
      let ix = x + 220;
      for (const id in p.fx) {
        icon(c, id, ix, 30, 0.75);
        c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(ix, 30, 14, -Math.PI / 2, -Math.PI / 2 + (TAU * p.fx[id]) / (Tag.POWERS[id].dur || Tag.POWERS[id].hit)); c.stroke(); ix -= 33;
      }
      c.globalAlpha = 1;
    }
    const low = w.fuse < 5 && w.phase === 'play', k = Math.max(0, w.fuse / w.fuseMax);
    if (w.it) {
      c.fillStyle = '#37325c'; rr(c, 560, 41, 160, 10, 5); c.fill();
      c.fillStyle = low ? '#ff4b3e' : '#ffb13d'; rr(c, 560, 41, Math.max(10, 160 * k), 10, 5); c.fill();
      c.fillStyle = low ? '#ff7a6e' : '#fff'; c.font = `900 ${low ? 30 + Math.sin(t * 12) * 2 : 28}px ${FONT}`; c.textAlign = 'center'; c.fillText(Math.ceil(w.fuse), 640, 33);
    }
  }

  Tag.render = function (c, scale, w, match, now) {
    const t = now / 1000, dt = Math.min(0.05, t - last || 0); last = t;
    const key = `${w.id}@${scale}`;
    if (!bg || bg.key !== key) {
      const cv = document.createElement('canvas'); cv.width = Math.ceil(W * scale); cv.height = Math.ceil(H * scale);
      const b = cv.getContext('2d'); b.scale(scale, scale); background(b, w.theme); bg = { key, cv };
    }
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.save(); c.beginPath(); c.rect(0, HUD, VW, VH); c.clip(); c.translate(0, HUD);
    moveCamera(w, dt);
    c.save(); const zoom = VW / cam.w; c.scale(zoom, zoom); c.translate(cam.w / 2 - cam.x, (cam.w * VH) / VW / 2 - cam.y);
    c.drawImage(bg.cv, 0, 0, W, H);
    if (shake > 0.3 && !Tag.reducedMotion) { c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= Math.exp(-7 * dt); }
    gadgets(c, w, t);
    for (const pl of w.plats) platform(c, w, pl, t);
    for (const q of w.goo) { c.globalAlpha = Math.min(0.9, q.life); c.fillStyle = Tag.POWERS.goo.color; rr(c, q.x - 14, q.y - 5, 28, 7, 3.5); c.fill(); circle(c, q.x + 5, q.y - 5, 3.5 + Math.sin(t * 5 + q.x) * 1.2); c.fill(); }
    c.globalAlpha = 1;
    for (const i of w.items) { c.globalAlpha = i.life < 3 && Math.floor(t * 8) % 2 ? 0.35 : 1; icon(c, i.id, i.x, i.y + Math.sin(t * 3 + i.x) * 4); c.globalAlpha = 1; }
    for (const p of w.players) if (p.alive && p !== w.it) drawPlayer(c, w, p, t, dt);
    for (const d of w.decoys) drawPlayer(c, w, d, t, dt);
    if (w.it) drawPlayer(c, w, w.it, t, dt);
    lava(c, w, t);
    for (const q of parts) {
      q.life -= dt; if (q.life <= 0) continue;
      const k = q.life / q.max;
      if (q.ring) { c.strokeStyle = q.color; c.globalAlpha = k; c.lineWidth = 6; circle(c, q.x, q.y, q.r * (1 - k * 0.8)); c.stroke(); continue; }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      c.globalAlpha = Math.min(1, k * 1.5) * (q.fade || 1); c.fillStyle = q.color; circle(c, q.x, q.y, q.r * (0.4 + k * 0.6)); c.fill();
    }
    c.globalAlpha = 1; parts = parts.filter((q) => q.life > 0);
    for (const s of texts) { s.life -= dt; s.y -= 22 * dt; c.globalAlpha = Math.max(0, Math.min(1, s.life * 3)); text(c, s.text, s.x, s.y, s.size, s.color); }
    c.globalAlpha = 1; texts = texts.filter((s) => s.life > 0);
    c.restore();

    if (w.phase === 'scatter' && w.it) {
      const P = Tag.PLAYERS[w.it.id];
      text(c, `${P.name} is it. Scatter!`, 640, 120, 44, P.color); text(c, Math.ceil(w.phaseT), 640, 185, 56, '#fff');
    }
    if (w.phase === 'play' && w.fuseMax - w.fuse < 0.7) text(c, 'Go!', 640, 150, 64, '#fff');
    c.restore();
    hud(c, w, match, t);
  };

  Tag.thumbnail = function (cv, def) {
    const s = cv.width / W, c = cv.getContext('2d'), w = def.create();
    Object.assign(w, { id: def.id, t: 0, side: 'A', sideT: 4 });
    for (const pl of w.plats) { pl.on = !pl.phase || pl.phase === 'A'; pl.cr = 0; }
    for (const z of w.zones) { z.active = !z.off; z.warn = false; z.dir = 1; }
    for (const q of w.switches) q.cd = 0;
    if (w.lava) w.lavaY = H - 60;
    c.setTransform(s, 0, 0, s, 0, 0); background(c, w.theme); gadgets(c, w, 1); w.plats.forEach((p) => platform(c, w, p, 1)); lava(c, w, 1);
  };
})();
