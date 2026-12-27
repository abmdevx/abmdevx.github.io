'use strict';
/* Online play (peer to peer). The room creator is the "host" and keeps the shared state. */
const Net = (() => {
  const PREFIX = 'dungeonstrike-v1-';
  let s = null;                                   // current session
  const isHost = () => !s || s.host;
  const options = () => window.PEER_OPTS || {};
  function toHost(m){ if (isHost()) hostReceive(G.myId, m); else if (s.conn && s.conn.open) s.conn.send(m); }
  function broadcast(m, except){ if (s && s.host) for (const [id,c] of s.conns) if (id !== except && c.open) c.send(m); }
  function emit(m){ applyEvent(m); broadcast(m); }

  function snapshot(known){          // known: players whose looks this friend already has
    const r = v => +v.toFixed(2);
    return {t:'snap', md:modeData(), w:G.wave, o:G.over, wn:G.winner,
      p:[...G.players.values()].map(p => ({i:p.id, f:known.has(p.id) ? undefined : p.prof, x:r(p.x), y:r(p.y), z:r(p.z), a:r(p.yaw), b:r(p.pitch), g:p.gun, hp:Math.ceil(p.hp), al:p.alive, s:p.score, d:p.deaths, r:r(p.respawn)})),
      e:[...G.enemies.values()].map(e => [e.id, e.type, r(e.x), r(e.z), r(e.yaw), Math.ceil(e.hp), e.max, r(e.y)]),
      k:[...G.pickups.values()].map(k => [k.id, r(k.x), r(k.z), k.kind])};
  }
  /* Sends the state to one friend, unless they are still working through older updates. */
  function sendState(c){
    const now = performance.now();
    if (c.sent - c.acked > 15 && now - c.last < 1000) return;   // about half a second behind: skip
    const msg = snapshot(c.known);
    msg.q = ++c.sent; c.last = now; c.send(msg);
    for (const p of msg.p) c.known.add(p.i);
  }
  function applySnapshot(n){
    G.seen = n.q; G.heard = performance.now();
    Object.assign(G, n.md); G.wave = n.w; G.over = n.o; G.winner = n.wn;
    const seen = new Set();
    for (const d of n.p){
      seen.add(d.i);
      const p = G.players.get(d.i) || addPlayer(d.i, d.f);
      Object.assign(p, {hp:d.hp, alive:d.al, score:d.s, deaths:d.d, respawn:d.r});
      if (d.i !== G.myId){ Object.assign(p, {x:d.x, y:d.y, z:d.z, yaw:d.a, pitch:d.b, gun:d.g}); pushSnap(p); }
    }
    for (const id of [...G.players.keys()]) if (!seen.has(id)) removePlayer(id);
    const alive = new Set();
    for (const [id,type,x,z,yaw,hp,max,y] of n.e){
      alive.add(id);
      const e = G.enemies.get(id) || addEnemy(id,type,x,z);
      Object.assign(e, {x,y,z,yaw,hp,max}); pushSnap(e);
    }
    for (const id of [...G.enemies.keys()]) if (!alive.has(id)) removeEnemy(id);
    const kits = new Set();
    for (const [id,x,z,kind] of n.k){ kits.add(id); if (!G.pickups.has(id)) setPickup(id,x,z,kind); }
    for (const id of [...G.pickups.keys()]) if (!kits.has(id)) removePickup(id);
  }

  function makeCode(){ const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let out = ''; for (let i=0;i<5;i++) out += c[Math.random()*c.length|0]; return out; }
  function close(){ const old = s; s = null; if (old && old.peer) old.peer.destroy(); }

  /* Puts the room code on the clipboard and says so on screen. */
  function copyCode(){
    if (!s) return;
    const code = s.code;
    const done = () => UI.banner('Room code ' + code + ' copied!', 4);
    const fallback = () => {                       // for browsers that refuse the clipboard API
      const box = document.createElement('textarea');
      box.value = code; document.body.appendChild(box); box.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      box.remove();
      if (ok) done(); else UI.banner('Room ' + code + ' (press C to copy)', 8);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, fallback); else fallback();
  }
  function host(mapKey, mode){
    close();
    const code = makeCode(), peer = new Peer(PREFIX+code, options());
    const me = s = {peer, host:true, conns:new Map(), code};
    peer.on('open', () => { if (s === me){ startMatch(mapKey, mode, 'host'); copyCode(); } });
    peer.on('connection', conn => {
      conn.on('data', m => {
        if (s !== me || !G || !m) return;
        if (m.t === 'state' && m.ack) conn.acked = m.ack;
        if (m.t !== 'hello'){ hostReceive(conn.peer, m); return; }
        if (G.players.has(conn.peer)) return;
        if (G.players.size >= MAX_PLAYERS){ conn.send({t:'full'}); return; }
        me.conns.set(conn.peer, conn);
        const p = addPlayer(conn.peer, m.f);
        conn.send({t:'welcome', id:conn.peer, mode:G.mode, map:World.key});
        Object.assign(conn, {known:new Set(), sent:0, acked:0, last:0});
        sendState(conn);
        respawn(p);
        emit({t:'banner', text:p.prof.name + ' joined'});
      });
      const gone = () => {
        if (s !== me || !G || !me.conns.delete(conn.peer)) return;
        const p = G.players.get(conn.peer); removePlayer(conn.peer);
        if (p) emit({t:'banner', text:p.prof.name + ' left'});
        checkTeam();
      };
      conn.on('close', gone); conn.on('error', gone);
      conn.on('iceStateChanged', st => { if (st === 'failed' || st === 'disconnected' || st === 'closed') gone(); });
    });
    peer.on('error', err => { if (s === me && !G) leaveMatch('Could not create the room (' + err.type + '). Try again.'); });
  }
  function join(code){
    close();
    const peer = new Peer(options());
    const me = s = {peer, host:false, code};
    setTimeout(() => { if (s === me && !G) leaveMatch('Could not connect. Check the code or try another network.'); }, 15000);
    peer.on('open', () => {
      const conn = me.conn = peer.connect(PREFIX+code, {reliable:true, serialization:'json'});
      conn.on('open', () => conn.send({t:'hello', f:profile}));
      conn.on('data', m => {
        if (s !== me || !m) return;
        if (m.t === 'welcome') startMatch(m.map, m.mode, m.id);
        else if (m.t === 'full') leaveMatch('That room is full.');
        else if (!G) return;
        else if (m.t === 'snap') applySnapshot(m);
        else applyEvent(m);
      });
      const lost = () => { if (s === me) leaveMatch('The host left the game.'); };
      conn.on('close', lost);
      conn.on('iceStateChanged', st => { if (st === 'failed' || st === 'closed') lost(); });
    });
    peer.on('error', err => { if (s === me && !G) leaveMatch(err.type === 'peer-unavailable' ? 'No room with that code.' : 'Connection problem (' + err.type + ').'); });
  }
  function tick(){          // about 30 times a second
    if (!s || !G) return;
    if (s.host){ for (const c of s.conns.values()) if (c.open) sendState(c); }
    else {
      if (G.heard && performance.now() - G.heard > 1500) UI.banner('Slow connection, waiting for the host…', 1);
      const m = G.me; toHost({t:'state', ack:G.seen, x:m.x, y:m.y, z:m.z, yaw:m.yaw, pitch:m.pitch, g:m.gun});
    }
  }
  return {copyCode, isHost, toHost, broadcast, emit, host, join, close, tick, get code(){ return s ? s.code : ''; }, get online(){ return !!s; }};
})();
