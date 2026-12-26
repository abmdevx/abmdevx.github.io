'use strict';
/* Menu, character preview and the on-screen information. */
const $ = id => document.getElementById(id);
let profile = {name:'Player', skin:1, shirt:1, pants:0, hat:2};
let settings = {map:'dungeon', mode:'coop', level:'medium', quality:'fast', sens:1};
function store(){ try { localStorage.setItem('dungeonStrike', JSON.stringify({profile,settings})); } catch(e) {} }
try { const d = JSON.parse(localStorage.getItem('dungeonStrike')); if (d){ Object.assign(profile,d.profile); Object.assign(settings,d.settings); } } catch(e) {}
function cleanProfile(p){
  p = p || {};
  const pick = (v,l) => Number.isInteger(v) && v >= 0 && v < l.length ? v : 0;
  return {name:String(p.name || 'Player').slice(0,12), skin:pick(p.skin,SKINS), shirt:pick(p.shirt,SHIRTS), pants:pick(p.pants,PANTS), hat:pick(p.hat,HATS)};
}
profile = cleanProfile(profile);

const UI = (() => {
  let bannerT = 0, hitT = 0, feedList = [], hudT = 0;
  const mini = $('minimap').getContext('2d');
  function choices(id, items, target, key, swatch, after){
    const el = $(id);
    const mark = () => [...el.children].forEach((c,i) => c.classList.toggle('on', items[i].value === target()[key]));
    for (const it of items){
      const b = document.createElement(swatch ? 'div' : 'button');
      if (swatch){ b.className = 'sw'; b.style.background = it.label; } else b.textContent = it.label;
      b.onclick = () => { target()[key] = it.value; mark(); store(); if (after) after(); };
      el.appendChild(b);
    }
    mark();
  }
  const colors = list => list.map((c,i) => ({value:i, label:'#' + c.toString(16).padStart(6,'0')}));
  function setup(rebuildPreview, applyQuality){
    choices('skin', colors(SKINS), () => profile, 'skin', true, rebuildPreview);
    choices('shirt', colors(SHIRTS), () => profile, 'shirt', true, rebuildPreview);
    choices('pants', colors(PANTS), () => profile, 'pants', true, rebuildPreview);
    choices('hat', HATS.map((h,i) => ({value:i, label:h})), () => profile, 'hat', false, rebuildPreview);
    choices('maps', Object.keys(MAPS).map(k => ({value:k, label:MAPS[k].name})), () => settings, 'map', false, () => showMap(settings.map));
    choices('modes', [{value:'coop',label:'Co-op waves'},{value:'pvp',label:'Deathmatch (online)'}], () => settings, 'mode');
    choices('level', Object.keys(LEVELS).map(k => ({value:k, label:LEVELS[k].name})), () => settings, 'level');
    choices('quality', [{value:'fast',label:'Smooth'},{value:'sharp',label:'Sharp'}], () => settings, 'quality', false, applyQuality);
    // switch between the home options and their screens
    for (const button of document.querySelectorAll('[data-go]')) button.onclick = () => {
      const to = button.dataset.go;
      for (const el of document.querySelectorAll('[data-view]')) el.classList.toggle('hidden', !el.dataset.view.split(' ').includes(to));
      $('back').classList.toggle('hidden', to === 'home');
      say(''); $('side').scrollTop = 0;
      menuView(to);
    };
    $('name').value = profile.name;
    $('name').oninput = () => { profile.name = $('name').value.trim() || 'Player'; store(); };
    $('sens').value = settings.sens;
    $('sens').oninput = () => { settings.sens = +$('sens').value; store(); };
  }
  function say(t){ $('msg').textContent = t; }
  function busy(b){ for (const id of ['solo','host','join']) $(id).disabled = b; }
  function banner(t, secs=2.5){ $('banner').textContent = t; bannerT = secs; }
  function feed(t){ feedList.push({t, life:5}); if (feedList.length > 4) feedList.shift(); }
  function hitmark(strong){ hitT = .18; $('hitmark').style.color = strong ? '#ff3b2f' : '#fff'; }
  function drawMinimap(){
    const n = World.size, s = 170/n, to = v => (v/CELL + n/2)*s;
    mini.clearRect(0,0,170,170);
    for (let j=0;j<n;j++) for (let i=0;i<n;i++){ const h = World.hAt(i,j); if (h){ mini.fillStyle = h > 2 ? '#8b90a8' : '#8a6a45'; mini.fillRect(i*s,j*s,s+.5,s+.5); } }
    const dot = (x,z,c,r) => { mini.fillStyle = c; mini.beginPath(); mini.arc(to(x),to(z),r,0,7); mini.fill(); };
    // deathmatch supplies: green crosses for health, yellow squares for grenades
    if (G.mode === 'pvp') for (const k of G.pickups.values()){
      const x = to(k.x), z = to(k.z);
      if (k.kind === 'grenade'){ mini.fillStyle = '#ffc857'; mini.fillRect(x-3.5,z-3.5,7,7); }
      else { mini.fillStyle = '#4dff7c'; mini.fillRect(x-5,z-1.5,10,3); mini.fillRect(x-1.5,z-5,3,10); }
    }
    for (const e of G.enemies.values()) dot(e.x,e.z,'#ff4d4d',e.type === 'brute' ? 5 : 3);
    for (const p of G.players.values()) if (p.alive && p.id !== G.myId && G.mode === 'coop') dot(p.x,p.z,'#4db8ff',3.5);
    // you: a pulsing ring, a cone showing where you look, and a bright green arrow
    const m = G.me, pulse = (performance.now()/900) % 1;
    mini.save(); mini.translate(to(m.x),to(m.z)); mini.rotate(-m.yaw);
    mini.fillStyle = 'rgba(61,255,138,.22)'; mini.beginPath(); mini.moveTo(0,0); mini.arc(0,0,30, -Math.PI/2-.6, -Math.PI/2+.6); mini.fill();
    mini.strokeStyle = 'rgba(61,255,138,' + (1-pulse).toFixed(2) + ')'; mini.lineWidth = 2;
    mini.beginPath(); mini.arc(0,0,6 + pulse*9,0,7); mini.stroke();
    mini.beginPath(); mini.moveTo(0,-10); mini.lineTo(7.5,7); mini.lineTo(0,3); mini.lineTo(-7.5,7); mini.closePath();
    mini.lineJoin = 'round'; mini.strokeStyle = '#06140b'; mini.lineWidth = 4.5; mini.stroke();
    mini.strokeStyle = '#fff'; mini.lineWidth = 2; mini.stroke();
    mini.fillStyle = '#3dff8a'; mini.fill();
    mini.restore();
  }
  function update(dt, fps, view){
    const m = G.me, me = G.players.get(G.myId), g = GUNS[m.gun];
    bannerT -= dt; hitT -= dt;
    // the game-over screen opens when the match ends and closes when it restarts
    if (me && G.over === $('over').classList.contains('hidden')){
      $('over').classList.toggle('hidden', !G.over);
      if (G.over){
        input.active = false; input.keys = {}; input.fire = input.aim = false;
        $('pause').classList.add('hidden');
        if (document.pointerLockElement) document.exitPointerLock();
        const coop = G.mode === 'coop', waves = Math.max(0, G.wave - 1);
        $('oTitle').textContent = coop ? 'GAME OVER' : G.winner;
        $('oWaves').textContent = coop ? 'Waves survived: ' + waves + ' (fell on wave ' + G.wave + ')' : '';
        $('oScore').textContent = 'Your total score: ' + me.score;
        $('oNote').textContent = Net.isHost() ? '' : 'Waiting for the host to play again.';
        $('oAgain').classList.toggle('hidden', !Net.isHost());
      } else setPaused(false);
    }
    $('banner').style.opacity = bannerT > 0 ? Math.min(1,bannerT*2) : 0;
    $('hitmark').style.opacity = hitT > 0 ? 1 : 0;
    $('vignette').style.opacity = Math.max(0, m.hurt*1.6, me && me.hp < 30 && me.alive ? .35 : 0);
    // the launcher gets its own sight, shown early so its tube never covers the screen
    const scoped = view === 'first' && ((m.gun === 3 && m.ads > .8) || (m.gun === 4 && m.ads > .2));
    $('scope').classList.toggle('rocket', m.gun === 4);
    $('scope').style.display = scoped ? 'block' : 'none';
    $('cross').style.setProperty('--gap', (scoped ? 0 : 4 + g.spread*220*(1-m.ads*.6) + m.kick*9).toFixed(1) + 'px');
    for (const f of feedList) f.life -= dt;
    if ((hudT -= dt) > 0 || !me) return;       // text only needs updating a few times a second
    hudT = .08;
    feedList = feedList.filter(f => f.life > 0);
    $('feed').replaceChildren(...feedList.map(f => Object.assign(document.createElement('div'), {textContent:f.t})));
    $('hpText').textContent = Math.ceil(me.hp);
    $('hpBar').style.width = me.hp + '%'; $('hpBar').style.background = me.hp > 35 ? '#35d07f' : '#ff4d4d';
    $('gunName').textContent = g.name;
    $('ammoText').textContent = m.reload > 0 ? 'RELOADING' : g.grenade ? '\u00d7 ' + m.ammo[m.gun] : m.ammo[m.gun] + ' / ' + g.mag;
    $('slots').replaceChildren(...GUNS.map((x,i) => Object.assign(document.createElement(i === m.gun ? 'b' : 'span'), {textContent:' ' + (i+1) + ' ' + x.name + ' '})));
    $('title').textContent = G.mode === 'coop' ? 'WAVE ' + G.wave : 'FIRST TO ' + KILLS_TO_WIN + ' KILLS';
    $('room').textContent = (Net.online ? 'Room ' + Net.code + ' · ' + G.players.size + ' player(s) · ' : '') + (G.mode === 'coop' ? G.enemies.size + G.toSpawn*(Net.isHost()?1:0) + ' enemies' : '');
    $('board').replaceChildren(...[...G.players.values()].sort((a,b) => b.score-a.score).map(p =>
      Object.assign(document.createElement('div'), {textContent:p.prof.name + '  ' + p.score, className:p.id === G.myId ? 'me' : ''})));
    $('center').textContent = G.over ? ''
      : !me.alive ? 'You are down. Back in ' + Math.ceil(Math.max(0,me.respawn))
      : !document.pointerLockElement ? 'Click to look around with the mouse' : '';
    $('fps').textContent = Math.round(fps) + ' FPS · ' + view + ' person (V)';
    $('again').classList.toggle('hidden', !(G.over && Net.isHost()));
    $('pText').textContent = Net.online ? 'Room code: ' + Net.code + ' (the game keeps running)' : '';
    drawMinimap();
  }
  return {setup, say, busy, banner, feed, hitmark, update};
})();