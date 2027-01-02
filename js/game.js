'use strict';
/* The rules: moving, shooting, enemies, health and waves. */
let G = null;                       // the current match (null while in the menu)
const V3 = THREE.Vector3;
const rnd = (a,b) => a + Math.random()*(b-a);
const clamp = (v,a,b) => v < a ? a : v > b ? b : v;
const num = (v,d=0) => Number.isFinite(v) ? v : d;
const lookDir = (yaw,pitch) => new V3(-Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw)*Math.cos(pitch));

const SHOT_SHAPES = {
  bolt:new THREE.SphereGeometry(.17,8,6), boltColor:new THREE.MeshBasicMaterial({color:0xd45cff}),
  rocket:new THREE.BoxGeometry(.16,.16,.55), rocketColor:new THREE.MeshBasicMaterial({color:0xff7a30}),
  grenade:new THREE.SphereGeometry(.16,8,6), grenadeColor:new THREE.MeshLambertMaterial({color:0x4d5b3a, emissive:0x223311})
};
/* deathmatch starts you with fewer grenades */
const startAmmo = mode => GUNS.map(w => w.grenade && mode === 'pvp' ? 3 : w.mag);
function newGame(mode, myId){
  return {mode, myId, players:new Map(), enemies:new Map(), pickups:new Map(), rockets:[], grenades:[], orbs:[],
    ...modeState(), wave:0, toSpawn:0, spawnT:0, breakT:3, over:false, winner:'', nextId:1, sendT:0, flowT:0,
    me:{x:0,y:0,z:0, vx:0,vy:0,vz:0, px:0,py:0,pz:0, yaw:0, pitch:0, ground:true, gun:0,
        ammo:startAmmo(mode), reload:0, cool:0, click:0, ads:0, kick:0, climb:0, lastPitch:0, flash:0, switching:0, hurt:0, bob:0, shake:0}};
}
function addPlayer(id, prof){
  const fig = Models.fromProfile(cleanProfile(prof)); World.scene.add(fig.root);
  const p = {id, prof:cleanProfile(prof), fig, x:0,y:0,z:0, yaw:0, pitch:0, gun:0, hp:100, alive:true, score:0, deaths:0, respawn:0, safe:2, buf:[]};
  G.players.set(id,p); return p;
}
function removePlayer(id){ const p = G.players.get(id); if (p){ World.scene.remove(p.fig.root); G.players.delete(id); } }
function addEnemy(id, type, x, z){
  const t = ENEMIES[type];
  const fig = Models.person(t.skin, t.shirt, t.pants, ({brute:'Helmet', gunlord:'Helmet', king:'Crown', summoner:'Hood'})[type] || 'None', t.scale);
  if (t.ranged) Models.holdGun(fig, 1);
  if (!t.ranged){ fig.arms[0].rotation.x = fig.arms[1].rotation.x = 1.4; }
  World.scene.add(fig.root);
  const e = {id,type,fig,x,y:0,z,yaw:0,hp:t.hp,max:t.hp,cool:rnd(.8,2),buf:[],moved:0, lx:x, lz:z,
    state:'wander', tx:x, tz:z, sx:x, sz:z, quiet:0, search:0, repick:0};
  G.enemies.set(id,e); return e;
}
function removeEnemy(id){ const e = G.enemies.get(id); if (e){ World.scene.remove(e.fig.root); G.enemies.delete(id); } }
function setPickup(id,x,z,kind='health'){
  const m = new THREE.Group();
  const add = (w,h,d,c,y) => { const b = new THREE.Mesh(Models.BOX, Models.mat(c)); b.scale.set(w,h,d); b.position.y = y||0; m.add(b); };
  if (kind !== 'grenade'){ add(.5,.32,.3,0xf4f4f4); add(.3,.09,.32,0xd63031); add(.09,.28,.32,0xd63031); }
  else { add(.3,.36,.3,0x4d5b3a); add(.32,.07,.32,0x1b1d23); add(.14,.1,.14,0x8a8f99,.22); add(.2,.04,.06,0xffc857,.29); }
  m.position.set(x, World.ground(x,z,0) + .5, z);      // on top of a block if dropped there
  World.scene.add(m);
  if (kind === 'small') m.scale.setScalar(.7);
  const life = G.mode !== 'pvp' ? 15 : kind === 'small' ? 10 : Infinity;     // deathmatch points wait to be taken
  G.pickups.set(id,{id,x,z,kind,m,life});
}
function removePickup(id){ const k = G.pickups.get(id); if (k){ World.scene.remove(k.m); G.pickups.delete(id); } }
function clearMatch(){
  hideArc();
  if (!G) return;
  for (const id of [...G.players.keys()]) removePlayer(id);
  for (const id of [...G.enemies.keys()]) removeEnemy(id);
  for (const id of [...G.pickups.keys()]) removePickup(id);
  for (const r of [...G.rockets, ...G.grenades]) World.scene.remove(r.m);
  for (const o of G.orbs) World.scene.remove(o.m);
  Effects.clear(); G = null;
}

