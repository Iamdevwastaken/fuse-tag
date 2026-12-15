// Map definitions. Each create() returns fresh state, so a round can change it freely.
// Arena is 1920 x 1080. Platforms are {x,y,w,h} plus:
//   thin    - jump up through it, press down to drop through
//   hard    - ghosts cannot pass through it
//   surf    - 'ice' | 'snow' | 'speed'
//   crumble - falls shortly after someone stands on it
//   move    - {dx,dy,period}: slides back and forth
//   phase   - 'A' | 'B': the two groups take turns being solid
(function () {
  const Tag = (globalThis.Tag = globalThis.Tag || {});

  const thin = (x, y, w, o) => ({ x, y, w, h: 16, thin: true, ...o });
  const block = (x, y, w, h, o) => ({ x, y, w, h, ...o });
  const ground = (x, w, o) => ({ x, y: 1040, w, h: 60, hard: true, ...o });
  // A thin platform and its mirror image on the other side of the map
  const pair = (x, y, w, o) => [thin(x, y, w, o), thin(1920 - x - w, y, w, o)];
  const walls = () => [
    { x: -40, y: -400, w: 56, h: 1600, hard: true, wall: true },
    { x: 1904, y: -400, w: 56, h: 1600, hard: true, wall: true },
  ];

  Tag.MAPS = [
    {
      id: 'space', name: 'Space Station',
      blurb: 'Float in low gravity, hop through teleporters, and hold on when the airlocks open.',
      create: () => ({
        theme: 'space',
        plats: [
          ...walls(), ground(0, 1920),
          block(600, 970, 30, 70), block(1290, 970, 30, 70), block(948, 220, 24, 130),
          ...pair(140, 920, 240), ...pair(520, 900, 200), thin(850, 920, 220),
          ...pair(340, 790, 220),
          ...pair(60, 670, 220), ...pair(600, 680, 180), thin(860, 680, 200),
          ...pair(320, 560, 220),
          ...pair(60, 440, 200), ...pair(600, 440, 180), thin(860, 460, 200),
          ...pair(320, 320, 220),
          ...pair(100, 200, 180), ...pair(560, 200, 220),
        ],
        zones: [
          { type: 'lowg', x: 760, y: 0, w: 400, h: 1040 },
          { type: 'wind', x: 16, y: 930, w: 944, h: 110, vx: -230, off: 6, on: 2.5 },
          { type: 'wind', x: 960, y: 930, w: 944, h: 110, vx: 230, off: 6, on: 2.5 },
        ],
        teles: [
          { a: { x: 70, y: 1040 }, b: { x: 1800, y: 440 }, color: '#ff9f5a' },
          { a: { x: 1850, y: 1040 }, b: { x: 120, y: 440 }, color: '#6fe3ff' },
          { a: { x: 140, y: 200 }, b: { x: 1780, y: 200 }, color: '#8df08a' },
        ],
        pads: [],
        switches: [{ x: 960, y: 680, label: 'Airlocks open!', act: (w) => Tag.trigger(w, 'wind') }],
        spots: [[260, 890], [1660, 890], [960, 890], [450, 760], [1470, 760], [690, 650], [1230, 650], [430, 530], [1490, 530], [960, 430], [430, 290], [1490, 290], [670, 170], [1250, 170], [960, 1010]],
        spawns: [[260, 920], [1660, 920], [430, 320], [1490, 320]],
      }),
    },
    {
      id: 'volcano', name: 'Volcano',
      blurb: 'The lava rises, the ledges crumble, and the vents will throw you sky-high.',
      create: () => ({
        theme: 'volcano',
        plats: [
          ...walls(), block(945, 410, 30, 80),
          ...pair(60, 960, 220), ...pair(420, 960, 200), thin(850, 970, 220),
          ...pair(220, 840, 220), ...pair(620, 850, 190),
          ...pair(50, 720, 200), ...pair(420, 730, 200, { crumble: true }), thin(860, 730, 200),
          ...pair(230, 600, 210), ...pair(640, 610, 180),
          ...pair(50, 480, 190), ...pair(440, 490, 180, { crumble: true }), thin(860, 490, 200),
          ...pair(240, 360, 200), ...pair(650, 370, 170),
          ...pair(60, 240, 180, { crumble: true }), ...pair(430, 245, 170), thin(870, 250, 180),
        ],
        zones: [
          { type: 'vent', x: 340, y: 230, w: 60, h: 830, off: 5, on: 2.2 },
          { type: 'vent', x: 1520, y: 230, w: 60, h: 830, off: 5, on: 2.2, shift: 3.6 },
          { type: 'vent', x: 790, y: 230, w: 60, h: 830, off: 6, on: 2, shift: 2 },
          { type: 'vent', x: 1070, y: 230, w: 60, h: 830, off: 6, on: 2, shift: 5.5 },
        ],
        teles: [], pads: [],
        switches: [{ x: 895, y: 490, label: 'Vents erupt!', act: (w) => Tag.trigger(w, 'vent') }],
        lava: { low: 1056, high: 790 },
        spots: [[520, 930], [1400, 930], [300, 810], [1620, 810], [960, 700], [300, 570], [1620, 570], [730, 580], [1190, 580], [300, 330], [1620, 330], [735, 340], [1185, 340], [960, 220]],
        spawns: [[300, 600], [1620, 600], [300, 360], [1620, 360]],
      }),
    },
    {
      id: 'ice', name: 'Frozen Peaks',
      blurb: 'Slide on the ice, wade through the snow, and ride the gusts up high.',
      create: () => {
        const ice = { surf: 'ice' }, snow = { surf: 'snow' };
        return {
          theme: 'ice',
          plats: [
            ...walls(), ground(0, 560, snow), ground(560, 800, ice), ground(1360, 560, snow),
            block(16, 950, 150, 90, snow), block(1754, 950, 150, 90, snow), block(948, 500, 24, 110, ice),
            ...pair(270, 920, 220, ice), ...pair(620, 920, 180, ice), thin(860, 900, 200, ice),
            ...pair(60, 800, 200, snow), ...pair(440, 800, 220, ice), ...pair(720, 780, 160, ice),
            ...pair(230, 680, 200, snow), ...pair(560, 670, 180, ice), thin(860, 660, 200, snow),
            ...pair(50, 560, 180, ice), ...pair(380, 560, 200, ice), ...pair(700, 550, 150, snow),
            ...pair(210, 440, 180, snow), ...pair(560, 430, 180, ice), thin(860, 440, 200, ice),
            ...pair(60, 320, 170, snow), ...pair(380, 320, 190, ice), ...pair(700, 320, 150, ice),
            ...pair(230, 200, 180, snow), ...pair(560, 200, 170, ice), thin(870, 200, 180, snow),
          ],
          zones: [{ type: 'wind', x: 16, y: 0, w: 1888, h: 600, vx: 170, off: 4.5, on: 3.5, alternate: true }],
          teles: [], pads: [],
          switches: [{ x: 900, y: 660, label: 'Blizzard gust!', act: (w) => Tag.trigger(w, 'wind') }],
          spots: [[380, 890], [1540, 890], [160, 770], [1760, 770], [550, 770], [1370, 770], [330, 650], [1590, 650], [480, 530], [1440, 530], [960, 410], [300, 410], [1620, 410], [645, 170], [1275, 170], [960, 1010]],
          spawns: [[380, 920], [1540, 920], [300, 440], [1620, 440]],
        };
      },
    },
    {
      id: 'neon', name: 'Neon City',
      blurb: 'Hit the speed strips, bounce off the pads, and watch for walls that blink in and out.',
      create: () => {
        const speed = { surf: 'speed' };
        return {
          theme: 'neon',
          plats: [
            ...walls(), ground(0, 440), ground(440, 1040, speed), ground(1480, 440),
            ...pair(90, 920, 220), ...pair(520, 920, 200), thin(860, 920, 200),
            ...pair(340, 800, 200, speed), ...pair(690, 800, 160),
            ...pair(170, 680, 180), ...pair(530, 680, 190, speed),
            ...pair(300, 560, 190), ...pair(720, 560, 150),
            ...pair(480, 440, 190, speed), thin(860, 450, 200),
            ...pair(240, 320, 200), ...pair(680, 320, 160),
            ...pair(440, 200, 180, speed), thin(870, 200, 180, speed),
            thin(895, 690, 130, { move: { dx: 130, dy: 0, period: 6 } }),
            thin(30, 540, 120, { move: { dx: 0, dy: 160, period: 8 } }),
            thin(1770, 540, 120, { move: { dx: 0, dy: -160, period: 8 } }),
            block(620, 940, 24, 100, { phase: 'A' }), block(1276, 940, 24, 100, { phase: 'B' }),
            block(948, 770, 24, 100, { phase: 'A' }), block(948, 300, 24, 100, { phase: 'B' }),
            thin(80, 200, 150, { phase: 'A' }), thin(1690, 200, 150, { phase: 'B' }),
          ],
          zones: [], teles: [],
          pads: [{ x: 330, y: 1028, w: 70, h: 12 }, { x: 1520, y: 1028, w: 70, h: 12 }],
          switches: [{ x: 900, y: 920, label: 'Walls swapped!', act: (w) => Tag.trigger(w, 'phase') }],
          spots: [[200, 890], [1720, 890], [440, 770], [1480, 770], [770, 770], [1150, 770], [260, 650], [1660, 650], [395, 530], [1525, 530], [960, 420], [340, 290], [1580, 290], [530, 170], [1390, 170], [960, 1010]],
          spawns: [[200, 920], [1720, 920], [340, 320], [1580, 320]],
        };
      },
    },
  ];
})();
