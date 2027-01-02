'use strict';
/* Starts everything, reads the keyboard and mouse, and draws each frame. */
const renderer = new THREE.WebGLRenderer({canvas:$('game'), antialias:true, powerPreference:'high-performance'});
renderer.autoClear = false;
const camera = new THREE.PerspectiveCamera(75, 1, .1, 200); camera.rotation.order = 'YXZ';

// the hands and gun are drawn in their own layer so they never poke through walls
const vmScene = new THREE.Scene(), vmCamera = new THREE.PerspectiveCamera(58, 1, .02, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x443322, .65));
const vmSun = new THREE.DirectionalLight(0xffffff, .45); vmSun.position.set(1,2,1); vmScene.add(vmSun);
const vmHolder = new THREE.Group(); vmScene.add(vmHolder);
const flash = new THREE.Group();
for (let i=0;i<3;i++){
  const q = new THREE.Mesh(new THREE.PlaneGeometry(.26-i*.06,.07+i*.03), new THREE.MeshBasicMaterial({color:i ? 0xfff0b0 : 0xff8a20, transparent:true, opacity:.9, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide}));
  q.rotation.z = i*1.05; flash.add(q);
}
const flashLight = new THREE.PointLight(0xffa040, 0, 3);
let vm = null, vmKey = '';

function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, settings.quality === 'sharp' ? 1.75 : 1));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = vmCamera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); vmCamera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------- input ---------- */
const input = {keys:{}, fire:false, aim:false, active:false};
let view = 'first';
const canvas = $('game');
function capture(){ try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch(e) {} }
function setPaused(p){
  input.active = !p && !!G;
  $('pause').classList.toggle('hidden', !p || !G);
  if (p){ input.keys = {}; input.fire = input.aim = false; if (document.pointerLockElement) document.exitPointerLock(); }
  else capture();
}
document.addEventListener('pointerlockchange', () => { if (G && !document.pointerLockElement && input.active) setPaused(true); });
addEventListener('keydown', e => {
  if (!G) return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (G.over) return;                 // the game-over screen uses its buttons
  if (e.code === 'Escape'){ if (!e.repeat) setPaused($('pause').classList.contains('hidden')); return; }
  input.keys[e.code] = true;
  if (e.repeat || !input.active) return;
  if (e.code === 'KeyV') view = view === 'first' ? 'third' : 'first';
  if (e.code === 'KeyR') reload();
  if (e.code === 'KeyM') Sound.toggle();
  if (e.code === 'KeyC' && Net.online && !e.repeat) Net.copyCode();
  if (e.code.startsWith('Digit')){ const n = +e.code.slice(5)-1; if (n >= 0 && n < GUNS.length) setGun(n); }
});
addEventListener('keyup', e => { input.keys[e.code] = false; });
addEventListener('mousemove', e => {
  if (!G || !input.active || !document.pointerLockElement) return;
  const k = .0022*settings.sens*(camera.fov/75);
  G.me.yaw -= e.movementX*k; G.me.pitch = clamp(G.me.pitch - e.movementY*k, -1.45, 1.45);
});
addEventListener('mousedown', e => {
  if (!G || !input.active) return;
  if (!document.pointerLockElement) capture();
  if (e.button === 0){ input.fire = true; G.me.click = .2; }
  if (e.button === 2) input.aim = true;
});
addEventListener('mouseup', e => { if (e.button === 0) input.fire = false; if (e.button === 2) input.aim = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (G && input.active) setGun((G.me.gun + (e.deltaY > 0 ? 1 : GUNS.length-1)) % GUNS.length); }, {passive:true});
addEventListener('blur', () => { input.keys = {}; input.fire = input.aim = false; });

