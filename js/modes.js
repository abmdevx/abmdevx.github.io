'use strict';
/* Game modes. Waves and Deathmatch live in game.js; Time Attack and Boss Hunt are here. */
const MODES = {coop:'Waves', time:'Time Attack', boss:'Boss Hunt', pvp:'Deathmatch'};
const TIME_LIMIT = 180, COMBO_TIME = 4;
const BOSSES = ['king','gunlord','summoner'];
Object.assign(ENEMIES, {
  king:    {name:'Brute King', hp:1500, speed:2.7, dmg:22, h:3.2, r:.75, scale:1.75, skin:0x7a9a52, shirt:0x6b1d1d, pants:0x222222, pts:500},
  gunlord: {name:'Gun Lord',   hp:1800, speed:2.4, dmg:12, h:2.9, r:.65, scale:1.6,  skin:0xc68642, shirt:0x23345c, pants:0x15151a, pts:700, ranged:true},
  summoner:{name:'Summoner',   hp:2200, speed:2.1, dmg:11, h:2.7, r:.6,  scale:1.5,  skin:0xb9a6d9, shirt:0x46206b, pants:0x1d1030, pts:900, ranged:true}
});
const modeState = () => ({time:TIME_LIMIT, team:0, combo:1, comboT:0, boss:0, bossN:0, bossHp:0, bossMax:0, bossName:''});
const modeData = () => ({time:+G.time.toFixed(1), team:G.team, combo:G.combo, bossN:G.bossN, bossHp:G.bossHp, bossMax:G.bossMax, bossName:G.bossName});

const alivePlayers = () => [...G.players.values()].filter(p => p.alive);
const nearestPlayer = e => alivePlayers().sort((a,b) => Math.hypot(a.x-e.x,a.z-e.z) - Math.hypot(b.x-e.x,b.z-e.z))[0];
function hunt(e){ const p = nearestPlayer(e); if (p){ e.state = 'chase'; e.tx = p.x; e.tz = p.z; e.quiet = 0; } }
function scoreKill(p, t){
  if (G.mode !== 'time'){ if (p) p.score += t.pts; return; }
  if (!p) return;
  const points = t.pts*10*G.combo;          // quick kills in a row multiply the score
  p.score += points; G.team += points; G.combo = Math.min(5, G.combo+1); G.comboT = COMBO_TIME;
}
function updateMode(dt){ if (G.mode === 'time') updateTimeAttack(dt); else updateBossHunt(dt); }

function updateTimeAttack(dt){
  G.wave = 1 + Math.floor((TIME_LIMIT - G.time)/30);     // tougher enemies every 30 seconds
  if ((G.comboT -= dt) <= 0) G.combo = 1;
  if ((G.time -= dt) <= 0){ G.time = 0; G.over = true; G.winner = 'Time up!'; return; }
  const want = Math.min(20, Math.round((5 + G.wave + 2*(G.players.size-1)) * level().count));
  if (G.enemies.size < want && (G.spawnT -= dt) <= 0){
    const before = G.nextId; spawnEnemy(); G.spawnT = .6;
    const e = G.enemies.get(before); if (e) hunt(e);
  }
}
function updateBossHunt(dt){
  if (!G.boss){
    if ((G.breakT -= dt) <= 0) spawnBoss();
    return;
  }
  const e = G.enemies.get(G.boss);
  if (!e){                                    // the boss is dead
    for (const id of [...G.enemies.keys()]) removeEnemy(id);
    G.boss = 0; G.bossHp = 0;
    if (G.bossN >= BOSSES.length){ G.over = true; G.winner = 'Victory! All bosses defeated'; return; }
    G.breakT = 7;
    for (const p of G.players.values()) if (!p.alive) respawn(p);
    for (const [i,[x,z]] of World.playerSpawns.slice(0,4).entries()) setPickup(G.nextId++, x, z, i%2 ? 'grenade' : 'health');
    Net.emit({t:'banner', text:'Boss down! Grab supplies'});
    return;
  }
  G.bossHp = Math.ceil(e.hp);
  if (e.state !== 'chase') hunt(e);           // a boss always knows where you are
  const target = nearestPlayer(e); if (!target) return;
  e.tx = target.x; e.tz = target.z;
  e.charge = (e.charge || 0) - dt;
  if (e.slam > 0 && (e.slam -= dt) <= 0)      // the ground slam lands: jump or get out of the ring
    for (const p of alivePlayers()) if (Math.hypot(p.x-e.x, p.z-e.z) < 5 && p.y - e.y < .5) damagePlayer(p.id, ENEMIES.king.dmg*level().dmg, null);
  if ((e.timer -= dt) > 0) return;
  if (e.type === 'king'){
    e.timer = 5;
    if (Math.hypot(target.x-e.x, target.z-e.z) < 6){ e.slam = .8; Net.emit({t:'slam', x:e.x, y:e.y, z:e.z}); Net.emit({t:'swing', id:e.id}); }
    else e.charge = 1.4;
  } else if (e.type === 'gunlord'){
    e.timer = 3.2*level().delay;
    const from = new V3(e.x, e.y+1.8, e.z), aim = new V3(target.x, target.y+1.1, target.z).sub(from).normalize();
    for (let i=-3;i<=3;i++){
      const v = aim.clone().applyAxisAngle(new V3(0,1,0), i*.14).multiplyScalar(10);
      G.orbId = (G.orbId || 0) + 1;
      Net.emit({t:'orb', id:G.orbId, x:from.x, y:from.y, z:from.z, vx:v.x, vy:v.y, vz:v.z, d:Math.round(ENEMIES.gunlord.dmg*level().dmg)});
    }
  } else {
    e.timer = 8;
    for (let i=0;i<3 && G.enemies.size < 8;i++){
      let x = e.x+rnd(-2,2), z = e.z+rnd(-2,2);
      if (World.hAt(World.cellOf(x), World.cellOf(z))){ x = e.x; z = e.z; }
      hunt(addEnemy(G.nextId++, 'zombie', x, z));
    }
    Net.emit({t:'banner', text:'The Summoner calls for help'});
  }
}
function spawnBoss(){
  const type = BOSSES[G.bossN], t = ENEMIES[type], players = alivePlayers();
  const far = s => Math.min(...players.map(p => Math.hypot(p.x-s[0], p.z-s[1])));
  const [x,z] = [...World.enemySpawns].sort((a,b) => far(b)-far(a))[0] || [0,0];
  const e = addEnemy(G.nextId++, type, x, z);
  e.hp = e.max = Math.round(t.hp * (1 + .6*(G.players.size-1)) * level().count);
  e.timer = 4;
  Object.assign(G, {boss:e.id, bossN:G.bossN+1, wave:G.bossN+1, bossHp:e.hp, bossMax:e.hp, bossName:t.name});
  Net.emit({t:'banner', text:'BOSS: ' + t.name});
}
/* red ring that warns of the Brute King's slam */
function showSlam(m){
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.6,5,40), new THREE.MeshBasicMaterial({color:0xff3b2f, side:THREE.DoubleSide}));
  ring.rotation.x = -Math.PI/2; ring.position.set(m.x, m.y+.06, m.z); World.scene.add(ring);
  setTimeout(() => { World.scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); }, 800);
}

