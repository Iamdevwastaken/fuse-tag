// Gamepads: reads each pad, finds fresh button presses, and gives each pad a player slot.
(function () {
  const Tag = (globalThis.Tag = globalThis.Tag || {});
  const DEAD = 0.35;

  // Standard layout: 0 A, 1 B, 2 X, 3 Y, 4/5 bumpers, 6/7 triggers, 9 Start, 12-15 d-pad
  Tag.readPad = function (pad) {
    const b = (i) => !!pad.buttons[i] && pad.buttons[i].pressed, x = pad.axes[0] || 0, y = pad.axes[1] || 0;
    return {
      left: b(14) || x < -DEAD, right: b(15) || x > DEAD, down: b(13) || y > 0.6,
      up: b(0) || b(12), dash: b(1) || b(2) || b(7), prev: b(4), next: b(5), start: b(9),
    };
  };

  Tag.createPads = function () {
    const pads = new Map(); // gamepad index -> { slot, now, dash }
    const taken = (slot) => [...pads.values()].some((p) => p.slot === slot);
    return {
      // Returns [{ index, slot, pressed: {up: true, ...} }] for pads with fresh presses, and pads that vanished.
      poll(list) {
        const pressed = [], lost = [], live = new Set();
        for (const pad of list) {
          if (!pad || !pad.connected) continue;
          live.add(pad.index);
          const p = pads.get(pad.index) || { slot: -1, now: {}, dash: false }, now = Tag.readPad(pad), fresh = {};
          for (const k in now) if (now[k] && !p.now[k]) fresh[k] = true;
          p.now = now; pads.set(pad.index, p);
          if (fresh.dash) p.dash = true; // kept until the game uses it, so a quick tap is never missed
          if (Object.keys(fresh).length) pressed.push({ index: pad.index, slot: p.slot, pressed: fresh });
        }
        for (const [i, p] of pads) if (!live.has(i)) { pads.delete(i); if (p.slot >= 0) lost.push(p.slot); }
        return { pressed, lost };
      },
      // Prefer a slot nobody is playing, then one that only has a keyboard.
      join(index, modes) {
        const free = [0, 1, 2, 3].filter((s) => !taken(s)), slot = free.find((s) => modes[s] !== 'human') ?? free[0] ?? -1;
        pads.get(index).slot = slot;
        return slot;
      },
      // Move to the nearest slot in that direction without a gamepad.
      move(index, dir) {
        const p = pads.get(index);
        for (let i = 1; i < 4; i++) { const s = (p.slot + dir * i + 4) % 4; if (!taken(s)) return (p.slot = s); }
        return p.slot;
      },
      release(slot) { for (const p of pads.values()) if (p.slot === slot) p.slot = -1; },
      state(slot) { for (const p of pads.values()) if (p.slot === slot) return p.now; return null; },
      takeDash(slot) { for (const p of pads.values()) if (p.slot === slot && p.dash) { p.dash = false; return true; } return false; },
      clearDash() { for (const p of pads.values()) p.dash = false; },
    };
  };
})();
