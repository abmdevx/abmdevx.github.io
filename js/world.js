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
// half the width of every map
const SIZE = 36;
// sky, floor, wall/prop colour, ambient light, accent light, layout, prop count
const MAPS = {
  Dungeon: [0x0b0906, '#4a4238', 0x6b5d4d, 0.5, 0xff8a2a],
  Lobby: [0x8fa9bd, '#b8b0a2', 0xd9d2c3, 0.85, 0xfff1d0],
  Arena: [0x241338, '#8a6a48', 0x4b3b63, 0.75, 0x4fe0ff],
  Forest: [0x9cc4a0, '#3f6b32', 0x2f6b2c, 0.85, 0xfff0b0],
  Castle: [0x7fa6d6, '#77756d', 0x9a9890, 0.8, 0xffb347],
  Desert: [0xf0c98a, '#d9b36c', 0x4f8a3c, 0.95, 0xffe0a0],
  Snowfield: [0xcfe0ee, '#e8eef4', 0xdfeaf2, 0.9, 0x9fd8ff],
  Jungle: [0x35503a, '#2e4a22', 0x1f7a3a, 0.7, 0xc8ff7a],
  Graveyard: [0x1c2233, '#3b3f35', 0x8a8f99, 0.55, 0x8affc1],
  Warehouse: [0x2a2d33, '#6d6f73', 0x9c6b36, 0.8, 0xffffff],
  'Lava Cave': [0x240704, '#2b1a17', 0x4a2c28, 0.55, 0xff4a12],
  'Neon City': [0x070a1f, '#1b1e2b', 0x252b4a, 0.65, 0xff37c7],
};
function floorTexture(color, tiled) {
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
  if (tiled) g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 14);
  return t;
}
// seeded by the map name, so every player in a room gets the same layout
function buildMap(name) {
  const [sky, ground, tint, amb, light] = MAPS[name];
  let seed = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
  const rnd = (a = 0, b = 1) =>
    a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
  const scene = new THREE.Scene(),
    walls = [],
    solids = [],
    map = { scene, walls, solids };
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, 30, 85);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x332211, amb));
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE * 2, SIZE * 2),
    new THREE.MeshLambertMaterial({
      map: floorTexture(
        ground,
        ['Dungeon', 'Lobby', 'Castle', 'Warehouse'].includes(name),
      ),
    }),
  );
  floor.material.map.repeat.set(24, 24);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  walls.push(floor);
  const solid = (x, z, w, d, h, color = tint) => {
    const mesh = box(scene, w, h, d, color, x, h / 2, z);
    walls.push(mesh);
    solids.push({ x, z, w: w / 2, d: d / 2, h });
    return mesh;
  };
  for (const side of [-SIZE, SIZE]) {
    solid(0, side, SIZE * 2 + 1, 1, 6, MAPS[name][2]);
    solid(side, 0, 1, SIZE * 2 + 1, 6, MAPS[name][2]);
  }
  SCENERY[name](tools(scene, solid, rnd, solids));
  if (name === 'Arena') map.radius = 25;
  for (const [x, z] of [
    [-22, -22],
    [22, -22],
    [-22, 22],
    [22, 22],
  ]) {
    const lamp = new THREE.PointLight(light, 1, 40);
    lamp.position.set(x, 6, z);
    scene.add(lamp);
    box(scene, 0.7, 0.7, 0.7, light, x, 6, z, true);
  }
  scene.updateMatrixWorld(true);
  // taken before any enemy is added, so this is scenery only
  map.cover = scene.children.filter(
    (m) => m.isMesh && (m.visible || m.userData.blocks) && m.scale.x >= 0.1,
  );
  return map;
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
