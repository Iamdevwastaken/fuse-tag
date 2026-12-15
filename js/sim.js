// Game rules and physics. No drawing or DOM here, so it also runs in Node for tests.
(function () {
  const Tag = (globalThis.Tag = globalThis.Tag || {});

  const C = (Tag.C = {
    W: 1920, H: 1080, PW: 30, PH: 34,
    RUN: 370, ACC: 4200, AIR: 3000, FRIC: 3600, AIRFRIC: 1100,
    GRAV: 2100, JUMP: 800, JUMP2: 710, MAXFALL: 820, FASTFALL: 1200,
    SLIDE: 120, WALLX: 470, WALLY: 740,
    DASH: 900, DASHT: 0.15, DASHCD: 1.0, TAP: 0.22,
    IT_SPEED: 1.12, SCATTER: 2.5, IMMUNE: 1.0, TAGSTUN: 0.55,
  });

  // dur: seconds on the player who grabs it. hit: seconds applied to rivals.
  Tag.POWERS = {
    speed: { short: 'Speed', name: 'Super speed', dur: 5, color: '#ffd23f' },
    jump: { short: 'Mega jump', name: 'Mega jump: triple jump', dur: 8, color: '#7be36b' },
    jetpack: { short: 'Jetpack', name: 'Jetpack: hold up', dur: 3.5, color: '#ff8a3d' },
    shield: { short: 'Shield', name: 'Shield', dur: 10, color: '#5cc8ff' },
    invisible: { short: 'Invisible', name: 'Invisible', dur: 7, color: '#b9b4d6' },
    ghost: { short: 'Ghost', name: "Ghost: can't be tagged", dur: 5, color: '#e9e4ff' },
    blink: { short: 'Blink', name: 'Blink', dur: 14, color: '#c58bff' },
    magnet: { short: 'Magnet', name: 'Magnet', dur: 6, radius: 300, color: '#ff6b6b' },
    goo: { short: 'Slime', name: 'Slime trail', dur: 6, color: '#a6e22e' },
    decoy: { short: 'Decoys', name: 'Decoys!', life: 5, color: '#ffb3de' },
    freeze: { short: 'Freeze', name: 'Freeze blast', hit: 1.2, radius: 240, color: '#8fe7ff' },
    reverse: { short: 'Reverse', name: 'Controls reversed!', hit: 3, color: '#ff74c8' },
    slow: { short: 'Slow', name: 'Everyone else is slow', hit: 3.5, color: '#c69a6b' },
  };
  // How often powerups appear: seconds between them, and how many can wait on the map
  Tag.RATES = { few: { every: [7, 10], max: 2 }, normal: { every: [2.5, 4.5], max: 5 }, lots: { every: [0.9, 1.6], max: 10 } };

  const approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const emit = (w, type, data) => w.events.push({ type, ...data });

  Tag.createWorld = function (mapDef, slots, opts = {}) {
    const w = {
      ...mapDef.create(), id: mapDef.id, t: 0, events: [],
      rng: opts.rng || Math.random, fuseMax: opts.fuse || 20, fuse: 0,
      phase: 'scatter', phaseT: C.SCATTER, side: 'A', sideT: 4,
      it: null, winner: null, items: [], decoys: [], goo: [], decoyN: 0, itemT: 3, powers: opts.powers || Object.keys(Tag.POWERS), rate: Tag.RATES[opts.rate] || Tag.RATES.normal, overtime: 0, tags: 0,
    };
    for (const pl of w.plats) { pl.on = true; pl.x0 = pl.x; pl.y0 = pl.y; pl.prevY = pl.y; pl.vx = pl.vy = 0; pl.cr = 0; }
    for (const z of w.zones) { z.t = z.shift || 0; z.active = !z.off; z.warn = false; z.dir = 1; }
    for (const s of w.switches) s.cd = 0;
    if (w.lava) w.lavaY = w.lava.low;

    const order = [0, 1, 2, 3].sort(() => w.rng() - 0.5);
    w.players = slots.map((s, i) => {
      const [sx, sy] = w.spawns[order[i]];
      return {
        id: s.id, key: s.id, bot: s.bot || null, x: sx - C.PW / 2, y: sy - C.PH, w: C.PW, h: C.PH,
        vx: 0, vy: 0, ex: 0, face: sx < C.W / 2 ? 1 : -1, alive: true, ground: null,
        coyote: 0, buffer: 0, airJump: 1, wall: 0, wallT: 0, lockX: 0, jumping: false, sliding: false,
        dashT: 0, dashCd: 0, dashDir: 1, tapDir: 0, tapT: 0, stun: 0, immune: 0, frozen: 0, burn: 0, strip: 0,
        drop: null, dropT: 0, tpIn: false, fx: {}, prev: {}, tags: 0,
      };
    });
    w.bots = {};
    pickIt(w);
    return w;
  };

  const alive = (Tag.alive = (w) => w.players.filter((p) => p.alive));

  function pickIt(w) {
    const list = alive(w);
    w.it = list[Math.floor(w.rng() * list.length)];
    w.phase = 'scatter'; w.phaseT = C.SCATTER; w.fuse = w.fuseMax; w.overtime = 0;
    emit(w, 'newit', { p: w.it });
  }

  Tag.trigger = function (w, kind) {
    if (kind === 'phase') { w.side = w.side === 'A' ? 'B' : 'A'; w.sideT = 4; return; }
    for (const z of w.zones) if (z.type === kind && !z.active) z.t = z.off;
  };

  Tag.step = function (w, inputs, dt) {
    w.t += dt;
    stepMap(w, dt);
    w.players.forEach((p, i) => { if (p.alive) stepPlayer(w, p, inputs[i] || {}, dt); });
    stepDecoys(w, dt);
    for (const p of w.players) if (p.alive && p.fx.blink) tryBlink(w, p);
    for (const q of w.goo) q.life -= dt;
    w.goo = w.goo.filter((q) => q.life > 0 && q.pl.on);
    stepItems(w, dt);

    if (w.phase === 'scatter') {
      if ((w.phaseT -= dt) <= 0) { w.phase = 'play'; emit(w, 'go', { p: w.it }); }
    } else if (w.phase === 'play') {
      checkTags(w);
      const before = Math.ceil(w.fuse);
      w.fuse -= dt;
      if (w.fuse <= 0) {
        const p = w.it;
        p.alive = false; w.it = null; w.phase = 'boom'; w.phaseT = 1.5;
        emit(w, 'boom', { p });
      } else if (w.fuse < 5 && Math.ceil(w.fuse) !== before) emit(w, 'tick', {});
    } else if (w.phase === 'boom' && (w.phaseT -= dt) <= 0) {
      const left = alive(w);
      if (left.length > 1) pickIt(w);
      else { w.phase = 'over'; w.winner = left[0]; emit(w, 'win', { p: w.winner }); }
    }
  };

  function stepMap(w, dt) {
    w.sideT -= dt;
    if (w.sideT <= 0) { w.side = w.side === 'A' ? 'B' : 'A'; w.sideT = 4; if (w.id === 'neon') emit(w, 'phase', {}); }
    for (const pl of w.plats) {
      pl.prevY = pl.y;
      if (pl.move) {
        const s = Math.sin((w.t / pl.move.period) * Math.PI * 2);
        const nx = pl.x0 + pl.move.dx * s, ny = pl.y0 + pl.move.dy * s;
        pl.vx = (nx - pl.x) / dt; pl.vy = (ny - pl.y) / dt; pl.x = nx; pl.y = ny;
      }
      if (pl.phase) pl.on = pl.phase === w.side;
      if (pl.cr > 0) {
        pl.cr += dt;
        if (pl.on && pl.cr > 0.6) { pl.on = false; emit(w, 'crumble', { pl }); }
        if (pl.cr > 3.8) { pl.on = true; pl.cr = 0; }
      }
    }
    for (const z of w.zones) {
      if (!z.off) continue;
      z.t += dt;
      const was = z.active;
      if (z.t > z.off + z.on) z.t = 0;
      z.active = z.t >= z.off;
      z.warn = !z.active && z.t > z.off - 1;
      if (!was && z.active) emit(w, 'zone', { zone: z });
      if (was && !z.active && z.alternate) z.dir *= -1;
    }
    for (const s of w.switches) s.cd = Math.max(0, s.cd - dt);
    if (w.lava) {
      // 26 s cycle: rest 10, rise 5, hold 5, fall 6
      const t = w.t % 26, ease = (k) => k * k * (3 - 2 * k);
      const k = t < 10 ? 0 : t < 15 ? ease((t - 10) / 5) : t < 20 ? 1 : 1 - ease((t - 20) / 6);
      w.lavaRising = t > 8.5 && t < 15;
      w.lavaY = w.lava.low + (w.lava.high - w.lava.low) * k;
    }
  }

  // Ghosts treat ordinary solid blocks as thin platforms.
  const isSolid = (pl, p) => pl.on && !pl.thin && (pl.hard || !p.fx.ghost);

  const airJumps = (p) => (p.fx.jump ? 2 : 1);

  function moveX(w, p, dx) {
    const inside = w.plats.filter((pl) => isSolid(pl, p) && overlap(p, pl));
    p.x += dx;
    for (const pl of w.plats) {
      if (!isSolid(pl, p) || inside.includes(pl) || !overlap(p, pl)) continue;
      const side = p.x + p.w / 2 < pl.x + pl.w / 2 ? 1 : -1;
      p.x = side > 0 ? pl.x - p.w : pl.x + pl.w;
      if (Math.sign(p.vx) === side) { p.vx = 0; p.wall = side; p.wallT = 0.1; }
      p.dashT = 0;
    }
  }

  function moveY(w, p, dy) {
    const inside = w.plats.filter((pl) => isSolid(pl, p) && overlap(p, pl));
    const feet = p.y + p.h;
    p.y += dy;
    let landed = null;
    for (const pl of w.plats) {
      if (!pl.on || p.x >= pl.x + pl.w || p.x + p.w <= pl.x) continue;
      if (isSolid(pl, p)) {
        if (inside.includes(pl) || !overlap(p, pl)) continue;
        if (dy > 0) { p.y = pl.y - p.h; landed = pl; }
        else { p.y = pl.y + pl.h; p.vy = 0; }
      } else if (dy >= 0 && p.drop !== pl && feet <= Math.max(pl.y, pl.prevY) + 0.6 && p.y + p.h >= pl.y) {
        p.y = pl.y - p.h; landed = pl;
      }
    }
    if (landed) {
      if (!p.ground && p.vy > 250) emit(w, 'land', { p, v: p.vy });
      p.vy = 0; p.airJump = airJumps(p); p.jumping = false; p.coyote = 0.09;
      if (landed.crumble && !landed.cr) landed.cr = 0.001;
      if (landed.surf === 'speed') p.strip = 0.35;
    }
    p.ground = landed;
  }

  function stepPlayer(w, p, inp, dt) {
    for (const k of ['stun', 'immune', 'frozen', 'burn', 'strip', 'dashCd', 'tapT', 'coyote', 'buffer', 'wallT', 'lockX', 'dropT'])
      p[k] = Math.max(0, p[k] - dt);
    for (const k in p.fx) if ((p.fx[k] -= dt) <= 0) delete p.fx[k];
    if (!p.dropT) p.drop = null;
    if (!p.wallT) p.wall = 0;

    const locked = p.stun > 0 || p.frozen > 0 || (w.phase === 'scatter' && p === w.it);
    let L = !locked && !!inp.left, R = !locked && !!inp.right;
    const U = !locked && !!inp.up, D = !locked && !!inp.down;
    if (p.fx.reverse) [L, R] = [R, L];
    const pr = p.prev, dir = (R ? 1 : 0) - (L ? 1 : 0);
    const pressU = U && !pr.U, pressD = D && !pr.D;
    let dash = locked ? 0 : inp.dash || 0; // bots ask directly, people double-tap
    for (const [now, old, d] of [[L, pr.L, -1], [R, pr.R, 1]]) {
      if (now && !old) {
        if (p.tapDir === d && p.tapT > 0) { dash = d; p.tapDir = 0; } else { p.tapDir = d; p.tapT = C.TAP; }
      }
    }
    p.prev = { L, R, U, D };
    if (dir && p.lockX <= 0) p.face = dir;

    // What is around us
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    let grav = 1, ex = 0, vent = false;
    for (const z of w.zones) {
      if (!z.active || cx < z.x || cx > z.x + z.w || cy < z.y || cy > z.y + z.h) continue;
      if (z.type === 'lowg') grav = 0.4;
      if (z.type === 'wind') ex = z.vx * z.dir;
      if (z.type === 'vent') vent = true;
    }
    // Magnets: "it" drags rivals closer, anyone else pushes "it" away
    for (const q of w.players) {
      if (q === p || !q.alive || !q.fx.magnet || (q !== w.it && p !== w.it)) continue;
      const dx = q.x - p.x;
      if (Math.hypot(dx, q.y - p.y) < Tag.POWERS.magnet.radius) ex += Math.sign(dx) * (q === w.it ? 210 : -260);
    }
    p.ex = approach(p.ex, ex, 1400 * dt);
    const g = p.ground;

    // Running
    const surf = g && g.surf;
    let max = C.RUN * (p.fx.speed ? 1.45 : 1) * (p === w.it ? C.IT_SPEED : 1) * (p.fx.slow ? 0.55 : 1) * (p.burn ? 0.75 : 1);
    if (surf === 'snow') max *= 0.68;
    if (p.strip) max *= 1.5;
    if (p.fx.ghost || p.fx.invisible) max *= 1.2;
    if (g && p.fx.goo && !g.move && !w.goo.some((q) => q.of === p.id && Math.abs(q.x - cx) < 22 && q.pl === g)) w.goo.push({ x: cx, y: g.y, pl: g, of: p.id, life: 5 });
    p.stuck = !!g && w.goo.some((q) => q.of !== p.id && q.pl === g && Math.abs(q.x - cx) < 22);
    if (p.stuck) max *= 0.4;
    if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dashDir * C.DASH; p.vy = 0;
      if (p.dashT <= 0) p.vx = p.dashDir * Math.max(max, 320);
    } else if (!p.lockX) {
      let rate = g ? (dir ? C.ACC : C.FRIC) : dir ? C.AIR : C.AIRFRIC;
      if (surf === 'ice') rate = dir ? 850 : 260;
      p.vx = approach(p.vx, dir * max, rate * dt);
    }
    if (dash && !p.dashCd) {
      p.dashT = C.DASHT; p.dashCd = C.DASHCD; p.dashDir = dash; p.face = dash; p.jumping = false;
      emit(w, 'dash', { p });
    }

    // Jumping
    const boost = p.fx.jump ? 1.3 : 1;
    if (pressU) p.buffer = 0.12;
    if (p.buffer > 0) {
      let did = null;
      if (p.coyote > 0) { p.vy = -C.JUMP * boost; did = 'jump'; }
      else if (p.wall) {
        p.vy = -C.WALLY * boost; p.vx = -p.wall * C.WALLX; p.face = -p.wall; p.lockX = 0.15; p.airJump = airJumps(p); did = 'walljump';
      } else if (p.airJump && !p.fx.jetpack) { p.vy = -C.JUMP2 * boost; p.airJump--; did = 'jump2'; }
      if (did) {
        p.buffer = p.coyote = p.wallT = p.dashT = 0; p.wall = 0; p.jumping = true; p.ground = null;
        emit(w, did, { p });
      }
    }

    // Dropping through thin platforms
    if (pressD && g && (g.thin || (p.fx.ghost && !g.hard))) { p.drop = g; p.dropT = 0.25; p.ground = null; p.coyote = 0; p.y += 1; }

    // Falling
    if (p.dashT <= 0) {
      let a = C.GRAV * grav;
      if (p.vy < 0 && p.jumping && !U) a *= 2.2; // short hop when up is released early
      if (D && !p.ground) a += 2600;
      const cap = (D ? C.FASTFALL : C.MAXFALL) * (grav < 1 && !D ? 0.5 : 1);
      p.vy = p.vy > cap ? approach(p.vy, cap, 3000 * dt) : Math.min(p.vy + a * dt, cap);
      if (p.fx.jetpack && U) { p.vy = approach(p.vy, -400, 5200 * dt); p.jumping = false; }
      if (vent && !D) { p.vy = approach(p.vy, -860, 7200 * dt); p.jumping = false; p.airJump = airJumps(p); }
    }
    p.sliding = !p.ground && !!p.wall && dir === p.wall && p.vy > 0 && !D;
    if (p.sliding) p.vy = Math.min(p.vy, C.SLIDE);

    // Moving, carried along by platforms
    if (p.ground && p.ground.move && p.ground.on) { p.y = p.ground.y - p.h; moveX(w, p, p.ground.vx * dt); }
    moveX(w, p, (p.vx + p.ex) * dt);
    moveY(w, p, p.vy * dt);
    p.x = Math.max(16, Math.min(C.W - 16 - p.w, p.x));
    if (p.y < 0) { p.y = 0; p.vy = Math.max(0, p.vy); }
    if (p.y > C.H - p.h) { p.y = C.H - p.h; p.vy = 0; }

    // Map gadgets
    const mx = p.x + p.w / 2, feet = p.y + p.h;
    for (const pad of w.pads)
      if (p.vy >= 0 && mx > pad.x && mx < pad.x + pad.w && feet >= pad.y && feet <= pad.y + pad.h + 4) {
        p.vy = -1150; p.ground = null; p.coyote = 0; p.airJump = airJumps(p); p.jumping = false; pad.hit = w.t;
        emit(w, 'bounce', { p });
      }
    let inPortal = false;
    for (const t of w.teles)
      for (const [from, to] of [[t.a, t.b], [t.b, t.a]]) {
        if (inPortal || Math.abs(mx - from.x) > 16 || feet > from.y + 4 || feet < from.y - 45) continue;
        inPortal = true;
        if (p.tpIn) continue;
        emit(w, 'teleport', { p, x: mx, y: cy, x2: to.x, y2: to.y - 20, color: t.color });
        p.x = to.x - p.w / 2; p.y = to.y - p.h; p.vy = 0; p.tpIn = true; p.ground = null; p.dashT = 0;
      }
    if (!inPortal) p.tpIn = false;
    for (const s of w.switches)
      if (!s.cd && Math.abs(mx - s.x) < 24 && Math.abs(feet - s.y) < 6 && p.ground) {
        s.cd = 8; s.act(w); emit(w, 'switch', { s });
      }
    if (w.lava && p.y + p.h > w.lavaY + 6) {
      p.vy = -980; p.stun = 0.3; p.burn = 1.6; p.ground = null; p.coyote = 0; p.airJump = airJumps(p); p.jumping = false; p.dashT = 0;
      emit(w, 'burn', { p });
    }
  }

  function checkTags(w) {
    const it = w.it;
    if (it.stun > 0 || it.frozen > 0) return;
    const reach = { x: it.x - 3, y: it.y - 3, w: it.w + 6, h: it.h + 6 };
    const fake = w.decoys.find((d) => d.of !== it && overlap(reach, d));
    if (fake) { fake.life = 0; it.stun = 0.35; emit(w, 'pop', { p: fake }); return; }
    for (const p of w.players) {
      if (p === it || !p.alive || p.immune > 0 || p.fx.ghost || !overlap(reach, p)) continue;
      const away = p.x >= it.x ? 1 : -1;
      if (p.fx.shield) {
        delete p.fx.shield; p.immune = 1; it.stun = 0.6; it.vx = -away * 420; it.vy = -260;
        emit(w, 'block', { p });
        return;
      }
      w.it = p; w.tags++; it.tags++;
      it.immune = C.IMMUNE; p.stun = C.TAGSTUN; p.vx = away * 260; p.vy = -220; p.dashT = 0;
      // A last-second tag still leaves time to answer, a little less each time.
      const floor = Math.max(0, 2 - w.overtime * 0.4);
      if (w.fuse < floor) { w.fuse = floor; w.overtime++; }
      emit(w, 'tag', { p, by: it });
      return;
    }
  }

  // Decoys are full characters that run and hop on their own until touched.
  function stepDecoys(w, dt) {
    for (const d of w.decoys) {
      d.life -= dt; d.think -= dt; d.hold -= dt;
      if (d.think <= 0) { d.think = 0.4 + w.rng() * 0.7; d.hold = 0.3; if (w.rng() < 0.15) d.dir *= -1; }
      if (d.wall || d.x < 20 || d.x > C.W - 20 - d.w) d.dir = d.x < C.W / 2 && d.x < 60 ? 1 : d.x > C.W - 100 ? -1 : -d.dir;
      stepPlayer(w, d, { left: d.dir < 0, right: d.dir > 0, up: d.hold > 0 }, dt);
      if (d.life <= 0) emit(w, 'pop', { p: d });
    }
    w.decoys = w.decoys.filter((d) => d.life > 0 && d.of.alive);
  }

  // Blink waits until "it" gets close, then jumps you to the far side of the map.
  // For "it", it fires at once and lands near the closest rival.
  function tryBlink(w, p) {
    const it = w.it, gap = (x, y, q) => Math.hypot(x - q.x - q.w / 2, y - q.y - q.h / 2);
    if (w.phase !== 'play' || !it || p.stun || p.frozen) return;
    const x = p.x + p.w / 2, y = p.y + p.h / 2;
    if (p !== it && gap(x, y, it) > 105) return;
    const safe = w.spots.filter(([, sy]) => !w.lava || sy + 40 < Math.min(w.lavaY, w.lavaRising ? w.lava.high : C.H));
    let to;
    if (p === it) {
      const prey = alive(w).filter((q) => q !== p).sort((a, b) => gap(x, y, a) - gap(x, y, b))[0];
      const near = ([sx, sy]) => Math.abs(gap(sx, sy, prey) - 190); // close, but with time to react
      to = safe.sort((a, b) => near(a) - near(b))[0];
    } else to = safe.sort((a, b) => gap(b[0], b[1], it) - gap(a[0], a[1], it))[Math.floor(w.rng() * 3)];
    delete p.fx.blink;
    emit(w, 'teleport', { p, x, y, x2: to[0], y2: to[1], color: Tag.POWERS.blink.color });
    p.x = to[0] - p.w / 2; p.y = to[1] + 30 - p.h; p.vx = p.vy = 0; p.dashT = 0; p.ground = null; p.tpIn = true;
  }

  function stepItems(w, dt) {
    if (w.phase === 'over' || !w.powers.length) return;
    if ((w.itemT -= dt) <= 0) {
      const [lo, hi] = w.rate.every;
      w.itemT = lo + w.rng() * (hi - lo);
      const free = w.spots.filter(([x, y]) =>
        !w.items.some((i) => i.x === x && i.y === y) && !(w.lava && y > w.lava.high - 20 && w.t % 26 > 6 && w.t % 26 < 24));
      if (w.items.length < w.rate.max && free.length) {
        const [x, y] = free[Math.floor(w.rng() * free.length)];
        w.items.push({ x, y, id: w.powers[Math.floor(w.rng() * w.powers.length)], life: 12 });
      }
    }
    for (const it of w.items) {
      it.life -= dt;
      const p = w.players.find((p) => p.alive && overlap(p, { x: it.x - 16, y: it.y - 16, w: 32, h: 32 }));
      if (p) { it.life = 0; Tag.usePower(w, p, it.id); }
    }
    w.items = w.items.filter((i) => i.life > 0 && !(w.lava && i.y > w.lavaY));
  }

  Tag.usePower = function (w, p, id) {
    const pow = Tag.POWERS[id];
    if (id === 'decoy')
      for (const dir of [-1, 1])
        w.decoys.push({ ...p, key: `d${w.decoyN++}`, of: p, bot: null, fx: {}, prev: {}, stun: 0, frozen: 0, dashT: 0, vx: dir * C.RUN, dir, life: pow.life, think: 0.15 + w.rng() * 0.4, hold: 0 });
    else if (pow.dur) { p.fx[id] = pow.dur; if (id === 'jump') p.airJump = 2; }
    else
      for (const q of w.players) {
        if (q === p || !q.alive) continue;
        if (id === 'freeze') { if (Math.hypot(q.x - p.x, q.y - p.y) < pow.radius) { q.frozen = pow.hit; q.vx = 0; q.dashT = 0; } }
        else q.fx[id] = pow.hit;
      }
    emit(w, 'power', { p, id });
  };
})();
