// One hand-built layout per map. "solid" blocks players and bullets, "deco" is only visual.
const BALL = new THREE.SphereGeometry(1, 12, 8),
  CONE = new THREE.ConeGeometry(1, 1, 8),
  TUBE = new THREE.CylinderGeometry(1, 1, 1, 12),
  PYRAMID = new THREE.ConeGeometry(1, 1, 4);
function tools(scene, solid, rnd, solids) {
  // an invisible block that stops both players and bullets
  const block = (x, z, w, d, h) => {
    solids.push({ x, z, w: w / 2, d: d / 2, h });
    const m = box(scene, w, h, d, 0, x, h / 2, z);
    m.visible = false;
    m.userData.blocks = true;
  };
  const deco = (w, h, d, c, x, y, z, glow) => box(scene, w, h, d, c, x, y, z, glow);
  const shape = (geo, c, x, y, z, sx, sy, sz = sx, glow) => {
    const m = new THREE.Mesh(geo, mat(c, glow));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    scene.add(m);
    return m;
  };
  // random spots, keeping the start area and the centre open
  const scatter = (n, fn, clear = 8) => {
    for (let i = 0; i < n; ) {
      const x = rnd(-32, 32),
        z = rnd(-32, 32);
      if (Math.hypot(x, z - 31) > 7 && Math.hypot(x, z) > clear) fn(x, z, i++);
    }
  };
  const flat = (w, d, c, x, z, glow, y = 0.03) => deco(w, 0.04, d, c, x, y, z, glow);
  const column = (x, z, r, h, c) => {
    solid(x, z, r * 1.6, r * 1.6, h, c).visible = false;
    shape(TUBE, c, x, h / 2, z, r, h);
  };
  return { block, scene, solid, deco, shape, scatter, flat, column, rnd };
}

