'use strict';
/* Menu, character preview and the on-screen information. */
const $ = id => document.getElementById(id);
const DEFAULT_LOOK = {name:'Player', skin:3, hat:2, hair:1, face:0, vest:0, pack:0, gloves:0,
  hatC:'#4d5b3a', hairC:'#3b2417', shirt:'#01411c', pants:'#dfe3ea', shoes:'#1a1a1e', gear:'#2c2f36'};
let profile = {...DEFAULT_LOOK};
let settings = {map:'dungeon', mode:'coop', level:'medium', quality:'fast', sens:1};
function store(){ try { localStorage.setItem('dungeonStrike', JSON.stringify({profile,settings})); } catch(e) {} }
try { const d = JSON.parse(localStorage.getItem('dungeonStrike')); if (d){ Object.assign(profile,d.profile); Object.assign(settings,d.settings); } } catch(e) {}
function cleanProfile(p){
  p = p || {};
  const out = {name:String(p.name || 'Player').slice(0,12)};
  const pick = (key, list) => { out[key] = Number.isInteger(p[key]) && p[key] >= 0 && p[key] < list.length ? p[key] : DEFAULT_LOOK[key]; };
  pick('skin',SKINS); pick('hat',HATS); pick('hair',HAIRS); pick('face',FACES); pick('vest',OFF_ON); pick('pack',OFF_ON); pick('gloves',OFF_ON);
  // older saves stored shirt and pants as a number in a fixed list
  const old = {shirt:['#c0392b','#2e6fd8','#1f8a5f','#d9a21b','#7d4bc4','#dfe3ea','#23252e'], pants:['#1d2f4f','#2c2f36','#5c4b3a','#3b5234','#56307a','#8a9099']};
  for (const key of ['hatC','hairC','shirt','pants','shoes','gear']){
    const v = old[key] && Number.isInteger(p[key]) ? old[key][p[key]] : p[key];
    out[key] = /^#[0-9a-f]{6}$/i.test(v) ? v : DEFAULT_LOOK[key];
  }
  return out;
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
  /* The character editor: four tabs, outfit presets, swatches and a colour picker. */
  const SWATCHES = ['#01411c','#01733a','#c0392b','#e67e22','#d9a21b','#1f8a5f','#2e6fd8','#1d2f4f','#7d4bc4','#dfe3ea','#5c4b3a','#3b5234','#23252e'];
  const PRESETS = {
    Pakistan:{hat:1, hatC:'#01411c', shirt:'#01411c', pants:'#dfe3ea', shoes:'#1a1a1e', gear:'#01733a', vest:0, pack:0, gloves:0, face:0, hair:1},
    Soldier:{hat:2, hatC:'#4d5b3a', shirt:'#3b5234', pants:'#5c4b3a', shoes:'#2b2118', gear:'#2f3b24', vest:1, pack:1, gloves:1, face:0, hair:1},
    Ninja:{hat:5, hatC:'#15151a', shirt:'#1b1b22', pants:'#15151a', shoes:'#0d0d10', gear:'#8c1c24', vest:1, pack:0, gloves:1, face:0, hair:0},
    Ranger:{hat:9, hatC:'#b5522b', shirt:'#c9a66b', pants:'#7a5c3a', shoes:'#4a3220', gear:'#6b4a2c', vest:0, pack:1, gloves:0, face:4, hair:3},
    Cowboy:{hat:7, hatC:'#6b4526', shirt:'#a8352c', pants:'#2d4a73', shoes:'#4a2c18', gear:'#3b2417', vest:1, pack:0, gloves:0, face:2, hair:1}
  };
  const TABS = {
    Body:[['Skin','skin','skin'], ['Hair style','hair',HAIRS], ['Hair colour','hairC','color'], ['Face','face',FACES]],
    Head:[['Headwear','hat',HATS], ['Headwear colour','hatC','color']],
    Clothes:[['Shirt','shirt','color'], ['Pants','pants','color'], ['Shoes','shoes','color']],
    Gear:[['Tactical vest','vest',OFF_ON], ['Backpack','pack',OFF_ON], ['Gloves','gloves',OFF_ON], ['Gear colour','gear','color']]
  };
  let tab = 'Body';
  const darker = hex => '#' + [1,3,5].map(i => Math.round(parseInt(hex.slice(i,i+2),16)*.6).toString(16).padStart(2,'0')).join('');
  function wardrobe(changed){
    const box = $('wardrobe');
    const el = (tag, parent, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent.appendChild(e); return e; };
    const set = values => { Object.assign(profile, values); store(); changed(); draw(); };
    function draw(){
      box.replaceChildren();
      const presets = el('div',box,'row');
      for (const name in PRESETS) el('button',presets,'',name).onclick = () => set(PRESETS[name]);
      const tools = el('div',box,'row');
      el('button',tools,'','Randomize').onclick = () => {
        const any = list => Math.random()*list.length|0, col = () => SWATCHES[any(SWATCHES)];
        set({skin:any(SKINS), hat:any(HATS), hair:any(HAIRS), face:any(FACES), vest:any(OFF_ON), pack:any(OFF_ON), gloves:any(OFF_ON),
          hatC:col(), hairC:col(), shirt:col(), pants:col(), shoes:col(), gear:col()});
      };
      el('button',tools,'','Match colours').onclick = () => set({hatC:darker(profile.shirt), gear:darker(profile.pants), shoes:darker(darker(profile.pants))});
      el('button',tools,'','Reset').onclick = () => set({...DEFAULT_LOOK, name:profile.name});
      const tabs = el('div',box,'row tabs');
      for (const name in TABS) el('button',tabs, name === tab ? 'on' : '', name).onclick = () => { tab = name; draw(); };
      window.previewFocus = tab === 'Head' ? 'head' : 'body';
      for (const [label,key,type] of TABS[tab]){
        el('label',box,'',label);
        const row = el('div',box,'row');
        if (type === 'color'){
          for (const hex of SWATCHES){ const s = el('div',row, profile[key] === hex ? 'sw on' : 'sw'); s.style.background = hex; s.onclick = () => set({[key]:hex}); }
          const pick = el('input',row,'picker'); pick.type = 'color'; pick.value = profile[key]; pick.title = 'Pick any colour';
          pick.oninput = () => { profile[key] = pick.value; store(); changed(); };
        } else if (type === 'skin') SKINS.forEach((hex,i) => { const s = el('div',row, profile.skin === i ? 'sw on' : 'sw'); s.style.background = '#' + hex.toString(16).padStart(6,'0'); s.onclick = () => set({skin:i}); });
        else type.forEach((text,i) => el('button',row, profile[key] === i ? 'on' : '', text).onclick = () => set({[key]:i}));
      }
    }
    draw();
  }
  function setup(rebuildPreview, applyQuality){
    wardrobe(rebuildPreview);
    choices('maps', Object.keys(MAPS).map(k => ({value:k, label:MAPS[k].name})), () => settings, 'map', false, () => showMap(settings.map));
    choices('modes', Object.keys(MODES).map(k => ({value:k, label:MODES[k]})), () => settings, 'mode');
    choices('level', Object.keys(LEVELS).map(k => ({value:k, label:LEVELS[k].name})), () => settings, 'level');
    choices('quality', [{value:'fast',label:'Smooth'},{value:'sharp',label:'Sharp'}], () => settings, 'quality', false, applyQuality);
    // switch between the home options and their screens
    for (const button of document.querySelectorAll('[data-go]')) button.onclick = () => {
      const to = button.dataset.go;
      for (const el of document.querySelectorAll('[data-view]')) el.classList.toggle('hidden', !el.dataset.view.split(' ').includes(to));
      $('back').classList.toggle('hidden', to === 'home');
      say(''); $('side').scrollTop = 0;
      // Deathmatch needs other players, so it is only offered with friends
      if (to === 'setup' && settings.mode === 'pvp') $('modes').firstElementChild.click();
      $('modes').lastElementChild.classList.toggle('hidden', to === 'setup');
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
    for (const p of G.players.values()) if (p.alive && p.id !== G.myId && G.mode !== 'pvp') dot(p.x,p.z,'#4db8ff',3.5);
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
        const [title, first, second] = modeResult(me);
        $('oTitle').textContent = title; $('oWaves').textContent = first; $('oScore').textContent = second;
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
    $('title').textContent = modeTitle(); updateBossBar();
    $('room').textContent = (Net.online ? 'Room ' + Net.code + ' · ' + G.players.size + ' player(s) · ' : '') + modeInfo();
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