/* ---------- match start and end ---------- */
function startMatch(mapKey, mode, myId){
  clearMatch();
  World.load(mapKey);
  G = newGame(MODES[mode] ? mode : 'coop', myId);
  const me = addPlayer(myId, profile);
  if (Net.isHost()) respawn(me);
  vmKey = ''; UI.busy(false); UI.say('');
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  if (document.activeElement) document.activeElement.blur();
  setPaused(false);
}
function leaveMatch(reason){
  input.active = false;
  Net.close(); clearMatch(); updateBossBar();
  if (document.pointerLockElement) document.exitPointerLock();
  $('over').classList.add('hidden');
  $('pause').classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden');
  UI.busy(false); UI.say(reason || '');
  menuView(menuScreen);
}
$('solo').onclick = () => {
  Sound.init(); Net.close();
  startMatch(settings.map, settings.mode === 'pvp' ? 'coop' : settings.mode, 'me');
};
$('host').onclick = () => { Sound.init(); if (!window.Peer) return UI.say('Online play could not load.'); UI.say('Creating room...'); UI.busy(true); Net.host(settings.map, settings.mode); };
$('join').onclick = () => {
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 5) return UI.say('Type the 5-letter room code.');
  Sound.init(); if (!window.Peer) return UI.say('Online play could not load.');
  UI.say('Connecting...'); UI.busy(true); Net.join(code);
};
$('resume').onclick = () => { document.activeElement.blur(); setPaused(false); };
$('quit').onclick = () => leaveMatch('');
$('oHome').onclick = () => leaveMatch('');
$('oAgain').onclick = () => {
  if (!G || !G.over || !Net.isHost()) return;
  document.activeElement.blur(); restart(); $('over').classList.add('hidden'); setPaused(false);
};
$('again').onclick = () => { if (G && G.over && Net.isHost()){ document.activeElement.blur(); restart(); setPaused(false); } };

/* ---------- character preview in the menu ---------- */
const pvRenderer = new THREE.WebGLRenderer({canvas:$('preview'), antialias:true, alpha:true});
const pvScene = new THREE.Scene(), pvCam = new THREE.PerspectiveCamera(38, 260/300, .1, 20);
pvCam.position.set(0,1.25,-3.6); pvCam.lookAt(0,1,0);
pvScene.add(new THREE.HemisphereLight(0xffffff,0x333355,1.1));
let pvFig = null;
function rebuildPreview(){
  if (pvFig) pvScene.remove(pvFig.root);
  pvFig = Models.fromProfile(profile); Models.holdGun(pvFig,1); Models.aimArms(pvFig,0); pvScene.add(pvFig.root);
}

