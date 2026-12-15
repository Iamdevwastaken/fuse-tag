// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
require('../js/maps.js'); require('../js/sim.js'); require('../js/bots.js'); require('../js/gamepad.js');
const Tag = globalThis.Tag, DT = 1 / 120;

const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const world = (map = 'space', n = 2, opts = {}) => {
  const w = Tag.createWorld(Tag.MAPS.find((m) => m.id === map), Array.from({ length: n }, (_, id) => ({ id })), { rng: seeded(1), ...opts });
  w.itemT = 1e9;
  return w;
};
const run = (w, secs, inputs = []) => { for (let t = 0; t < secs; t += DT) Tag.step(w, typeof inputs === 'function' ? inputs(t) : inputs, DT); };
const put = (p, x, feet) => { p.x = x - p.w / 2; p.y = feet - p.h; p.vx = p.vy = 0; };
const types = (w) => w.events.map((e) => e.type);
// An open world: "it" is player 0 and play has begun
const live = (map, n, opts) => { const w = world(map, n, opts); w.it = w.players[0]; w.phase = 'play'; w.events = []; return w; };

test('a tag passes "it" on, and cannot be returned straight away', () => {
  const w = live('space', 2), [a, b] = w.players;
  put(a, 200, 1040); put(b, 220, 1040);
  run(w, 0.05);
  assert.equal(w.it, b);
  assert.ok(a.immune > 0);
  put(a, 800, 1040); put(b, 800, 1040); b.stun = 0;
  run(w, 0.05);
  assert.equal(w.it, b, 'immune player was tagged back');
});

test('a shield blocks one tag', () => {
  const w = live('space', 2), [a, b] = w.players;
  put(a, 200, 1040); put(b, 220, 1040); Tag.usePower(w, b, 'shield');
  run(w, 0.05);
  assert.equal(w.it, a); assert.ok(!b.fx.shield); assert.ok(types(w).includes('block'));
});

test('the fuse eliminates players until one is left', () => {
  const w = world('space', 3, { fuse: 1 });
  w.spawns = []; put(w.players[0], 110, 1040); put(w.players[1], 800, 1040); put(w.players[2], 1800, 1040);
  run(w, 12);
  assert.equal(w.phase, 'over'); assert.equal(Tag.alive(w).length, 1); assert.equal(w.winner, Tag.alive(w)[0]);
  assert.equal(types(w).filter((t) => t === 'boom').length, 2);
});

test('last-second tags cannot extend the fuse forever', () => {
  const w = live('space', 2, { fuse: 1 }), [a, b] = w.players;
  for (let t = 0; t < 30 && w.phase === 'play'; t += DT) { put(a, 800, 1040); put(b, 810, 1040); Tag.step(w, [], DT); }
  assert.notEqual(w.phase, 'play');
});

test('jump, double jump and wall jump', () => {
  const w = live('ice', 2), b = w.players[1];
  put(w.players[0], 1800, 950); put(b, 240, 1040); run(w, 0.05);
  let top = 1080;
  run(w, 0.9, (t) => { top = Math.min(top, b.y + b.h); return [{}, { up: t < 0.35 || t > 0.37 }]; });
  assert.ok(1040 - top > 245 && 1040 - top < 290, `double jump rose ${1040 - top}`);
  put(b, 32, 500); w.events = [];
  run(w, 0.25, [{}, { left: true }]); assert.ok(b.sliding);
  run(w, 0.05, [{}, { left: true, up: true }]);
  assert.ok(types(w).includes('walljump')); assert.ok(b.vx > 0);
});

test('double-tapping dashes, and holding does not', () => {
  const w = live('space', 2), b = w.players[1];
  put(w.players[0], 1700, 1040); put(b, 200, 1040); run(w, 0.02);
  run(w, 0.3, [{}, { right: true }]); assert.ok(!types(w).includes('dash'));
  run(w, 0.4);
  run(w, 0.2, (t) => [{}, { right: t < 0.05 || t > 0.1 }]);
  assert.ok(types(w).includes('dash'));
});

test('down drops through thin platforms but not the floor', () => {
  const w = live('space', 2), b = w.players[1];
  put(w.players[0], 1700, 1040); put(b, 260, 920); run(w, 0.05);
  assert.equal(b.ground.y, 920);
  run(w, 0.6, [{}, { down: true }]); assert.equal(b.ground.y, 1040);
  run(w, 0.1); run(w, 0.3, [{}, { down: true }]); assert.equal(b.ground.y, 1040);
});

test('ghosts pass through pillars, others do not', () => {
  for (const ghost of [false, true]) {
    const w = live('space', 2), b = w.players[1];
    put(w.players[0], 1660, 920); put(b, 550, 1040); if (ghost) Tag.usePower(w, b, 'ghost');
    run(w, 0.6, [{}, { right: true }]);
    assert.equal(b.x > 630, ghost);
  }
});