/* ---------- events everyone receives ---------- */
function applyEvent(m){
  const me = G.me;
  if (m.t === 'shot') showShot(m);
  else if (m.t === 'orb'){
    const mesh = new THREE.Mesh(SHOT_SHAPES.bolt, SHOT_SHAPES.boltColor);
    mesh.position.set(m.x,m.y,m.z); World.scene.add(mesh);
    G.orbs.push({id:m.id, m:mesh, v:new V3(m.vx,m.vy,m.vz), life:5, dmg:m.d});
  }
  else if (m.t === 'spotted'){ const e = G.enemies.get(m.id); if (e) showMark(e); }
  else if (m.t === 'gotGrenade'){ if (m.id === G.myId){ G.me.ammo[5] = Math.min(MAX_GRENADES, G.me.ammo[5] + GRENADE_DROP); Sound.play('reload'); } }
  else if (m.t === 'slam') showSlam(m);
  else if (m.t === 'orbGone') removeOrb(m.id);
  else if (m.t === 'swing'){ const e = G.enemies.get(m.id); if (e) e.atk = ATTACK_TIME; }
  else if (m.t === 'claw' && m.id === G.myId) clawMarks();
  else if (m.t === 'dead'){
    Effects.burst(m.x,m.y,m.z, 0xb3202a, 26, 4, 1.6);
    if (m.by === G.myId){ Sound.play('kill'); UI.hitmark(true); }
  }
  else if (m.t === 'hurt' && m.id === G.myId){ me.hurt = .5; me.shake = .25; Sound.play('hurt'); }
  else if (m.t === 'die'){
    Effects.burst(m.x,m.y+1,m.z, 0xd63031, 40, 5, 1.8);
    UI.feed(m.by ? m.by + ' ➜ ' + m.name : m.name + ' was taken down');
  }
  else if (m.t === 'spawn'){
    if (m.id === G.myId){
      Object.assign(me, {x:m.x,y:0,z:m.z,px:m.x,py:0,pz:m.z,vx:0,vy:0,vz:0,pitch:0,reload:0,ammo:startAmmo(G.mode)});
      me.yaw = Math.atan2(m.x, m.z);          // face the middle of the map
    } else { const p = G.players.get(m.id); if (p){ p.buf.length = 0; p.x = m.x; p.y = 0; p.z = m.z; } }
  }
  else if (m.t === 'banner') UI.banner(m.text);
}

/* ---------- the host keeps the score ---------- */
function hostReceive(from, m){
  if (!G || !m) return;
  const p = G.players.get(from); if (!p) return;
  if (m.t === 'state'){
    const lim = World.size*CELL/2;
    p.x = clamp(num(m.x),-lim,lim); p.y = clamp(num(m.y),0,8); p.z = clamp(num(m.z),-lim,lim);
    p.yaw = num(m.yaw); p.pitch = clamp(num(m.pitch),-1.5,1.5); p.gun = clamp(num(m.g)|0,0,GUNS.length-1);
    if (from !== G.myId) pushSnap(p);
  }
  else if (m.t === 'shot'){
    if (!Array.isArray(m.o) || !Array.isArray(m.e)) return;
    // enemies hear gunshots
    const sense = SENSES[settings.level] || SENSES.medium;
    if (G.mode !== 'pvp' && Net.isHost()) for (const e of G.enemies.values())
      if (Math.hypot(p.x-e.x, p.z-e.z) < sense.hear) notice(e, p, sense);
    const s = {t:'shot', by:from, g:clamp(num(m.g)|0,0,GUNS.length-1), o:m.o.slice(0,3).map(v=>num(v)), e:m.e.slice(0,10).map(a=>(Array.isArray(a)?a:[]).slice(0,3).map(v=>num(v)))};
    if (from !== G.myId) applyEvent(s);
    Net.broadcast(s, from);
  }
  else if (m.t === 'popOrb') Net.emit({t:'orbGone', id:num(m.id)});
  else if (m.t === 'selfBlast') damagePlayer(from, clamp(num(m.d), 0, BLAST_SELF), null);
  else if (m.t === 'hitE') damageEnemy(m.id, clamp(num(m.d),0,240), from);
  else if (m.t === 'hitP'){ if (G.mode === 'pvp') damagePlayer(m.id, clamp(num(m.d),0,240), from); }
  else if (m.t === 'self'){ if (G.mode !== 'pvp') damagePlayer(from, clamp(num(m.d),0,60), null); }
  else if (m.t === 'take'){ const kit = p.alive && G.pickups.get(m.id);
    if (kit){ removePickup(m.id); if (kit.kind === 'grenade') Net.emit({t:'gotGrenade', id:from}); else p.hp = Math.min(100, p.hp + (kit.kind === 'small' ? 25 : 35)); }
  }
}
function damagePlayer(id, dmg, by){
  const p = G.players.get(id);
  if (!p || !p.alive || p.safe > 0 || G.over) return;
  p.hp -= dmg; Net.emit({t:'hurt', id});
  if (p.hp > 0) return;
  p.hp = 0; p.alive = false; p.deaths++; p.respawn = G.mode === 'pvp' || G.mode === 'time' ? 3 : 6;
  if (G.mode === 'time') G.combo = 1;
  const killer = by && by !== id ? G.players.get(by) : null;
  if (killer && ++killer.score >= KILLS_TO_WIN){ G.over = true; G.winner = killer.prof.name + ' wins!'; }
  Net.emit({t:'die', x:p.x, y:p.y, z:p.z, name:p.prof.name, by:killer ? killer.prof.name : ''});
  if (G.mode === 'pvp') setPickup(G.nextId++, p.x, p.z, 'small');     // a small kit where they fell
  checkTeam();
}
function checkTeam(){
  if ((G.mode === 'coop' || G.mode === 'boss') && !G.over && ![...G.players.values()].some(q => q.alive)){ G.over = true; G.winner = G.mode === 'boss' ? 'Defeated by the ' + G.bossName : 'Defeated at wave ' + G.wave; }
}
function damageEnemy(id, dmg, by){
  const e = G.enemies.get(id); if (!e) return;
  if ((e.hp -= dmg) > 0){
    const shooter = G.players.get(by);
    if (shooter) notice(e, shooter, SENSES[settings.level] || SENSES.medium);
    return;
  }
  const t = ENEMIES[e.type], p = G.players.get(by);
  scoreKill(p, t);
  Net.emit({t:'dead', x:e.x, y:e.y+t.h*.6, z:e.z, by});
  const drop = Math.random();
  if (drop < .2) setPickup(G.nextId++, e.x, e.z);
  else if (drop < .42) setPickup(G.nextId++, e.x, e.z, 'grenade');
  removeEnemy(id);
}
function respawn(p){
  const others = [...G.players.values()].filter(q => q !== p && q.alive);
  let best = World.playerSpawns[0], score = -1;
  for (const s of World.playerSpawns){           // pick the spot farthest from trouble
    let near = 99;
    for (const q of [...others, ...G.enemies.values()]) near = Math.min(near, Math.hypot(q.x-s[0], q.z-s[1]));
    near += Math.random()*4;
    if (near > score){ score = near; best = s; }
  }
  Object.assign(p, {hp:100, alive:true, safe:2.5, respawn:0, x:best[0], y:0, z:best[1]}); p.buf.length = 0;
  Net.emit({t:'spawn', id:p.id, x:best[0], z:best[1]});
}
function restart(){
  for (const id of [...G.enemies.keys()]) removeEnemy(id);
  for (const id of [...G.pickups.keys()]) removePickup(id);
  G.spots = null;
  Object.assign(G, modeState(), {wave:0, toSpawn:0, breakT:3, over:false, winner:''});
  for (const p of G.players.values()){ p.score = 0; p.deaths = 0; respawn(p); }
}

