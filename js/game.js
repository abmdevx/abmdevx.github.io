const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.autoClear = false;
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 150);
camera.rotation.order = 'YXZ';
const gunCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10),
  gunScene = new THREE.Scene();
gunScene.add(new THREE.HemisphereLight(0xffffff, 0x443322, 1.1));
const gunModel = makeViewModel();
gunScene.add(gunModel);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  for (const c of [camera, gunCam]) {
    c.aspect = innerWidth / innerHeight;
    c.updateProjectionMatrix();
  }
}
addEventListener('resize', resize);
resize();

let state = 'menu',
  map,
  mapName = 'Dungeon',
  player,
  enemies = [],
  shots = [],
  keys = {},
  firing = false,
  aiming = false;
let third = false,
  clock = 0,
  menuTime = 0,
  auto = true,
  audio;
const LEVELS = {
  Easy: { dmg: 5, delay: 1.6, speed: 0.8, count: 0.7 },
  Medium: { dmg: 9, delay: 1, speed: 1, count: 1 },
  Hard: { dmg: 15, delay: 0.65, speed: 1.3, count: 1.4 },
};
let level = 'Medium';
const ray = new THREE.Raycaster(),
  vec3 = (x, y, z) => new THREE.Vector3(x, y, z);

function beep(freq, len, type = 'square', vol = 0.06) {
  try {
    audio ||= new AudioContext();
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(30, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(t + len);
  } catch (e) {}
}
function load(name) {
  mapName = name;
  map = buildMap(name);
  enemies = [];
  shots = [];
  document
    .querySelectorAll('#maps button')
    .forEach((b) => b.classList.toggle('on', b.textContent === name));
}
function spawn() {
  let x,
    z,
    i = 0;
  do {
    x = Math.random() * 66 - 33;
    z = Math.random() * 66 - 33;
  } while (
    i++ < 60 &&
    (blocked(map, x, z, 0.6, 0) ||
      Math.hypot(x, z) > (map.radius || 99) ||
      (player && Math.hypot(x - player.pos.x, z - player.pos.z) < 12))
  );
  const e = makeEnemy(mapName);
  e.position.set(x, 0, z);
  map.scene.add(e);
  Object.assign(e, {
    hp: e.type.hp,
    cool: 1 + Math.random() * 2,
    dead: 0,
    side: Math.random() < 0.5 ? 1 : -1,
  });
  enemies.push(e);
}
function freeSpot() {
  let x, z;
  do [x, z] = [Math.random() * 66 - 33, Math.random() * 66 - 33];
  while (blocked(map, x, z, 1, 0) || Math.hypot(x, z) > (map.radius || 99));
  return vec3(x, 0, z);
}
function menu() {
  netLeave();
  panel('home');
  state = 'menu';
  player = null;
  auto = true;
  menuTime = 0;
  camera.fov = 75;
  camera.updateProjectionMatrix();
  document.exitPointerLock?.();
  $('menu').hidden = false;
  $('pause').hidden = $('hud').hidden = true;
  $('hurt').style.opacity = 0;
  showMap(mapName);
}
function showMap(name) {
  load(name);
  for (let i = 0; i < 8; i++) spawn();
}
function start() {
  load(mapName);
  player = {
    pos: net.on ? freeSpot() : vec3(0, 0, mapName === 'Arena' ? 22 : 31),
    vy: 0,
    yaw: 0,
    pitch: 0,
    hp: 100,
    ammo: 30,
    reload: 0,
    cool: 0,
    kick: 0,
    bob: 0,
    score: 0,
    wave: 0,
    next: 1,
    msg: 0,
    hit: 0,
  };
  player.body = makeSoldier(0x2f5d8a, 0x55e6ff);
  map.scene.add(player.body);
  keys = {};
  $('menu').hidden = true;
  resume();
}
function lock() {
  try {
    renderer.domElement.requestPointerLock()?.catch?.(() => {});
  } catch (e) {}
}
function resume() {
  state = 'play';
  $('pause').hidden = true;
  $('hud').hidden = false;
  document.activeElement.blur();
  lock();
}
function pause(over) {
  state = over ? 'over' : 'paused';
  keys = {};
  firing = aiming = false;
  document.exitPointerLock?.();
  $('ptitle').textContent = over ? 'You fell' : 'Paused';
  $('pinfo').textContent = net.on
    ? `Room ${net.code}. The match keeps running.`
    : `Wave ${player.wave}, score ${player.score}`;
  $('restart').hidden = net.on;
  $('resume').hidden = !!over;
  $('pause').hidden = false;
}
for (const name in MAPS) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => {
    auto = false;
    showMap(name);
  };
  $('maps').append(b);
}
function panel(name) {
  document
    .querySelectorAll('[data-panel]')
    .forEach((p) => (p.hidden = p.dataset.panel !== name));
  $('status').textContent = '';
}
document
  .querySelectorAll('[data-go]')
  .forEach((b) => (b.onclick = () => panel(b.dataset.go)));
