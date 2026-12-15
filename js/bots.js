// Computer players. Each map becomes a graph of standing spots joined by walks, jumps,
// drops and teleports. Bots choose a spot, follow the graph, and press the same keys people do.
(function () {
  const Tag = (globalThis.Tag = globalThis.Tag || {});
  const { PW, PH, W, H } = Tag.C;

  const LEVELS = {
    easy: { think: 0.55, dash: 0.15, dodge: 0.35 },
    normal: { think: 0.3, dash: 0.5, dodge: 0.7 },
    hard: { think: 0.14, dash: 1, dodge: 1 },
  };

  Tag.buildNav = function (w) {
    const solids = w.plats.filter((p) => !p.thin && !p.phase);
    const hits = (x, y, ww = PW, h = PH) =>
      solids.some((s) => x - ww / 2 < s.x + s.w && x + ww / 2 > s.x && y - h < s.y + s.h && y > s.y);
    const clear = (x1, y1, x2, y2) => {
      const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 12) || 1;
      for (let i = 0; i <= n; i++) if (hits(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, PW - 6, PH - 6)) return false;
      return true;
    };
    const nodes = [];
    for (const pl of w.plats) {
      if (pl.wall || pl.move || pl.phase || (!pl.thin && pl.w < 40)) continue;
      const x1 = Math.max(pl.x + 16, 34), x2 = Math.min(pl.x + pl.w - 16, W - 34), n = Math.max(1, Math.round((x2 - x1) / 45));
      for (let i = 0; i <= n; i++) {
        const x = x1 + ((x2 - x1) * i) / n;
        if (!hits(x, pl.y - 1)) nodes.push({ x, y: pl.y, pl, edges: [] });
      }
    }
    nodes.forEach((a, i) => nodes.forEach((b, j) => {
      if (i === j) return;
      const dx = b.x - a.x, ax = Math.abs(dx), up = a.y - b.y;
      const link = (type, cost, extra) => a.edges.push({ to: j, type, cost, ...extra });
      if (Math.abs(up) < 2 && ax < 70) link('walk', ax + (clear(a.x, a.y - 4, b.x, b.y - 4) ? 0 : 110));
      else if (up >= 2 && up <= 245 && ax <= 270) {
        if ((b.pl.thin && clear(a.x, a.y - 4, b.x, b.y - 4)) || (clear(a.x, a.y - 4, a.x, b.y - 24) && clear(a.x, b.y - 24, b.x, b.y - 4)))
          link('jump', Math.hypot(dx, up) + 50);
      } else if (Math.abs(up) < 2 && ax <= 320 && a.pl !== b.pl) { if (clear(a.x, a.y - 30, b.x, b.y - 30)) link('jump', ax + 40); }
      else if (up < -2) {
        const off = b.x < a.pl.x || b.x > a.pl.x + a.pl.w;
        if (ax <= Math.min(380, 80 - up * 0.8) && (off || a.pl.thin) && clear(a.x, a.y - 8, b.x, b.y - 8))
          link(a.pl.thin ? 'drop' : 'fall', Math.hypot(dx, up) * 0.8 + 20);
      }
    }));
    const near = (x, y) => nodes.reduce((best, n, i) => {
      const d = Math.abs(n.x - x) + Math.abs(n.y - y) * 4;
      return d < best.d ? { d, i } : best;
    }, { d: Infinity, i: 0 }).i;
    for (const t of w.teles)
      for (const [f, g] of [[t.a, t.b], [t.b, t.a]]) nodes[near(f.x, f.y)].edges.push({ to: near(g.x, g.y), type: 'tele', cost: 50, x: f.x });

    // Shortest path between every pair of nodes
    const N = nodes.length, dist = [], next = [];
    for (let s = 0; s < N; s++) {
      const d = new Float64Array(N).fill(Infinity), first = new Array(N).fill(null), done = new Uint8Array(N);
      d[s] = 0;
      for (;;) {
        let u = -1;
        for (let i = 0; i < N; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
        if (u < 0) break;
        done[u] = 1;
        for (const e of nodes[u].edges) if (d[u] + e.cost < d[e.to]) { d[e.to] = d[u] + e.cost; first[e.to] = u === s ? e : first[u]; }
      }
      dist.push(d); next.push(first);
    }
    return { nodes, dist, next };
  };

  const locate = (nav, p) => {
    const x = p.x + PW / 2, y = p.y + PH;
    let best = 0, bd = Infinity;
    nav.nodes.forEach((n, i) => {
      const dy = n.y - y, d = Math.abs(n.x - x) + Math.abs(dy) * (dy < -8 ? 4 : 1.2);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  };

  Tag.botInput = function (w, p, dt) {
    const nav = w.nav || (w.nav = Tag.buildNav(w));
    const lv = LEVELS[p.bot] || LEVELS.normal;
    const b = w.bots[p.id] || (w.bots[p.id] = { think: 0, goal: 0, up: false, gap: 0, stuck: 0, lx: p.x, ly: p.y, seen: {} });
    const out = { left: false, right: false, up: false, down: false, dash: 0 };
    const me = locate(nav, p), x = p.x + PW / 2, feet = p.y + PH;
    const rivals = Tag.alive(w).filter((q) => q !== p);
    const marks = [...rivals, ...w.decoys.filter((d) => d.of !== p)]; // bots fall for decoys
    for (const q of marks) if (!q.fx.invisible || !b.seen[q.key]) b.seen[q.key] = { x: q.x, y: q.y, vx: q.vx };
    const hunting = w.it === p, it = w.it;
    let tx = null, ty = null; // a direct target, when one is close enough to ignore the graph

    b.think -= dt;
    if (b.think <= 0 || b.was !== hunting) {
      b.was = hunting;
      b.think = lv.think * (0.7 + w.rng() * 0.6);
      b.eager = w.rng() < lv.dash; b.alert = w.rng() < lv.dodge;
      if (hunting) {
        let best = Infinity;
        for (const q of marks) {
          const n = locate(nav, b.seen[q.key]);
          const d = nav.dist[me][n] + (q.immune > 0.3 ? 400 : 0) + (q.fx.shield ? 250 : 0) + (q.fx.ghost ? 700 : 0) - (b.prey === q.key ? 90 : 0);
          if (d < best) { best = d; b.goal = n; b.pick = q.key; }
        }
        b.prey = b.pick;
      } else {
        const threat = it && it !== p ? locate(nav, b.seen[it.id]) : -1;
        const lavaSoon = w.lava && (w.lavaRising || w.lavaY < w.lava.low - 10);
        let best = -Infinity;
        for (let n = 0; n < nav.nodes.length; n++) {
          const mine = nav.dist[me][n], node = nav.nodes[n];
          if (mine === Infinity) continue;
          const theirs = threat >= 0 ? nav.dist[threat][n] : 700;
          let s = Math.min(theirs, 1300) - mine * 0.45 + w.rng() * 60;
          if (theirs < mine + 60) s -= 600; // they would get there first
          const hop = nav.next[me][n];
          if (hop && threat >= 0 && nav.dist[threat][hop.to] < 90) s -= 400;
          if (lavaSoon && node.y > w.lava.high - 15) s -= 900;
          if (node.y > H - 120) s -= 60;
          for (const i of w.items) if (Math.abs(i.x - node.x) < 30 && i.y < node.y && i.y > node.y - 60) s += 260;
          if (n === b.goal) s += 80;
          if (s > best) { best = s; b.goal = n; }
        }
      }
    }

    if (hunting && b.prey != null) {
      const q = b.seen[b.prey];
      if (q && Math.abs(q.y - p.y) < 70 && Math.abs(q.x - p.x) < 170) { tx = q.x + PW / 2 + (q.vx || 0) * 0.08; ty = q.y + PH; }
    }

    // Turn the next step of the path into a place to head for
    let type = 'walk';
    if (tx === null) {
      const e = nav.next[me][b.goal];
      if (e) { const n = nav.nodes[e.to]; type = e.type; tx = type === 'tele' ? e.x : n.x; ty = type === 'tele' ? feet : n.y; }
      else { tx = nav.nodes[b.goal].x; ty = nav.nodes[b.goal].y; }
    }
    const dx = tx - x, above = feet - ty;
    if (Math.abs(dx) > (type === 'tele' ? 4 : 9)) out[dx > 0 ? 'right' : 'left'] = true;

    let jump = false;
    if (p.ground) {
      if (above > 14 && Math.abs(dx) < 290) jump = true;
      else if (type === 'jump' && Math.abs(above) < 14) {
        const g = p.ground; // run to the edge before leaping a gap
        jump = dx > 0 ? x > g.x + g.w - 26 : x < g.x + 26;
      } else if (p.wall && Math.sign(dx) === p.wall) jump = true;
      else if (above < -14 && type !== 'fall' && p.ground.thin) out.down = !p.prev.D;
    } else if (p.wall && above > 10) jump = p.vy > 0;
    else if (p.airJump && p.vy > -60 && (above > 6 || (type === 'jump' && Math.abs(dx) > 70 && p.vy > 150))) jump = true;
    if (p.fx.jetpack && above > 10) jump = true;
    if (!p.ground && above < -50 && Math.abs(dx) < 80) out.down = true; // fast fall

    // Dodge and lunge
    if (it && !hunting && w.phase === 'play' && b.alert) {
      const d = b.seen[it.id], ddx = p.x - d.x, ddy = p.y - d.y;
      if (Math.abs(ddx) < 115 && Math.abs(ddy) < 55) {
        const away = ddx >= 0 ? 1 : -1, room = away > 0 ? W - 16 - p.x : p.x - 16;
        if (room > 150) { out.left = away < 0; out.right = away > 0; if (b.eager && !p.dashCd) out.dash = away; }
        else if (p.ground || p.airJump) { jump = true; out.left = away > 0; out.right = away < 0; }
      }
    }
    if (hunting && w.phase === 'play' && b.eager && !p.dashCd && Math.abs(above) < 30 && Math.abs(dx) > 60 && Math.abs(dx) < 170 && type === 'walk' && b.prey != null && Math.abs(b.seen[b.prey].y - p.y) < 34)
      out.dash = Math.sign(dx);

    // Unstick: if we have barely moved while wanting to, hop and rethink
    if (Math.hypot(p.x - b.lx, p.y - b.ly) > 30) { b.lx = p.x; b.ly = p.y; b.stuck = 0; }
    else if (hunting || nav.next[me][b.goal]) b.stuck += dt;
    if (b.stuck > 1) {
      b.stuck = 0.4; b.think = 0; jump = true;
      b.shove = { t: 0.35, d: w.rng() < 0.5 ? -1 : 1 };
    }
    if (b.shove && (b.shove.t -= dt) > 0) { out.left = b.shove.d < 0; out.right = b.shove.d > 0; }

    // Hold a jump for full height, and let go briefly before pressing again
    b.gap = Math.max(0, b.gap - dt);
    if (b.up) {
      const keep = p.fx.jetpack ? above > 10 : p.vy < -60 && above > -24;
      b.hold = (b.hold || 0) + dt;
      if (!keep && b.hold > 0.05) { b.up = false; b.gap = 0.03; }
    } else if (jump && !b.gap) { b.up = true; b.hold = 0; }
    out.up = b.up;
    if (p.fx.reverse && lv === LEVELS.hard) { [out.left, out.right] = [out.right, out.left]; }
    return out;
  };
})();