/* ---------- smoothing for things controlled by another computer ---------- */
function pushSnap(o){ o.buf.push({t:performance.now(), x:o.x, y:o.y, z:o.z, yaw:o.yaw}); if (o.buf.length > 20) o.buf.shift(); }
function smooth(o){
  const b = o.buf, t = performance.now() - 100;
  if (!b.length) return o;
  if (t <= b[0].t) return b[0];
  for (let i=b.length-2;i>=0;i--){
    const a = b[i], n = b[i+1];
    if (a.t <= t && t <= n.t){
      const k = (t-a.t)/(n.t-a.t || 1), turn = Math.atan2(Math.sin(n.yaw-a.yaw), Math.cos(n.yaw-a.yaw));
      return {x:a.x+(n.x-a.x)*k, y:a.y+(n.y-a.y)*k, z:a.z+(n.z-a.z)*k, yaw:a.yaw+turn*k};
    }
  }
  return b[b.length-1];
}
const where = e => Net.isHost() ? e : smooth(e);

/* ---------- shooting ---------- */
function bodyBox(x,y,z,r,y0,y1){ return {x0:x-r, x1:x+r, y0:y+y0, y1:y+y1, z0:z-r, z1:z+r}; }
/* first thing a ray touches: wall, enemy or (in deathmatch) another player */
function trace(o, d, max){
  let t = World.raycast(o,d,max), hit = null, head = false;
  const test = (pos, r, h, obj) => {
    const top = World.rayBox(o,d,bodyBox(pos.x,pos.y,pos.z,r*.6,h*.8,h));
    const body = World.rayBox(o,d,bodyBox(pos.x,pos.y,pos.z,r,0,h*.8));
    const near = Math.min(top,body);
    if (near < t){ t = near; hit = obj; head = top <= body; }
  };
  for (const e of G.enemies.values()){ const c = ENEMIES[e.type]; test(where(e), c.r, c.h, {enemy:e}); }
  if (G.mode === 'pvp') for (const p of G.players.values()) if (p.id !== G.myId && p.alive) test(smooth(p), .38, 1.8, {player:p});
  return {t, hit, head, point:o.clone().addScaledVector(d,t)};
}
const ATTACK_TIME = .6;     // arms up for the first half, slam down in the second
/* enemy bolts can be shot down */
function orbOnRay(o, d, max){
  let found = null, best = max;
  for (const orb of G.orbs){
    const v = orb.m.position.clone().sub(o), along = v.dot(d);
    // a little wider than the bolt looks, so a moving one is fair to hit
    if (along > 0 && along < best && v.lengthSq() - along*along < .4*.4){ found = orb; best = along; }
  }
  return found && {orb:found, point:o.clone().addScaledVector(d, best)};
}
function removeOrb(id){
  const i = G.orbs.findIndex(o => o.id === id);
  if (i < 0) return;
  const at = G.orbs[i].m.position;
  Effects.burst(at.x,at.y,at.z,0xffffff,14,3);
  World.scene.remove(G.orbs[i].m); G.orbs.splice(i,1);
}
function popOrb(orb){
  removeOrb(orb.id); UI.hitmark(false); Sound.play('hit');
  Net.toHost({t:'popOrb', id:orb.id});       // tells everyone else in the room
}
function showShot(s){
  const g = GUNS[s.g], from = new V3(...s.o), p = G.players.get(s.by), mine = s.by === G.myId;
  const far = G.players.get(G.myId);
  Sound.play(g.grenade ? 'reload' : g.name, mine ? 1 : far ? clamp(1 - from.distanceTo(new V3(far.x,1.6,far.z))/45, 0, .7) : .4);
  if (g.grenade){ launchGrenade(from, new V3(...s.e[0]), mine, clamp(s.e[1][0], 0, FUSE), s.by); return; }
  for (const end of s.e){
    const to = new V3(...end);
    if (g.rocket) launchRocket(from, to, mine);
    else { Effects.trail(from, to); if (!mine) Effects.burst(to.x,to.y,to.z,0xffd27a,3,2,.7); }
  }
  if (p && !mine) Effects.burst(from.x,from.y,from.z,0xffc040,5,1.5);
}
function launchRocket(from, to, mine){
  const m = new THREE.Mesh(SHOT_SHAPES.rocket, SHOT_SHAPES.rocketColor);
  const dir = to.clone().sub(from), dist = dir.length(); dir.normalize();
  m.position.copy(from); m.lookAt(to); World.scene.add(m);
  G.rockets.push({m, dir, left:dist, mine});
}
/* Grenades: holding the left button starts a 3 second fuse. Release to throw with the time that is left.
   It explodes at once on an enemy; held until zero, it explodes in your hand. */
