# Fuse Tag

Hot potato tag for up to 4 players on one keyboard. **Play it: https://iamdevwastaken.github.io/fuse-tag/**

To run it on your own computer, open `index.html` in a browser; there is nothing to install.

| Player | Keys |
| --- | --- |
| Red | WASD |
| Blue | Arrow keys |
| Green | TFGH |
| Yellow | IJKL |

Gamepads work too, alone or mixed with the keyboard. Press A to join and LB or RB to switch player.
Stick or d-pad moves, A jumps, B, X or the right trigger dashes, and Start begins and pauses.

Esc or P pauses, M mutes.

- `js/maps.js`: map layouts and gadgets. Add a map by adding an entry.
- `js/sim.js`: rules, physics and powerups. The numbers to tune are in `C` and `POWERS` at the top.
- `js/bots.js`: computer players.
- `js/gamepad.js`: gamepad buttons and who each pad controls.
- `js/render.js`, `js/audio.js`, `js/main.js`: drawing, sound, menu and input.

After changing a file, raise the `?v=` numbers in `index.html` so browsers load the new version.

Every change on the `main` branch goes live on the website within a few minutes.

Tests: `node --test`