test('map gadgets: teleporter, bounce pad, lava, crumble, switch', () => {
  let w = live('space', 2), b = w.players[1];
  put(w.players[0], 800, 1040); put(b, 70, 1040); run(w, 0.1); assert.ok(b.x > 1700 && b.y < 440);
  run(w, 0.5); assert.ok(b.x > 1700, 'teleported straight back');
  w = live('neon', 2); b = w.players[1]; put(w.players[0], 1200, 1040); put(b, 365, 1040); run(w, 0.3); assert.ok(b.y < 860);
  w = live('volcano', 2); b = w.players[1]; put(w.players[0], 1040, 490); put(b, 960, 1070); run(w, 0.4); assert.ok(types(w).includes('burn'));
  w = live('volcano', 2); b = w.players[1]; put(w.players[0], 1620, 600); put(b, 150, 240); run(w, 0.8); assert.ok(types(w).includes('crumble'));
  w = live('space', 2); b = w.players[1]; put(w.players[0], 1660, 920); put(b, 960, 680); run(w, 0.1); assert.ok(w.zones.some((z) => z.type === 'wind' && z.active));
});

test('lava never traps anyone: no solid block hangs over it', () => {
  const w = world('volcano', 2);
  for (const s of w.plats.filter((p) => !p.thin && !p.wall))
    assert.ok(w.plats.some((p) => p.thin && p.y === s.y + s.h && p.x <= s.x && p.x + p.w >= s.x + s.w));
});

test('mega jump gives a third jump', () => {
  const w = live('space', 2), b = w.players[1]; put(w.players[0], 1700, 1040); put(b, 760, 1040); run(w, 0.05); Tag.usePower(w, b, 'jump');
  w.events = []; run(w, 1.2, (t) => [{}, { up: t % 0.3 < 0.2 }]);
  assert.equal(types(w).filter((e) => e.startsWith('jump')).length, 3);
});

test('ghosts cannot be tagged', () => {
  const w = live('space', 2), [a, b] = w.players; put(a, 200, 1040); put(b, 215, 1040); Tag.usePower(w, b, 'ghost');
  run(w, 0.5); assert.equal(w.it, a);
  delete b.fx.ghost; run(w, 0.05); assert.equal(w.it, b);
});

test('decoys run off, pop when "it" touches one, and expire', () => {
  const w = live('space', 2), [a, b] = w.players; put(a, 1700, 1040); put(b, 800, 1040); Tag.usePower(w, b, 'decoy');
  assert.equal(w.decoys.length, 2); run(w, 0.5); assert.ok(w.decoys[0].x < 760 && w.decoys[1].x > 840);
  a.x = w.decoys[0].x; a.y = w.decoys[0].y; run(w, 0.02);
  assert.equal(w.decoys.length, 1); assert.equal(w.it, a); assert.ok(a.stun > 0);
  put(a, 1700, 200); run(w, 6); assert.equal(w.decoys.length, 0);
});

test('slime slows rivals but not its owner', () => {
  const dist = (who) => {
    const w = live('space', 2), b = w.players[who]; w.it = w.players[0]; const floor = w.plats.find((p) => p.hard && !p.wall);
    for (let x = 700; x < 1200; x += 20) w.goo.push({ x, y: 1040, pl: floor, of: 1, life: 9 });
    put(w.players[1 - who], 200, 200); put(b, 720, 1040); run(w, 0.6, [{ right: true }, { right: true }]); return b.x - 720;
  };
  assert.ok(dist(0) < dist(1) * 0.6);
});

test('slime is only ever left on a platform, even through a teleporter', () => {
  const w = live('space', 2), b = w.players[1]; put(w.players[0], 900, 1040); put(b, 130, 1040); Tag.usePower(w, b, 'goo');
  run(w, 1.5, [{}, { left: true }]); assert.ok(types(w).includes('teleport'));
  for (const q of w.goo) assert.ok(q.x >= q.pl.x - 15 && q.x <= q.pl.x + q.pl.w + 15);
});

test('a magnet pulls rivals toward "it", and pushes "it" away from others', () => {
  for (const holder of [0, 1]) {
    const w = live('space', 2), [a, b] = w.players; put(a, 700, 1040); put(b, 900, 1040); Tag.usePower(w, w.players[holder], 'magnet');
    run(w, 0.3); if (holder === 0) assert.ok(b.x < 875); else assert.ok(a.x < 675);
  }
});

