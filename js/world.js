'use strict';
/* Builds the map, handles walls and collision, and finds paths for enemies. */
const World = (() => {
  const scene = new THREE.Scene();
  let group = null, map = null, key = '', N = 19, height = [], boxes = [], flames = [];
  let playerSpawns = [], enemySpawns = [], flow = null;

  function texture(kind, base){
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0,0,256,256);
    let seed = 11; const r = () => (seed = seed*16807 % 2147483647) / 2147483647;
    for (let i=0;i<2600;i++){ g.fillStyle = r() > .5 ? '#ffffff14' : '#00000022'; const s = 1+r()*4; g.fillRect(r()*256, r()*256, s, s); }
    g.strokeStyle = '#00000088'; g.lineWidth = 4;
    const line = (a,b,x,y) => { g.beginPath(); g.moveTo(a,b); g.lineTo(x,y); g.stroke(); };
    if (kind === 'brick') for (let y=0;y<256;y+=42){ line(0,y,256,y); for (let x=(y/42%2)*32;x<256;x+=64) line(x,y,x,y+42); }
    if (kind === 'stone' || kind === 'marble') for (let i=0;i<=256;i+=128){ line(i,0,i,256); line(0,i,256,i); }
    if (kind === 'marble'){ g.lineWidth = 1; g.strokeStyle = '#ffffff55'; for (let i=0;i<18;i++){ const x=r()*256,y=r()*256; line(x,y,x+r()*80-40,y+r()*80-40); } }
    if (kind === 'panel') for (let x=0;x<=256;x+=64){ line(x,0,x,256); line(0,200,256,200); }
    if (kind === 'crate'){
      g.lineWidth = 16; g.strokeStyle = '#4a2f16'; g.strokeRect(8,8,240,240); line(12,12,244,244);
      g.lineWidth = 3; g.strokeStyle = '#2b1a0a'; for (let y=48;y<256;y+=42) line(16,y,240,y);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  const cx = i => (i - N/2 + .5)*CELL;
  const cellOf = v => Math.floor(v/CELL + N/2);
  const hAt = (i,j) => (i<0||j<0||i>=N||j>=N) ? WALL_H : height[j][i];

  function instanced(geo, mat, list){     // many copies drawn in one go, which is very fast
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4();
    list.forEach((p,i) => { m.makeTranslation(p[0],p[1],p[2]); mesh.setMatrixAt(i,m); });
    mesh.frustumCulled = false;       // otherwise walls can vanish when you look away from the centre
    group.add(mesh);
  }
  const built = new Map();
  function load(name){
    if (!MAPS[name]) name = 'dungeon';
    if (group) scene.remove(group);
    key = name; map = MAPS[name]; N = map.rows.length;
    scene.background = new THREE.Color(map.fog);
    scene.fog = new THREE.Fog(map.fog, map.near, map.far);
    flow = null;
    const saved = built.get(name);
    if (saved){
      ({group, height, boxes, flames, playerSpawns, enemySpawns} = saved);
      scene.add(group); return;
    }
    group = new THREE.Group(); scene.add(group);
    height = []; boxes = []; flames = []; playerSpawns = []; enemySpawns = [];
    group.add(new THREE.HemisphereLight(map.sky, map.ground, map.ambient));
    const sun = new THREE.DirectionalLight(0xffffff, map.sun); sun.position.set(8,20,5); group.add(sun);

    const walls = [], crates = [], pillars = [], torches = [], props = {};
    const HEIGHTS = {T:5.5, r:2.4, g:CRATE_H, R:4, K:3, B:7, L:CRATE_H};
    map.rows.forEach((row,j) => {
      height[j] = [];
      [...row].forEach((ch,i) => {
        const x = cx(i), z = cx(j);
        let h = 0;
        if (ch === '#' || ch === 't'){ h = WALL_H; walls.push([x,h/2,z]); }
        if (ch === 't') torches.push([i,j]);
        if (ch === 'p'){ h = WALL_H; pillars.push([x,h/2,z]); }
        if (ch === 'c'){ h = CRATE_H; crates.push([x,h/2,z]); }
        if (HEIGHTS[ch]){ h = HEIGHTS[ch]; (props[ch] = props[ch] || []).push([x,h/2,z]); }
        if (ch === 'P') playerSpawns.push([x,z]);
        if (ch === 'E') enemySpawns.push([x,z]);
        height[j][i] = h;
        if (h) boxes.push({x0:x-CELL/2, x1:x+CELL/2, y0:0, y1:h, z0:z-CELL/2, z1:z+CELL/2});
      });
    });
    const wallTex = texture(map.wall, map.wallColor); wallTex.repeat.set(1,2);
    instanced(new THREE.BoxGeometry(CELL,WALL_H,CELL), new THREE.MeshLambertMaterial({map:wallTex}), walls);
    instanced(new THREE.BoxGeometry(CELL,WALL_H,CELL), new THREE.MeshLambertMaterial({map:texture('brick', map.wallColor), color:0xbbbbbb}), pillars);
    instanced(new THREE.BoxGeometry(CELL,CRATE_H,CELL), new THREE.MeshLambertMaterial({map:texture('crate','#9a6a3a')}), crates);
    const solid = c => new THREE.MeshLambertMaterial({color:c || 0x777777});
    const at = (ch, geo, material, y) => instanced(geo, material, (props[ch] || []).map(p => [p[0], y === undefined ? p[1] : y, p[2]]));
    const band = (ch, y, c) => at(ch, new THREE.BoxGeometry(CELL+.06,.18,CELL+.06), new THREE.MeshBasicMaterial({color:c}), y);
    at('T', new THREE.ConeGeometry(1.5,5.5,8), solid(map.prop));
    at('r', new THREE.DodecahedronGeometry(1.4), solid(map.prop), 1.1);
    at('g', new THREE.BoxGeometry(CELL,CRATE_H,CELL), solid(map.prop));
    band('g', CRATE_H, 0x55585f);
    at('R', new THREE.BoxGeometry(CELL,4,CELL), solid(map.prop));
    for (const y of [1.3,2.6,3.9]) band('R', y, 0xe08a1e);
    at('K', new THREE.BoxGeometry(CELL,3,CELL), solid(0xa83232));
    at('B', new THREE.BoxGeometry(CELL,7,CELL), solid(map.prop));
    for (const y of [1.8,3.6,5.4]) band('B', y, y === 3.6 ? 0x35e8ff : 0xff37c7);
    at('L', new THREE.BoxGeometry(CELL,CRATE_H,CELL), new THREE.MeshBasicMaterial({color:0xff5a0a}));
    const floorTex = texture(map.floor, map.floorColor); floorTex.repeat.set(N,N);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(N*CELL,N*CELL), new THREE.MeshLambertMaterial({map:floorTex}));
    floor.rotation.x = -Math.PI/2; group.add(floor);

    // torches: flames on walls, with a few real lights (more lights would slow the game)
    const flameGeo = new THREE.ConeGeometry(.14,.45,6), flameMat = new THREE.MeshBasicMaterial({color:0xffa030, fog:false});
    for (const [i,j] of torches){
      for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
        if (i+di<0||j+dj<0||i+di>=N||j+dj>=N||hAt(i+di,j+dj)) continue;
        const f = new THREE.Mesh(flameGeo, flameMat);
        f.position.set(cx(i)+di*(CELL/2+.15), 2.6, cx(j)+dj*(CELL/2+.15));
        group.add(f); flames.push(f); break;
      }
    }
    if (torches.length) for (const [x,z] of [[0,0],[-13,-13],[13,13],[-13,13],[13,-13]]){
      const l = new THREE.PointLight(0xff9040, .9, 22); l.position.set(x,3.2,z); group.add(l);
    }
    Decor.build(key, group, map.rows, N);
    built.set(name, {group, height, boxes, flames, playerSpawns, enemySpawns});
    flow = null;
  }

  /* highest floor under a body of radius r */
  function ground(x,z,r){
    let h = 0;
    for (let j=cellOf(z-r); j<=cellOf(z+r); j++)
      for (let i=cellOf(x-r); i<=cellOf(x+r); i++) h = Math.max(h, hAt(i,j));
    return h;
  }
  function move(o, dx, dz, r){            // slide along walls
    if (ground(o.x+dx, o.z, r) <= o.y+.05) o.x += dx;
    if (ground(o.x, o.z+dz, r) <= o.y+.05) o.z += dz;
  }
  /* distance along a ray to a box, or Infinity */
  function rayBox(o, d, b){
    let t0 = 0, t1 = Infinity;
    for (const a of ['x','y','z']){
      const inv = 1/(d[a] || 1e-9);
      let n = (b[a+'0']-o[a])*inv, f = (b[a+'1']-o[a])*inv;
      if (n > f){ const s = n; n = f; f = s; }
      if (n > t0) t0 = n; if (f < t1) t1 = f;
      if (t0 > t1) return Infinity;
    }
    return t0;
  }
  function raycast(o, d, max){
    let best = max;
    if (d.y < -1e-6) best = Math.min(best, -o.y/d.y);
    for (const b of boxes){ const t = rayBox(o,d,b); if (t < best) best = t; }
    return Math.max(0,best);
  }
  function sees(a, b){
    const d = {x:b.x-a.x, y:b.y-a.y, z:b.z-a.z}, len = Math.hypot(d.x,d.y,d.z) || 1;
    d.x /= len; d.y /= len; d.z /= len;
    return raycast(a, d, len) >= len - .05;
  }
  /* A "distance to the nearest player" map. Enemies walk downhill on it, so they go around walls. */
  function updateFlow(targets){
    flow = new Int16Array(N*N).fill(9999);
    const q = [];
    for (const t of targets){ const i = cellOf(t.x), j = cellOf(t.z); if (i>=0&&j>=0&&i<N&&j<N){ flow[j*N+i] = 0; q.push(j*N+i); } }
    for (let h=0; h<q.length; h++){
      const k = q[h], i = k%N, j = (k/N)|0;
      for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const a = i+di, b = j+dj;
        if (hAt(a,b) || flow[b*N+a] <= flow[k]+1) continue;
        flow[b*N+a] = flow[k]+1; q.push(b*N+a);
      }
    }
  }
  function nextStep(x,z){
    if (!flow) return null;
    const i = cellOf(x), j = cellOf(z);
    let best = flow[j*N+i] ?? 9999, out = null;
    for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const a = i+di, b = j+dj;
      if (!hAt(a,b) && flow[b*N+a] < best){ best = flow[b*N+a]; out = [cx(a), cx(b)]; }
    }
    return out;
  }
  /* The next cell on the way from x,z to any goal, going around walls. One map per goal cell is cached. */
  let paths = new Map(), pathMap = null;
  function stepTo(x,z,tx,tz){
    if (pathMap !== height){ paths = new Map(); pathMap = height; }
    const gi = cellOf(tx), gj = cellOf(tz), goal = gj*N+gi;
    let d = paths.get(goal);
    if (!d){
      if (paths.size > 80) paths.clear();
      d = new Int16Array(N*N).fill(9999); d[goal] = 0;
      const q = [goal];
      for (let h=0; h<q.length; h++){
        const k = q[h], i = k%N, j = (k/N)|0;
        for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const a = i+di, b = j+dj;
          if (hAt(a,b) >= WALL_H || hAt(i,j) - hAt(a,b) > CLIMB || d[b*N+a] <= d[k]+1) continue;
          d[b*N+a] = d[k]+1; q.push(b*N+a);
        }
      }
      paths.set(goal, d);
    }
    const i = cellOf(x), j = cellOf(z);
    let best = d[j*N+i], out = null;
    for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const a = i+di, b = j+dj;
      if (hAt(a,b) < WALL_H && hAt(a,b) - hAt(i,j) <= CLIMB && d[b*N+a] < best){ best = d[b*N+a]; out = [cx(a), cx(b)]; }
    }
    return out;
  }
  function animate(t){ flames.forEach((f,i) => f.scale.set(1, 1+Math.sin(t*11+i*3)*.25, 1)); }

  return {scene, load, ground, move, raycast, rayBox, sees, updateFlow, nextStep, stepTo, animate, cellOf, hAt,
    get playerSpawns(){ return playerSpawns; }, get enemySpawns(){ return enemySpawns; }, get size(){ return N; }, get key(){ return key; }};
})();
