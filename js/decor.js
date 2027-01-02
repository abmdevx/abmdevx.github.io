'use strict';
/* Scenery that gives each map its own place. Everything here is flat on the floor, high
   overhead, flush on a block or outside the walls, so it never gets in the way of a bullet. */
const Decor = (() => {
  let group, batches;
  const shapes = {}, shape = (id, make) => shapes[id] || (shapes[id] = make());
  const BOX = () => shape('box', () => new THREE.BoxGeometry(1,1,1)),
    CONE = n => shape('cone'+n, () => new THREE.ConeGeometry(1,1,n)),
    BALL = () => shape('ball', () => new THREE.SphereGeometry(1,10,8)),
    RING = r => shape('ring'+r, () => new THREE.RingGeometry(r-.25, r, 48)),
    TORUS = () => shape('torus', () => new THREE.TorusGeometry(1.3,.12,8,24));
  /* pieces with the same shape and colour are collected and drawn together */
  function flush(){
    for (const {geo, color, glow, fog, items} of batches.values()){
      const Mat = glow ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial;
      const mesh = new THREE.InstancedMesh(geo, new Mat({color, fog, side:THREE.DoubleSide}), items.length);
      items.forEach((item,i) => { item.updateMatrix(); mesh.setMatrixAt(i, item.matrix); });
      mesh.frustumCulled = false; group.add(mesh);
    }
  }
  function add(geo, color, x, y, z, sx=1, sy=1, sz=1, glow=false){
    const fog = Math.hypot(x,z) < 40, id = geo.uuid + color + glow + fog;
    if (!batches.has(id)) batches.set(id, {geo, color, glow, fog, items:[]});
    const item = new THREE.Object3D();
    item.position.set(x,y,z); item.scale.set(sx,sy,sz); batches.get(id).items.push(item); return item;
  }
  const box = (c,x,y,z,sx,sy,sz,glow) => add(BOX(), c, x,y,z, sx,sy,sz, glow);
  function build(key, parent, rows, N){
    group = parent; batches = new Map();
    let seed = 7 + key.length*131;
    const rnd = (a,b) => a + (b-a)*((seed = seed*16807 % 2147483647) / 2147483647);
    const half = N*CELL/2;
    // things spaced in a circle beyond the walls
    const ring = (n, r, fn) => { for (let i=0;i<n;i++){ const a = i/n*Math.PI*2; fn(Math.cos(a)*r + rnd(-2,2), Math.sin(a)*r + rnd(-2,2), i, a); } };
    // small flat or floating details
    const sprinkle = (n, c, sx, sy, sz, y=.02, glow=false) => { for (let i=0;i<n;i++) box(c, rnd(-half+3,half-3), y + (y > 3 ? rnd(0,7) : 0), rnd(-half+3,half-3), sx,sy,sz, glow); };
    const cells = (chars, fn) => rows.forEach((row,j) => [...row].forEach((ch,i) => { if (chars.includes(ch)) fn((i-N/2+.5)*CELL, (j-N/2+.5)*CELL, i, j); }));
    const border = fn => cells('#t', (x,z,i,j) => { if (!i || !j || i === N-1 || j === N-1) fn(x,z,i,j); });
    const flatRing = (r,c) => { add(RING(r), c, 0,.03,0, 1,1,1, true).rotation.x = -Math.PI/2; };
    const sun = (c,size,x,y,z) => add(BALL(), c, x,y,z, size,size,size, true);
    const peaks = (c, cap, h) => ring(16, 62, (x,z) => { const s = h*rnd(.7,1.2); add(CONE(7), c, x,s/2-2,z, s*.8,s,s*.8); if (cap) add(CONE(7), cap, x,s*.82-2,z, s*.29,s*.37,s*.29); });
    const lamps = (c, y) => { for (const x of [-12,0,12]) for (const z of [-12,0,12]){ box(0x222222, x,y+1,z, .08,2,.08); add(CONE(8), c, x,y,z, .9,.6,.9, true); } };
    const beams = c => { for (let v=-18; v<=18; v+=9){ box(c, v,7.2,0, .5,.5,half*2); box(c, 0,6.7,v, half*2,.4,.4); } };

    const CYL = n => shape('cyl'+n, () => new THREE.CylinderGeometry(1,1,1,n)),
      DOME = () => shape('dome', () => new THREE.SphereGeometry(1,20,10,0,Math.PI*2,0,Math.PI/2));
    const cyl = (c,x,y,z,r,h,n=16) => add(CYL(n), c, x,y,z, r,h,r);
    const dome = (c,x,y,z,r,h=r) => add(DOME(), c, x,y,z, r,h,r);
    const cone = (c,x,y,z,r,h,n=8) => add(CONE(n), c, x,y,z, r,h,r);
    const flag = (x,y,z,w=2.4) => {
      box(0xdddddd, x,y-w*.6,z, .12,w*1.9,.12);
      const m = new THREE.Mesh(shape('flag', () => new THREE.PlaneGeometry(1.5,1).translate(.75,0,0)), flagPaint());
      m.position.set(x,y,z); m.scale.setScalar(w/1.5); group.add(m);
    };
    const T = 4.5;     // top of the solid base that every central landmark stands on
    const plaza = () => { box(0xd8d0c0, 0,T+.15,0, 8,.3,8); };
    const gardens = () => { ring(28, 29, (x,z) => { box(0x5b3d26, x,2.5,z, .6,5,.6); add(BALL(), 0x2f7d3b, x,6,z, 2.4,2.8,2.4); }); };

    ({
      dungeon(){ plaza(); cyl(0xa8623f, 0,T+2,0, 3.4,3.6); cyl(0x8f4f33, 0,T+4.6,0, 2.6,1.8); dome(0x9c5a3a, 0,T+5.5,0, 2.6,1.6);
        ring(40, 30, (x,z,i) => box(i%2 ? 0xa8623f : 0x93533a, x,2.5+i%3,z, 4,5+2*(i%3),4)); },
      lobby(){ plaza(); cyl(0xb9a58c, 0,T+.8,0, 3.6,1); for (let i=0;i<4;i++){ const a = i*Math.PI/2+Math.PI/4;
          for (let j=0;j<6;j++){ const r = 2.2+Math.sin(j/5*2.4)*1.9; box(j%2 ? 0xc4673f : 0xd07a4c, Math.cos(a)*r,T+1.8+j*1.3,Math.sin(a)*r, 3-j*.4,1.4,3-j*.4).rotation.y = -a; } }
        cyl(0xd4af37, 0,T+3,0, .35,3.4); gardens(); peaks(0x4f7a55, null, 20); },
      arena(){ plaza(); cyl(0xc9bba0, 0,T+1,0, 3.6,1.4,5);
        for (let i=0;i<10;i++){ const a = i/10*Math.PI*2; box(0xe8e0cc, Math.cos(a)*3,T+3,Math.sin(a)*3, 1.1,3.2,.35).rotation.y = -a+Math.PI/2; }
        cyl(0xe8e0cc, 0,T+9,0, 1.5,10); cyl(0xd8cfba, 0,T+15.5,0, 1.15,3);
        cyl(0x8a8172, 0,T+10,0, 2.1,.35); cyl(0x8a8172, 0,T+17,0, 1.9,.4); cyl(0xe8e0cc, 0,T+18.4,0, .8,2.4); dome(0xcfd6dd, 0,T+19.6,0, 1,1.4); cone(0xd4af37, 0,T+22,0, .2,2);
        gardens(); },
      forest(){ plaza(); box(0xf2efe6, 0,T+2,0, 7,3.4,5); for (const y of [T+.9,T+2.7]) box(0x2f6b3a, 0,y,0, 7.8,.22,5.8);
        for (let x=-3.6;x<=3.6;x+=1.2) for (const z of [-2.8,2.8]) box(0x2f6b3a, x,T+2,z, .14,3.4,.14);
        cone(0x8c2f2f, 0,T+4.8,0, 5,2.4,4).rotation.y = Math.PI/4; box(0x8c2f2f, 2,T+5.6,1, .7,1.6,.7);
        ring(60, 30, (x,z) => { const h = rnd(7,12); cone(0x2f5d3a, x,h/2,z, 2.6,h); }); peaks(0x6f8266, null, 22); },
      castle(){ for (const s of [-1,1]){ const x = s*5; cyl(0xa9492f, x,T+3,0, 1.9,6,12); for (let y=1;y<6;y+=2) cyl(0xe8d9bc, x,T+y,0, 2,.25,12);
            for (const dx of [-.9,.9]) for (const dz of [-.9,.9]) cyl(0xe8d9bc, x+dx,T+7,dz, .14,2,8); box(0xe8d9bc, x,T+8.1,0, 2.6,.25,2.6); dome(0xf2ead8, x,T+8.2,0, 1.4,1.1); }
        box(0xa9492f, 0,T+3.2,0, 7,2.6,1.6); box(0xe8d9bc, 0,T+4.7,0, 7.4,.4,2); for (let x=-2.4;x<=2.4;x+=1.2) box(0x5a2a1c, x,T+3.2,0, .7,1.6,1.7);
        border((x,z) => box(0xa9492f, x,5.1,z, 1.3,1.2,1.3)); flag(0,T+8,0,3); },
      desert(){ plaza(); box(0xb9793f, 0,T+2,0, 6,3.4,6); for (const x of [-3,0,3]) for (const z of [-3,3]){ cyl(0xc8894a, x,T+2.4,z, .9,4.6); cyl(0xc8894a, z,T+2.4,x, .9,4.6); dome(0xd59a58, x,T+4.7,z, 1,.5); }
        for (let v=-20;v<=20;v+=8) for (const s of [-27,27]){ cyl(0xb9793f, v,6,s, 3.2,12); cyl(0xd59a58, v,12.3,s, 3.5,.6); cyl(0xb9793f, s,6,v, 3.2,12); cyl(0xd59a58, s,12.3,v, 3.5,.6); }
        ring(16, 48, (x,z) => add(BALL(), 0xe3bd76, x,0,z, rnd(8,13),rnd(3,6),rnd(7,11))); sun(0xfff0a0, 6, 30,38,-70); flag(0,T+8,0,3); },
      snow(){ peaks(0x7389a6, 0xffffff, 24); cone(0x6d7f99, -8,22,-72, 24,50,4); cone(0xffffff, -8,37,-72, 9.6,20,4);
        for (const [x,z,c] of [[-30,10,0xf2a014],[-30,-4,0x01733a],[30,6,0xd0342c],[8,30,0xf2a014]]) dome(c, x,4.6,z, 2.4,1.8);
        border((x,z) => box(0xffffff, x,4.6,z, 2.6,.25,2.6)); sprinkle(300, 0xffffff, .09,.09,.09, 3.2, true); flag(0,8,0,3.4); },
      jungle(){ plaza(); box(0xd9cbb0, 0,T+1.6,0, 6.6,2.6,5); box(0x7a4f2b, 0,T+3,0, 7.2,.3,5.6); box(0xf2efe6, 0,T+4.2,0, 5,2,3.8); box(0x7a4f2b, 0,T+5.35,0, 5.6,.3,4.4);
        for (let x=-2;x<=2;x+=1) for (const z of [-1.95,1.95]) box(0x5b3d26, x,T+4.3,z, .5,1.1,.12);
        peaks(0x6b7b8c, 0xffffff, 30); ring(30, 31, (x,z,i) => { cone(i%3 ? 0xf3a6c0 : 0x5f9a48, x,4.5,z, 2.2,5); }); flag(0,T+8,0,2.6); },
      grave(){ for (const s of [-1,1]){ const x = s*5; box(0xc2a67e, x,T+2,0, 2.4,4,2.4); cyl(0xd8c29c, x,T+4.8,0, 1,1.6,8); cone(0x8f7654, x,T+6.2,0, 1.2,1.2,8); }
        box(0xc2a67e, 0,T+2.6,0, 8,1.8,1.8); box(0x01411c, 0,T+2.6,0, 5,1,1.9); for (let x=-3.5;x<=3.5;x+=1) box(0xd8c29c, x,T+3.8,0, .55,.6,1.8);
        ring(22, 52, (x,z) => cone(0x8d7452, x,6,z, rnd(10,16),rnd(14,24),6)); flag(0,T+7.5,0,3); },
      warehouse(){ plaza(); for (let i=0;i<6;i++) cyl(i%2 ? 0x01733a : 0xffffff, 0,T+1+i*1.6,0, 2.2-i*.22,1.6); cyl(0x333333, 0,T+10.2,0, 1.4,.3); box(0xfff2a0, 0,T+11,0, 1.2,1.2,1.2, true); cone(0xd0342c, 0,T+12.2,0, 1.2,1.2);
        box(0x1f7fb8, 0,.4,-75, 150,.5,90, true); for (const [x,c] of [[-24,0x8a2f2f],[18,0x2d4f8a]]){ box(c, x,2,-40, 14,3,4); box(0xffffff, x+4,5,-40, 4,3,3); }
        for (const x of [-16,16]){ box(0xf2a014, x,9,-30, 1,18,1); box(0xf2a014, x,18,-34, 1,1,10); } peaks(0xb08a62, null, 14); },
      lava(){ plaza(); box(0xb4553c, 0,T+3,0, 4.4,5.4,4.4); box(0xf0e2c4, 0,T+5.9,0, 5,.5,5); box(0xb4553c, 0,T+8,0, 3.6,3.6,3.6);
        for (const [x,z,ry] of [[0,1.86,0],[0,-1.86,0],[1.86,0,1],[-1.86,0,1]]){ const f = cyl(0xffffff, x,T+8,z, 1.3,.12,24); f.rotation.set(Math.PI/2, 0, ry*Math.PI/2);
          box(0x111111, x*1.05,T+8.4,z*1.05, .1,.9,.1); box(0x111111, x*1.05,T+8,z*1.05, ry ? .1 : .6,.1, ry ? .6 : .1); }
        box(0xf0e2c4, 0,T+10,0, 4.2,.4,4.2); dome(0x8a3a28, 0,T+10.2,0, 1.8,2); cone(0xd4af37, 0,T+12.8,0, .18,1.4);
        ring(32, 33, (x,z,i) => { const h = rnd(6,11); box([0xd9b38c,0xb4553c,0x7fa6a0][i%3], x,h/2,z, 6,h,6); box([0x01733a,0xd0342c,0x2d4f8a,0xf2c314][i%4], x*.9,3.4,z*.9, 3,1,3); }); },
      neon(){ plaza(); box(0xf4f0e6, 0,T+.8,0, 7.4,1,7.4); box(0xf4f0e6, 0,T+3.6,0, 6,4.6,6);
        for (const s of [-3.03,3.03]){ box(0x6b5a45, 0,T+3,s, 2,2.8,.08); box(0x6b5a45, s,T+3,0, .08,2.8,2); }
        box(0xe4ddcd, 0,T+6.1,0, 6.4,.4,6.4); cyl(0xf4f0e6, 0,T+6.8,0, 2.7,1,24); dome(0xffffff, 0,T+7.3,0, 2.7,3.2);
        gardens(); for (const x of [-10,10]) flag(x,8.5,-23,2.6); }
    })[key]?.();
    for (const x of [-1,1]) for (const z of [-1,1]) flag(x*23.4, 8.2, z*23.4, 2.6);
    for (let v=-22;v<=22;v+=1.6) for (const s of [-23.4,23.4]){ const c = (v*10|0)%32 ? 0xffffff : 0x01733a; box(c, v,5.9,s, .5,.6,.06); box(c, s,5.9,v, .06,.6,.5); }
    flush();
  }
  let paint = null;
  function flagPaint(){
    if (paint) return paint;
    const c = document.createElement('canvas'); c.width = 192; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#01411c'; x.fillRect(0,0,192,128); x.fillStyle = '#fff'; x.fillRect(0,0,48,128);
    x.beginPath(); x.arc(118,66,36,0,7); x.fill();
    x.fillStyle = '#01411c'; x.beginPath(); x.arc(130,54,32,0,7); x.fill();
    x.fillStyle = '#fff'; x.beginPath();
    for (let i=0;i<10;i++){ const a = i*Math.PI/5 - .8, r = i%2 ? 6 : 15; x.lineTo(140+Math.cos(a)*r, 46+Math.sin(a)*r); }
    x.fill();
    return paint = new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c), side:THREE.DoubleSide});
  }
  return {build};
})();