/* ---------- what the screen says ---------- */
const clockText = s => Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');
function modeTitle(){
  if (G.mode === 'time') return clockText(Math.ceil(G.time));
  if (G.mode === 'boss') return G.bossN ? 'BOSS ' + G.bossN + ' / ' + BOSSES.length : 'BOSS HUNT';
  if (G.mode === 'pvp') return 'FIRST TO ' + KILLS_TO_WIN + ' KILLS';
  return 'WAVE ' + G.wave;
}
function modeInfo(){
  if (G.mode === 'time') return 'Score ' + G.team + '  ·  x' + G.combo;
  if (G.mode === 'boss') return G.bossHp > 0 ? G.bossName + ': ' + Math.ceil(G.bossHp/G.bossMax*100) + '%' : 'Get ready';
  if (G.mode === 'pvp') return '';
  return G.enemies.size + G.toSpawn + ' enemies';
}
let bossBar = null;
function updateBossBar(){
  if (!bossBar){
    bossBar = document.createElement('div');
    bossBar.style.cssText = 'position:fixed;left:30%;width:40%;top:74px;height:10px;border:2px solid #fff;pointer-events:none';
    bossBar.appendChild(document.createElement('div')).style.cssText = 'height:100%;background:#e0362b';
    document.body.appendChild(bossBar);
  }
  const show = G && G.mode === 'boss' && G.bossHp > 0 && !G.over;
  bossBar.style.display = show ? 'block' : 'none';
  if (show) bossBar.firstChild.style.width = G.bossHp/G.bossMax*100 + '%';
}
function modeResult(me){
  if (G.mode === 'pvp') return [G.winner, '', 'Your total score: ' + me.score];
  if (G.mode === 'boss') return [G.winner.startsWith('Victory') ? 'VICTORY' : 'GAME OVER',
    'Bosses defeated: ' + (G.winner.startsWith('Victory') ? BOSSES.length : Math.max(0, G.bossN-1)) + ' of ' + BOSSES.length, 'Your total score: ' + me.score];
  if (G.mode === 'time'){
    let line = 'Team score: ' + G.team;
    if (!Net.online) try {                    // solo best is kept for each map and difficulty
      const key = 'ds-best-' + World.key + '-' + settings.level, best = +localStorage.getItem(key) || 0;
      line = 'Score: ' + G.team + (G.team > best ? '  ·  NEW BEST!' : '  ·  Best: ' + best);
      if (G.team > best) localStorage.setItem(key, G.team);
    } catch (e) {}
    return ['TIME UP', line, Net.online ? 'Your points: ' + me.score : ''];
  }
  return ['GAME OVER', 'Waves survived: ' + Math.max(0,G.wave-1) + ' (fell on wave ' + G.wave + ')', 'Your total score: ' + me.score];
}