const FUSE = 3, BLAST_SELF = 50;
/* Your own grenade hurts you too: 50 health up close, less near the edge of the blast, none behind cover. */
function selfBlast(at, g){
  const m = G.me, chest = new V3(m.x, m.y+1, m.z), d = at.distanceTo(chest);
  if (d > g.blast || !World.sees(at, chest)) return;
  const near = d <= 1.8 ? 1 : 1 - .7*(d-1.8)/(g.blast-1.8);
  Net.toHost({t:'selfBlast', d:Math.round(BLAST_SELF*near)});
}
function grenadeStart(){
  const m = G.me, from = new V3(m.x, m.y+EYE-.15, m.z);
  const v = new V3(0,0,-1).applyEuler(new THREE.Euler(m.pitch, m.yaw, 0, 'YXZ')).multiplyScalar(15);
  v.y += 3.5;
  return {from, v};
}
function grenadeStep(p, v, dt){
  v.y -= 18*dt;
  for (const a of ['x','z','y']){
    const was = p[a]; p[a] += v[a]*dt;
    if (p.y < .16 || World.hAt(World.cellOf(p.x), World.cellOf(p.z)) > p.y){
      p[a] = was; v[a] *= -.25;            // a dull bounce, so it stays close to where it lands
      if (a === 'y'){ v.x *= .45; v.z *= .45; if (v.y < 1.5) v.y = 0; }
    }
  }
}
/* has the grenade touched someone it can hurt? */
function grenadeHits(p, by){
  const near = (o, r, h) => Math.hypot(o.x-p.x, o.z-p.z) < r+.25 && p.y > o.y-.1 && p.y < o.y+h+.2;
  for (const e of G.enemies.values()){ const t = ENEMIES[e.type]; if (near(where(e), t.r, t.h)) return true; }
  if (G.mode === 'pvp') for (const o of G.players.values()) if (o.id !== by && o.alive && near(where(o), .4, 1.9)) return true;
  return false;
}
let arc = null, countdown = null, lastSecond = 0;
function makeArc(){
  const dot = new THREE.SphereGeometry(.05,6,4), glow = new THREE.MeshBasicMaterial({color:0xffe14a});
  const dots = Array.from({length:30}, () => new THREE.Mesh(dot, glow));
  const spot = new THREE.Mesh(new THREE.RingGeometry(.35,.5,24), new THREE.MeshBasicMaterial({color:0xff4a2a, side:THREE.DoubleSide}));
  spot.rotation.x = -Math.PI/2;
  World.scene.add(...dots, spot);
  countdown = document.createElement('div');
  countdown.style.cssText = 'position:fixed;left:0;right:0;top:56%;text-align:center;font:900 48px sans-serif;' +
    'pointer-events:none;text-shadow:0 2px 8px #000';
  document.body.appendChild(countdown);
  return {dots, spot};
}
/* dots show the flight, the red ring shows where it will explode with the time left */
function showArc(left){
  arc = arc || makeArc();
  const {from:p, v} = grenadeStart();
  let shown = 0;
  for (let i=1; i <= left*120; i++){
    grenadeStep(p, v, 1/120);
    if (i%9 === 0 && shown < arc.dots.length){ arc.dots[shown].position.copy(p); arc.dots[shown++].visible = true; }
    if (grenadeHits(p, G.myId)) break;
  }
  arc.dots.forEach((d,i) => { if (i >= shown) d.visible = false; });
  arc.spot.visible = true; arc.spot.position.copy(p);
  const second = Math.ceil(left);
  if (second !== lastSecond){ lastSecond = second; Sound.play('reload'); }
  countdown.textContent = second; countdown.style.color = second > 1 ? '#ffe14a' : '#ff4a2a';
  countdown.style.display = 'block';
}
function hideArc(){
  lastSecond = 0;
  if (arc){ for (const d of arc.dots) d.visible = false; arc.spot.visible = false; countdown.style.display = 'none'; }
}
function throwGrenade(fuse, inHand){
  const m = G.me, {from, v} = grenadeStart(), two = x => +x.toFixed(2);
  if (inHand) v.set(0,0,0);
  m.ammo[m.gun]--; m.cool = GUNS[m.gun].rate; m.kick = 1;
  const shot = {t:'shot', by:G.myId, g:m.gun, o:from.toArray().map(two), e:[v.toArray().map(two), [two(fuse),0,0]]};
  showShot(shot); Net.toHost(shot);        // launch it here, then tell the other players
}
function launchGrenade(from, v, mine, fuse, by){
  const m = new THREE.Mesh(SHOT_SHAPES.grenade, SHOT_SHAPES.grenadeColor);
  m.position.copy(from); World.scene.add(m);
  G.grenades.push({m, v, fuse, mine, by});
}
function updateGrenades(dt){
  for (let i=G.grenades.length-1;i>=0;i--){
    const n = G.grenades[i];
    grenadeStep(n.m.position, n.v, dt);
    if ((n.fuse -= dt) <= 0 || grenadeHits(n.m.position, n.by)){
      explode(n.m.position.clone(), n.mine, GUNS[5]); World.scene.remove(n.m); G.grenades.splice(i,1);
    }
  }
}
function explode(at, mine, g = GUNS[4]){
  Effects.burst(at.x,at.y,at.z,0xffb030,45,7,2.2); Effects.burst(at.x,at.y,at.z,0x555555,20,4,3);
  const me = G.players.get(G.myId);
  const dist = me ? at.distanceTo(new V3(G.me.x,G.me.y+1,G.me.z)) : 99;
  Sound.play('boom', clamp(1-dist/45,.15,1)); if (dist < 12) G.me.shake = .35;
  if (!mine) return;
  if (g.grenade) selfBlast(at, g);
  for (const o of [...G.orbs]) if (o.m.position.distanceTo(at) < g.blast) popOrb(o);
  const hurt = (pos,h) => { const c = new V3(pos.x,pos.y+h*.5,pos.z), d = c.distanceTo(at);
    return d < g.blast && World.sees(at.clone().setY(Math.max(at.y,.3)), c) ? Math.round(g.dmg*(1-d/g.blast*.6)) : 0; };
  for (const e of [...G.enemies.values()]){ const d = hurt(where(e), ENEMIES[e.type].h); if (d){ Net.toHost({t:'hitE', id:e.id, d}); UI.hitmark(false); } }
  if (G.mode === 'pvp') for (const p of G.players.values()) if (p.id !== G.myId && p.alive){ const d = hurt(smooth(p),1.8); if (d){ Net.toHost({t:'hitP', id:p.id, d}); UI.hitmark(false); } }
}
function fire(camPos){
  const m = G.me, g = GUNS[m.gun];
  if (m.cool > 0 || m.reload > 0 || m.switching > 0) return;
  if (m.ammo[m.gun] <= 0){ Sound.play('empty'); reload(); return; }
  if (g.grenade){ m.click = 0; m.holding = true; m.cook = FUSE; return; }   // thrown when the button is released
  m.ammo[m.gun]--; m.cool = g.rate; m.click = 0; m.kick = 1; m.flash = .05;
  const eye = new V3(m.x, m.y+EYE, m.z), look = lookDir(m.yaw, m.pitch);
  // in third person, find what the crosshair points at, then shoot from the body toward it
  if (camPos && camPos.distanceTo(eye) > .3){
    const seen = trace(camPos, look, g.range + 6), bolt = orbOnRay(camPos, look, seen.t);
    const aim = bolt ? bolt.point : seen.point;
    look.copy(aim).sub(eye).normalize();
  }
  const right = new V3(Math.cos(m.yaw), 0, -Math.sin(m.yaw));
  const muzzle = eye.clone().addScaledVector(look,.8).addScaledVector(right,.2*(1-m.ads)); muzzle.y -= .18;
  const spread = g.spread * (m.ads > .5 ? (m.gun === 3 ? 0 : .45) : 1);
  const ends = [], damage = new Map();
  for (let i=0;i<g.pellets;i++){
    const d = look.clone().add(new V3(rnd(-1,1),rnd(-1,1),rnd(-1,1)).multiplyScalar(spread)).normalize();
    const r = trace(eye, d, g.range);
    const bolt = !g.rocket && orbOnRay(eye, d, r.t);
    if (bolt){                                 // the bullet stops at the bolt it destroys
      ends.push(bolt.point.toArray().map(v => +v.toFixed(2)));
      popOrb(bolt.orb);
      continue;
    }
    ends.push([+r.point.x.toFixed(2), +r.point.y.toFixed(2), +r.point.z.toFixed(2)]);
    if (g.rocket) continue;
    if (r.hit){
      Effects.burst(r.point.x,r.point.y,r.point.z,0xc0202a,5,2.5);
      damage.set(r.hit, (damage.get(r.hit)||0) + g.dmg*(r.head ? 2 : 1));
      if (r.head) damage.head = true;
    } else if (r.t < g.range) Effects.burst(r.point.x,r.point.y,r.point.z,0xffd27a,4,2,.6);
  }
  for (const [hit,d] of damage){
    UI.hitmark(damage.head); Sound.play('hit');
    if (hit.enemy) Net.toHost({t:'hitE', id:hit.enemy.id, d:Math.round(d)});
    else Net.toHost({t:'hitP', id:hit.player.id, d:Math.round(d)});
  }
  const shot = {t:'shot', by:G.myId, g:m.gun, o:muzzle.toArray().map(v=>+v.toFixed(2)), e:ends};
  showShot(shot); Net.toHost(shot);
  // the rifle (gun 1) kicks half as hard, and remembers how far it climbed so it can settle back
  const rifle = m.gun === 1, kick = g.kick*(rifle ? .5 : 1), before = m.pitch;
  m.pitch = clamp(m.pitch + kick*(1-m.ads*.4), -1.45, 1.45); m.yaw += rnd(-kick,kick)*.3;
  if (rifle){ m.climb += m.pitch - before; m.lastPitch = m.pitch; }
  if (m.ammo[m.gun] === 0) reload();
}
function reload(){
  const m = G.me, g = GUNS[m.gun];
  if (g.grenade) return;                  // grenades are picked up, not reloaded
  if (m.reload <= 0 && m.ammo[m.gun] < g.mag){ m.reload = g.reload; Sound.play('reload'); }
}
function setGun(i){
  const m = G.me; if (i === m.gun) return;
  m.gun = i; m.reload = 0; m.switching = .3; m.cool = 0; m.holding = false; hideArc();
}

