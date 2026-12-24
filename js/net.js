// Multiplayer over PeerJS. The room creator relays messages between players.
const net = {
  on: false,
  host: false,
  peer: null,
  conns: [],
  others: {},
  id: '',
  code: '',
  wait: 0,
};
const PREFIX = 'dungeon-strike-';

function netSend(msg, except) {
  net.conns.forEach((c) => c !== except && c.open && c.send(msg));
}
function netStatus(text) {
  $('status').textContent = text;
}
function netLeave() {
  const peer = net.peer;
  Object.assign(net, { on: false, host: false, peer: null, conns: [], others: {} });
  peer?.destroy();
}
function netRemove(id) {
  if (net.others[id]) map.scene.remove(net.others[id]);
  delete net.others[id];
}
function openPeer(id) {
  if (!window.Peer) return netStatus('Multiplayer could not load. Check your internet.');
  netLeave();
  netStatus('Connecting...');
  net.peer = new Peer(id);
  net.peer.on('error', () =>
    netStatus('Could not connect. Check the code and use the downloaded or hosted copy.'),
  );
  return net.peer;
}
function hostRoom(mapChoice) {
  const code = Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, 'X');
  openPeer(PREFIX + code)?.on('open', (id) => {
    Object.assign(net, { on: true, host: true, code, id });
    mapName = mapChoice;
    start();
    net.peer.on('connection', (c) => {
      c.on('open', () => {
        net.conns.push(c);
        c.send({ t: 'map', name: mapName });
      });
      c.on('data', (m) => {
        netReceive(m);
        netSend(m, c);
      });
      c.on('close', () => {
        net.conns = net.conns.filter((x) => x !== c);
        netRemove(c.peer);
        netSend({ t: 'leave', id: c.peer });
      });
    });
  });
}
function joinRoom(code) {
  if (code.length !== 5) return netStatus('Enter the 5-character room code.');
  openPeer()?.on('open', (id) => {
    const c = net.peer.connect(PREFIX + code);
    net.id = id;
    net.code = code;
    c.on('open', () => (net.conns = [c]));
    c.on('data', netReceive);
    c.on('close', () => {
      if (!net.on) return;
      menu();
      panel('multi');
      netStatus('The room was closed.');
    });
  });
}
function netReceive(m) {
  if (m.t === 'map' && MAPS[m.name]) {
    net.on = true;
    mapName = m.name;
    start();
  } else if (!net.on || !player) return;
  else if (m.t === 'pos') {
    let other = net.others[m.id];
    if (!other) {
      other = net.others[m.id] = makeSoldier(0xa32d2d, 0xffee33);
      other.netId = m.id;
      other.position.set(m.x, m.y, m.z);
      map.scene.add(other);
    }
    other.target = vec3(m.x, m.y, m.z);
    other.rotation.y = m.yaw;
  } else if (m.t === 'leave') netRemove(m.id);
  else if (m.t === 'hit' && m.to === net.id) {
    player.hp -= Number(m.dmg) || 0;
    $('hurt').style.opacity = 1;
    setTimeout(() => ($('hurt').style.opacity = 0), 150);
    if (player.hp > 0) return;
    netSend({ t: 'frag', id: net.id, by: m.id });
    Object.assign(player, { hp: 100, ammo: 30, reload: 0, msg: 2, pos: freeSpot() });
  } else if (m.t === 'frag' && m.by === net.id) player.score += 100;
}
function netTick(dt) {
  if (!net.on) return;
  for (const other of Object.values(net.others)) {
    const old = other.position.clone();
    other.position.lerp(other.target, Math.min(1, dt * 15));
    stride(other, old.distanceTo(other.position));
  }
  if ((net.wait -= dt) > 0) return;
  net.wait = 0.05;
  const { x, y, z } = player.pos;
  netSend({ t: 'pos', id: net.id, x, y, z, yaw: player.yaw });
}
