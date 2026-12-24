const UNIT = new THREE.BoxGeometry(1, 1, 1),
  MATS = {};
function mat(c, glow) {
  return (MATS[c + (glow ? 'g' : '')] ||= glow
    ? new THREE.MeshBasicMaterial({ color: c })
    : new THREE.MeshLambertMaterial({ color: c }));
}
function box(parent, w, h, d, c, x, y, z, glow) {
  const m = new THREE.Mesh(UNIT, mat(c, glow));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// boxes are [x, z, width, depth, height]
const MAPS = {
  Dungeon: {
    sky: 0x0b0906,
    floor: '#4a4238',
    wall: 0x6b5d4d,
    amb: 0.45,
    light: 0xff8a2a,
    boxes: [
      [-8, -8, 2, 2, 5],
      [8, -8, 2, 2, 5],
      [-8, 8, 2, 2, 5],
      [8, 8, 2, 2, 5],
      [0, -5, 8, 1, 3],
      [-13, 0, 1, 9, 3],
      [13, 0, 1, 9, 3],
      [0, 11, 6, 1, 1.2],
    ],
  },
  Lobby: {
    sky: 0x8fa9bd,
    floor: '#b8b0a2',
    wall: 0xd9d2c3,
    amb: 0.85,
    light: 0xfff1d0,
    boxes: [
      [0, -7, 8, 1.5, 1.3],
      [-10, -4, 1.5, 1.5, 6],
      [10, -4, 1.5, 1.5, 6],
      [-10, 6, 1.5, 1.5, 6],
      [10, 6, 1.5, 1.5, 6],
      [-5, 5, 4, 1.4, 1],
      [5, 5, 4, 1.4, 1],
    ],
  },
  Arena: {
    sky: 0x241338,
    floor: '#8a6a48',
    wall: 0x4b3b63,
    amb: 0.75,
    light: 0x4fe0ff,
    boxes: [
      [0, 0, 4, 4, 1.1],
      [-10, -10, 3, 3, 2],
      [10, 10, 3, 3, 2],
      [10, -9, 5, 1, 2.2],
      [-10, 9, 5, 1, 2.2],
      [-12, 0, 2, 2, 1.2],
      [12, 0, 2, 2, 1.2],
    ],
  },
};
function floorTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = Math.random() < 0.5 ? '#0001' : '#fff1';
    g.fillRect(Math.random() * 128, Math.random() * 128, 4, 4);
  }
  g.strokeStyle = '#0005';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 14);
  return t;
}
function buildMap(name) {
  const config = MAPS[name],
    scene = new THREE.Scene(),
    walls = [],
    solids = [];
  scene.background = new THREE.Color(config.sky);
  scene.fog = new THREE.Fog(config.sky, 20, 55);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x332211, config.amb));
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.MeshLambertMaterial({ map: floorTexture(config.floor) }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  walls.push(floor);
  [
    ...config.boxes,
    [0, -21, 43, 1, 6],
    [0, 21, 43, 1, 6],
    [-21, 0, 1, 43, 6],
    [21, 0, 1, 43, 6],
  ].forEach(([x, z, w, d, h]) => {
    walls.push(box(scene, w, h, d, config.wall, x, h / 2, z));
    box(scene, w + 0.1, 0.15, d + 0.1, config.light, x, h, z, true);
    solids.push({ x, z, w: w / 2, d: d / 2, h });
  });
  [
    [-14, -14],
    [14, -14],
    [-14, 14],
    [14, 14],
  ].forEach(([x, z]) => {
    const l = new THREE.PointLight(config.light, 1, 22);
    l.position.set(x, 4, z);
    scene.add(l);
    box(scene, 0.3, 2.6, 0.3, 0x222222, x, 1.3, z);
    box(scene, 0.45, 0.55, 0.45, config.light, x, 2.9, z, true);
  });
  scene.updateMatrixWorld(true);
  return { scene, walls, solids };
}
function blocked(map, x, z, r, y) {
  return map.solids.some(
    (s) => y < s.h && Math.abs(x - s.x) < s.w + r && Math.abs(z - s.z) < s.d + r,
  );
}
function slide(map, p, dx, dz, r) {
  if (!blocked(map, p.x + dx, p.z, r, p.y)) p.x += dx;
  if (!blocked(map, p.x, p.z + dz, r, p.y)) p.z += dz;
}