/* ---------- my own movement (never waits for the network) ---------- */
function updateMe(dt, input, camPos){
  const m = G.me, p = G.players.get(G.myId);
  m.px = m.x; m.py = m.y; m.pz = m.z;
  m.cool -= dt; m.switching -= dt; m.click -= dt; m.hurt -= dt; m.flash -= dt;
  m.kick = Math.max(0, m.kick - dt*7); m.shake = Math.max(0, m.shake - dt);
  if (m.reload > 0 && (m.reload -= dt) <= 0) m.ammo[m.gun] = GUNS[m.gun].mag;
  if (!p || !p.alive || G.over){ m.climb = 0; m.holding = false; hideArc(); return; }
  // if you already pulled the mouse down yourself, there is less left to give back
  if (m.pitch < m.lastPitch) m.climb = Math.max(0, m.climb - (m.lastPitch - m.pitch));
  if (m.climb > 0 && m.cool < -.05){       // stopped shooting: settle back down
    const back = Math.min(m.climb, m.climb*dt*10 + dt*.05);
    m.pitch -= back; m.climb -= back;
  }
  m.lastPitch = m.pitch;
  const k = input.keys, on = input.active;
  const f = on ? (k.KeyW||k.ArrowUp?1:0) - (k.KeyS||k.ArrowDown?1:0) : 0;
  const s = on ? (k.KeyD||k.ArrowRight?1:0) - (k.KeyA||k.ArrowLeft?1:0) : 0;
  m.ads += ((on && input.aim && m.reload <= 0 ? 1 : 0) - m.ads) * Math.min(1, dt*14);
  const run = (k.ShiftLeft||k.ShiftRight) && f > 0 && m.ads < .3;
  const speed = (run ? 7.8 : 5.2) * (1 - m.ads*.4), len = Math.hypot(f,s) || 1;
  const tx = (-Math.sin(m.yaw)*f + Math.cos(m.yaw)*s)/len*speed;
  const tz = (-Math.cos(m.yaw)*f - Math.sin(m.yaw)*s)/len*speed;
  const grip = Math.min(1, dt*(m.ground ? 14 : 4));
  m.vx += (tx-m.vx)*grip; m.vz += (tz-m.vz)*grip;
  World.move(m, m.vx*dt, m.vz*dt, .34);
  if (on && k.Space && m.ground){ m.vy = JUMP_V; m.ground = false; Sound.play('jump'); }
  m.vy -= GRAVITY*dt; m.y += m.vy*dt;
  const floor = World.ground(m.x, m.z, .34);
  if (m.y <= floor){ m.y = floor; m.vy = 0; m.ground = true; } else m.ground = false;
  const moved = Math.hypot(m.x-m.px, m.z-m.pz);
  if (m.ground && moved > .005){ const before = Math.sin(m.bob); m.bob += moved*2.4; if (before*Math.sin(m.bob) < 0) Sound.play('step'); }
  if (on && (m.click > 0 || (GUNS[m.gun].auto && input.fire))) fire(camPos);
  if (m.holding){
    if (!on || GUNS[m.gun].grenade !== true){ m.holding = false; hideArc(); }
    else if (input.fire && (m.cook -= dt) > 0) showArc(m.cook);
    else {
      m.holding = false; hideArc();
      if (m.cook > 0) throwGrenade(m.cook); else throwGrenade(.01, true);     // held too long
    }
  }
  for (const kit of G.pickups.values()) if ((kit.kind === 'grenade' ? m.ammo[5] < MAX_GRENADES : p.hp < 100) && Math.hypot(kit.x-m.x, kit.z-m.z) < .9){ Net.toHost({t:'take', id:kit.id}); break; }
  Object.assign(p, {x:m.x, y:m.y, z:m.z, yaw:m.yaw, pitch:m.pitch, gun:m.gun});
}

