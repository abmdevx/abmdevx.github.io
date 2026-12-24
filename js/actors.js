function limb(g, x, y, w, h, c) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  g.add(pivot);
  box(pivot, w, h, w, c, 0, -h / 2, 0);
  return pivot;
}
// full body, facing -Z
function makeSoldier(shirt, visor) {
  const g = new THREE.Group();
  g.legs = [
    limb(g, -0.18, 0.85, 0.26, 0.85, 0x252a33),
    limb(g, 0.18, 0.85, 0.26, 0.85, 0x252a33),
  ];
  box(g, 0.7, 0.75, 0.4, shirt, 0, 1.22, 0);
  box(g, 0.5, 0.4, 0.46, 0x20242c, 0, 1.25, 0);
  box(g, 0.4, 0.4, 0.4, 0xd9a27a, 0, 1.82, 0);
  box(g, 0.46, 0.18, 0.46, shirt, 0, 2.02, 0);
  box(g, 0.34, 0.08, 0.05, visor, 0, 1.86, -0.21, true);
  box(g, 0.18, 0.18, 0.6, shirt, 0.4, 1.4, -0.25);
  const arm = box(g, 0.18, 0.18, 0.65, shirt, -0.2, 1.35, -0.38);
  arm.rotation.y = -0.7;
  box(g, 0.14, 0.2, 0.8, 0x111318, 0.3, 1.42, -0.7);
  return g;
}
// hands and rifle for first-person view
function makeViewModel() {
  const g = new THREE.Group(),
    steel = 0x2b2f38,
    dark = 0x14161b,
    skin = 0xd9a27a,
    sleeve = 0x2f5d8a;
  box(g, 0.11, 0.14, 0.55, steel, 0, 0, -0.1);
  box(g, 0.06, 0.06, 0.45, dark, 0, 0.025, -0.58);
  box(g, 0.09, 0.09, 0.25, 0x6b4a2c, 0, -0.03, -0.45);
  box(g, 0.08, 0.24, 0.11, dark, 0, -0.17, -0.12).rotation.x = 0.2;
  box(g, 0.07, 0.17, 0.09, dark, 0, -0.13, 0.13).rotation.x = -0.3;
  box(g, 0.09, 0.11, 0.22, 0x6b4a2c, 0, -0.03, 0.27);
  box(g, 0.03, 0.06, 0.03, dark, 0, 0.09, -0.75);
  box(g, 0.07, 0.05, 0.1, dark, 0, 0.09, 0.05);
  box(g, 0.14, 0.1, 0.13, skin, 0.02, -0.13, 0.13);
  box(g, 0.16, 0.15, 0.5, sleeve, 0.11, -0.22, 0.4).rotation.set(0.35, 0.25, 0);
  box(g, 0.14, 0.09, 0.13, skin, -0.04, -0.11, -0.45);
  box(g, 0.15, 0.14, 0.65, sleeve, -0.24, -0.26, -0.14).rotation.set(0.3, -0.6, 0);
  g.flash = box(g, 0.16, 0.16, 0.12, 0xffd35a, 0, 0.025, -0.87, true);
  g.flash.visible = false;
  return g;
}