for (const name in LEVELS) {
  const b = document.createElement('button');
  b.textContent = name;
  b.className = name === level ? 'on' : '';
  b.onclick = () => {
    level = name;
    for (const other of $('diffs').children) other.classList.toggle('on', other === b);
  };
  $('diffs').append(b);
}
for (const name in MAPS) $('room-map').add(new Option(name));
$('room-map').onchange = () => {
  auto = false;
  showMap($('room-map').value);
};
$('create').onclick = () => hostRoom($('room-map').value);
$('join').onclick = () => joinRoom($('code').value.trim().toUpperCase());
$('play').onclick = start;
$('resume').onclick = resume;
$('restart').onclick = start;
$('quit').onclick = menu;

addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state === 'play') pause();
    else if (state === 'paused' && e.code === 'KeyP') resume();
    return;
  }
  if (state !== 'play') return;
  e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'KeyV' && !e.repeat) third = !third;
  if (e.code === 'KeyR') reload();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
addEventListener('mousemove', (e) => {
  if (state !== 'play') return;
  const s = aiming ? 0.0012 : 0.0022;
  player.yaw -= e.movementX * s;
  player.pitch = Math.max(-1.3, Math.min(1.3, player.pitch - e.movementY * s));
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (state !== 'play') return;
  if (!document.pointerLockElement) lock();
  if (e.button === 0) firing = true;
  if (e.button === 2) aiming = true;
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) firing = false;
  if (e.button === 2) aiming = false;
});
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && state === 'play') pause();
});
addEventListener('blur', () => {
  if (state === 'play') pause();
});

