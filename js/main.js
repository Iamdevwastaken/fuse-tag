// Menu, keyboard, match flow and the main loop.
(function () {
  const Tag = globalThis.Tag, $ = (s) => document.querySelector(s), DT = 1 / 120;
  const KEYS = [
    { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD' },
    { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight' },
    { up: 'KeyT', left: 'KeyF', down: 'KeyG', right: 'KeyH' },
    { up: 'KeyI', left: 'KeyJ', down: 'KeyK', right: 'KeyL' },
  ];
  const CAP = { ArrowUp: '↑', ArrowLeft: '←', ArrowDown: '↓', ArrowRight: '→' };
  const MODES = ['human', 'bot', 'off'], MODE_TEXT = { human: 'Player', bot: 'Bot', off: 'Off' };
  const SETTINGS = { slots: ['human', 'bot', 'bot', 'bot'], map: 'shuffle', fuse: 20, target: 3, level: 'normal', rate: 'normal', camera: 'follow', off: [], muted: false };
  try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem('fuse-tag') || '{}')); } catch { /* defaults */ }
  const save = () => { try { localStorage.setItem('fuse-tag', JSON.stringify(SETTINGS)); } catch { /* private window */ } };

  Tag.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  Tag.muted = SETTINGS.muted;

  const canvas = $('#game'), ctx = canvas.getContext('2d'), held = new Set(), pads = Tag.createPads();
  let world = null, match = null, paused = false, acc = 0, last = 0, scale = 1;

  // ---------- Menu ----------
  const cards = KEYS.map((k, i) => {
    const P = Tag.PLAYERS[i], el = document.createElement('div');
    el.className = 'player'; el.style.setProperty('--c', P.color);
    el.innerHTML = `<canvas width="160" height="130" aria-hidden="true"></canvas><h3>${P.name}</h3>
      <div class="caps" aria-label="Keys: ${P.keys}">${['up', 'left', 'down', 'right'].map((d) => `<kbd data-k="${k[d]}" class="${d}">${CAP[k[d]] || k[d].slice(3)}</kbd>`).join('')}</div>
      <p class="pad" hidden>Gamepad</p>
      <div class="seg" role="group" aria-label="${P.name} is played by">${MODES.map((m) => `<button data-m="${m}">${MODE_TEXT[m]}</button>`).join('')}</div>`;
    el.querySelectorAll('button').forEach((b) => (b.onclick = () => { SETTINGS.slots[i] = b.dataset.m; if (b.dataset.m !== 'human') pads.release(i); sync(); }));
    $('#players').append(el);
    return { el, ctx: el.querySelector('canvas').getContext('2d'), hop: 0, v: 0 };
  });
  for (const m of [{ id: 'shuffle', name: 'Shuffle', blurb: 'A different map every round.' }, ...Tag.MAPS]) {
    const b = document.createElement('button');
    b.className = 'map'; b.dataset.map = m.id; b.innerHTML = `<canvas width="384" height="216" aria-hidden="true"></canvas><strong>${m.name}</strong>`;
    b.onclick = () => { SETTINGS.map = m.id; sync(); };
    $('#maps').append(b);
    const cv = b.querySelector('canvas');
    if (m.create) Tag.thumbnail(cv, m);
    else Tag.MAPS.forEach((d, i) => { const q = document.createElement('canvas'); q.width = 192; q.height = 108; Tag.thumbnail(q, d); cv.getContext('2d').drawImage(q, (i % 2) * 192, (i >> 1) * 108); });
  }
  document.querySelectorAll('[data-set]').forEach((g) => g.querySelectorAll('button').forEach((b) => (b.onclick = () => {
    SETTINGS[g.dataset.set] = isNaN(b.value) ? b.value : +b.value; sync();
  })));
  // Powerups: click to switch each one on or off
  const POWER_IDS = Object.keys(Tag.POWERS);
  for (const id of POWER_IDS) {
    const b = document.createElement('button'), P = Tag.POWERS[id];
    b.className = 'power'; b.dataset.power = id; b.title = P.name;
    b.innerHTML = `<canvas width="72" height="72" aria-hidden="true"></canvas><span>${P.short}</span>`;
    b.onclick = () => { SETTINGS.off = SETTINGS.off.includes(id) ? SETTINGS.off.filter((o) => o !== id) : [...SETTINGS.off, id]; sync(); };
    Tag.drawIcon(b.querySelector('canvas').getContext('2d'), id, 36, 36, 1.9); $('#powers').append(b);
  }
  $('#all-on').onclick = () => { SETTINGS.off = []; sync(); };
  $('#all-off').onclick = () => { SETTINGS.off = [...POWER_IDS]; sync(); };

  function sync() {
    cards.forEach((c, i) => { c.el.classList.toggle('off', SETTINGS.slots[i] === 'off'); c.el.querySelector('.pad').hidden = !pads.state(i); c.el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === SETTINGS.slots[i])); });
    document.querySelectorAll('.map').forEach((b) => b.setAttribute('aria-pressed', b.dataset.map === SETTINGS.map));
    document.querySelectorAll('[data-set]').forEach((g) => g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.value === String(SETTINGS[g.dataset.set]))));
    document.querySelectorAll('.power').forEach((b) => b.setAttribute('aria-pressed', !SETTINGS.off.includes(b.dataset.power)));
    Tag.wholeMap = SETTINGS.camera === 'whole';
    const m = Tag.MAPS.find((m) => m.id === SETTINGS.map);
    $('#blurb').textContent = m ? m.blurb : 'A different map every round.';
    const n = SETTINGS.slots.filter((s) => s !== 'off').length;
    $('#start').disabled = n < 2; $('#start').textContent = n < 2 ? 'Needs 2 players' : 'Start game';
    document.querySelectorAll('.mute').forEach((b) => { b.textContent = Tag.muted ? 'Sound off' : 'Sound on'; });
    save();
  }
  const toggleMute = () => { Tag.muted = SETTINGS.muted = !Tag.muted; sync(); };

  // ---------- Match ----------
  const show = (id) => ['menu', 'pause', 'result'].forEach((s) => ($('#' + s).hidden = s !== id));

  function startMatch() {
    Tag.unlockAudio();
    const order = Tag.MAPS.map((m) => m.id).sort(() => Math.random() - 0.5);
    match = { scores: [0, 0, 0, 0], target: SETTINGS.target, round: 0, order, slots: SETTINGS.slots.map((s, id) => ({ id, bot: s === 'bot' ? SETTINGS.level : null, off: s === 'off' })).filter((s) => !s.off) };
    startRound();
  }
  function startRound() {
    const id = SETTINGS.map === 'shuffle' ? match.order[match.round % match.order.length] : SETTINGS.map;
    match.round++; match.scored = false;
    world = Tag.createWorld(Tag.MAPS.find((m) => m.id === id), match.slots, { fuse: SETTINGS.fuse, rate: SETTINGS.rate, powers: POWER_IDS.filter((id) => !SETTINGS.off.includes(id)) });
    Tag.resetRender(); paused = false; acc = 0; pads.clearDash(); $('#lost').hidden = true; show(null); document.activeElement?.blur();
  }
  function endRound() {
    match.scored = true;
    const id = world.winner.id, P = Tag.PLAYERS[id];
    match.scores[id]++;
    const done = match.scores[id] >= match.target;
    match.next = done ? startMatch : startRound;
    const mine = world;
    setTimeout(() => {
      if (world !== mine) return;
      $('#result h2').textContent = done ? `${P.name} wins the match!` : `${P.name} wins the round`;
      $('#result h2').style.color = P.color;
      $('#standings').replaceChildren(...match.slots.map((s) => {
        const li = document.createElement('li'); li.textContent = `${Tag.PLAYERS[s.id].name}: ${match.scores[s.id]}`; li.style.setProperty('--c', Tag.PLAYERS[s.id].color); return li;
      }));
      $('#next').textContent = done ? 'Play again' : 'Next round'; show('result');
    }, 1300);
  }
  function toMenu() { world = match = null; paused = false; show('menu'); }
  function pause(on) { if (!world || !$('#result').hidden) return; paused = on; held.clear(); pads.clearDash(); if (!on) $('#lost').hidden = true; show(on ? 'pause' : null); }

  $('#start').onclick = startMatch;
  $('#next').onclick = () => match.next();
  $('#resume').onclick = () => pause(false);
  document.querySelectorAll('.to-menu').forEach((b) => (b.onclick = toMenu));
  document.querySelectorAll('.mute').forEach((b) => (b.onclick = toggleMute));

  // ---------- Keyboard ----------
  const owner = (code) => KEYS.findIndex((k) => Object.values(k).includes(code));
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    Tag.unlockAudio();
    const who = owner(e.code);
    if (who >= 0) {
      e.preventDefault(); held.add(e.code);
      if (!world && !e.repeat) {
        if (SETTINGS.slots[who] !== 'human') { SETTINGS.slots[who] = 'human'; sync(); } // press your keys to join
        if (e.code === KEYS[who].up && cards[who].hop >= 0) cards[who].v = -330;
      }
    } else if (e.repeat) return;
    else if (e.code === 'Escape' || e.code === 'KeyP') pause(!paused);
    else if (e.code === 'KeyM') toggleMute();
    else if (e.code === 'Enter' || e.code === 'Space') {
      if (document.activeElement?.tagName === 'BUTTON') return; // the button handles it
      if (!$('#result').hidden) { e.preventDefault(); match.next(); }
      else if (!world && !$('#start').disabled) { e.preventDefault(); startMatch(); }
      else if (paused) { e.preventDefault(); pause(false); }
    }
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); if (world && world.phase !== 'over') pause(true); });

  addEventListener('pointerdown', Tag.unlockAudio);

  // ---------- Gamepads ----------
  const before = {}; // what each slot was before a gamepad took it
  function pollPads() {
    const { pressed, lost } = pads.poll(navigator.getGamepads ? navigator.getGamepads() : []);
    for (const slot of lost) {
      if (world && world.phase !== 'over') {
        pause(true);
        $('#lost').textContent = `${Tag.PLAYERS[slot].name}'s gamepad disconnected. Reconnect it and press A, or use ${Tag.PLAYERS[slot].keys}.`;
        $('#lost').hidden = false;
      }
      sync();
    }
    for (const { index, slot, pressed: p } of pressed) {
      if (slot < 0) {
        // Mid-match, a gamepad can only take over a person who has no gamepad.
        if (!world) { const s = pads.join(index, SETTINGS.slots); if (s >= 0) { before[s] = SETTINGS.slots[s]; SETTINGS.slots[s] = 'human'; cards[s].v = -330; } }
        else if (paused) {
          const open = [0, 1, 2, 3].map((i) => (match.slots.some((s) => s.id === i && !s.bot) ? 'open' : 'human'));
          if (open.some((o, i) => o === 'open' && !pads.state(i))) { pads.join(index, open); $('#lost').hidden = true; }
        }
        pads.clearDash(); sync();
      } else if (!world) {
        if (p.prev || p.next) {
          const to = pads.move(index, p.next ? 1 : -1);
          if (to !== slot) { SETTINGS.slots[slot] = before[slot] || 'human'; before[to] = SETTINGS.slots[to]; SETTINGS.slots[to] = 'human'; cards[to].v = -330; sync(); }
        }
        if (p.up) cards[slot].v = -330;
        if (p.start && !$('#start').disabled) startMatch();
      } else if (p.start) {
        if (!$('#result').hidden) match.next(); else pause(!paused);
      }
    }
  }

  // ---------- Loop ----------
  function resize() {
    const s = Math.min(innerWidth / 1280, innerHeight / 780), dpr = Math.min(2, devicePixelRatio || 1);
    canvas.style.width = `${1280 * s}px`; canvas.style.height = `${780 * s}px`;
    canvas.width = Math.round(1280 * s * dpr); canvas.height = Math.round(780 * s * dpr); scale = s * dpr;
  }
  addEventListener('resize', resize);

  // Keyboard and gamepad both work for a player, whichever they pick up.
  function human(id, p) {
    const pad = pads.state(id) || {}, inp = { dash: 0 };
    for (const k of ['left', 'right', 'up', 'down']) inp[k] = held.has(KEYS[id][k]) || !!pad[k];
    if (p && pads.takeDash(id)) {
      const dir = inp.right - inp.left;
      inp.dash = dir ? (p.fx.reverse ? -dir : dir) : p.face;
    }
    return inp;
  }

  function drawMenu(dt, now) {
    cards.forEach((c, i) => {
      c.v += 1100 * dt; c.hop += c.v * dt; if (c.hop > 0) { c.hop = 0; c.v = 0; }
      const k = human(i), g = c.ctx, off = SETTINGS.slots[i] === 'off';
      const lr = k.right - k.left; if (lr) c.face = lr;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 160, 130); g.scale(2.1, 2.1);
      Tag.drawCharacter(g, i, 38 + lr * 5, 59 + c.hop * 0.25, { face: c.face || 1, squash: k.down ? 0.25 : 0, eyes: off || (now / 1000 + i) % 3.5 < 0.12 ? 'shut' : 'open' });
      c.el.querySelectorAll('kbd').forEach((b) => b.classList.toggle('on', held.has(b.dataset.k)));
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    pollPads();
    if (!world) return drawMenu(dt, now);
    if (!paused) {
      for (acc += dt; acc >= DT; acc -= DT) {
        Tag.step(world, world.players.map((p) => (!p.alive ? {} : p.bot ? Tag.botInput(world, p, DT) : human(p.id, p))), DT);
        for (const e of world.events) { Tag.renderEvent(world, e); Tag.sound(e.type); }
        world.events.length = 0;
      }
      if (world.phase === 'over' && !match.scored) endRound();
    }
    Tag.render(ctx, scale, world, match, now);
  }

  Tag.debug = { get world() { return world; } };
  resize(); sync(); show('menu'); requestAnimationFrame(frame);
})();
