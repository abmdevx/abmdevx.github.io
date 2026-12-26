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

    ({
      dungeon(){ beams(0x3b2a1c); lamps(0xff9a30, 5); box(0x5a1518, 0,.015,0, 4,.02,half*2-6); sprinkle(90, 0x2c2723, .5,.04,.4); },
      lobby(){
        box(0x8f1d2c, 0,.015,0, 5,.02,half*2-5); box(0x8f1d2c, 0,.014,0, half*2-5,.02,5); flatRing(4.5, 0xd4af37);
        border((x,z,i,j) => { if ((i+j)%2) box(0xbfe4ff, x*.947,2.6,z*.947, i && i<N-1 ? 1.6 : .05, 2.4, j && j<N-1 ? 1.6 : .05, true); });
        for (const [x,z] of [[0,0],[-12,-12],[12,12],[-12,12],[12,-12]]){ box(0xd4af37, x,7,z, .1,2,.1); add(TORUS(), 0xffe9a8, x,6,z,1,1,1,true).rotation.x = Math.PI/2; sun(0xfff6d5,.35,x,6,z); }
        cells('p', (x,z) => box(0xd4af37, x,4.6,z, 3,.3,3));
      },
      arena(){
        for (let t=0;t<4;t++){ const d = half+2+t*2.6, y = 3+t*1.7; for (const s of [-d,d]){ box(0x6b6478, 0,y,s, d*2,1.4,2.6); box(0x6b6478, s,y,0, 2.6,1.4,d*2);
          for (let v=-d+2; v<d; v+=2.2){ const c = [0xe74c3c,0x3498db,0xf1c40f,0x2ecc71,0xecf0f1][rnd(0,5)|0]; box(c, v,y+1.2,s, .7,1,.7); box(c, s,y+1.2,v, .7,1,.7); } } }
        for (const x of [-1,1]) for (const z of [-1,1]){ box(0x444444, x*37,10,z*37, .8,20,.8); box(0xffffff, x*37,20,z*37, 5,2.5,5, true); }
        flatRing(6, 0xf5e9c9); flatRing(15, 0xf5e9c9);
      },
      forest(){
        ring(46, 30, (x,z) => { const h = rnd(9,15); add(CONE(8), 0x23572c, x,h/2,z, 3,h,3); });
        peaks(0x56779a, 0xeef4ff, 24); sun(0xfff3b0, 4, 40,45,-60);
        box(0x8a6c45, 0,.015,0, 4,.02,half*2-5); sprinkle(220, 0x6fae3a, .18,.3,.18, .15); sprinkle(50, 0xffe066, .15,.12,.15, .2);
      },
      castle(){
        border((x,z) => { box(0x8d8b84, x,5.1,z, 1.3,1.2,1.3); });
        for (const x of [-1,1]) for (const z of [-1,1]){ box(0x9a9890, x*(half+3),7,z*(half+3), 6,14,6); add(CONE(8), 0x8c2f2f, x*(half+3),17,z*(half+3), 5,6,5); box(0xffc45a, x*(half-.02),9,z*(half+3), .1,1.6,1, true); }
        for (const v of [-10,0,10]) for (const s of [-1,1]){ box(0xb3202c, v,2.8,s*(half-2.55), 1.8,2.8,.06); box(0xd4af37, v,3,s*(half-2.6), .7,.7,.06); }
        peaks(0x52704f, null, 14); sun(0xfff3b0, 3, -40,42,-60); box(0x77736a, 0,.015,0, 5,.02,half*2-5);
      },
      desert(){
        for (const [x,z,s] of [[0,-60,26],[-35,-52,17],[38,-48,14],[55,30,20]]) add(CONE(4), 0xd9a95c, x,s/2-1,z, s,s,s).rotation.y = Math.PI/4;
        ring(18, 40, (x,z) => add(BALL(), 0xe3bd76, x,0,z, rnd(7,12),rnd(3,7),rnd(6,10)));
        sun(0xfff0a0, 6, 30,35,-70); sprinkle(130, 0xb08a4e, .35,.12,.3, .06);
      },
      snow(){
        peaks(0x7389a6, 0xffffff, 26); ring(30, 30, (x,z) => { const h = rnd(7,12); add(CONE(8), 0x3e6560, x,h/2,z, 2.6,h,2.6); add(CONE(8), 0xffffff, x,h*.83,z, 1,h*.35,1); });
        border((x,z) => box(0xffffff, x,4.6,z, 2.6,.25,2.6)); cells('r', (x,z) => box(0xffffff, x,2.35,z, 1.4,.12,1.4));
        sprinkle(350, 0xffffff, .09,.09,.09, 3.2, true); flatRing(5, 0x8fd0ee);
      },
      jungle(){
        ring(34, 31, (x,z) => { const h = rnd(8,13); box(0x4a3522, x,h/2,z, 1.4,h,1.4); add(BALL(), 0x1f6b33, x,h,z, 4.5,3,4.5); });
        border((x,z) => box(0x3f9a3a, x*.945, 3.2+rnd(-1,.6), z*.945, .15,rnd(1.5,3),.15));
        cells('p', (x,z) => { box(0x5f7048, x,4.65,z, 3,.3,3); add(CONE(4), 0x6f7a5a, x,5.6,z, 1.6,1.6,1.6); });
        sprinkle(260, 0x4fbf45, .15,.45,.15, .22); peaks(0x2f5a45, null, 18);
      },
      grave(){
        sun(0xe8eeff, 5, -30,32,-60); sprinkle(150, 0xdfe6ff, .06,.06,.06, 3.5, true);
        ring(26, 29, (x,z) => { box(0x1c1715, x,4,z, .7,8,.7); for (const s of [-1,1]) box(0x1c1715, x+s*1.3,6+s,z, 3,.3,.3).rotation.z = s*.6; });
        border((x,z) => box(0x15161c, x,5.2,z, .18,1.4,.18)); cells('g', (x,z) => box(0x3a3d45, x,1.14,z, .4,.05,1.8));
        box(0x4a453a, 0,.015,0, 4,.02,half*2-5); sprinkle(120, 0x52603f, .2,.25,.2, .12);
      },
      warehouse(){
        beams(0x4b5058); lamps(0xfff2c4, 5.4);
        for (const v of [-13.75,-3.75,3.75,13.75]){ box(0xf2c314, v,.015,0, .3,.02,half*2-5); box(0xf2c314, 0,.016,v, half*2-5,.02,.3); }
        cells('K', (x,z) => { for (let d=-.9; d<=.9; d+=.6) box(0x7a2222, x+d,3.02,z, .2,.05,2.5); });
      },
      lava(){
        ring(14, 55, (x,z) => { const h = rnd(16,26); add(CONE(9), 0x2a1512, x,h/2-2,z, h*.8,h,h*.8); add(CONE(9), 0xff5a0a, x,h-3.6,z, h*.13,3,h*.13, true); });
        for (let i=0;i<70;i++){ const h = rnd(1,3.5); add(CONE(6), 0x3b221e, rnd(-half,half), 11-h/2, rnd(-half,half), .7,h,.7).rotation.x = Math.PI; }
        sprinkle(90, 0xffa030, .08,.08,.08, 3.2, true); sprinkle(60, 0xff4a08, .7,.02,.25, .02, true);
      },
      neon(){
        ring(40, 38, (x,z,i) => { const h = rnd(12,34), w = rnd(4,7); box(0x141832, x,h/2,z, w,h,w);
          for (let y=3;y<h;y+=3) box([0x35e8ff,0xff37c7,0xffe14a][i%3], x,y,z, w+.1,.35,w+.1, true); });
        for (const v of [-8.75,8.75]) for (let k=-18;k<=18;k+=4){ box(0xffe14a, v,.015,k, .25,.02,2, true); box(0xffe14a, k,.016,v, 2,.02,.25, true); }
        sun(0xbfc8ff, 4, 35,48,-60);
      }
    })[key]?.();
    flush();
  }
  return {build};
})();
