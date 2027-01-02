'use strict';
/* All 3D models (people, enemies, hands and guns) are built from simple shapes. */
const Models = (() => {
  const BOX = new THREE.BoxGeometry(1,1,1), CYL = new THREE.CylinderGeometry(1,1,1,12);
  const cache = new Map();
  function mat(color, metal){
    const k = color + (metal ? 'm' : '');
    if (!cache.has(k)) cache.set(k, metal
      ? new THREE.MeshStandardMaterial({color, metalness:.55, roughness:.42})
      : new THREE.MeshLambertMaterial({color}));
    return cache.get(k);
  }
  function box(p, w,h,d, x,y,z, color, metal){
    const m = new THREE.Mesh(BOX, mat(color,metal)); m.scale.set(w,h,d); m.position.set(x,y,z); p.add(m); return m;
  }
  function tube(p, r,len, x,y,z, color){
    const m = new THREE.Mesh(CYL, mat(color,true)); m.scale.set(r,len,r); m.rotation.x = Math.PI/2; m.position.set(x,y,z); p.add(m); return m;
  }
  function group(p, x,y,z){ const g = new THREE.Group(); g.position.set(x,y,z); p.add(g); return g; }

  /* Gun points toward -z. Returns the muzzle position and the moving parts. */
  function gun(index){
    const g = new THREE.Group();
    const steel = 0x3a3f4a, dark = 0x1b1d23, wood = 0x7a4a26, green = 0x4d5b3a;
    let muzzle, mag, slide = null, support = null;
    if (index === 0){ // pistol
      slide = group(g,0,0,0);
      box(slide,.07,.075,.34, 0,.02,-.1, steel,true);
      box(slide,.012,.022,.02, 0,.068,-.25, 0xff7733); box(slide,.04,.022,.02, 0,.068,.05, dark,true);
      box(g,.062,.04,.28, 0,-.035,-.08, dark,true);
      box(g,.064,.18,.09, 0,-.13,.04, dark,true).rotation.x = .25;
      mag = box(g,.045,.17,.065, 0,-.15,.045, steel,true); mag.rotation.x = .25;
      box(g,.015,.012,.09, 0,-.085,-.05, dark,true);
      muzzle = new THREE.Vector3(0,.02,-.3);
    } else if (index === 1){ // rifle
      box(g,.085,.12,.42, 0,0,-.08, steel,true);
      box(g,.09,.09,.26, 0,0,-.4, dark,true);
      tube(g,.018,.24, 0,.012,-.64, steel); tube(g,.028,.06, 0,.012,-.76, dark);
      box(g,.02,.06,.02, 0,.09,-.5, dark,true); box(g,.05,.04,.08, 0,.08,0, dark,true); box(g,.012,.012,.012, 0,.105,0, 0xff3322);
      box(g,.07,.1,.22, 0,-.02,.23, dark,true);
      box(g,.055,.15,.08, 0,-.12,.06, dark,true).rotation.x = .3;
      mag = box(g,.055,.22,.1, 0,-.16,-.16, 0x2a2d35,true); mag.rotation.x = -.18;
      muzzle = new THREE.Vector3(0,.012,-.8); support = -.4;
    } else if (index === 2){ // shotgun
      box(g,.09,.11,.3, 0,0,0, steel,true);
      tube(g,.03,.6, 0,.025,-.44, dark); tube(g,.024,.52, 0,-.035,-.4, steel);
      slide = group(g,0,0,0); box(slide,.085,.075,.2, 0,-.04,-.42, wood);
      box(g,.075,.11,.3, 0,-.04,.3, wood);
      box(g,.055,.13,.08, 0,-.11,.1, wood).rotation.x = .35;
      box(g,.012,.015,.012, 0,.065,-.72, 0xffcc33);
      mag = box(g,.035,.035,.07, 0,-.075,-.04, 0xc0392b);
      muzzle = new THREE.Vector3(0,.025,-.76); support = -.42;
    } else if (index === 3){ // sniper
      box(g,.08,.1,.46, 0,0,-.05, green,true);
      tube(g,.017,.6, 0,.012,-.57, steel); tube(g,.028,.09, 0,.012,-.9, dark);
      tube(g,.042,.3, 0,.115,-.06, dark); tube(g,.052,.06, 0,.115,-.22, dark);
      box(g,.02,.05,.03, 0,.07,-.13, dark,true); box(g,.02,.05,.03, 0,.07,.03, dark,true);
      box(g,.07,.12,.32, 0,-.02,.32, green,true);
      box(g,.05,.13,.075, 0,-.11,.11, dark,true).rotation.x = .3;
      mag = box(g,.05,.11,.11, 0,-.09,-.1, dark,true);
      muzzle = new THREE.Vector3(0,.012,-.96); support = -.34;
    } else if (index === 4){ // rocket launcher
      tube(g,.085,.95, 0,.02,-.2, green); tube(g,.11,.1, 0,.02,-.68, dark); tube(g,.105,.12, 0,.02,.3, dark);
      tube(g,.06,.05, 0,.02,-.72, 0xc0392b);
      box(g,.05,.15,.08, 0,-.12,.02, dark,true).rotation.x = .25;
      box(g,.05,.12,.07, 0,-.11,-.3, dark,true);
      mag = box(g,.03,.06,.1, -.1,.09,-.1, 0xffc857);
      muzzle = new THREE.Vector3(0,.02,-.76); support = -.3;
    } else { // grenade
      box(g,.11,.13,.11, 0,0,-.06, green,true);
      box(g,.12,.025,.12, 0,0,-.06, dark,true);
      box(g,.05,.05,.05, 0,.09,-.06, steel,true);
      mag = box(g,.07,.015,.02, .03,.12,-.06, 0xffc857);
      muzzle = new THREE.Vector3(0,.02,-.15);
    }
    return {group:g, muzzle, mag, magY:mag.position.y, slide, support};
  }

  /* First-person arm: sleeve, hand and fingers reaching toward a point on the gun. */
  function arm(parent, from, to, skin, sleeve){
    const g = group(parent, to.x, to.y, to.z);
    g.lookAt(parent.localToWorld(from.clone()));   // +z of this group points back to the shoulder
    const len = from.distanceTo(to);
    box(g,.085,.085,.11, 0,0,.02, skin);
    for (let i=0;i<4;i++) box(g,.019,.035,.07, -.031+i*.021, -.045,-.035, skin);
    box(g,.028,.03,.07, .052,.02,-.02, skin);
    box(g,.09,.09,.13, 0,0,.13, skin);
    box(g,.125,.125,len-.16, 0,0,.18+(len-.16)/2, sleeve);
    box(g,.135,.135,.04, 0,0,.2, 0x14151a);
  }
  function viewModel(index, prof){
    const root = new THREE.Group(), g = gun(index);
    root.add(g.group);
    const skin = prof.gloves ? parseInt(prof.gear.slice(1),16) : SKINS[prof.skin], sleeve = parseInt(prof.shirt.slice(1),16);
    arm(root, new THREE.Vector3(.2,-.36,.5), new THREE.Vector3(.035,-.12,.08), skin, sleeve);
    if (g.support !== null) arm(root, new THREE.Vector3(-.42,-.36,.3), new THREE.Vector3(-.045,-.075,g.support), skin, sleeve);
    else arm(root, new THREE.Vector3(-.34,-.4,.4), new THREE.Vector3(-.04,-.15,.07), skin, sleeve);
    return Object.assign(g, {root});
  }

  /* Full body, used for other players, third-person view, enemies and the menu preview. */
  function person(skin, shirt, pants, hat, scale=1, look={}){
    const hatC = look.hatC, shoes = look.shoes ?? 0x1a1a1e, gear = look.gear ?? 0x2c2f36, hands = look.gloves ? gear : skin;
    const root = new THREE.Group(), body = group(root,0,0,0); body.scale.setScalar(scale);
    const legs = [-.15,.15].map(x => { const l = group(body,x,.8,0); box(l,.22,.72,.25, 0,-.36,0, pants); box(l,.24,.12,.34, 0,-.74,-.04, shoes); return l; });
    box(body,.56,.62,.32, 0,1.13,0, shirt); box(body,.58,.08,.34, 0,.84,0, 0x17171b);
    const head = group(body,0,1.62,0);
    box(head,.34,.34,.34, 0,0,0, skin);
    box(head,.06,.06,.02, -.08,.03,-.175, 0x111111); box(head,.06,.06,.02, .08,.03,-.175, 0x111111);
    const cap = hatC ?? 0xc0392b;
    if (hat === 'Cap' || hat === 'Backward cap'){ box(head,.37,.11,.37, 0,.2,0, cap); box(head,.3,.04,.18, 0,.16,hat === 'Cap' ? -.25 : .25, cap); }
    if (hat === 'Helmet'){ box(head,.42,.2,.42, 0,.17,0, hatC ?? 0x4d5b3a); box(head,.46,.05,.46, 0,.08,0, hatC ?? 0x3b472c); }
    if (hat === 'Beanie'){ box(head,.37,.16,.37, 0,.22,0, hatC ?? 0x2aa7c9); box(head,.1,.1,.1, 0,.35,0, 0xffffff); }
    if (hat === 'Crown'){ const gold = hatC ?? 0xffc812; box(head,.38,.09,.38, 0,.2,0, gold); for (const x of [-.15,0,.15]) box(head,.07,.12,.07, x,.29,-.15, gold); }
    if (hat === 'Mask'){ box(head,.36,.15,.36, 0,-.09,0, hatC ?? 0x17171b); box(head,.36,.08,.36, 0,.15,0, hatC ?? 0x17171b); }
    if (hat === 'Cowboy'){ box(head,.66,.04,.6, 0,.17,0, cap); box(head,.32,.18,.32, 0,.27,0, cap); box(head,.34,.04,.34, 0,.21,0, 0x17171b); }
    if (hat === 'Hood'){ box(head,.42,.08,.42, 0,.2,.01, cap); box(head,.42,.4,.08, 0,0,.2, cap); for (const x of [-.2,.2]) box(head,.05,.4,.4, x,0,.01, cap); }
    if (hat === 'Bandana'){ box(head,.36,.09,.36, 0,.13,0, cap); box(head,.08,.16,.05, .08,.06,.2, cap); }
    // hair: the top is hidden under anything that covers the head
    const hairC = look.hairC ?? 0x3b2417, open = hat === 'None' || hat === 'Bandana' || hat === 'Mask';
    if (look.hair && look.hair !== 'None'){
      if (look.hair !== 'Mohawk') box(head,.36,look.hair === 'Long' ? .42 : .2,.06, 0,look.hair === 'Long' ? -.05 : .05,.18, hairC);
      if (open && look.hair !== 'Mohawk') box(head,.36,.07,.36, 0,.2,0, hairC);
      if (open && look.hair === 'Spiky') for (const x of [-.11,0,.11]) for (const z of [-.08,.08]) box(head,.07,.1,.07, x,.27,z, hairC);
      if (open && look.hair === 'Mohawk') box(head,.07,.15,.36, 0,.24,0, hairC);
      if (look.hair === 'Long') for (const x of [-.19,.19]) box(head,.04,.34,.2, x,-.02,.08, hairC);
    }
    if (look.face === 'Beard'){ box(head,.3,.13,.05, 0,-.12,-.175, hairC); }
    if (look.face === 'Moustache' || look.face === 'Beard') box(head,.18,.04,.04, 0,-.05,-.19, hairC);
    if (look.face === 'Glasses' || look.face === 'Shades'){
      for (const x of [-.08,.08]) box(head,.11,.08,.02, x,.03,-.19, look.face === 'Shades' ? 0x050505 : 0x9fdcff);
      box(head,.36,.02,.02, 0,.07,-.19, 0x222222);
    }
    if (look.flag) for (const z of [-.215,.215]){      // flag badge on chest and back
      box(body,.26,.17,.012, .1,1.34,z*(look.vest ? 1.12 : 1), 0x01411c);
      box(body,.07,.17,.014, (z < 0 ? .2 : 0),1.34,z*(look.vest ? 1.13 : 1.01), 0xffffff);
      box(body,.06,.06,.016, .1,1.35,z*(look.vest ? 1.14 : 1.02), 0xffffff);
    }
    if (look.vest){ box(body,.6,.4,.36, 0,1.16,0, gear); for (const x of [-.16,0,.16]) box(body,.11,.12,.04, x,1.04,-.19, 0x17171b); }
    if (look.pack){ box(body,.4,.46,.18, 0,1.18,.26, gear); box(body,.28,.18,.06, 0,1.06,.37, 0x17171b); }
    const arms = [-.37,.37].map(x => { const a = group(body,x,1.38,0); box(a,.17,.34,.2, 0,-.13,0, shirt); box(a,.14,.34,.16, 0,-.46,0, skin); if (look.gloves) box(a,.16,.13,.18, 0,-.59,0, hands); return a; });
    return {root, body, legs, arms, head, gun:null, gunIndex:-1, phase:0};
  }
  function fromProfile(p){
    const n = hex => parseInt(hex.slice(1),16);
    return person(SKINS[p.skin], n(p.shirt), n(p.pants), HATS[p.hat], 1, {hatC:n(p.hatC), hairC:n(p.hairC), shoes:n(p.shoes), gear:n(p.gear),
      flag:true, hair:HAIRS[p.hair], face:FACES[p.face], vest:p.vest, pack:p.pack, gloves:p.gloves});
  }
  function holdGun(f, index){
    if (f.gunIndex === index) return;
    if (f.gun) f.body.remove(f.gun.group);
    f.gun = gun(index); f.gunIndex = index;
    f.gun.group.position.set(.2,1.2,-.42); f.body.add(f.gun.group);
  }
  function walk(f, moved, dt){
    f.phase += moved*3.2;
    const s = moved > .002 ? Math.sin(f.phase)*.7 : 0;
    f.legs[0].rotation.x += (s - f.legs[0].rotation.x)*Math.min(1,dt*14);
    f.legs[1].rotation.x = -f.legs[0].rotation.x;
  }
  function aimArms(f, pitch){
    f.arms[1].rotation.set(1.25+pitch*.8, 0, -.18);
    f.arms[0].rotation.set(1.35+pitch*.8, -.55, .1);
    if (f.gun){ f.gun.group.rotation.x = pitch; f.gun.group.position.y = 1.2 + pitch*.25; }
    f.head.rotation.x = pitch*.6;
  }
  return {viewModel, person, fromProfile, holdGun, walk, aimArms, mat, BOX};
})();