/* ---------- enemies and waves (runs on the host) ---------- */
const level = () => LEVELS[settings.level] || LEVELS.medium;
function spawnEnemy(){
  const w = G.wave, roll = Math.random();
  let type = 'zombie';
  if (w >= 2 && roll < .28) type = 'runner';
  if (w >= 3 && roll > .72) type = 'gunner';
  if ((w >= 4 && roll > .94) || (w%5 === 0 && G.toSpawn === 1)) type = 'brute';
  const live = [...G.players.values()].filter(p => p.alive);
  const spots = World.enemySpawns.filter(s => live.every(p => Math.hypot(p.x-s[0],p.z-s[1]) > 9));
  const list = spots.length ? spots : World.enemySpawns;
  const [x,z] = list[Math.random()*list.length|0];
  const e = addEnemy(G.nextId++, type, x+rnd(-.5,.5), z+rnd(-.5,.5));
  e.hp = e.max = Math.round(e.max*(1+(w-1)*.08));
}
/* A melee hit lands a moment after the arms go up, so you see it coming and can back away. */
function landSwings(dt){
  for (const e of G.enemies.values()){
    if (!(e.hitIn > 0) || (e.hitIn -= dt) > 0) continue;
    const t = ENEMIES[e.type], p = G.players.get(e.victim);
    if (p && p.alive && Math.hypot(p.x-e.x, p.z-e.z) < t.r+1.15 && Math.abs(p.y-e.y) < .9){
      Net.emit({t:'claw', id:p.id});
      damagePlayer(p.id, t.dmg*level().dmg, null);
    }
  }
}
/* red claw marks across the screen when an enemy strikes you */
function clawMarks(){
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:15% 25%;pointer-events:none;transform:skewX(-25deg);' +
    'background:repeating-linear-gradient(90deg,transparent 0 9%,#e01b1bcc 10% 12%,transparent 13% 20%);' +
    '-webkit-mask:linear-gradient(transparent,#000 30% 70%,transparent);mask:linear-gradient(transparent,#000 30% 70%,transparent)';
  document.body.appendChild(el);
  el.animate([{opacity:1}, {opacity:0, transform:'skewX(-25deg) translateY(6%)'}], {duration:450}).onfinish = () => el.remove();
}
/* What enemies can sense on each difficulty. */
const SENSES = {
  easy:   {view:18, hear:11, search:3, alert:0},
  medium: {view:25, hear:17, search:5, alert:0},
  hard:   {view:34, hear:26, search:8, alert:9}
};
function aimNear(e, x, z, spread){
  const lim = World.size*CELL/2 - CELL;
  for (let i=0;i<12;i++){
    const tx = clamp(x+rnd(-spread,spread), -lim, lim), tz = clamp(z+rnd(-spread,spread), -lim, lim);
    if (!World.hAt(World.cellOf(tx), World.cellOf(tz))){ e.tx = tx; e.tz = tz; return; }
  }
  e.tx = x; e.tz = z;
}
/* The enemy now knows where this player is. On Hard it also warns its neighbours. */
function notice(e, p, sense, shared){
  if (e.state !== 'chase') Net.emit({t:'spotted', id:e.id});
  e.state = 'chase'; e.tx = p.x; e.tz = p.z; e.quiet = 0;
  if (sense.alert && !shared) for (const o of G.enemies.values())
    if (o !== e && o.state !== 'chase' && Math.hypot(o.x-e.x, o.z-e.z) < sense.alert) notice(o, p, sense, true);
}
/* a "!" above the head of an enemy that has just noticed someone */
let markTexture = null;
function showMark(e){
  if (!markTexture){
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.font = '900 60px sans-serif'; x.textAlign = 'center'; x.lineWidth = 8;
    x.strokeText('!', 32, 54); x.fillStyle = '#ffd23a'; x.fillText('!', 32, 54);
    markTexture = new THREE.CanvasTexture(c);
  }
  const mark = new THREE.Sprite(new THREE.SpriteMaterial({map:markTexture}));
  mark.position.y = 2.55; mark.scale.set(.7,.7,1); e.fig.root.add(mark);
  setTimeout(() => { e.fig.root.remove(mark); mark.material.dispose(); }, 1100);
}
/* Deathmatch supplies: fixed points that fill again a while after someone takes them. */
function updateSupplies(dt){
  if (G.mode !== 'pvp') return;
  if (!G.spots) G.spots = [[4,4,'health'],[14,4,'health'],[4,14,'health'],[14,14,'health'],[9,9,'grenade'],[9,3,'grenade']].map(([ci,cj,kind]) => {
    // use the open cell closest to the wanted one
    let best = null, bd = 1e9;
    for (let i=1;i<World.size-1;i++) for (let j=1;j<World.size-1;j++){
      const d = Math.hypot(i-ci, j-cj);
      if (d < bd && !World.hAt(i,j)){ bd = d; best = [i,j]; }
    }
    const at = v => (v - World.size/2 + .5)*CELL;
    return {x:at(best[0]), z:at(best[1]), kind, id:0, wait:0};
  });
  for (const s of G.spots){
    if (G.pickups.has(s.id)) continue;
    if (s.id){ s.id = 0; s.wait = s.kind === 'health' ? 20 : 30; }     // just taken
    if ((s.wait -= dt) <= 0){ s.id = G.nextId++; setPickup(s.id, s.x, s.z, s.kind); }
  }
}
function updateHost(dt){
  updateSupplies(dt);
  landSwings(dt);
  for (const p of G.players.values()){
    p.safe -= dt;
    if (!p.alive && !G.over && (p.respawn -= dt) <= 0) respawn(p);
  }
  if (G.over) return;
  for (const k of [...G.pickups.values()]) if ((k.life -= dt) <= 0) removePickup(k.id);
  if (G.mode === 'pvp') return;
  if (G.mode !== 'coop') updateMode(dt);
  else if (G.toSpawn > 0){
    if ((G.spawnT -= dt) <= 0 && G.enemies.size < 24){ spawnEnemy(); G.toSpawn--; G.spawnT = Math.max(.35, 1.3-G.wave*.06); }
  } else if (!G.enemies.size && (G.breakT -= dt) <= 0){
    G.wave++; G.breakT = 4; G.toSpawn = Math.round((3 + G.wave*2 + (G.players.size-1)*(1+G.wave)) * level().count);
    Net.emit({t:'banner', text:'WAVE ' + G.wave});
  }
  const live = [...G.players.values()].filter(p => p.alive);
  const list = [...G.enemies.values()], sense = SENSES[settings.level] || SENSES.medium;
  for (const e of list){
    const t = ENEMIES[e.type];
    if (!live.length) break;
    e.cool -= dt;
    // 1. who can this enemy see right now?
    let tgt = null, dist = 1e9;
    const eyes = {x:e.x, y:e.y + t.h*.75, z:e.z};
    for (const p of live){
      const d = Math.hypot(p.x-e.x, p.z-e.z);
      if (d >= dist || d > sense.view) continue;
      // unaware enemies only look forward, unless you are very close
      const facing = (-(p.x-e.x)*Math.sin(e.yaw) - (p.z-e.z)*Math.cos(e.yaw)) / (d || 1);
      if (e.state !== 'chase' && d > 4 && facing < .34) continue;
      if (World.sees(eyes, {x:p.x, y:p.y+1.2, z:p.z})){ tgt = p; dist = d; }
    }
    const sight = !!tgt;
    if (sight) notice(e, tgt, sense); else e.quiet += dt;
    // 2. where should it go?
    const reached = Math.hypot(e.tx-e.x, e.tz-e.z) < 1.3;
    if (!sight){
      if (e.state === 'chase' && reached){ e.state = 'search'; e.search = sense.search; e.repick = 0; e.sx = e.tx; e.sz = e.tz; }
      if (e.state === 'search'){
        if ((e.search -= dt) <= 0) e.state = 'wander';
        else if ((e.repick -= dt) <= 0){ e.repick = 1.6; aimNear(e, e.sx, e.sz, 6); }
      }
      if (e.state !== 'chase' && e.quiet > 15){          // hint, so a wave can always finish
        const p = live[Math.random()*live.length|0];
        e.quiet = 0; e.state = 'chase'; aimNear(e, p.x, p.z, 5);
      }
      if (e.state === 'wander' && (reached || (e.repick -= dt) <= 0)){
        const p = live[Math.random()*live.length|0];
        e.repick = 6; aimNear(e, p.x, p.z, 11);
      }
    }
    // 3. move there
    let gx = e.tx, gz = e.tz, go = !(t.ranged && sight && dist < 12);
    if (!(sight && dist < 4 && Math.abs(tgt.y - e.y) < .5)){ const step = World.stepTo(e.x, e.z, e.tx, e.tz); if (step) [gx,gz] = step; }
    const dx = gx-e.x, dz = gz-e.z, len = Math.hypot(dx,dz);
    const moving = go && len > .05 && !(sight && dist <= t.r+.5 && Math.abs(tgt.y - e.y) < .5);
    if (moving){
      let mx = dx/len, mz = dz/len;
      for (const o of list){               // keep enemies from stacking on each other
        if (o === e) continue;
        const ax = e.x-o.x, az = e.z-o.z, d = Math.hypot(ax,az);
        if (d > .01 && d < .9){ mx += ax/d*.6; mz += az/d*.6; }
      }
      const speed = t.speed*level().speed*(e.charge > 0 ? 2.6 : 1)*(e.state === 'chase' ? 1 : .6)*dt;
      // jump when the next step is higher than the feet, just like the player
      const ahead = t.r*.8 + .35, grounded = e.y <= World.ground(e.x, e.z, t.r*.8) + .01;
      const rise = World.ground(e.x + dx/len*ahead, e.z + dz/len*ahead, .05) - e.y;
      if (grounded && rise > .05 && rise <= CLIMB) e.vy = JUMP_V + .5;
      World.move(e, mx*speed, mz*speed, t.r*.8);
    }
    // gravity
    e.vy = (e.vy || 0) - GRAVITY*dt; e.y += e.vy*dt;
    const floor = World.ground(e.x, e.z, t.r*.8);
    if (e.y <= floor){ e.y = floor; e.vy = 0; }
    if (sight) e.yaw = Math.atan2(e.x-tgt.x, e.z-tgt.z);
    else if (moving) e.yaw = Math.atan2(-dx,-dz);
    else e.yaw += dt*1.8;                  // look around
    if (t.ranged){
      if (sight && e.cool <= 0){
        e.cool = 1.9*level().delay;
        const from = new V3(e.x, e.y + 1.3, e.z), v = new V3(tgt.x, tgt.y+1.1, tgt.z).sub(from).normalize().multiplyScalar(11);
        G.orbId = (G.orbId || 0) + 1;
        Net.emit({t:'orb', id:G.orbId, x:from.x, y:from.y, z:from.z, vx:v.x, vy:v.y, vz:v.z, d:Math.round(t.dmg*level().dmg)});
      }
    } else if (sight && dist < t.r+.85 && Math.abs(tgt.y-e.y) < .9 && e.cool <= 0){ e.cool = level().delay; e.hitIn = .3; e.victim = tgt.id; Net.emit({t:'swing', id:e.id}); }
  }
}

