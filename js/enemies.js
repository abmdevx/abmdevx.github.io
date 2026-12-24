// One enemy type per map. melee enemies charge; the others shoot "shot"-coloured bolts.
function humanoid(g, body, legs, head, eyes, wide = 0.6) {
  g.legs = [
    limb(g, -0.18, 0.85, wide * 0.38, 0.85, legs),
    limb(g, 0.18, 0.85, wide * 0.38, 0.85, legs),
  ];
  box(g, wide, 0.75, wide * 0.6, body, 0, 1.22, 0);
  box(g, 0.42, 0.42, 0.42, head, 0, 1.82, 0);
  for (const x of [-0.1, 0.1]) box(g, 0.08, 0.07, 0.04, eyes, x, 1.86, -0.22, true);
  const x = wide / 2 + 0.11;
  limb(g, -x, 1.52, 0.17, 0.7, body);
  g.arm = limb(g, x, 1.52, 0.17, 0.7, body);
}
// weapons hang from the right hand, so they swing with the arm
const held = (g, w, h, d, c, y = -0.7, z = -0.35) => box(g.arm, w, h, d, c, 0, y, z);

const ENEMIES = {
  Dungeon: {
    name: 'Skeletons',
    hp: 80,
    speed: 1.1,
    melee: true,
    build(g) {
      humanoid(g, 0xd8d0bc, 0xbfb6a0, 0xece5d2, 0xff2200, 0.34);
      for (const y of [1.05, 1.25, 1.45]) box(g, 0.56, 0.07, 0.26, 0xece5d2, 0, y, 0);
      held(g, 0.07, 0.07, 1, 0x8c8f96);
    },
  },
  Lobby: {
    name: 'Rogue guards',
    hp: 100,
    speed: 1,
    shot: 0xffe14a,
    build(g) {
      humanoid(g, 0x15171f, 0x15171f, 0xd9a27a, 0x222222);
      box(g, 0.12, 0.5, 0.05, 0xc0202c, 0, 1.3, -0.19);
      box(g, 0.46, 0.14, 0.46, 0x0b0c10, 0, 2.08, 0);
      held(g, 0.12, 0.18, 0.4, 0x222222);
    },
  },
  Arena: {
    name: 'Gladiators',
    hp: 130,
    speed: 1.15,
    melee: true,
    build(g) {
      humanoid(g, 0xc68a5a, 0x7a3b1e, 0xb08d3c, 0xffffff, 0.7);
      box(g, 0.08, 0.3, 0.5, 0xc0202c, 0, 2.15, 0);
      box(g, 0.1, 0.8, 0.6, 0x8c2f2f, -0.55, 1.1, -0.3);
      held(g, 0.1, 0.05, 0.9, 0xd0d4da);
    },
  },
  Forest: {
    name: 'Goblins',
    hp: 70,
    speed: 1.4,
    scale: 0.75,
    shot: 0x8a5a32,
    build(g) {
      humanoid(g, 0x5b3d26, 0x3d2a18, 0x6fae3a, 0xffee00);
      for (const x of [-0.32, 0.32]) box(g, 0.24, 0.1, 0.08, 0x6fae3a, x, 1.9, 0);
      held(g, 0.05, 1, 0.08, 0x8a5a32);
    },
  },
  Castle: {
    name: 'Black knights',
    hp: 170,
    speed: 0.85,
    scale: 1.1,
    melee: true,
    build(g) {
      humanoid(g, 0x3a3f4c, 0x262a34, 0x565c6c, 0xff3322, 0.8);
      box(g, 0.1, 0.35, 0.1, 0xc0202c, 0, 2.2, 0);
      held(g, 0.1, 0.06, 1.3, 0xd0d4da, -0.7, -0.6);
    },
  },
  Desert: {
    name: 'Mummies',
    hp: 150,
    speed: 0.75,
    melee: true,
    build(g) {
      humanoid(g, 0xd6c49a, 0xc4b187, 0xd6c49a, 0x33ffaa);
      for (const y of [1, 1.3, 1.55, 1.75, 1.96])
        box(g, 0.64, 0.05, 0.46, 0x8a7650, 0, y, 0);
      g.arm.rotation.x = 1.4;
    },
  },
  Snowfield: {
    name: 'Yetis',
    hp: 200,
    speed: 0.8,
    scale: 1.35,
    shot: 0xffffff,
    build(g) {
      humanoid(g, 0xeef6fc, 0xd5e4ee, 0x8fb4cc, 0x1144ff, 0.95);
      for (const x of [-0.18, 0.18]) box(g, 0.1, 0.22, 0.1, 0x55606c, x, 2.12, 0);
    },
  },
  Jungle: {
    name: 'Tribal hunters',
    hp: 90,
    speed: 1.25,
    shot: 0x9be02a,
    build(g) {
      humanoid(g, 0x8a5530, 0x3f6b32, 0x8a5530, 0xffffff);
      [0xe0362b, 0xf2c314, 0x2b9bd9].forEach((c, i) =>
        box(g, 0.1, 0.45, 0.06, c, i * 0.16 - 0.16, 2.22, 0),
      );
      held(g, 0.06, 0.06, 1.7, 0x6b4526);
    },
  },
  Graveyard: {
    name: 'Zombies',
    hp: 120,
    speed: 0.65,
    melee: true,
    build(g) {
      humanoid(g, 0x4a4f63, 0x2f3340, 0x7fa86a, 0xffdd33);
      box(g, 0.3, 0.3, 0.05, 0x6b1f1f, 0.1, 1.2, -0.19);
      for (const arm of g.children.slice(-2)) arm.rotation.x = 1.45;
    },
  },
  Warehouse: {
    name: 'Robots',
    hp: 140,
    speed: 0.9,
    shot: 0xff2222,
    build(g) {
      humanoid(g, 0xf2a514, 0x555a63, 0x8d939e, 0xff2222, 0.75);
      box(g, 0.05, 0.4, 0.05, 0x222222, 0, 2.22, 0);
      held(g, 0.24, 0.24, 0.5, 0x333840);
    },
  },
  'Lava Cave': {
    name: 'Fire demons',
    hp: 130,
    speed: 1.1,
    scale: 1.15,
    shot: 0xff7a10,
    build(g) {
      humanoid(g, 0x8c1f12, 0x4a1008, 0xb8301a, 0xffee33, 0.7);
      for (const x of [-0.2, 0.2])
        box(g, 0.09, 0.35, 0.09, 0x1a0d0a, x, 2.15, 0).rotation.z = -x * 2;
      for (const x of [-0.55, 0.55])
        box(g, 0.6, 0.7, 0.05, 0x3a0a06, x, 1.5, 0.3).rotation.y = x;
    },
  },
  'Neon City': {
    name: 'Cyber ninjas',
    hp: 90,
    speed: 1.6,
    melee: true,
    build(g) {
      humanoid(g, 0x14162a, 0x0d0e18, 0x14162a, 0x35e8ff, 0.5);
      box(g, 0.45, 0.08, 0.45, 0xff37c7, 0, 1.98, 0, true);
      box(g.arm, 0.05, 0.05, 1.2, 0x35e8ff, 0, -0.7, -0.6, true);
    },
  },
};
function makeEnemy(mapName) {
  const g = new THREE.Group();
  g.type = ENEMIES[mapName];
  g.type.build(g);
  g.scale.setScalar(g.type.scale || 1);
  return g;
}