function reload() {
  if (!player.reload && player.ammo < 30) {
    player.reload = 1.3;
    beep(200, 0.25, 'triangle');
  }
}
function shoot() {
  if (!player.ammo) return reload();
  player.ammo--;
  player.cool = 0.12;
  player.kick = 1;
  beep(220, 0.12, 'sawtooth', 0.09);
  const spread = aiming ? 0.004 : 0.018;
  camera.updateMatrixWorld();
  ray.setFromCamera(
    { x: (Math.random() - 0.5) * spread, y: (Math.random() - 0.5) * spread },
    camera,
  );
  const live = net.on ? Object.values(net.others) : enemies.filter((e) => !e.dead);
  live.forEach((e) => e.updateMatrixWorld(true));
  // in third person, ignore scenery between the camera and your character
  ray.near = third ? camera.position.distanceTo(player.pos) - 0.5 : 0;
  const hit = ray.intersectObjects([...map.cover, ...live], true)[0];
  ray.near = 0;
  if (!hit) return;
  addShot(hit.point, vec3(0, 0, 0), 0.12, 0xffe08a, false);
  const enemy = live.find(
    (e) => e === hit.object.parent || e === hit.object.parent.parent,
  );
  if (!enemy) return;
  const head = hit.point.y > 1.6 * (enemy.scale?.y || 1);
  if (net.on) {
    netSend({ t: 'hit', id: net.id, to: enemy.netId, dmg: head ? 60 : 20 });
    player.hit = 0.12;
    return beep(600, 0.08);
  }
  enemy.hp -= head ? enemy.hp : 34;
  player.hit = 0.12;
  beep(head ? 900 : 600, 0.08);
  if (enemy.hp <= 0) {
    enemy.dead = 0.01;
    player.score += head ? 150 : 100;
  }
}
function addShot(pos, vel, life, color, hostile) {
  const m = box(
    map.scene,
    hostile ? 0.22 : 0.14,
    hostile ? 0.22 : 0.14,
    hostile ? 0.22 : 0.14,
    color,
    pos.x,
    pos.y,
    pos.z,
    true,
  );
  shots.push({ m, vel, life, hostile });
}
// legs move only as far as the body really moved
function stride(e, moved) {
  e.step = (e.step || 0) + moved * 3.2;
  e.legs.forEach(
    (l, i) => (l.rotation.x = moved > 0.001 ? Math.sin(e.step + i * Math.PI) * 0.6 : 0),
  );
}
// a spot far away with a clear straight path to it
function newGoal(e) {
  const from = vec3(e.position.x, 0.5, e.position.z);
  for (let i = 0; i < 40; i++) {
    const to = vec3(Math.random() * 64 - 32, 0.5, Math.random() * 64 - 32),
      dir = to.clone().sub(from),
      len = dir.length();
    if (len < 8 || blocked(map, to.x, to.z, 0.8, 0)) continue;
    const clear = [-0.5, 0, 0.5].every((o) => {
      ray.set(
        vec3(from.x - (dir.z / len) * o, 0.5, from.z + (dir.x / len) * o),
        dir.clone().normalize(),
      );
      const hit = ray.intersectObjects(map.walls)[0];
      return !hit || hit.distance > len;
    });
    if (clear) return to;
  }
}
// home screen: walk from spot to spot, facing where they go
function patrol(e, dt) {
  e.goal ||= newGoal(e);
  if (!e.goal) return stride(e, 0);
  const dx = e.goal.x - e.position.x,
    dz = e.goal.z - e.position.z,
    d = Math.hypot(dx, dz);
  if (d < 0.3) {
    e.goal = null;
    return;
  }
  const old = e.position.clone(),
    sp = 2.4 * dt;
  slide(map, e.position, (dx / d) * sp, (dz / d) * sp, 0.45);
  const moved = old.distanceTo(e.position);
  if (moved < sp * 0.5) e.goal = null;
  const turn = Math.atan2(-dx, -dz) - e.rotation.y;
  e.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8);
  stride(e, moved);
}
function updateEnemies(dt) {
  for (const e of [...enemies]) {
    if (e.dead) {
      e.dead += dt;
      e.rotation.x = Math.min(e.dead * 4, Math.PI / 2);
      if (e.dead > 2) {
        map.scene.remove(e);
        enemies.splice(enemies.indexOf(e), 1);
      }
      continue;
    }
    if (!player) {
      patrol(e, dt);
      continue;
    }
    const tx = player.pos.x,
      tz = player.pos.z;
    const dx = tx - e.position.x,
      dz = tz - e.position.z,
      d = Math.hypot(dx, dz) || 1;
    e.rotation.y = Math.atan2(-dx, -dz);
    let mx = dx / d,
      mz = dz / d;
    if (e.type.melee && d < 1.5) mx = mz = 0;
    else if (d < 7 && !e.type.melee) {
      mx = -mz * e.side;
      mz = (dx / d) * e.side;
    }
    const old = e.position.clone(),
      sp =
        (2 + Math.min(player.wave * 0.15, 1.5)) * LEVELS[level].speed * e.type.speed * dt;
    slide(map, e.position, mx * sp, mz * sp, 0.45);
    if ((mx || mz) && old.distanceTo(e.position) < sp * 0.5) {
      e.side *= -1;
      slide(map, e.position, (-dz / d) * sp * e.side, (dx / d) * sp * e.side, 0.45);
    }
    stride(e, old.distanceTo(e.position));
    e.cool -= dt;
    if (e.type.melee) {
      if (d < 1.8 && e.cool <= 0 && player.pos.y < 1.5) {
        hurtPlayer(LEVELS[level].dmg * 1.3);
        e.cool = 1.2 * LEVELS[level].delay;
        e.swing = 0.35;
      }
      // swing the weapon arm when striking
      if (e.swing > 0)
        e.arm.rotation.x = Math.sin(((e.swing -= dt) / 0.35) * Math.PI) * 2;
      continue;
    }
    if (e.cool > 0) continue;
    e.cool = (1.4 + Math.random() * 1.6) * LEVELS[level].delay;
    const from = vec3(e.position.x, 1.45 * e.scale.y, e.position.z),
      aim = vec3(tx, player.pos.y + 1.3, tz).sub(from),
      len = aim.length();
    ray.set(from, aim.normalize());
    const w = ray.intersectObjects(map.cover)[0];
    if (!w || w.distance > len) {
      addShot(from, aim.multiplyScalar(13), 3, e.type.shot, true);
      beep(130, 0.15);
    }
  }
}
function hurtPlayer(dmg) {
  player.hp -= dmg;
  $('hurt').style.opacity = 1;
  setTimeout(() => ($('hurt').style.opacity = 0), 150);
}
function update(dt) {
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0),
    r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const sp = ((keys.ShiftLeft ? 8 : 5) * dt) / (Math.hypot(f, r) || 1),
    s = Math.sin(player.yaw),
    c = Math.cos(player.yaw);
  slide(map, player.pos, (-s * f + c * r) * sp, (-c * f - s * r) * sp, 0.45);
  // stand on low cover
  const ground = Math.max(
    0,
    ...map.solids
      .filter(
        (b) =>
          player.pos.y >= b.h - 0.05 &&
          Math.abs(player.pos.x - b.x) < b.w + 0.45 &&
          Math.abs(player.pos.z - b.z) < b.d + 0.45,
      )
      .map((b) => b.h),
  );
  if (keys.Space && player.pos.y <= ground) player.vy = 7;
  player.vy -= 18 * dt;
  player.pos.y += player.vy * dt;
  if (player.pos.y < ground) {
    player.pos.y = ground;
    player.vy = 0;
  }
  if (f || r) player.bob += dt * (keys.ShiftLeft ? 13 : 9);
  player.cool -= dt;
  player.hit -= dt;
  player.msg -= dt;
  player.kick *= Math.exp(-14 * dt);
  if (player.reload > 0 && (player.reload -= dt) <= 0) {
    player.reload = 0;
    player.ammo = 30;
  }
  if (firing && player.cool <= 0 && !player.reload) shoot();
  updateEnemies(dt);
  for (let i = shots.length - 1; i >= 0; i--) {
    const b = shots[i],
      p = b.m.position;
    // check the path ahead so fast bolts cannot skip through thin things
    let stopped = false;
    if (b.hostile) {
      ray.set(p, b.vel.clone().normalize());
      ray.far = b.vel.length() * dt;
      stopped = ray.intersectObjects(map.cover).length > 0;
      ray.far = Infinity;
    }
    p.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.hostile) {
      if (
        !stopped &&
        Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 0.5 &&
        p.y > player.pos.y &&
        p.y < player.pos.y + 2.1
      ) {
        hurtPlayer(LEVELS[level].dmg);
        b.life = 0;
      }
      if (stopped) b.life = 0;
    }
    if (b.life <= 0) {
      map.scene.remove(b.m);
      shots.splice(i, 1);
    }
  }
  if (!net.on && !enemies.length && (player.next -= dt) <= 0) {
    player.wave++;
    player.next = 2.5;
    player.msg = 2;
    player.hp = Math.min(100, player.hp + 25);
    for (
      let i = 0;
      i < Math.min(Math.round((2 + player.wave * 2) * LEVELS[level].count), 22);
      i++
    )
      spawn();
  }
  if (player.hp <= 0) {
    player.hp = 0;
    pause(true);
  }
}
function view(dt) {
  const b = player.body;
  b.visible = third;
  b.position.copy(player.pos);
  b.rotation.y = player.yaw;
  b.legs.forEach(
    (l, i) =>
      (l.rotation.x =
        keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD
          ? Math.sin(player.bob + i * Math.PI) * 0.7
          : 0),
  );
  camera.rotation.set(player.pitch, player.yaw, 0);
  const eye = vec3(player.pos.x, player.pos.y + 1.75, player.pos.z);
  if (third) {
    const off = vec3(0.8, 0.5, 3.4).applyEuler(camera.rotation),
      len = off.length();
    ray.set(eye, off.normalize());
    const w = ray.intersectObjects(map.walls)[0];
    camera.position
      .copy(eye)
      .addScaledVector(off, w ? Math.min(len, Math.max(0.2, w.distance - 0.2)) : len);
  } else camera.position.copy(eye);
  const fov = aiming ? 48 : 75;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 12);
  camera.updateProjectionMatrix();
  const rl = player.reload ? Math.sin((1 - player.reload / 1.3) * Math.PI) : 0;
  gunModel.position.set(
    (aiming ? 0 : 0.24) + Math.cos(player.bob / 2) * 0.012,
    (aiming ? -0.14 : -0.25) + Math.sin(player.bob) * 0.012 - rl * 0.3,
    -0.55 + player.kick * 0.08,
  );
  gunModel.rotation.set(player.kick * 0.09 - rl * 0.7, 0, rl * 0.5);
  gunModel.flash.visible = player.cool > 0.08;
  $('hp').firstElementChild.style.width = player.hp + '%';
  $('hp').lastElementChild.textContent = 'Health ' + Math.ceil(player.hp);
  $('ammo').textContent = player.reload ? 'Reloading' : player.ammo + ' / 30';
  $('wave').textContent = net.on
    ? `Room ${net.code}, players ${Object.keys(net.others).length + 1}`
    : `${level}, wave ${player.wave}`;
  $('score').textContent = 'Score ' + player.score;
  $('msg').textContent =
    player.msg > 0
      ? net.on
        ? 'You respawned'
        : `Wave ${player.wave}: ${ENEMIES[mapName].name}`
      : '';
  $('cross').className = player.hit > 0 ? 'hit' : '';
}
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state === 'play') {
    clock += dt;
    update(dt);
    view(dt);
  } else if (state === 'menu') {
    clock += dt;
    menuTime += dt;
    updateEnemies(dt);
    camera.position.set(Math.sin(clock * 0.08) * 30, 16, Math.cos(clock * 0.08) * 30);
    camera.lookAt(0, 1, 0);
    $('fade').style.opacity = auto && menuTime > 6.5 ? 1 : 0;
    if (auto && menuTime > 7) {
      const n = Object.keys(MAPS);
      menuTime = 0;
      showMap(n[(n.indexOf(mapName) + 1) % n.length]);
    }
  }
  if (state !== 'menu') $('fade').style.opacity = 0;
  if (player) netTick(dt);
  renderer.clear();
  renderer.render(map.scene, camera);
  if (player && !third) {
    renderer.clearDepth();
    renderer.render(gunScene, gunCam);
  }
}
menu();
requestAnimationFrame(loop);