/* ---------- shots in flight ---------- */
function updateProjectiles(dt){
  updateGrenades(dt);
  for (let i=G.rockets.length-1;i>=0;i--){
    const r = G.rockets[i], step = Math.min(r.left, 30*dt);
    r.m.position.addScaledVector(r.dir, step); r.left -= step;
    Effects.burst(r.m.position.x, r.m.position.y, r.m.position.z, 0x999999, 1, .5);
    if (r.left <= .01){ explode(r.m.position.clone(), r.mine); World.scene.remove(r.m); G.rockets.splice(i,1); }
  }
  const m = G.me, p = G.players.get(G.myId);
  for (let i=G.orbs.length-1;i>=0;i--){
    const o = G.orbs[i], at = o.m.position;
    at.addScaledVector(o.v, dt); o.life -= dt;
    let dead = o.life <= 0 || at.y < 0 || World.ground(at.x,at.z,.05) > at.y;
    if (!dead && p && p.alive && Math.hypot(at.x-m.x, at.z-m.z) < .5 && at.y > m.y && at.y < m.y+1.85){ Net.toHost({t:'self', d:o.dmg}); dead = true; }
    if (dead){ Effects.burst(at.x,at.y,at.z,0xd45cff,8,2); World.scene.remove(o.m); G.orbs.splice(i,1); }
  }
}