/* ---------- main loop ---------- */
const STEP = 1/120;
let last = performance.now(), acc = 0, fps = 60, netT = 0;
function step(dt){
  updateMe(dt, input, view === 'third' ? camera.position : null);
  if (Net.isHost()) updateHost(dt);
  updateProjectiles(dt);
  if ((netT += dt) >= 1/30){ netT = 0; Net.tick(); }
}
function advance(now){
  const dt = clamp((now-last)/1000, 0, .1); last = Math.max(last,now); acc += dt;
  // a solo game freezes while paused; online matches keep running
  const frozen = !Net.online && !$('pause').classList.contains('hidden');
  while (acc >= STEP){ if (G && !frozen) step(STEP); acc -= STEP; }
  return dt;
}
function drawFigure(o, pos, yaw, dt){
  const f = o.fig;
  f.root.position.set(pos.x,pos.y,pos.z); f.root.rotation.y = yaw;
  Models.walk(f, Math.hypot(pos.x-(o.lx ?? pos.x), pos.z-(o.lz ?? pos.z)), dt);
  o.lx = pos.x; o.lz = pos.z;
}
/* enemies without a weapon reach for you, then raise both arms and slam them down */
function animateMelee(e, dt){
  if (ENEMIES[e.type].ranged) return;
  const f = e.fig;
  e.atk = Math.max(0, (e.atk || 0) - dt);
  let arm = 1.1, lunge = 0;                         // arms held out while chasing
  if (e.atk > 0){
    const done = 1 - e.atk/ATTACK_TIME;
    if (done < .5) arm = 1.1 + done*2*1.8;          // wind up overhead
    else { const k = (done - .5)*2; arm = 2.9 - k*2.4; lunge = Math.sin(k*Math.PI); }
  }
  for (const a of f.arms) a.rotation.x = arm;
  f.body.rotation.x = -lunge*.4;                    // lean and jump forward with the hit
  f.body.position.z = -lunge*.35;
}
let camDist = 0;
function render(dt, now){
  const m = G.me, me = G.players.get(G.myId), a = acc/STEP;
  const x = m.px+(m.x-m.px)*a, y = m.py+(m.y-m.py)*a, z = m.pz+(m.z-m.pz)*a;
  const alive = me && me.alive;
  camera.rotation.set(m.pitch, m.yaw, 0);        // the view never bounces or tilts
  const eye = new V3(x, y+(alive ? EYE : .5), z);
  if (view === 'third'){
    const dir = lookDir(m.yaw,m.pitch), right = new V3(Math.cos(m.yaw),0,-Math.sin(m.yaw));
    const offset = right.multiplyScalar(.7*(1-m.ads*.3)).addScaledVector(dir, -3.4+m.ads*1.4); offset.y += .35;
    const len = offset.length(); offset.normalize();
    // move in at once when a wall is in the way, but glide back out so the view does not jump
    const room = Math.max(0, World.raycast(eye, offset, len+.3)-.3);
    camDist = room < camDist ? room : camDist + (room-camDist)*Math.min(1, dt*6);
    camera.position.copy(eye).addScaledVector(offset, camDist);
  } else camera.position.copy(eye);
  const fov = m.ads > .05 ? 75 + (GUNS[m.gun].fov-75)*(view === 'first' ? m.ads : m.ads*.4) : 75;
  if (Math.abs(camera.fov-fov) > .05){ camera.fov = fov; camera.updateProjectionMatrix(); }

  for (const p of G.players.values()){
    const mine = p.id === G.myId;
    const pos = mine ? {x,y,z,yaw:m.yaw} : smooth(p);
    p.fig.root.visible = p.alive && !(mine && view === 'first');
    Models.holdGun(p.fig, mine ? m.gun : p.gun); Models.aimArms(p.fig, mine ? m.pitch : p.pitch);
    drawFigure(p, pos, pos.yaw, dt);
  }
  for (const e of G.enemies.values()){ const pos = where(e); drawFigure(e, pos, pos.yaw, dt); animateMelee(e, dt); }
  for (const k of G.pickups.values()){ k.m.rotation.y += dt*2; k.m.position.y = .5 + Math.sin(now/250)*.1; }
  World.animate(now/1000);
  Effects.update(dt);

  renderer.clear();
  renderer.render(World.scene, camera);
  if (view === 'first' && alive && !(m.gun === 3 && m.ads > .8) && !(m.gun === 4 && m.ads > .2) && !(m.gun === 5 && m.cool > .4)) drawViewModel(m, now);
}
function drawViewModel(m, now){
  const key = m.gun + ':' + JSON.stringify(profile);
  if (key !== vmKey){
    if (vm) vmHolder.remove(vm.root);
    vm = Models.viewModel(m.gun, profile); vmKey = key; vmHolder.add(vm.root);
    flash.position.copy(vm.muzzle); flashLight.position.copy(vm.muzzle); vm.root.add(flash, flashLight);
  }
  const g = GUNS[m.gun], aim = m.ads, hip = 1-aim;
  const sight = [-.075,-.11,-.09,-.12,-.1,-.11][m.gun];
  // where each gun sits when not aiming: [right, down, forward]
  const rest = [[.15,-.115,-.62],[.19,-.17,-.56],[.19,-.17,-.56],[.19,-.17,-.56],[.22,-.2,-.6],[.19,-.15,-.5]][m.gun];
  const rl = m.reload > 0 ? Math.sin(Math.PI*(1 - m.reload/g.reload)) : 0;
  const sw = Math.max(0, m.switching)/.3;
  vmHolder.position.set(
    rest[0]*hip + Math.sin(m.bob)*.005*hip,
    rest[1]*hip + sight*aim - Math.abs(Math.cos(m.bob))*.004*hip + Math.sin(now/600)*.003 - rl*.12 - sw*.35,
    rest[2]*hip - .42*aim + m.kick*.07);
  vmHolder.rotation.set(m.kick*.14*(1-aim*.6) - rl*.35 - sw*.8, .03*hip, rl*.55);
  vm.mag.position.y = vm.magY - (rl > .5 ? (rl-.5)*.5 : 0);
  if (vm.slide){
    const cycle = m.gun === 2 ? (m.cool > 0 && m.cool < .55 ? Math.sin(Math.PI*(m.cool/.55))*.12 : 0) : m.kick*.06;
    vm.slide.position.z = cycle;
  }
  flash.visible = m.flash > 0; flash.rotation.z = Math.random()*6; flashLight.intensity = m.flash > 0 ? 3 : 0;
  renderer.clearDepth();
  renderer.render(vmScene, vmCamera);
}
/* Home screen: the camera circles a map, and the map changes every few seconds. */
let pvAngle = 0, pvHold = 0, pvZoom = 0, pvDrag = null;
$('preview').style.cursor = 'grab'; $('preview').style.touchAction = 'none';
$('preview').onpointerdown = e => { pvDrag = e.clientX; $('preview').setPointerCapture(e.pointerId); };
$('preview').onpointermove = e => { if (pvDrag === null) return; pvAngle += (e.clientX - pvDrag)*.012; pvDrag = e.clientX; pvHold = performance.now() + 3000; };
$('preview').onpointerup = $('preview').onpointercancel = () => { pvDrag = null; };
let menuScreen = 'home', menuT = 0, pvSize = '', swapTimer = 0;
const choosingMap = () => menuScreen === 'setup' || menuScreen === 'multi';
function showMap(key){
  clearTimeout(swapTimer);
  $('mapName').textContent = MAPS[key].name;
  if (key === World.key){ $('fade').style.opacity = 0; return; }
  $('fade').style.opacity = 1;
  swapTimer = setTimeout(() => {
    if (!G) World.load(key);             // never replace the map of a match that has started
    $('fade').style.opacity = 0;
  }, 140);
}
/* Setting up a match shows only the chosen map. Other screens rotate through all of them. */
function menuView(screen){
  menuScreen = screen; menuT = 0;
  $('shade').classList.toggle('dark', screen === 'how');
  $('mapName').classList.toggle('hidden', !choosingMap());
  if (choosingMap()) showMap(settings.map);
}
/* Prepare the other maps one at a time while the menu is open, so the page does not wait for all of them. */
const toPrepare = Object.keys(MAPS);
let prepareAt = performance.now() + 1800;     // after the fade has finished
function prepareNextMap(now){
  if (!toPrepare.length || now < prepareAt) return;
  prepareAt = now + 250;
  const shown = World.key;
  World.load(toPrepare.shift());
  camera.position.set(0, 60, 1); camera.lookAt(0,0,0);
  renderer.render(World.scene, camera);      // drawn over in this same frame, so it is never seen
  World.load(shown);
}
function drawMenu(dt, now){
  prepareNextMap(now);
  if (!choosingMap() && (menuT += dt) > 7){
    const keys = Object.keys(MAPS);
    menuT = 0; showMap(keys[(keys.indexOf(World.key) + 1) % keys.length]);
  }
  if (camera.fov !== 75){ camera.fov = 75; camera.updateProjectionMatrix(); }
  camera.position.set(Math.sin(now/9000)*22, 13, Math.cos(now/9000)*22);
  camera.lookAt(0,7,0);
  World.animate(now/1000);
  renderer.clear(); renderer.render(World.scene, camera);
  // keep the character picture sharp at any window size
  const el = $('preview'), size = el.clientWidth + 'x' + el.clientHeight;
  if (size !== pvSize && el.clientHeight){
    pvSize = size;
    pvRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    pvRenderer.setSize(el.clientWidth, el.clientHeight, false);
    pvCam.aspect = el.clientWidth/el.clientHeight; pvCam.updateProjectionMatrix();
  }
  if (now > pvHold) pvAngle = (pvAngle + dt*.7) % (Math.PI*2);
  pvFig.root.rotation.y = pvAngle;
  // move in close while the headwear is being chosen
  const near = window.previewFocus === 'head' && menuScreen === 'home';
  pvZoom += ((near ? 1 : 0) - pvZoom)*Math.min(1, dt*6);
  pvCam.position.set(0, 1.25 + .45*pvZoom, -3.6 + 1.5*pvZoom); pvCam.lookAt(0, 1 + .55*pvZoom, 0);
  pvRenderer.render(pvScene, pvCam);
}
function frame(now){
  const dt = advance(now);
  if (dt > 0) fps += (1/dt - fps)*.05;
  if (G){ render(dt, now); UI.update(dt, fps, view); }
  else drawMenu(dt, now);
  requestAnimationFrame(frame);
}
/* Hidden tabs stop drawing. This timer keeps an online match alive if the host switches tabs. */
try {
  const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'])));
  ticker.onmessage = () => { if (document.hidden && G && Net.online) advance(performance.now()); };
} catch(e) {}

UI.setup(rebuildPreview, resize);
rebuildPreview(); resize();
World.load(settings.map);
requestAnimationFrame(frame);
// the menu has been drawn: fade the loading screen into it (shown briefly, so it never just flashes)
requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
  $('loading').classList.add('done');
  setTimeout(() => $('loading').remove(), 700);
}, Math.max(0, 900 - performance.now()))));