const SCENERY = {
  Dungeon({ solid, deco, shape, scatter, column }) {
    const stone = 0x5d5248;
    for (const k of [-12, 12])
      for (const o of [-28, -12, 0, 12, 28]) {
        const len = Math.abs(o) === 28 ? 14 : 7;
        solid(o, k, len, 1.5, 4, stone);
        solid(k, o, 1.5, len, 4, stone);
        for (const s of [-1, 1]) deco(0.3, 0.6, 0.3, 0xff8a2a, o, 2.6, k + s, true);
      }
    // prison cells
    for (const side of [-1, 1])
      for (let z = -9; z <= 9; z += 1.5) column(side * 27, z, 0.12, 3.5, 0x22252b);
    solid(0, 0, 3, 2, 1.1, 0x3a3238);
    shape(BALL, 0xe8e0cc, 0, 1.45, 0, 0.35, 0.35);
    scatter(16, (x, z) => column(x, z, 0.6, 1.3, 0x6b4526));
    scatter(25, (x, z) => shape(BALL, 0xd8d0bc, x, 0.15, z, 0.2, 0.15));
  },
  Lobby({ solid, deco, shape, flat, column, rnd }) {
    for (let x = -33; x <= 33; x += 6)
      for (let z = -33; z <= 33; z += 6) flat(3, 3, 0x8d857a, x, z, false, 0.02);
    flat(6, 62, 0x9c1f2e, 0, 4);
    solid(0, -20, 14, 2, 1.3, 0x5a3420);
    deco(14.4, 0.15, 2.4, 0xd4af37, 0, 1.4, -20);
    solid(0, -27, 22, 1, 7, 0x6e4a32);
    for (let x = -5; x <= 5; x += 1.2)
      for (let y = 2.5; y < 5; y += 0.8) deco(0.5, 0.4, 0.1, 0xd4af37, x, y, -26.4);
    for (const x of [-14, 14])
      for (const z of [-18, -4, 10, 24]) {
        column(x, z, 1, 8, 0xf4efe4);
        shape(TUBE, 0xd4af37, x, 7.8, z, 1.4, 0.6);
      }
    for (const x of [-24, 24])
      for (const z of [-10, 10]) {
        solid(x, z, 2.4, 7, 0.7, 0x23486b);
        solid(x + Math.sign(x) * 1.5, z, 0.7, 7, 1.6, 0x23486b);
        solid(x - Math.sign(x) * 4, z, 2, 3, 0.6, 0x3b2417);
        column(x, z + 6, 0.6, 0.9, 0xc9773f);
        shape(BALL, 0x2f7d3b, x, 1.7, z + 6, 1, 1.2);
      }
    for (const x of [-35.3, 35.3])
      for (const z of [-24, 0, 24]) {
        deco(0.3, 4.6, 4, 0xaab4bd, x, 2.3, z);
        deco(0.4, 4.6, 0.1, 0x333333, x, 2.3, z);
      }
    for (let i = 0; i < 24; i++)
      shape(BALL, 0xfff3b0, rnd(-3, 3), rnd(7, 9), rnd(-3, 3), 0.25, 0.25, 0.25, true);
  },
  Arena({ scene, solid, deco, shape, rnd }) {
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      solid(c * 28, s * 28, 3.5, 3.5, 1.1, 0xb59a74);
      solid(c * 32, s * 32, 4, 4, 2.6, 0x9a805e);
      for (let j = 0; j < 3; j++)
        deco(
          0.5,
          0.9,
          0.5,
          [0xd33, 0x36c, 0xeb3, 0x3a5][(i + j) % 4],
          c * 32 + rnd(-1.5, 1.5),
          3.1,
          s * 32 + rnd(-1.5, 1.5),
        );
      if (i % 6 === 0) {
        deco(0.3, 9, 0.3, 0x333333, c * 34, 4.5, s * 34);
        deco(2, 1, 2, 0xffffff, c * 34, 9, s * 34, true);
      }
    }
    for (const r of [6, 18]) {
      const ring = shape(
        new THREE.RingGeometry(r - 0.3, r, 48),
        0xf2e8d0,
        0,
        0.05,
        0,
        1,
        1,
        1,
        true,
      );
      ring.rotation.x = -Math.PI / 2;
    }
    for (const [x, z] of [
      [-10, -10],
      [10, -10],
      [-10, 10],
      [10, 10],
    ])
      solid(x, z, 3, 3, 1.2, 0x7a2e2e);
  },
  Forest({ solid, deco, shape, scatter, flat, rnd }) {
    flat(72, 7, 0x3d7fc4, 0, -8);
    flat(7, 12, 0x8a5a32, 0, -8, false, 0.08);
    flat(4, 42, 0x8b7350, 0, 13);
    scatter(120, (x, z) => {
      if (Math.abs(x) < 4 || Math.abs(z + 8) < 5 || Math.hypot(x - 16, z - 10) < 8)
        return;
      const h = rnd(3, 6);
      solid(x, z, 0.7, 0.7, h, 0x5b3d26);
      for (let j = 0; j < 3; j++)
        shape(CONE, 0x1f5c2a, x, h - 0.5 + j * 1.3, z, 2.4 - j * 0.6, 2.4);
    });
    solid(16, 10, 8, 6, 3, 0x7a4f2b);
    shape(PYRAMID, 0x4a2a18, 16, 4.6, 10, 6.5, 3.2, 5).rotation.y = Math.PI / 4;
    deco(1.4, 2.2, 0.2, 0x2d1a0e, 16, 1.1, 13.1);
    scatter(14, (x, z, i) =>
      i % 2 ? solid(x, z, 4, 0.9, 0.8, 0x6b4526) : solid(x, z, 1.8, 1.6, 1, 0x7d807a),
    );
    scatter(30, (x, z) => shape(BALL, 0xd9362b, x, 0.3, z, 0.35, 0.2));
  },
  Castle({ solid, deco, shape, flat, column }) {
    const stone = 0x9a9890;
    for (let i = -34; i <= 34; i += 4)
      for (const k of [-35.5, 35.5]) {
        deco(2, 1.2, 1.2, stone, i, 6.6, k);
        deco(1.2, 1.2, 2, stone, k, 6.6, i);
      }
    flat(30, 30, 0x2f6d9e, 0, -10);
    flat(20, 20, 0x77756d, 0, -10, false, 0.06);
    flat(5, 8, 0x6b4526, 0, 4, false, 0.1);
    solid(0, -12, 12, 9, 10, stone);
    deco(3, 4, 0.3, 0x3b2417, 0, 2, -7.4);
    for (let x = -5; x <= 5; x += 2.5) deco(1.2, 1.2, 9.4, stone, x, 10.6, -12);
    for (const x of [-8, 8])
      for (const z of [-18, -6]) {
        column(x, z, 2.4, 13, 0xb0aea6);
        shape(CONE, 0x8c2f2f, x, 15.5, z, 3.2, 5);
      }
    for (const x of [-15, 15]) solid(x, 14, 20, 2, 4, stone);
    for (const x of [-4.5, 4.5]) column(x, 14, 1.4, 7, stone);
    deco(9, 1.4, 2, stone, 0, 6, 14);
    for (const x of [-20, -10, 10, 20]) deco(2, 2.6, 0.1, 0xb3202c, x, 2.4, 15.1);
    for (const x of [-24, 24])
      for (const z of [-20, -6]) {
        solid(x, z, 5, 5, 2.4, 0x8a6a48);
        shape(PYRAMID, 0xc9a227, x, 3.6, z, 4.2, 2.4).rotation.y = Math.PI / 4;
      }
  },
  Desert({ solid, shape, scatter, column, deco }) {
    for (let i = 0; i < 9; i++)
      solid(
        0,
        -12,
        22 - i * 2.3,
        22 - i * 2.3,
        (i + 1) * 1.1,
        i % 2 ? 0xc99f58 : 0xd9b36c,
      );
    shape(PYRAMID, 0xf5cf4a, 0, 10.7, -12, 1.4, 1.6).rotation.y = Math.PI / 4;
    shape(BALL, 0xfff0a0, 25, 30, -50, 5, 5, 5, true);
    for (const x of [-9, 9])
      for (let z = 6; z <= 24; z += 6) column(x, z, 0.8, z % 12 ? 2 : 5, 0xe6cfa0);
    scatter(20, (x, z) => shape(BALL, 0xe0bd78, x, 0, z, 5, 0.7, 3), 18);
    scatter(18, (x, z) => {
      if (Math.abs(x) < 14 && z < 4) return;
      column(x, z, 0.35, 3, 0x4f8a3c);
      deco(1.8, 0.35, 0.35, 0x4f8a3c, x, 1.6, z);
      deco(0.35, 1.1, 0.35, 0x4f8a3c, x + 0.8, 2.2, z);
    });
  },
  Snowfield({ solid, shape, scatter, flat, column, deco }) {
    flat(22, 16, 0x8fd0ee, 0, -6);
    for (let i = -48; i <= 48; i += 16) {
      for (const [x, z] of [
        [i, -48],
        [-48, i],
        [48, i],
      ]) {
        shape(CONE, 0x6f86a0, x, 9, z, 11, 20);
        shape(CONE, 0xffffff, x, 15.5, z, 4, 7.2);
      }
    }
    for (const [x, z] of [
      [-18, 10],
      [18, 8],
      [-22, -18],
      [20, -20],
    ]) {
      solid(x, z, 6, 6, 2.6, 0xdfeaf2).visible = false;
      shape(BALL, 0xeef6fc, x, 0, z, 3.8, 3.4);
      deco(1.6, 1.6, 1.2, 0x2a3a4a, x, 0.8, z + 3.4);
    }
    scatter(12, (x, z) => {
      column(x, z, 0.6, 2, 0xffffff);
      shape(BALL, 0xffffff, x, 2.3, z, 0.6, 0.6);
      deco(0.15, 0.15, 0.7, 0xff7a1a, x, 2.3, z + 0.7);
    });
    scatter(
      250,
      (x, z, i) =>
        shape(BALL, 0xffffff, x, 1 + (i % 17) * 0.5, z, 0.06, 0.06, 0.06, true),
      0,
    );
  },
  Jungle({ solid, deco, shape, scatter, flat }) {
    for (let i = 0; i < 4; i++)
      solid(0, -18, 18 - i * 4, 14 - i * 3, (i + 1) * 1.1, i % 2 ? 0x6f7a5a : 0x868f70);
    deco(2.5, 2.5, 2, 0x3f4535, 0, 5.6, -18);
    deco(5, 12, 1, 0x7fd4f0, -28, 6, -35);
    flat(10, 30, 0x2f8fa0, -28, -20);
    for (const x of [-9, 9]) {
      solid(x, 4, 3, 3, 3.5, 0x7b8266);
      for (const s of [-0.6, 0.6]) deco(0.5, 0.4, 0.2, 0xff5522, x + s, 2.6, 5.6, true);
    }
    scatter(65, (x, z) => {
      if (Math.abs(x) < 11 && z < -8) return;
      solid(x, z, 1.1, 1.1, 8, 0x4a3522);
      shape(BALL, 0x1f7a3a, x, 8.5, z, 3.6, 2.2);
      deco(0.12, 4, 0.12, 0x58a03a, x + 1.8, 5.5, z);
    });
    scatter(90, (x, z) => shape(CONE, 0x3fae4a, x, 0.5, z, 0.9, 1));
  },
  Graveyard({ solid, deco, shape, scatter, column }) {
    for (let x = -28; x <= 28; x += 5)
      for (let z = -6; z <= 22; z += 6) {
        if (Math.abs(x) < 5) continue;
        solid(x, z, 1.2, 0.4, 1.4, 0x8a8f99);
        deco(1.4, 0.2, 2.4, 0x2c2a20, x, 0.1, z + 1.6);
      }
    solid(0, -22, 14, 10, 6, 0x4b4e5c);
    shape(PYRAMID, 0x24242e, 0, 8.5, -22, 10, 5, 7.5).rotation.y = Math.PI / 4;
    deco(0.4, 3, 0.4, 0xdddddd, 0, 12.3, -22);
    deco(1.8, 0.4, 0.4, 0xdddddd, 0, 12.8, -22);
    deco(2.4, 3.6, 0.2, 0xffc45a, 0, 1.8, -16.9, true);
    for (let x = -34; x <= 34; x += 2)
      if (Math.abs(x) > 3) column(x, 27, 0.1, 2.2, 0x15161c);
    shape(BALL, 0xeef2ff, -25, 28, -50, 4, 4, 4, true);
    scatter(
      16,
      (x, z) => {
        column(x, z, 0.35, 4.5, 0x2a211c);
        for (const s of [-1, 1])
          deco(2, 0.2, 0.2, 0x2a211c, x + s, 3.2 + s * 0.5, z).rotation.z = s * 0.6;
      },
      14,
    );
  },
  Warehouse({ block, solid, deco, shape, flat }) {
    for (const x of [-22, -11, 11, 22])
      for (const z of [-20, -4, 12]) {
        solid(x, z, 2.4, 10, 1, 0x2d4f8a);
        block(x, z, 2.6, 10.2, 6);
        for (const y of [2.4, 4.4]) deco(2.6, 0.2, 10.2, 0xe08a1e, x, y, z);
        for (const s of [-4.9, 4.9]) deco(2.6, 6, 0.2, 0x2d4f8a, x, 3, z + s);
        for (let i = -3; i <= 3; i += 2)
          deco(1.6, 1.3, 1.6, 0x9c6b36, x, 3.2 + (i & 2), z + i * 1.2);
      }
    for (const [x, z, c] of [
      [0, -28, 0xa83232],
      [-9, 25, 0x2f7d5a],
      [12, 26, 0x2f5d8a],
    ]) {
      solid(x, z, 10, 4, 3.6, c);
      for (let i = -4; i <= 4; i += 1) deco(0.15, 3.4, 4.1, 0x222222, x + i, 1.8, z);
    }
    solid(0, 0, 2.2, 3.5, 1.3, 0xf2c314);
    deco(1.8, 1.6, 1.6, 0x222222, 0, 2.1, 0.6);
    for (const x of [-16.5, -5, 5, 16.5]) flat(0.4, 60, 0xf2c314, x, 0);
    for (const x of [-20, 0, 20])
      for (const z of [-20, 0, 20]) shape(CONE, 0xfff6d0, x, 8, z, 1.2, 0.8, 1.2, true);
  },
  'Lava Cave'({ solid, shape, scatter, flat, deco, rnd }) {
    for (const z of [-16, 6]) {
      flat(72, 6, 0xff5a0a, 0, z, true);
      for (const x of [-18, 0, 18]) flat(5, 8, 0x3b2a26, x, z, false, 0.1);
    }
    for (let i = -34; i <= 34; i += 6)
      for (const [x, z] of [
        [i, -34],
        [-34, i],
        [34, i],
      ])
        shape(BALL, 0x35201c, x, 3, z, 5, rnd(5, 10));
    scatter(45, (x, z) => {
      if (Math.abs(z + 16) < 5 || Math.abs(z - 6) < 5) return;
      const h = rnd(2, 6);
      solid(x, z, 1.2, 1.2, h * 0.6, 0x4a2c28).visible = false;
      shape(CONE, 0x4a2c28, x, h / 2, z, 1.3, h);
    });
    scatter(18, (x, z) => shape(PYRAMID, 0xffa020, x, 0.6, z, 0.4, 1.2, 0.4, true));
    deco(7, 0.5, 7, 0xff7a10, 0, 0.1, -28, true);
  },
  'Neon City'({ solid, deco, shape, flat }) {
    for (const k of [-12, 12]) {
      flat(10, 72, 0x0d0e14, k, 0);
      flat(72, 10, 0x0d0e14, 0, k, false, 0.04);
      for (let i = -33; i <= 33; i += 4) {
        flat(0.3, 2, 0xffe14a, k, i, true, 0.08);
        flat(2, 0.3, 0xffe14a, i, k, true, 0.08);
      }
    }
    let n = 0;
    for (const x of [-27, 0, 27])
      for (const z of [-27, 0, 27]) {
        if (x === 0 && z !== -27) continue;
        n++;
        const h = 8 + ((n * 7) % 11);
        solid(x, z, 11, 11, h, 0x252b4a);
        for (let y = 2; y < h; y += 2)
          deco(11.2, 0.5, 11.2, n % 2 ? 0xff37c7 : 0x35e8ff, x, y, z, true);
      }
    for (const [x, z, c] of [
      [-13, -3, 0xd92b3a],
      [13, 8, 0xf2c314],
      [-2, 13, 0x2b7bd9],
      [6, -13, 0x35c46a],
    ]) {
      const wide = Math.abs(z) === 13;
      solid(x, z, wide ? 4.5 : 2.2, wide ? 2.2 : 4.5, 1, c);
      deco(2, 0.8, 2, 0x99ddff, x, 1.4, z);
    }
    for (const x of [-6, 6])
      for (const z of [-6, 6]) {
        deco(0.2, 5, 0.2, 0x555555, x, 2.5, z);
        shape(BALL, 0xfff0b0, x, 5.2, z, 0.45, 0.45, 0.45, true);
      }
  },
};