test('blink escapes "it", or brings "it" close to a rival', () => {
  let w = live('space', 2), [a, b] = w.players; put(a, 300, 1040); put(b, 700, 1040); Tag.usePower(w, b, 'blink');
  run(w, 0.1); assert.ok(b.fx.blink); put(a, 620, 1040); run(w, 0.05);
  assert.ok(!b.fx.blink); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 600); assert.equal(w.it, a);
  w = live('space', 2); [a, b] = w.players; put(a, 1700, 1040); put(b, 260, 200); Tag.usePower(w, a, 'blink'); run(w, 0.05);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 450); assert.equal(w.it, a);
});

test('only chosen powerups appear, and none when all are off', () => {
  for (const [powers, rate] of [[['shield', 'slow'], 'lots'], [[], 'lots'], [['jump'], 'few']]) {
    const w = world('space', 2, { powers, rate }); w.itemT = 1; const seen = new Set(); let most = 0;
    for (let i = 0; i < 60 / DT; i++) { w.phase = 'scatter'; w.phaseT = 9; Tag.step(w, [], DT); w.items.forEach((x) => seen.add(x.id)); most = Math.max(most, w.items.length); }
    assert.deepEqual([...seen].sort(), [...powers].sort()); assert.ok(most <= Tag.RATES[rate].max);
  }
});

const fakePad = (index, on = [], axes = [0, 0]) => ({ index, connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) });

test('gamepads: stick drift is ignored, presses fire once, and quick dashes are kept', () => {
  assert.ok(!Tag.readPad(fakePad(0, [], [0.2, 0.3])).right);
  assert.ok(Tag.readPad(fakePad(0, [], [-0.8, 0])).left);
  const g = Tag.createPads();
  assert.equal(g.poll([fakePad(0, [1])]).pressed.length, 1);
  assert.equal(g.poll([fakePad(0, [1])]).pressed.length, 0);
  g.poll([fakePad(0)]); g.join(0, ['bot', 'bot', 'bot', 'bot']);
  assert.ok(g.takeDash(0)); assert.ok(!g.takeDash(0));
});

test('gamepads: join free slots, never share one, and report unplugging', () => {
  const g = Tag.createPads(), modes = ['human', 'bot', 'off', 'bot'];
  g.poll([fakePad(0), null, fakePad(2)]);
  assert.equal(g.join(0, modes), 1); assert.equal(g.join(2, modes), 2);
  assert.equal(g.move(0, 1), 3); assert.equal(g.move(0, -1), 1);
  assert.deepEqual(g.poll([fakePad(0)]).lost, [2]);
});

for (const map of Tag.MAPS) {
  test(`${map.name}: bots can reach every spot`, () => {
    const w = world(map.id, 2), nav = Tag.buildNav(w);
    nav.dist.forEach((d, i) => d.forEach((v, j) => assert.ok(v < Infinity, `no path from ${nav.nodes[i].x},${nav.nodes[i].y} to ${nav.nodes[j].x},${nav.nodes[j].y}`)));
  });

  test(`${map.name}: bot rounds finish, with plenty of tags and nobody stuck`, (t) => {
    let tags = 0, secs = 0, longest = 0, powers = 0;
    const heat = new Set();
    for (let s = 0; s < 12; s++) {
      const bot = ['easy', 'normal', 'hard'][s % 3];
      const w = Tag.createWorld(map, [0, 1, 2, 3].map((id) => ({ id, bot })), { rng: seeded(s + 10) });
      const still = [0, 0, 0, 0], last = w.players.map((p) => [p.x, p.y]);
      while (w.phase !== 'over' && w.t < 200) {
        Tag.step(w, w.players.map((p) => (p.alive ? Tag.botInput(w, p, DT) : {})), DT);
        w.players.forEach((p, i) => {
          assert.ok(Number.isFinite(p.x + p.y) && p.x >= 16 && p.x <= Tag.C.W - 16 - p.w && p.y <= Tag.C.H - p.h);
          if (!p.alive) return;
          if (p.ground) heat.add(w.plats.indexOf(p.ground));
          if (Math.hypot(p.x - last[i][0], p.y - last[i][1]) > 30 || w.it !== p || w.phase !== 'play') { still[i] = 0; last[i] = [p.x, p.y]; }
          else longest = Math.max(longest, (still[i] += DT));
        });
        powers += w.events.filter((e) => e.type === 'power').length; w.events = [];
      }
      assert.equal(w.phase, 'over'); tags += w.tags; secs += w.t;
    }
    t.diagnostic(`tags/round ${(tags / 12).toFixed(1)}, ${(secs / 12).toFixed(0)}s, powers/round ${(powers / 12).toFixed(1)}, longest chaser stall ${longest.toFixed(1)}s, platforms used ${heat.size}`);
    assert.ok(tags / 12 >= 3, `only ${tags / 12} tags per round`);
    assert.ok(longest < 4, `a chaser stalled for ${longest}s`);
  });
}
