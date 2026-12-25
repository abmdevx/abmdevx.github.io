'use strict';
/* Bullet trails and sparks. Objects are created once and reused to avoid stutter. */
const Effects = (() => {
  const root = new THREE.Group(); World.scene.add(root);
  const pGeo = new THREE.BoxGeometry(.07,.07,.07), tGeo = new THREE.BoxGeometry(.018,.018,1);
  const mats = new Map();
  const mat = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshBasicMaterial({color:c})); return mats.get(c); };
  const make = (geo,n) => Array.from({length:n}, () => { const m = new THREE.Mesh(geo, mat(0xffffff)); m.visible = false; root.add(m); return {m, life:0, v:new THREE.Vector3(), g:0}; });
  const parts = make(pGeo,220), trails = make(tGeo,60);
  let pi = 0, ti = 0;
  function burst(x,y,z,color,n,speed=4,size=1){
    for (let i=0;i<n;i++){
      const p = parts[pi = (pi+1)%parts.length];
      p.m.position.set(x,y,z); p.m.material = mat(color); p.m.visible = true; p.m.scale.setScalar(size);
      p.v.set(Math.random()-.5, Math.random()-.2, Math.random()-.5).multiplyScalar(speed*2);
      p.life = .2 + Math.random()*.35; p.g = 12;
    }
  }
  function trail(a,b,color=0xffe08a){
    const t = trails[ti = (ti+1)%trails.length], len = a.distanceTo(b);
    if (len < .5) return;
    t.m.position.copy(a).add(b).multiplyScalar(.5); t.m.lookAt(b); t.m.scale.set(1,1,len);
    t.m.material = mat(color); t.m.visible = true; t.life = .06;
  }
  function update(dt){
    for (const p of parts){ if (!p.m.visible) continue; p.v.y -= p.g*dt; p.m.position.addScaledVector(p.v,dt); if ((p.life -= dt) <= 0) p.m.visible = false; }
    for (const t of trails){ if (t.m.visible && (t.life -= dt) <= 0) t.m.visible = false; }
  }
  function clear(){ for (const o of [...parts,...trails]) o.m.visible = false; }
  return {burst, trail, update, clear};
})();
