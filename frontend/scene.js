import * as T from '/vendor/three.module.js';

const {sin, cos, PI, atan2, hypot, floor, abs} = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const smooth = (n) => { const t = clamp(n); return t * t * (3 - 2 * t); };
const damping = (dt, speed = 7) => 1 - Math.exp(-speed * dt);
const angleTo = (from, to, amount) => from + atan2(sin(to - from), cos(to - from)) * amount;
const toolIds = ['writer', 'research', 'analyzer', 'planner', 'memory-tool', 'automation'];
const toolGlyphs = [
  ['.......ab', '......abb', '.....abbc', '....abbc.', '...abbc..', '..abbc...', '..abc....', '.d.......', 'd........'],
  ['a...a...a', '.a..a..a.', '..ababa..', '..ababa..', 'aaabnbaaa', '..ababa..', '..ababa..', '.a..a..a.', 'a...a...a'],
  ['..aaab...', '...abbb..', '.....abb.', '....d.ab.', '...dd..b.', '..dd.....', '.dd......', 'dd.......', 'd........'],
  ['.........', '..aaaabb.', '.accccba.', '.acccdda.', '.acccdda.', '.accddda.', '.bccddda.', '.abbbbba.', '..aaaaa..'],
  ['...aaa...', '..ababa..', '.abcccba.', 'abccdcbaa', 'abdddcbaa', 'abcddcbaa', '.abcccba.', '..ababa..', '...aaa...'],
  ['....ab...', '..babaa..', '.abbabb..', '.bccbbba.', 'abbcddba.', '.bbddbbba', '..bbbdba.', '...abba..', '.........'],
];
const glyphColors = [
  {a:'#99c2b3', b:'#fff5df', c:'#d7d7c4', d:'#936240'},
  {a:'#dedccd', b:'#f4f3df', n:'#91c7b7'},
  {a:'#36595d', b:'#91dddd', d:'#a37649'},
  {a:'#5c4034', b:'#a56c49', c:'#f0d897', d:'#c4a258'},
  {a:'#654543', b:'#e2c7a1', c:'#353f43', d:'#ef6f50'},
  {a:'#793b37', b:'#b84337', c:'#ff7664', d:'#ffaf80'},
];

function prng(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeAssets() {
  const geometry = new T.BoxGeometry();
  const resources = new Set([geometry]);
  const solidCache = new Map();
  const solid = (color, glow = false) => {
    const key = `${color}:${glow}`;
    if (!solidCache.has(key)) {
      const material = glow ? new T.MeshBasicMaterial({color}) : new T.MeshLambertMaterial({color});
      solidCache.set(key, material);
      resources.add(material);
    }
    return solidCache.get(key);
  };
  function texture(base, kind, seed) {
    const bitmap = document.createElement('canvas');
    bitmap.width = bitmap.height = 32;
    const ctx = bitmap.getContext('2d');
    const random = prng(seed);
    const color = (amount, bias = [0, 0, 0]) => `rgb(${base.map((v, i) => clamp(Math.round(v + amount + bias[i]), 0, 255)).join(',')})`;
    ctx.fillStyle = color(0);
    ctx.fillRect(0, 0, 32, 32);
    if (kind === 'oak' || kind === 'roof') {
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        ctx.fillStyle = color((random() - .5) * 27);
        ctx.fillRect(0, y, 32, 8);
        ctx.fillStyle = color(-37);
        ctx.fillRect(0, y + 7, 32, 1);
        ctx.fillStyle = color(17);
        ctx.fillRect(0, y, 32, 1);
        const seam = [21, 9, 25, 13][row];
        ctx.fillStyle = color(-33);
        ctx.fillRect(seam, y + 1, 1, 6);
        ctx.fillStyle = color(12);
        ctx.fillRect(seam + 1, y + 1, 1, 5);
        for (let k = 0; k < 25; k++) {
          ctx.fillStyle = color((random() - .5) * 52);
          ctx.fillRect(floor(random() * 32), y + 1 + floor(random() * 6), 1 + floor(random() * 9), 1);
        }
      }
    } else if (kind === 'bark') {
      for (let x = 0; x < 32; x += 2) {
        ctx.fillStyle = color((random() - .5) * 59);
        ctx.fillRect(x, 0, 1 + floor(random() * 2), 32);
      }
      for (let k = 0; k < 85; k++) {
        ctx.fillStyle = color((random() - .5) * 56);
        ctx.fillRect(floor(random() * 32), floor(random() * 32), 1 + floor(random() * 2), 2 + floor(random() * 10));
      }
    } else if (kind === 'rings') {
      for (let ring = 0; ring < 7; ring++) {
        ctx.fillStyle = color(ring === 0 ? -40 : ring % 2 ? 18 : -6);
        ctx.fillRect(ring * 2, ring * 2, 32 - ring * 4, 32 - ring * 4);
      }
      ctx.fillStyle = color(-38);
      ctx.fillRect(14, 14, 4, 4);
    } else if (kind === 'stone') {
      for (let y = 0; y < 32; y += 8) {
        for (let x = y % 16 ? -8 : 0; x < 32; x += 16) {
          ctx.fillStyle = color(-37);
          ctx.fillRect(x, y, 16, 8);
          ctx.fillStyle = color((random() - .5) * 30);
          ctx.fillRect(x, y, 15, 7);
          ctx.fillStyle = color(15);
          ctx.fillRect(x, y, 14, 1);
        }
      }
      for (let k = 0; k < 80; k++) {
        ctx.fillStyle = color((random() - .5) * 35);
        ctx.fillRect(floor(random() * 32), floor(random() * 32), 1 + floor(random() * 3), 1);
      }
    } else if (kind === 'grass-side') {
      for (let x = 0; x < 32; x += 2) {
        const depth = 4 + floor(random() * 7);
        ctx.fillStyle = color((random() - .5) * 32, [-20, 36, -10]);
        ctx.fillRect(x, 0, 2, depth);
      }
      for (let k = 0; k < 180; k++) {
        const x = floor(random() * 32), y = 11 + floor(random() * 21);
        ctx.fillStyle = color((random() - .5) * 46);
        ctx.fillRect(x, y, 1 + floor(random() * 4), 1 + floor(random() * 3));
      }
    } else {
      for (let k = 0; k < 350; k++) {
        const x = floor(random() * 32), y = floor(random() * 32);
        const bias = kind === 'foliage' || kind === 'grass' ? [random() * 14 - 7, 0, random() * 6 - 3] : [0, 0, 0];
        ctx.fillStyle = color((random() - .5) * (kind === 'foliage' ? 58 : 37), bias);
        ctx.fillRect(x, y, 1 + floor(random() * 3), 1 + floor(random() * 3));
      }
    }
    const map = new T.CanvasTexture(bitmap);
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = T.NearestFilter;
    map.minFilter = T.NearestMipmapLinearFilter;
    const material = new T.MeshLambertMaterial({map});
    resources.add(map);
    resources.add(material);
    return material;
  }
  const oak = texture([174, 127, 74], 'oak', 9);
  const plank = texture([192, 146, 91], 'oak', 44);
  const darkOak = texture([121, 82, 48], 'roof', 11);
  const bark = texture([102, 75, 46], 'bark', 17);
  const rings = texture([145, 107, 62], 'rings', 19);
  const grassTop = texture([98, 144, 64], 'grass', 98);
  const grassSides = texture([111, 82, 57], 'grass-side', 54);
  const dirt = texture([114, 84, 57], 'soil', 42);
  const grass = [grassSides, grassSides, grassTop, dirt, grassSides, grassSides];
  const log = [bark, bark, rings, rings, bark, bark];
  const pathTop = texture([151, 121, 78], 'soil', 91);
  const path = [grassSides, grassSides, pathTop, dirt, grassSides, grassSides];
  const stone = texture([118, 122, 109], 'stone', 200);
  const leaves = texture([75, 118, 58], 'foliage', 30);
  const warmLeaves = texture([104, 134, 57], 'foliage', 46);
  const cloud = solid('#f5f7e1');
  const cloudShade = solid('#dce9e3');
  cloud.fog = cloudShade.fog = false;
  const glass = new T.MeshLambertMaterial({color: '#a8d4c9', transparent: true, opacity: .86, depthWrite: false});
  const shadow = new T.MeshBasicMaterial({color: '#213b23', transparent: true, opacity: .22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2});
  const proxy = new T.MeshBasicMaterial();
  resources.add(glass).add(shadow).add(proxy);
  return {geometry, resources, solid, texture, oak, plank, darkOak, bark, rings, grass, grassTop, dirt, log, path, stone, leaves, warmLeaves, cloud, cloudShade, glass, shadow, proxy};
}

function createShapes(assets) {
  function box(parent, material, x, y, z, w = 1, h = 1, d = 1) {
    const object = new T.Mesh(assets.geometry, material);
    object.position.set(x, y, z);
    object.scale.set(w, h, d);
    parent.add(object);
    return object;
  }
  function group(parent, x = 0, y = 0, z = 0) {
    const object = new T.Group();
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }
  function batch(parent, mat, entries) {
    if (!entries.length) return;
    const mesh = new T.InstancedMesh(assets.geometry, mat, entries.length);
    const dummy = new T.Object3D(), tint = new T.Color();
    entries.forEach(([x,y,z,w=1,h=1,d=1,shade=1], i) => {
      dummy.position.set(x,y,z);
      dummy.scale.set(w,h,d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      tint.setRGB(shade, shade, shade);
      mesh.setColorAt(i,tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    return mesh;
  }
  function pick(parent, id, x, y, z, w, h, d) {
    const target = box(parent, assets.proxy, x, y, z, w, h, d);
    target.visible = false;
    target.userData.id = id;
    return target;
  }
  function illumination(parent) {
    const sky = new T.HemisphereLight('#fff4cf', '#718552', 2.15);
    parent.add(sky);
    const sun = new T.DirectionalLight('#fff2cf', 1.75);
    sun.position.set(-11, 19, 9);
    parent.add(sun);
    const backlight = new T.DirectionalLight('#d2e8ff', .53);
    backlight.position.set(7, 5, -10);
    parent.add(backlight);
    return {sky, sun, backlight};
  }
  function torch(parent, x, y, z, s = 1, tilted = false) {
    const g = group(parent, x, y, z);
    g.scale.setScalar(s);
    if (tilted) g.rotation.x = .27;
    box(g, assets.darkOak, 0, .20, 0, .10, .40, .10);
    box(g, assets.solid('#4f3828'), 0, .34, 0, .135, .10, .135);
    box(g, assets.solid('#fc8b36', true), 0, .43, 0, .15, .12, .14);
    const flame = box(g, assets.solid('#ffe88a', true), .02, .49, 0, .11, .13, .105);
    box(g, assets.solid('#fff5b3', true), .036, .55, -.02, .054, .06, .05);
    return flame;
  }
  function door(parent, x, y, z) {
    const frame = group(parent, x, y, z);
    const hinge = group(frame, -.445, 0, 0);
    box(hinge, assets.darkOak, .445, .97, 0, .89, 1.94, .12);
    box(hinge, assets.oak, .445, .97, .065, .79, 1.81, .04);
    for (const offset of [.09, .79]) box(hinge, assets.plank, offset, .97, .088, .075, 1.83, .036);
    for (const level of [.14, .72, 1.23, 1.83]) box(hinge, assets.plank, .445, level, .09, .75, .075, .037);
    for (const offset of [.27, .62]) {
      box(hinge, assets.solid('#564d37'), offset, 1.51, .103, .21, .32, .024);
      box(hinge, assets.glass, offset, 1.51, .119, .145, .23, .018);
      box(hinge, assets.solid('#d3e9d4', true), offset - .043, 1.57, .132, .035, .09, .008);
    }
    box(hinge, assets.solid('#795841'), .752, .86, .12, .12, .12, .055);
    box(hinge, assets.solid('#e4b05b'), .752, .86, .16, .085, .069, .05);
    return {frame, hinge};
  }
  function windowFrame(parent, x, y, z, turn = 0) {
    const g = group(parent,x,y,z);
    g.rotation.y = turn;
    box(g, assets.darkOak, 0, 0, 0, .98, .99, .13);
    box(g, assets.solid('#55746a'), 0, 0, .08, .80, .79, .04);
    box(g, assets.glass, 0, 0, .11, .76, .75, .025);
    for (const a of [-.44,.44]) {
      box(g, assets.plank, a, 0, .145, .06, .91, .07);
      box(g, assets.oak, 0, a, .145, .94, .07, .09);
    }
    box(g, assets.solid('#66877b'), 0, 0, .134, .042, .76, .04);
    box(g, assets.solid('#66877b'), 0, 0, .134, .76, .045, .04);
    for (const [xx,yy] of [[-.29,.29],[-.23,.23],[.12,.32],[.18,.26],[.28,-.12],[-.30,-.13]]) {
      box(g, assets.solid('#e3eee0',true),xx,yy,.143,.055,.055,.014);
    }
    box(g, assets.plank, 0, -.48, .22, 1.07, .095, .26);
  }
  return {box, group, batch, pick, illumination, torch, door, windowFrame};
}

function villager(parent, x, y, z, assets, {box, group, pick}) {
  const root = group(parent, x, y, z);
  const torso = group(root);
  const shadow = box(root, assets.shadow, 0, .005, 0, .95, .014, .68);
  const skin = assets.solid('#ad7557'), warmSkin = assets.solid('#c6916d'), shade = assets.solid('#8c5841');
  const robe = assets.solid('#315c4d'), robeBright = assets.solid('#4e7b63'), robeDark = assets.solid('#27463c');
  const fabric = assets.solid('#bea068'), fabricLight = assets.solid('#dec185');
  box(torso, robeDark, 0, .74, 0, .70, .80, .49);
  box(torso, robe, 0, 1.27, .01, .76, .83, .53);
  box(torso, robeBright, 0, 1.03, .28, .56, .67, .065);
  box(torso, robeDark, 0, .88, .317, .55, .10, .035);
  box(torso, fabric, .05, 1.33, .298, .12, .61, .04);
  box(torso, fabricLight, .055, 1.49, .326, .17, .16, .04);
  box(torso, assets.solid('#5b3f32'), 0, .90, .033, .77, .10, .56);
  box(torso, assets.solid('#e0b66a'), .09, .905, .345, .105, .11, .045);
  const legs = [-1,1].map((sign) => {
    const limb = group(root, sign * .175, .55, 0);
    box(limb, robeDark, 0, -.16, 0, .28, .43, .33);
    box(limb, assets.solid('#574435'), 0, -.45, .06, .30, .18, .41);
    return limb;
  });
  const arms = [-1,1].map((sign) => {
    const limb = group(torso, sign * .38, 1.53, .06);
    box(limb, robe, sign*.067, -.22, 0, .23, .49, .25);
    box(limb, robeBright, sign*.067, -.43, .006, .24, .11, .26);
    box(limb, skin, sign*.067, -.52, .019, .17, .16, .18);
    return limb;
  });
  const head = group(torso, 0, 1.70, .015);
  box(head, skin, 0, .36, 0, .65, .75, .60);
  box(head, warmSkin, 0, .40, .299, .59, .61, .067);
  box(head, shade, 0, .704, -.015, .64, .07, .57);
  box(head, shade, 0, .073, .30, .43, .105, .07);
  for (const [xx,yy] of [[-.26,.24],[.25,.23],[-.245,.59],[.255,.53]]) box(head, skin, xx, yy, .339, .070, .063, .012);
  const eyes = group(head, 0, .43, .343);
  for (const sign of [-1,1]) {
    box(eyes, assets.solid('#eee5c9'), sign*.153, 0, 0, .19, .082, .021);
    box(eyes, assets.solid('#4a7041'), sign*.125, 0, .013, .075, .082, .017);
    box(eyes, assets.solid('#28342a'), sign*.109, 0, .023, .033, .062, .012);
  }
  box(head, assets.solid('#533c32'), 0, .51, .344, .50, .078, .046);
  box(head, skin, 0, .286, .423, .165, .285, .262);
  box(head, warmSkin, 0, .251, .559, .164, .133, .03);
  box(head, shade, 0, .148, .465, .167, .048, .16);
  const target = pick(root, 'villager', 0, 1.18, .01, 1.05, 2.4, .79);
  const anchor = group(root, 0, 2.61, .05);
  const facial = group(root, 0, 2.64, .29);
  return {root, torso, arms, legs, head, eyes, shadow, anchor, facial, target};
}

function pose(v, {time, dt, speed = 0, mood = 'idle', rotation = 0, reduced = false, look = 0}) {
  const a = reduced ? 1 : damping(dt, 8.5);
  const swing = reduced ? 0 : clamp(speed / 1.18) * sin(time * 9.5) * .52;
  const breath = !reduced && sin(time * 2.45) * .016;
  const excited = mood === 'celebrating';
  const thinking = mood === 'thinking';
  const work = mood === 'working' && speed < .2;
  const greeting = mood === 'interacting';
  const bounce = reduced ? 0 : excited ? abs(sin(time * 8.7)) * .12 : abs(swing) * .09;
  const glance = reduced ? 0 : sin(time * .77) * .07 + look;
  v.root.rotation.y = angleTo(v.root.rotation.y, rotation, a);
  v.torso.position.y = lerp(v.torso.position.y,bounce+(breath||0),a);
  v.torso.scale.y = 1 + (breath||0)*.5;
  v.head.rotation.y = lerp(v.head.rotation.y, thinking ? -.27 + glance : glance, a);
  v.head.rotation.z = lerp(v.head.rotation.z, thinking ? .10 : excited ? -.06 : 0, a);
  v.head.rotation.x = lerp(v.head.rotation.x, greeting && !reduced ? abs(sin(time*6))*.125 : work ? .12 : thinking ? -.07 : 0, a);
  v.eyes.scale.y = !reduced && time % 4.8 > 4.66 ? .15 : 1;
  v.legs[0].rotation.x = lerp(v.legs[0].rotation.x, swing, a);
  v.legs[1].rotation.x = lerp(v.legs[1].rotation.x, -swing, a);
  for (let i=0;i<2;i++) {
    const sign = i === 0 ? -1 : 1;
    let pitch = -.22 - sign*swing*.55;
    if (work) pitch = -.79 + (reduced ? 0 : sin(time * 11 + i * 2) * .39);
    if (thinking && i === 1) pitch = -.83;
    if (greeting && i === 1) pitch = -.85 + (reduced ? 0 : sin(time*8.5)*.27);
    if (excited) pitch = -1.74 + (reduced ? 0 : sin(time*8 + i)*.31);
    v.arms[i].rotation.x = lerp(v.arms[i].rotation.x, pitch, a);
    v.arms[i].rotation.z = lerp(v.arms[i].rotation.z, sign*(excited ? .38 : .12), a);
  }
}

function terrain(parent, assets, shape) {
  const grassTiles = [], pathTiles = [], leaves = [], yellowLeaves = [], logs = [];
  const tuft = [], stems = [], flowers = [], whiteFlowers = [], purpleFlowers = [];
  const rng = prng(588);
  for (let z=-29;z<=29;z++) for (let x=-44;x<=44;x++) {
    const edge = -25 + sin(x*.142)*2.0 - cos(x*.415)*1.9;
    if (z < edge) continue;
    const background = clamp((-z - 4) * .117, 0, 1.64);
    const leftBank = clamp((-x-9)/10) * (1.05 + 1.05*sin(z*.22+x*.16));
    const rightBank = clamp((x-12)/11) * (1.0 + .87*cos(z*.24-x*.21));
    const north = z < -4 ? background * (1.16 + .65*sin(x*.255) + .23*cos(z*.41)) : 0;
    const height = Math.max(0, floor((leftBank+rightBank+north)*1.22))* .72;
    const onPath = z >= 3 && abs(x - (z > 9 ? Math.min(6,floor((z-9)*.39)) : 0)) <= (z < 5 ? 0 : 1);
    const shade = .74 + rng()*.25 + .054*sin(x*.32 + z*.75);
    const tile = [x,height*.5-.5,z,1,height+1,1,shade];
    (onPath ? pathTiles : grassTiles).push(tile);
    const hutPlot = abs(x)<5 && z>-5 && z<7;
    if (hutPlot || onPath) continue;
    const forest = z < -6 || abs(x)>16;
    const groves = .83 + .42 * sin(x*.32 + z*.23) * cos(z*.31 - x*.14);
    if (forest && rng() < (z < -9 ? .072 : .041) * groves) {
      const s = .64 + rng()*.52;
      logs.push([x,height+1.23*s,z,.52*s,2.46*s,.52*s,.78+rng()*.24]);
      const foliage = rng()<.18 ? yellowLeaves : leaves;
      for (let iy=0;iy<3;iy++) for (let ix=-1;ix<=1;ix++) for(let iz=-1;iz<=1;iz++) {
        if (iy === 2 && abs(ix)+abs(iz)>1 || iy===0 && abs(ix)+abs(iz)===2 && rng()<.60) continue;
        foliage.push([x+ix*s,height+(1.85+iy*.91)*s,z+iz*s,s,s,s,.69+rng()*.33]);
      }
    } else if (z > -10 && rng() < .13) {
      const shift = rng()*.6-.3;
      const r = rng();
      const dx = x + shift, dz = z + rng()*.6-.3;
      for (let i=-1; i<=1; i++) {
        const h = (.14 + rng()*.22)*(i === 0 ? 1 : .74);
        tuft.push([dx+i*.09,height+h*.5,dz,.075,h,.075,.76+rng()*.36]);
      }
      if (r<.22 && abs(x)<16) {
        const top = r<.07 ? flowers : r<.15 ? whiteFlowers : purpleFlowers;
        stems.push([dx+.16,height+.195,dz-.13,.055,.39,.054]);
        top.push([dx+.16,height+.37,dz-.13,.23,.078,.09], [dx+.16,height+.37,dz-.13,.09,.078,.23]);
      }
    }
  }
  for (const [x,z,s] of [[-11,-2,1.10],[10,-5,1.15],[-7,-7,.98],[13,7,.84],[-12,6,.82]]) {
    logs.push([x,1.35*s,z,.60*s,2.7*s,.60*s,.8]);
    for(let y=0;y<3;y++) for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      if (y===2 && abs(i)+abs(j)>1) continue;
      leaves.push([x+i*s,(2.1+y*.87)*s,z+j*s,s,s,s,.69+rng()*.32]);
    }
  }
  const scatter = [[-4.9,3.7],[-4.6,4.5],[-3.9,5.6],[3.2,4.1],[3.74,4.6],[4.7,2],[4.9,3.2],[5.6,3.9],[-4.0,-1.1],[-4.4,-1.5]];
  scatter.forEach(([x,z],i)=>{
    for(let j=0;j<4;j++) { const h=.14+rng()*.25; tuft.push([x+j*.12,h*.5,z+j*.06,.075,h,.075,.8+rng()*.3]); }
    if(i%3!==1) {
      const target = i%3===0 ? flowers : whiteFlowers;
      stems.push([x+.045,.22,z+.17,.065,.44,.065]);
      target.push([x+.045,.43,z+.17,.24,.08,.085],[x+.045,.43,z+.17,.085,.08,.24]);
    }
  });
  shape.batch(parent, assets.grass, grassTiles);
  shape.batch(parent, assets.path, pathTiles);
  shape.batch(parent, assets.log, logs);
  shape.batch(parent, assets.leaves, leaves);
  shape.batch(parent, assets.warmLeaves, yellowLeaves);
  shape.batch(parent, assets.solid('#609244'), tuft);
  shape.batch(parent, assets.solid('#638343'), stems);
  shape.batch(parent, assets.solid('#e5c65a'), flowers);
  shape.batch(parent, assets.solid('#f3e9c7'), whiteFlowers);
  shape.batch(parent, assets.solid('#b697be'), purpleFlowers);
}

function exterior(assets, shape) {
  const {box, group, batch, pick, illumination, torch, door, windowFrame} = shape;
  const scene = new T.Scene();
  scene.background = new T.Color('#90c4dc');
  scene.fog = new T.Fog('#a7ccd7', 26, 64);
  const lights = illumination(scene);
  const meadow = group(scene);
  terrain(meadow, assets, shape);
  const clouds = group(scene);
  const cloudTop = [], cloudBottom=[];
  for (const [x,y,z,s] of [[-18,5.2,-13,1],[-9,4.7,-21,.77],[2,7.3,-16,.91],[12,7.5,-12,.86],[-36,6.4,-4,.69],[27,7.2,-24,1.08]]) {
    cloudBottom.push([x,y,z,6.4*s,.32*s,2.18*s]);
    cloudTop.push([x-1.18*s,y+.23*s,z-.17*s,4.65*s,.38*s,2.63*s],[x+.78*s,y+.25*s,z+.33*s,4.06*s,.31*s,1.86*s],[x-1.42*s,y+.55*s,z-.34*s,2.81*s,.34*s,1.76*s]);
  }
  batch(clouds, assets.cloudShade, cloudBottom);
  batch(clouds, assets.cloud, cloudTop);
  const hut = group(scene), wall = [], logs = [], roof = [], base = [], eaves = [];
  box(scene,assets.shadow,1.18,.012,-.96,8.58,.012,6.62);
  box(scene,assets.shadow,2.05,.018,-.60,7.8,.012,6.04);
  for (let x=-3;x<=3;x++) {
    for (let y=0;y<4;y++) {
      if (!(x===0 && y<2) && !(abs(x)===2 && y===2)) wall.push([x,y+.65,2.69,1,1,.46, .92 + (x+3)%3*.04]);
      wall.push([x,y+.65,-2.69,1,1,.46,.89]);
    }
    base.push([x,.07,2.71,1,.23,.52],[x,.07,-2.71,1,.23,.52]);
  }
  for (const side of [-1,1]) {
    for (let z=-2;z<=2;z++) {
      for(let y=0;y<4;y++) if (!(side===1 && z===0 && y===2)) wall.push([side*3.43,y+.65,z,.47,1,1,.87+(z+2)%3*.052]);
      base.push([side*3.43,.07,z,.54,.23,1]);
    }
    for (const z of [-2.68,2.68]) for(let y=0;y<4;y++) logs.push([side*3.43,y+.65,z,.55,1,.55]);
  }
  batch(hut, assets.oak, wall);
  batch(hut, assets.log, logs);
  batch(hut, assets.stone, base);
  for(let x=-4;x<=4;x++) for(let z=-3;z<=3;z++) {
    const w=abs(x)===4?.62:1, d=abs(z)===3?.58:1;
    const xx=abs(x)===4?Math.sign(x)*3.80:x, zz=abs(z)===3?Math.sign(z)*2.79:z;
    if(abs(x)===4||abs(z)===3) eaves.push([xx,4.09,zz,w,.29,d,.94]);
    else roof.push([xx,4.28,zz,w,.52,d,.80 + ((x+z+12)%4)*.07]);
  }
  batch(hut, assets.darkOak, eaves);
  batch(hut, assets.plank, roof);
  const ridge=[];
  for(let x=-3;x<=3;x++) for(const z of [-1,0,1]) ridge.push([x,4.64,z,1,.27,1,.82 + ((x+z+9)%5)*.04]);
  batch(hut,assets.oak,ridge);
  box(hut,assets.stone,-2.22,4.61,-1.51,.68,1.04,.68);
  box(hut,assets.stone,-2.22,5.15,-1.51,.86,.19,.86);
  box(hut,assets.solid('#50453c'),-2.22,5.255,-1.51,.50,.025,.48);
  for(const x of [-2,2]) windowFrame(hut,x,2.65,2.96);
  windowFrame(hut,3.70,2.65,0,PI/2);
  box(hut,assets.bark,-.53,1.09,2.96,.155,1.91,.20);
  box(hut,assets.bark,.53,1.09,2.96,.155,1.91,.20);
  box(hut,assets.darkOak,0,2.14,2.96,1.24,.22,.25);
  box(hut,assets.stone,0,.058,3.11,1.41,.13,.40);
  box(hut,assets.solid('#302a20'),0,1.09,2.345,.95,1.92,.01);
  const frontDoor = door(hut,0,.16,2.955);
  const flames = [];
  for(const x of [-.91,.91]) {
    box(hut,assets.darkOak,x,1.53,2.965,.25,.27,.13);
    flames.push(torch(hut,x,1.44,3.07,.91,true));
  }
  for(const [x,z] of [[-2.75,5.58],[2.65,5.7]]) flames.push(torch(scene,x,0,z,1.20));
  const garden = group(scene,-3.19,0,3.42);
  box(garden,assets.darkOak,0,.21,0,.97,.42,.43);
  for(const [x,y,z] of [[-.32,.47,0],[0,.45,0],[.32,.48,0]]) {
    box(garden,assets.solid('#6d9f48'),x,y-.12,z,.07,.32,.07);
    box(garden,assets.solid('#efb966'),x,y+.04,z,.21,.09,.14);
  }
  const outline = group(scene);
  const outlineMaterial = assets.solid('#fff1a5',true);
  for(const x of [-3.94,3.94]) for(const z of [-3.3,3.3]) {
    box(outline,outlineMaterial,x-Math.sign(x)*.27,.025,z,.60,.024,.04);
    box(outline,outlineMaterial,x,.025,z-Math.sign(z)*.27,.04,.024,.60);
  }
  outline.visible=false;
  const visitor = villager(scene,0,.03,3.05,assets,shape);
  visitor.root.visible=false;
  return {
    scene, clouds, outline, flames, frontDoor, visitor, meadow, lights,
    hits: [pick(scene,'house',0,2.31,0,8.0,4.64,6.33)],
    anchors: {house:group(scene,0,2.02,3.48), bubble:visitor.anchor, villager:visitor.facial},
  };
}

function chest(parent, x, y, z, accent, assets, {box,group,pick}, id) {
  const g = group(parent,x,y,z);
  const trim = assets.solid('#483222');
  const side = assets.solid('#a36935');
  const wood = assets.solid('#bf8546');
  const panel = assets.solid('#d29a58');
  const latch = assets.solid('#e1c78b');
  box(g,assets.shadow,0,.013,0,1.80,.016,1.18);
  box(g,trim,0,.34,0,1.53,.63,1.04);
  box(g,side,0,.36,0,1.46,.52,1.065);
  box(g,wood,0,.35,.536,1.35,.42,.047);
  box(g,panel,0,.43,.567,1.17,.204,.025);
  box(g,assets.darkOak,0,.69,0,1.32,.07,.88);
  box(g,assets.solid('#322820'),0,.72,0,1.15,.035,.75);
  for(const sign of [-1,1]) {
    box(g,trim,sign*.685,.34,.565,.085,.60,.04);
    box(g,trim,sign*.718,.315,0,.074,.07,1.07);
    box(g,assets.darkOak,sign*.28,.45,.578,.055,.13,.024);
  }
  const lid = group(g,0,.665,-.50);
  box(lid,trim,0,.115,.50,1.58,.27,1.08);
  box(lid,wood,0,.145,.50,1.47,.25,1.02);
  box(lid,panel,0,.283,.50,1.36,.045,.95);
  box(lid,accent,0,.19,1.049,1.28,.055,.034);
  for(const x of [-.42,-.12,.28]) box(lid,wood,x,.311,.50,.035,.019,.89);
  box(lid,trim,0,-.045,1.06,.24,.34,.075);
  box(lid,latch,0,-.074,1.108,.16,.27,.062);
  box(lid,assets.solid('#fff0b9',true),-.039,-.03,1.143,.038,.13,.015);
  const glint = group(g);
  const glow = assets.solid('#ffe093',true);
  for(const [a,b,c,s] of [[.78,.94,.5,.11],[-.70,1.02,.48,.09],[.56,1.20,.65,.12]]) {
    box(glint,glow,a,b,c,s,.043,.042);
    box(glint,glow,a,b,c,.043,s,.042);
  }
  glint.visible=false;
  return {lid,glint,target:pick(g,id,0,.46,0,1.70,.98,1.32),anchor:group(g,0,.98,.55)};
}

function interior(assets, shape) {
  const {box,group,batch,pick,illumination,torch,door,windowFrame}=shape;
  const scene = new T.Scene();
  const backdrop=new T.Scene();
  backdrop.background = new T.Color('#7e9d69');
  scene.fog = new T.Fog('#80986c',24,45);
  backdrop.fog=scene.fog.clone();
  const lights=illumination(backdrop);
  illumination(scene);
  const grass=[];
  for(let z=-11;z<=17;z++) for(let x=-24;x<=24;x++) grass.push([x,-.57,z,1,1,1,.83+.11*sin(x*.85+z*.57)*cos(x*.31-z*.79)]);
  batch(backdrop,assets.grass,grass);
  box(scene,assets.shadow,1.08,-.045,-.70,13,.018,9);
  box(scene,assets.shadow,.54,-.04,-.34,12.3,.018,8.7);
  const floor=[], stoneBase=[], walls=[], posts=[], sill=[], beams=[];
  for(let x=-5;x<=5;x++) for(let z=-3;z<=3;z++) {
    const w=abs(x)===5?.58:1, xx=abs(x)===5?Math.sign(x)*4.79:x;
    stoneBase.push([xx,.092,z,w,.31,1,.88 + (x+z+12)%4*.055]);
    floor.push([xx,.272,z,w,.145,1,.81 + (x-z+13)%7*.035]);
  }
  for(let x=-5;x<=5;x++) {
    const w=abs(x)===5?.58:1, xx=abs(x)===5?Math.sign(x)*4.79:x;
    for(let y=0;y<4;y++) walls.push([xx,.83+y*.94,-3.47,w,.94,.49,.83+(x+y+9)%5*.045]);
    sill.push([xx,.51,-3.18,w,.26,.10,.82+(x+6)%4*.047]);
    beams.push([xx,4.19,-3.46,w,.23,.58]);
  }
  for(const s of [-1,1]) {
    for(let z=-3;z<=3;z++) {
      if (z === -3) continue;
      if (s===-1 && z<=1) {
        for(let y=0;y<4;y++) if (!(z===0 && y===2)) walls.push([s*5.08,.83+y*.94,z,.48,.94,1,.82+(y+z+6)%4*.06]);
        beams.push([s*5.08,4.19,z,.58,.23,1]);
      } else if (z<=2) {
        walls.push([s*5.08,.72,z,.46,.77,1,.82+(z+4)%3*.071]);
        beams.push([s*5.08,1.13,z,.56,.17,1]);
      }
    }
    for(const z of [-3.49,2.71]) {
      const ny=(s===-1||z<0)?4:1;
      for(let y=0;y<ny;y++) posts.push([s*5.08,.81+y*.94,z,.56,.94,.56]);
    }
  }
  for(const x of [-2.92,0,2.92]) for(let y=0;y<4;y++) posts.push([x,.81+y*.94,-3.18,.15,.94,.16,.77]);
  batch(scene,assets.stone,stoneBase);
  batch(scene,assets.plank,floor);
  batch(scene,assets.oak,walls);
  batch(scene,assets.darkOak,sill);
  batch(scene,assets.log,posts);
  batch(scene,assets.darkOak,beams);
  windowFrame(scene,-4.82,2.71,0,PI/2);
  const hearth = group(scene,-3.72,.34,-2.28);
  box(hearth,assets.stone,0,.62,0,1.10,1.24,.99);
  box(hearth,assets.stone,0,1.32,0,1.23,.17,1.09);
  box(hearth,assets.solid('#4a4336'),0,.48,.50,.74,.64,.035);
  box(hearth,assets.solid('#695442'),0,.231,.53,.64,.10,.055);
  box(hearth,assets.solid('#c2653e',true),-.12,.343,.557,.19,.15,.036);
  box(hearth,assets.solid('#f6b95b',true),.12,.403,.558,.16,.135,.037);
  box(hearth,assets.solid('#ffd179',true),-.018,.402,.572,.13,.20,.028);
  const rug=group(scene,0,.356,1.82);
  box(rug,assets.solid('#383b32'),0,0,0,3.18,.035,2.11);
  box(rug,assets.solid('#6b794a'),0,.019,0,3.02,.022,1.93);
  box(rug,assets.solid('#b58a55'),0,.033,0,2.85,.022,1.76);
  box(rug,assets.solid('#5b7046'),0,.045,0,2.69,.021,1.60);
  for(let i=0;i<11;i++) for(let j=0;j<7;j++) {
    const l=abs(i-5)+abs(j-3);
    if(l===3||l===4||i===0||i===10) box(rug,assets.solid(l===3?'#c7ac68':'#81945b'),(i-5)*.22,.060,(j-3)*.21,.14,.014,.138);
  }
  const memory=chest(scene,-2.92,.35,1.21,assets.solid('#637d63'),assets,shape,'memory');
  const artifact=chest(scene,3.16,.35,1.39,assets.solid('#b27b4a'),assets,shape,'artifacts');
  const twin=villager(scene,0,.415,.91,assets,shape);
  const flames=[torch(scene,-4.78,2.65,-1.77,1.26,true),torch(scene,4.63,2.43,-3.02,1.18,true),torch(scene,-4.53,1.71,2.67,.87,true)];
  box(scene,assets.stone,-4.31,.17,3.62,1.46,.32,.66);
  box(scene,assets.stone,-4.31,.073,4.17,1.46,.135,.49);
  box(scene,assets.darkOak,-4.82,1.44,3.15,.22,2.23,.29);
  box(scene,assets.darkOak,-3.79,1.44,3.15,.22,2.23,.29);
  box(scene,assets.log,-4.31,2.62,3.15,1.39,.21,.33);
  const exitDoor=door(scene,-4.31,.35,3.27);
  const exitTarget=pick(scene,'door',-4.31,1.46,3.28,1.40,2.45,.70);
  const hits=[exitTarget,memory.target,artifact.target,twin.target];
  const anchors={door:group(scene,-4.31,1.88,3.52),memory:memory.anchor,artifacts:artifact.anchor,villager:twin.facial};
  const toolX = {};
  const frameHighlights = [];
  box(scene,assets.darkOak,.03,1.82,-3.02,7.36,.13,.43);
  box(scene,assets.plank,.03,1.902,-2.99,7.49,.075,.47);
  for(let index=0;index<toolIds.length;index++) {
    const id=toolIds[index], x=(index-2.5)*1.27;
    toolX[id]=x;
    const frame=group(scene,x,2.63,-3.05);
    box(frame,assets.darkOak,0,0,0,1.10,1.12,.18);
    box(frame,assets.plank,0,0,.103,1.02,1.04,.07);
    box(frame,assets.solid('#876346'),0,0,.15,.86,.88,.044);
    box(frame,assets.solid('#594c36'),0,0,.179,.76,.77,.032);
    const light = group(frame,0,0,.16);
    for(const sign of [-1,1]) {
      box(light,assets.solid('#ffe3a1',true),sign*.50,0,.01,.04,1.03,.034);
      box(light,assets.solid('#ffe3a1',true),0,sign*.509,.01,1.01,.04,.034);
    }
    light.visible=false;
    frameHighlights.push(light);
    const pixels={};
    toolGlyphs[index].forEach((row,j)=>[...row].forEach((bit,i)=>{
      if(bit!=='.') (pixels[bit] ||= []).push([(i-4)*.072,(4-j)*.072,.231,.074,.074,.089]);
    }));
    Object.entries(pixels).forEach(([bit,blocks])=>batch(frame,assets.solid(glyphColors[index][bit]),blocks));
    hits.push(pick(frame,id,0,0,.17,1.14,1.14,.31));
    anchors[id]=group(frame,0,.51,.29);
  }
  const bench=group(scene,4.24,.34,-1.65);
  box(bench,assets.darkOak,0,.35,0,.91,.70,.73);
  box(bench,assets.plank,0,.73,0,1.03,.135,.86);
  for(let row=-1;row<=1;row++) for(let col=-1;col<=1;col++) box(bench,assets.solid('#74573e'),row*.15,.806,col*.15,.10,.021,.10);
  for(const [x,z] of [[-6.0,-1.0],[6,1],[-5.8,3.9],[5.6,4.4],[6.55,-3],[-6.25,-3.2]]) {
    for(let i=0;i<3;i++) box(backdrop,assets.solid('#63844c'),x+(i-1)*.10,.02+(i%2)*.06,z,.085,.19+(i%2)*.16,.085);
  }
  function syncBackdrop(world) {
    for(const key of ['sky','sun','backlight']) {
      lights[key].color.copy(world.lights[key].color);
      lights[key].intensity=world.lights[key].intensity;
    }
    backdrop.background.copy(world.scene.background);
    backdrop.fog.color.copy(world.scene.fog.color);
  }
  return {scene,backdrop,syncBackdrop,memory,artifact,twin,flames,exitDoor,hits,anchors,toolX,frameHighlights};
}

// The outdoor map and the walkers share the same centerlines. Each destination
// is a branch off the porch, so a cancelled trip can retrace a partial branch.
const porch = [0,4.1], junction = [0,7.5];
const fieldX = [-3.58,3.58,-8.82,8.82];
function villagePlan({agent,agents=[],nodes=[],plots=[]}) {
  const local=[], districts=new Map(), peers=[];
  for (const peer of agents) {
    if (peer.id===agent.id) continue;
    if (peer.zone_id===agent.zone_id) local.push(peer);
    else {
      if (!districts.has(peer.zone_id)) districts.set(peer.zone_id,[]);
      districts.get(peer.zone_id).push(peer);
    }
  }
  const slots=plots.map(p=>p.slot);
  const radius=6.1+(local.length?3.7:0)+local.length*.4+plots.length*.3;
  const left=Math.max(radius+1,...slots.map(i=>-fieldX[i]+3.2));
  const right=Math.max(radius+.55,...slots.map(i=>fieldX[i]+3.2));
  const back=local.length===3?-8.15:-5.3-local.length*.65;
  const gateZ=plots.length?13.9+plots.length*.35:9.5;
  const gateStop=[0,gateZ-1],linkZ=Math.ceil(gateZ+2);
  const perimeter=[[-1.32,gateZ],[-4,gateZ],[-4,gateZ+.76],[-left,gateZ+.76],[-left,6.88],[-radius,6.88],[-radius,back],[-3,back],[-3,back+.81],[3.8,back+.81],[3.8,back],[radius,back],[radius,6.24],[right,6.24],[right,gateZ+.53],[4.3,gateZ+.53],[4.3,gateZ],[1.32,gateZ]];
  local.forEach((peer,i)=>{
    const side=i%2?1:-1, x=side*(7.35+5*floor(i/4)), z=i%4<2?-.25:-5;
    const lane=x-side*2.35;
    peers.push({peer,x,z,route:[porch,[lane,porch[1]],[lane,z+2.05],[x-side*.88,z+2.05]]});
  });
  const yards=[];
  for (const members of districts.values()) {
    const side=yards.length%2?1:-1;
    const edge=yards.filter(y=>y.side===side).at(-1)?.outer ?? Math.max(left,right)+1;
    const width=1.2+members.length*4.3, center=side*(edge+1+width/2);
    const z=side===1?-2.65:-3.55;
    yards.push({side,center,width,z,outer:edge+1+width});
    members.forEach((peer,i)=>{
      const x=center+(i-(members.length-1)/2)*4.3;
      // Approach the neighboring yard on its own clear lane, between groves.
      const lane=side*((side<0?left:right)+1.45);
      peers.push({peer,x,z,route:[porch,junction,gateStop,[0,linkZ],[lane,linkZ],[lane,2.35],[center,2.35],[center,z+3.1],[x,z+3.1],[x,z+2.8]]});
    });
  }
  // Reserved, separated groves outside the stepped perimeter. Empty groves
  // remain ordinary trees; they never acquire a fabricated integration ID.
  const groves=[];
  for (let i=0;i<Math.max(4,nodes.length);i++) {
    const side=i%2?1:-1, row=floor(i/2);
    groves.push({node:nodes[i],x:side*((side<0?left:right)+4.15+3.95*floor(row/2)),z:row%2?10.9:5.3});
  }
  const extent=Math.max(radius+4,...yards.map(y=>y.outer),...groves.map(g=>abs(g.x)+2));
  return {peers,yards,groves,extent,gateZ,gateStop,perimeter,slots,back};
}

function buildVillage(root, plan, assets, shape, paint) {
  const {group,box,pick,batch}=shape, {solid}=assets;
  const {peers,yards,groves,extent,gateZ,perimeter,slots,back}=plan;
  const rng=prng(814), buckets=new Map(), hits=[], anchors={};
  function tile(mat,...entry) {
    if(!buckets.has(mat)) buckets.set(mat,[]);
    buckets.get(mat).push(entry);
  }
  function site(id,x,y,z,w,h,d) {
    hits.push(pick(root,id,x,y+h/2,z,w,h,d));
    anchors[id]=group(root,x,y+h,z);
  }
  function road(route) {
    for(let i=1;i<route.length;i++) {
      const [x,z]=route[i-1], [u,v]=route[i];
      const n=Math.ceil(hypot(u-x,v-z));
      for(let k=0;k<=n;k++) {
        const a=lerp(x,u,k/(n||1)), b=lerp(z,v,k/(n||1));
        const key=`${Math.round(a)},${Math.round(b)}`;
        roads.add(key);
      }
    }
  }
  const roads=new Set();
  road([[0,3],[0,Math.floor(gateZ-.5)]]);
  for(const slot of slots) road([junction,[fieldX[slot],junction[1]],[fieldX[slot],9]]);
  for(const {route} of peers)road(route);
  const border=Math.max(58,Math.ceil(extent+33));
  for(let x=-border;x<=border;x++) {
    const end=-17+Math.round(sin(x*.21)*1.3+cos(x*.71)*.6);
    for(let z=end;z<=64;z++) {
      const far=z<back-2.5, edge=abs(x)>extent+1.4;
      const front=z>gateZ+3.1;
      const path=roads.has(`${x},${z}`);
      const ridge=sin(x*.36+z*.23)+.83*cos(z*.53-x*.17)+.35*sin(x*.78+z*.59);
      const height=far?2.25+ridge:edge||front?1.6+ridge:0;
      // Keep paths and actors at y=0, one step above the surrounding terrain datum.
      const elevation=!path && (far||edge||front) ? (Math.max(0,floor(height))-1)*.46 : 0;
      const shade=.78+.18*rng()+.075*sin(x*.76+z*.54);
      tile(path?paint.sand:assets.grass,x,elevation/2-.5,z,1,1+elevation,1,shade);
      if(!path && (edge||far||front&&z>gateZ+7&&abs(x)>4) && rng()<(far?.108:.056)) {
        const h=.67+rng()*.52;
        tile(assets.bark,x,elevation+h,z,.4*h,2*h,.4*h);
        for(let k=0;k<3;k++) {
          const w=(2.45-k*.67)*h;
          tile(assets.leaves,x,elevation+(1.6+.86*k)*h,z,w,h,w,.7+k*.13);
        }
      } else if(path) {
        if(rng()<.46) tile(solid('#e1ba77'),x+rng()*.7-.35,.009,z+rng()*.7-.35,.16,.014,.085);
      } else if(!edge && rng()<.135 && (abs(x)>4.3||z< -4) && (z<8||abs(x)>11)) {
        for(let k=-1;k<=1;k++) {
          const h=.16+rng()*.23;
          tile(solid('#7ba349'),x+k*.1,elevation+h/2,z,.073,h,.09);
        }
        if(rng()<.34) tile(solid(rng()<.55?'#ffe48d':'#ffad74'),x,elevation+.36,z,.19,.14,.19);
      }
    }
  }
  // Square-cut cedar rails overlap inside the mortises, including at each
  // stair-step. Pale end grain, stone shoes and pegs break up the silhouette.
  function fence(points,s=1) {
    const post=(x,z)=>{
      const h=(1.24+rng()*.14)*s;
      tile(paint.cedar,x,h/2,z,.27*s,h,.27*s,.85+.2*rng());
      tile(assets.stone,x,.13*s,z,.34*s,.26*s,.34*s);
      tile(assets.rings,x,h,z,.32*s,.10*s,.32*s);
      tile(assets.plank,x,h+.08*s,z,.23*s,.07*s,.23*s);
      tile(solid('#62432c'),x,s,z+.145*s,.07*s,.07*s,.04*s);
      tile(assets.shadow,x+.24*s,.016,z-.13*s,.72*s,.012,.48*s);
    };
    post(...points[0]);
    for(let i=1;i<points.length;i++) {
      const [x,z]=points[i-1], [u,v]=points[i], n=Math.ceil(hypot(u-x,v-z)/(2.05*s));
      for(let j=1;j<=n;j++) {
        const a=lerp(x,u,(j-.5)/n), b=lerp(z,v,(j-.5)/n);
        const w=abs(u-x)/n || .16*s, d=abs(v-z)/n || .16*s;
        for(const h of [.48,1]) tile(paint.rail,a,h*s,b,w,.19*s,d,.86+.16*rng());
        tile(assets.shadow,a+.12,.012,b-.09,w,.012,d);
        post(lerp(x,u,j/n),lerp(z,v,j/n));
      }
    }
  }
  fence(perimeter);
  for(const {center:x,z,width} of yards) {
    const a=x-width/2, b=x+width/2, front=z+4;
    fence([[x-.93,front],[a+.68,front],[a+.68,front-.85],[a,front-.85],[a,z-2.6],[b,z-2.6],[b,front],[x+.93,front]],.78);
  }
  const hinge=group(root,-1.18,0,gateZ);
  for(let k=0;k<8;k++) {
    const h=1.03+Math.min(k,7-k)*.09;
    box(hinge,paint.cedar,.15+k*.294,h/2+.12,0,.27,h,.135);
  }
  for(const h of [.38,1]) box(hinge,assets.plank,1.17,h,.09,2.36,.165,.12);
  box(hinge,paint.rail,1.17,.69,.17,2.32,.13,.09).rotation.z=.30;
  box(hinge,solid('#534532'),2.18,1,.21,.27,.19,.12);
  hits.push(pick(hinge,'gate',1.18,.74,0,2.36,1.53,.52));
  for(const side of [-1,1]) {
    const x=side*1.32;
    tile(paint.cedar,x,.88,gateZ,.36,1.76,.36);
    tile(assets.darkOak,x,1.77,gateZ,.54,.14,.54);
    tile(paint.signal,x,2.09,gateZ,.39,.52,.39);
    tile(assets.darkOak,x,2.39,gateZ,.53,.12,.53);
    tile(assets.rings,x,2.51,gateZ,.31,.14,.31);
    for(const dx of [-.2,.2]) tile(solid('#594333'),x+dx,2.08,gateZ+.21,.048,.54,.045);
  }
  site('gate',0,0,gateZ,3.37,2.55,.69);
  // Joiner's sign with a little gable, rather than a floating UI icon.
  const signX=4.38;
  tile(paint.cedar,signX,1,5.42,.23,2,.22);
  tile(assets.darkOak,signX,1.66,5.42,1.75,1.39,.26);
  tile(assets.plank,signX,1.66,5.57,1.53,1.15,.09);
  tile(paint.roofs[1],signX,2.4,5.42,1.96,.17,.72);
  tile(paint.roofs[1],signX,2.55,5.42,1.32,.17,.58);
  for(const w of [.19,.84]) tile(solid('#295847'),signX,1.66,5.66,w,1.03-w,.09);
  site('add-agent',signX,0,5.42,1.9,2.6,.72);
  for(const [index,{peer,x,z}] of peers.entries()) {
    const roof=paint.roofs[index%paint.roofs.length];
    tile(assets.shadow,x+.36,.02,z-.23,3.95,.015,3.38);
    tile(assets.stone,x,.14,z,3.27,.28,2.81);
    tile(assets.plank,x,1.18,z,3.1,1.87,2.62);
    for(const dx of [-1.5,1.5]) for(const dz of [-1.27,1.27]) tile(assets.bark,x+dx,1.17,z+dz,.21,2.15,.21);
    for(let k=0;k<4;k++) tile(roof,x,2.22+k*.29,z,3.74-k*.08,.31,3.24-k*.84,.86+.05*k);
    tile(assets.stone,x-.95,3.05,z-.48,.36,1,.42);
    tile(assets.darkOak,x,.89,z+1.34,.78,1.48,.15);
    tile(solid('#eebb5d'),x+.24,.85,z+1.45,.11,.11,.11);
    for(const dx of [-.93,.93]) {
      tile(assets.darkOak,x+dx,1.34,z+1.34,.72,.82,.12);
      tile(assets.glass,x+dx,1.34,z+1.42,.58,.66,.06);
      tile(assets.oak,x+dx,1.34,z+1.47,.075,.68,.06);
    }
    site(`agent:${peer.id}`,x,0,z,3.68,3.37,3.26);
  }
  for(const [i,{x,z,node}] of groves.entries()) {
    const connected=['connected','active','authorized','enabled'].includes(node?.status);
    const leaves=connected?paint.jade:i%3?assets.warmLeaves:assets.leaves;
    const h= i%2?.94:1.06;
    tile(assets.shadow,x+.43,.016,z-.32,3,.014,2.45);
    tile(assets.log,x,1.36,z,.65,2.72,.65);
    for(const dx of [-1,1]) tile(assets.bark,x+.46*dx,1.91,z,.46,.75,.45);
    for(let k=0;k<3;k++) for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++) {
      if(abs(a)+abs(b)>1 && (k===2||rng()<.41)) continue;
      tile(leaves,x+a,(2.54+k*.86)*h,z+b,1,h,1,.73+.27*rng());
    }
    if(node) {
      const fruit=solid(connected?'#a5ffe2':'#ffc46d',true);
      for(const [dx,dy,dz] of [[-.84,2.51,1.52],[.23,3.46,1.52],[1.5,2.32,.16],[-1.52,3.24,0]])
        tile(fruit,x+dx,dy*h,z+dz,.24,.28,.24);
      tile(assets.darkOak,x,1.28,z+.36,.83,.77,.12);
      tile(fruit,x,1.28,z+.47,.44,.44,.09);
      site(`tree:${node.id}`,x,0,z,3,4.67*h,3);
    }
  }
  for(const [mat,entries] of buckets) batch(root,mat,entries);
  return {hits,anchors,hinge};
}

function fields(root,plots,assets,{box,batch,group,pick},paint) {
  const hits=[],anchors={},routes=new Map(), crops=[],stalks=[],ridges=[];
  let access=0;
  fieldX.forEach((x,slot)=>{
    const plot=plots.find(p=>p.slot===slot && p.status==='authorized');
    if(!plot)return;
    const z=11.65, id=`plot:${plot.id}`;
    hits.push(pick(root,id,x,.5,z,4.82,1.12,3.65));
    box(root,assets.darkOak,x,.08,z,4.86,.17,3.7);
    box(root,assets.dirt,x,.18,z,4.65,.14,3.5);
    const writable=plot?.permissions.some(p=>p==='create'||p==='modify');
    const growing=writable && plot.harvested && !plot.working;
    if(plot && (!writable || (!plot.working && !growing))) {
      box(root,assets.grassTop,x,.29,z,4.62,.12,3.46);
      for(const dx of [-1.7,-.8,.7,1.1]) box(root,paint.jade,x+dx,.43,z+sin(dx*4),.26,.21,.22);
    }
    for(let i=-2;i<=2;i++) {
      if(!plot || growing || (writable && plot.working)) ridges.push([x+i*.89,.27,z,.73,.12,3.31,plot?.96:.76]);
      if(!growing) continue;
      for(let j=-2;j<=2;j++) {
        const h=.45+.19*cos(i*32+j*71+slot);
        const u=x+i*.89,v=z+j*.64;
        stalks.push([u,.33+h/2,v,.13,h,.14]);
        if(growing) {
          stalks.push([u+.13,.43+h*.4,v,.34,.11,.15],[u-.13,.54+h*.4,v,.33,.10,.12]);
          crops.push([u,.42+h,v,.27,.28,.27,.82+.08*(j+2)]);
        }
      }
    }
    if(plot) {
      anchors[id]=group(root,x,1.2,z);
      routes.set(plot.id,[porch,junction,[x,junction[1]],[x,9.61]]);
      access=Math.max(access,plot.permissions?.includes('modify')?3:plot.permissions?.includes('create')?2:1);
      if(growing) {
        box(root,assets.oak,x+1.6,.58,z+.97,.94,.6,.8);
        box(root,assets.solid('#f7bc48'),x+1.6,.92,z+.97,.84,.16,.71);
      }
    } else {
      // Fallow beds carry a pale inlaid cross laid flat on the soil.
      for(const w of [.27,1.26]) box(root,assets.solid('#ffdf9d'),x,.38,z,w,.08,1.53-w);
    }
  });
  batch(root,paint.soil,ridges);
  batch(root,assets.solid('#88ac3a'),stalks);
  batch(root,assets.solid('#ffc644'),crops);
  paint.signal.color.set(['#ff9357','#8ce9ff','#8affae','#ffe867'][access]);
  return {hits,anchors,routes,signal:paint.signal.color.clone()};
}

function outdoorClock(root,world,assets,{group,box,batch}) {
  const {sky,sun,backlight}=world.lights;
  const firmament=group(root), rng=prng(34), specks=[];
  // The orthographic sky is placed in camera space behind the land, so it
  // remains above the horizon while orbiting or changing the canvas aspect.
  const star=assets.solid('#fffad6',true),moon=assets.solid('#fff0b5',true);
  star.fog=moon.fog=false;
  for(let i=0;i<115;i++) {
    const size=.002+rng()*.0035;
    specks.push([rng()*3-1.5,.23+rng()*.27,0,size,size,size]);
  }
  const stars=batch(firmament,star,specks);
  const orb=group(firmament);
  box(orb,moon,0,0,0,.075,.075,.004);
  const crater=assets.solid('#e8ca90',true);
  crater.fog=false;
  for(const [x,y] of [[-.019,.018],[.013,-.014],[.023,-.006]]) box(orb,crater,x,y,.003,.011,.011,.003);
  const hearth=new T.PointLight('#ffa53a',0,7,1.6);
  hearth.position.set(0,2.4,4.24);
  root.add(hearth);
  const palettes={
    day:     ['#93cce4','#c2ddda','#fff4cf','#fff2cf',2.15,1.75,.53,0],
    sunrise: ['#f9c39b','#ffdeae','#ffdcc3','#ffba77',1.92,1.75,.64,.28],
    sunset:  ['#dd8a80','#ffba8b','#edc6d7','#ff9453',1.67,1.61,.65,.52],
    night:   ['#182749','#354564','#9cb7ff','#8eaaff',1.08,.74,.45,1],
  };
  const sunlight=assets.solid('#fff2a9',true);
  sunlight.fog=false;
  const solar=box(firmament,sunlight,0,0,.005,.068,.068,.004);
  let current,minute=-1,clockKey,target,transition=0;
  function apply(mode) {
    if(mode===current) return;
    transition=current ? 1 : 0;
    current=mode;
    const [bg,haze,ambient,key,a,b,c,lit]=palettes[mode]||palettes.day;
    const night=mode==='night';
    target={bg:new T.Color(bg),haze:new T.Color(haze),ambient:new T.Color(ambient),key:new T.Color(key),a,b,c,lit,
      glow:new T.Color('#ffad48').multiplyScalar(lit*1.4),glass:new T.Color(night?'#ffc96f':'#a8d4c9')};
    stars.visible=orb.visible=night;
    solar.visible=world.clouds.visible=!night;
    for(const flame of world.flames) for(const part of flame.parent.children.slice(2)) part.visible=lit>0;
  }
  function update(clock,camera,span,aspect,dt,reduced) {
    const stamp=floor(Date.now()/60000);
    if(minute!==stamp || clockKey!==clock) {
      minute=stamp; clockKey=clock;
      const now=new Date(), hour=now.getHours()+now.getMinutes()/60;
      const [rise,day,set,night]=clock?.hours||[6,8,17,19];
      const auto=hour<rise||hour>=night?'night':hour<day?'sunrise':hour<set?'day':'sunset';
      apply(!clock?.mode||clock.mode==='auto'?auto:clock.mode);
    }
    const alpha=transition>0 && !reduced?damping(dt,6):1;
    transition=Math.max(0,transition-dt);
    world.scene.background.lerp(target.bg,alpha);
    world.scene.fog.color.lerp(target.haze,alpha);
    sky.color.lerp(target.ambient,alpha);sky.intensity=lerp(sky.intensity,target.a,alpha);
    sun.color.lerp(target.key,alpha);sun.intensity=lerp(sun.intensity,target.b,alpha);
    backlight.intensity=lerp(backlight.intensity,target.c,alpha);
    hearth.intensity=lerp(hearth.intensity,target.lit*9,alpha);
    assets.glass.emissive.lerp(target.glow,alpha);assets.glass.color.lerp(target.glass,alpha);
    solar.position.set((current==='sunset'?-.27:.27)*aspect,current==='day'?.44:.39,.005);
    {
      firmament.position.copy(camera.position);
      firmament.quaternion.copy(camera.quaternion);
      firmament.translateZ(-94);
      firmament.scale.setScalar(span);
      orb.position.set(.285*aspect,.404,.005);
    }
  }
  return {update,reset:()=>{apply('day');minute=-1;}};
}

function equipment(actor,assets,{group,box}) {
  const parcel=group(actor.torso,0,1.23,.65), brass=assets.solid('#ffcf72');
  box(parcel,assets.darkOak,0,0,0,.96,.66,.62);
  box(parcel,assets.oak,0,-.07,.025,.88,.39,.63);
  box(parcel,assets.plank,0,.21,0,.98,.18,.66);
  box(parcel,brass,0,.06,.36,.17,.19,.05);
  const hand=group(actor.arms[1],.08,-.52,.04);
  const handle=assets.solid('#99582c'),iron=assets.solid('#d6eddd');
  const hoe=group(hand), lens=group(hand), pencil=group(hand);
  box(hoe,handle,0,0,.24,.09,.09,1.12);
  box(hoe,iron,0,.12,.78,.37,.38,.09);
  box(lens,handle,0,0,.13,.08,.08,.42);
  box(lens,brass,0,0,.56,.5,.09,.5);
  box(lens,assets.solid('#b3eff4'),0,0,.56,.38,.11,.38);
  box(pencil,brass,0,0,.14,.13,.13,.87);
  box(pencil,assets.darkOak,0,0,.63,.085,.085,.14);
  function show(job) {
    const op=job?.operation;
    parcel.visible=op==='copy' && (job.stage==='working'||(job.stage==='returning'&&job.carrying));
    hand.visible=job?.stage==='working';
    hoe.visible=op==='create'; pencil.visible=op==='modify';
    lens.visible=op==='read'||op==='search';
    if(parcel.visible) for(const arm of actor.arms) arm.rotation.x=-1.05;
  }
  show(null);
  return show;
}

// Keep a stack of completed waypoints. On interruption walk back to the
// common fork before joining the new route, even from halfway along a leg.
function walker(actor,start) {
  const point=actor.root.position;
  point.set(start[0],.034,start[1]);
  const trail=[start];
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
  function advance(route,time,dt,reduced,facing,mood='idle',pace=3.55) {
    let budget=reduced?Infinity:dt*pace, angle=facing, moving=false;
    while(true) {
      const depth=trail.length;
      const outbound=depth<=route.length && trail.every((p,i)=>same(p,route[i]));
      const target=trail[depth-(outbound?1:2)];
      const dx=target[0]-point.x, dz=target[1]-point.z, distance=hypot(dx,dz);
      if(distance>budget) {
        point.x+=dx*budget/distance;
        point.z+=dz*budget/distance;
        angle=atan2(dx,dz); moving=true;
        break;
      }
      point.x=target[0]; point.z=target[1]; budget-=distance;
      if(!outbound) trail.pop();
      else if(depth<route.length) trail.push(route[depth]);
      else break;
    }
    pose(actor,{time,dt,speed:moving?pace:0,mood:moving?'idle':mood,rotation:angle,reduced});
    return !moving;
  }
  return advance;
}

function landscape(world,assets,shape,onReached) {
  const {group}=shape, {texture,solid}=assets;
  const paint={
    cedar:texture([166,93,46],'bark',145), rail:texture([189,128,72],'oak',88),
    soil:texture([144,90,55],'soil',53), sand:texture([196,157,95],'soil',62),
    jade:texture([51,136,91],'foliage',223), signal:new T.MeshBasicMaterial(),
    roofs:[[162,77,52],[57,103,100],[104,93,125],[134,92,51]].map((rgb,i)=>texture(rgb,'roof',151+i)),
  };
  assets.resources.add(paint.signal);
  const root=group(world.scene), land=group(root), beds=group(root), residents=group(root);
  const clock=outdoorClock(root,world,assets,shape);
  const baseHits=world.hits, baseAnchors=world.anchors;
  const actor=world.visitor, equip=equipment(actor,assets,shape);
  const home=[0,3.3], homeRoute=[home,porch];
  const reported=new Set();
  let walk, neighbors=[], layoutKey, fieldKey, map, garden, plan, walking=false;
  function clear(container) {
    container.traverse(obj=>{if(obj.isInstancedMesh) obj.dispose();});
    container.clear();
  }
  function configure(env) {
    root.visible=!!env;
    world.meadow.visible=!env;
    if(!env) {
      clock.reset(); world.hits=baseHits; world.anchors=baseAnchors;
      world.scene.fog.near=26; world.scene.fog.far=64;
      world.clouds.position.y=0;
      walking=false; equip(null);
      return;
    }
    world.scene.fog.near=36; world.scene.fog.far=58;
    world.clouds.position.y=-2.65;
    const key=JSON.stringify([env.agent.id,env.agents.map(a=>[a.id,a.zone_id]),env.nodes,env.plots.map(p=>p.slot)]);
    const currentPlot=env.job?.stage==='working' ? env.job.plot_id : null;
    const nextFields=JSON.stringify([env.plots,currentPlot]);
    if(key!==layoutKey) {
      clear(land); clear(residents);
      plan=villagePlan(env);
      map=buildVillage(land,plan,assets,shape,paint);
      neighbors=plan.peers.map(({peer,x,z,route},i)=>{
        const start=[x,z+1.83], id=`agent:${peer.id}`;
        const v=villager(residents,x,0,start[1],assets,shape);
        v.root.scale.setScalar(.73); v.target.userData.id=id;
        map.hits.push(v.target);
        const end=route.at(-1), outside=peer.zone_id!==env.agent.zone_id;
        const greet=outside?[x,z+1.67]:[x+.23*Math.sign(x),z+2.05];
        const facing=atan2(greet[0]-end[0],greet[1]-end[1]);
        const stroll=outside?[x,z+3.25]:[x-Math.sign(x)*1.68,z+2.05];
        return {peer,v,walk:walker(v,start),route:[home,...route],facing,
          wait:[start],visit:[start,greet],stroll:[start,stroll],offset:i*5.27};
      });
      layoutKey=key;
    }
    if(nextFields!==fieldKey) {
      clear(beds);
      garden=fields(beds,(env.plots||[]).map(p=>({...p,working:p.id===currentPlot})),assets,shape,paint);
      fieldKey=nextFields;
    }
    world.hits=[...baseHits,...map.hits,...garden.hits];
    world.anchors={...baseAnchors,...map.anchors,...garden.anchors,[`agent:${env.agent.id}`]:actor.facial};
  }
  function tick(env,time,dt,reduced) {
    const {job}=env, stage=job?.stage;
    const peer=neighbors.find(n=>n.peer.id===job?.peer_id);
    let ready=true;
    for(const n of neighbors) {
      const meeting=n===peer && stage==='meeting';
      const stroll=!job && !reduced && (time+n.offset)%18>12;
      const stopped=n.walk(meeting?n.visit:stroll?n.stroll:n.wait,time+n.offset,dt,reduced,
        meeting?n.facing+PI:.19,meeting?'interacting':'idle',1.3);
      if(meeting) ready=stopped;
    }
    const plot=garden.routes.get(job?.plot_id);
    const gateStop=plan.gateStop, gateRoute=[...homeRoute,junction,gateStop];
    const crossing=walking && Math.abs(actor.root.position.x)<1.6 && actor.root.position.z>gateStop[1]-.3;
    const open=env.gateOpen || (crossing && job?.operation==='ask');
    if(stage==='gate') paint.signal.color.set('#ffcb44');
    else paint.signal.color.copy(garden.signal);
    map.hinge.rotation.y=lerp(map.hinge.rotation.y,open?-1.54:0,reduced?1:damping(dt,10));
    if(!job&&!walking) return false;
    if(!walking) {
      walk=walker(actor,home);
      walking=true;
    }
    let route=job?homeRoute:[home], facing=.22, mood='idle';
    if(stage==='gate') {route=gateRoute;facing=0;}
    if(stage==='travel'||stage==='working') {
      route=plot?[home,...plot]:gateRoute; facing=0;
      if(stage==='working') mood='working';
    }
    if(stage==='meeting') {
      route=peer?.route||gateRoute; facing=peer?.facing??0; mood='interacting';
    }
    if(stage==='celebrating'&&job.success!==false) mood='celebrating';
    const stopped=walk(route,time,dt,reduced,facing,mood);
    equip(job);
    walking=!!job||!stopped;
    actor.root.visible=walking;
    world.frontDoor.hinge.rotation.y=-1.52*clamp((4.08-actor.root.position.z)*1.5);
    if(stopped && ready && ['gate','travel','meeting','returning'].includes(stage)) {
      const key=JSON.stringify([job.id,stage]);
      if(!reported.has(key)) {
        reported.add(key);
        onReached?.(job.id,stage);
      }
    }
    return true;
  }
  return {configure,tick,clock,get extent(){return plan?.extent??14;}};
}

export function createScene(canvas, {onHover, onSelect, onArrive, onArrivalMessage, onFrame, onReached} = {}) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NoToneMapping;
  const assets=makeAssets(), shape=createShapes(assets);
  const world=exterior(assets,shape), inside=interior(assets,shape);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,116);
  const position=new T.Vector3(), projected=new T.Vector3(), ray=new T.Raycaster();
  const pointer=new T.Vector2(), lean=new T.Vector2();
  const worldTarget=new T.Vector3(-.48,3.94,.0), worldEye=new T.Vector3(10.5,6.1,22.5);
  const houseTarget=new T.Vector3(-.03,1.52,.15), houseEye=new T.Vector3(4.8,9.4,20.8);
  const focus=new T.Vector3(), eyeDelta=new T.Vector3();
  let state={view:'world',panel:null,tool:null,mood:'idle',event:null,unread:false,reducedMotion:false};
  let view='world', journey=null, frame=0, hovered=null, time=0, lastTime=null;
  let eventId=null,eventTime=0,delivered=false;
  let moodStarted=0, chatShift=0;
  let width=1,height=1,aspect=1;
  let pointerDown=null, village=null;
  const orbit={yaw:.16,pitch:.54,zoom:1};
  const canOrbit=()=>state.environment && view==='world' && !journey && !state.panel;
  function resize() {
    width = Math.max(1,canvas.clientWidth);
    height = Math.max(1,canvas.clientHeight);
    aspect = width/height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width,height,false);
  }
  resize();
  const sizeObserver=new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  function refreshHover(id) {
    if (hovered===id) return;
    hovered=id;
    canvas.style.cursor=id ? 'pointer' : '';
    onHover?.(id);
  }
  function pickAt(e) {
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width*2-1, y=1-(e.clientY-rect.top)/rect.height*2;
    pointer.set(clamp(x,-1,1),clamp(y,-1,1));
    if(journey || state.panel && state.panel!=='chat') return null;
    const candidates=view==='world' ? world.visitor.root.visible ? [...world.hits,world.visitor.target] : world.hits : inside.hits;
    ray.setFromCamera(pointer,camera);
    return ray.intersectObjects(candidates,false)[0]?.object.userData.id || null;
  }
  function move(e) {
    const p=pointerDown;
    if(p?.active && p.id===e.pointerId && canOrbit()) {
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(p.drag || hypot(dx,dy)>5) {
        p.drag=true;
        orbit.yaw=clamp(p.yaw-dx*.004,-.59,.59);
        orbit.pitch=clamp(p.pitch+dy*.003,.32,.68);
        refreshHover(null); canvas.style.cursor='grabbing';
        return;
      }
    }
    refreshHover(pickAt(e));
  }
  function leave() { pointer.set(0,0); refreshHover(null); }
  function down(e) {
    if(e.button!==0) return;
    pointerDown={x:e.clientX,y:e.clientY,id:e.pointerId,active:canOrbit(),yaw:orbit.yaw,pitch:orbit.pitch};
    if(pointerDown.active) canvas.setPointerCapture?.(e.pointerId);
  }
  function up(e) {
    if(pointerDown?.id!==e.pointerId) return;
    pointerDown.active=false;
    if(pointerDown.drag) canvas.style.cursor='';
  }
  function wheel(e) {
    if(!canOrbit() || e.ctrlKey) return;
    e.preventDefault();
    orbit.zoom=clamp(orbit.zoom*Math.exp(clamp(e.deltaY*(e.deltaMode?.025:.001),-.3,.3)),.63,1.48);
    refreshHover(null);
  }
  function click(e) {
    if(pointerDown && (pointerDown.drag || hypot(e.clientX-pointerDown.x,e.clientY-pointerDown.y)>10)) return;
    const id=pickAt(e);
    if(id) onSelect?.(id);
  }
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerleave',leave);
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointerup',up);
  canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('wheel',wheel,{passive:false});
  canvas.addEventListener('click',click);
  function setState(next) {
    if (next.mood!==state.mood) moodStarted=time;
    state={...state,...next};
    if('environment' in next) {
      if(!state.environment?.agent) state.environment=null;
      if(state.environment && !village) village=landscape(world,assets,shape,onReached);
      village?.configure(state.environment);
      if(state.environment?.job) {eventTime=0;eventId=null;delivered=false;}
    }
    if(state.panel || state.view!==view) refreshHover(null);
    if(state.view!==view && journey?.to!==state.view) journey={from:view,to:state.view,start:time,swapped:false};
    if(journey && !journey.swapped && state.view===view && journey.to!==view) journey=null;
  }
  function project(id) {
    const stage=view==='world'?world:inside;
    if(view==='world' && (id==='bubble'||id==='villager') && !world.visitor.root.visible) return null;
    const source=stage.anchors[id];
    if(!source) return null;
    projected.setFromMatrixPosition(source.matrixWorld).project(camera);
    if (projected.z < -1 || projected.z > 1) return null;
    return {x:(projected.x+1)*width*.5,y:(1-projected.y)*height*.5};
  }
  function updateWorld(dt,walking) {
    world.outline.visible=hovered==='house';
    world.clouds.position.x=state.reducedMotion?0:sin(time*.07)*1.38;
    for(let i=0;i<world.flames.length;i++) world.flames[i].scale.y=.13*(state.reducedMotion?1:.94+.10*sin(time*8.1+i*2));
    if(walking) return;
    const activeId=state.event?.id ?? null;
    if (activeId!==null && activeId!==eventId) {
      eventId=activeId;
      eventTime=0;
      delivered=false;
    }
    if(activeId!==null) eventTime=state.reducedMotion ? 3.8 : Math.min(eventTime+dt,3.8);
    else eventTime=state.reducedMotion ? 0 : Math.max(0,Math.min(eventTime,2.41)-dt*1.35);
    if(activeId===null && eventTime===0) {eventId=null; delivered=false;}
    const emergence=smooth((eventTime-.29)/1.63);
    const rotate=smooth((eventTime-1.85)/.57);
    const outside=world.visitor;
    outside.root.visible=eventTime>.21;
    outside.root.position.set(lerp(0,.84,emergence),.034,lerp(2.73,5.87,emergence));
    const doorOpen=smooth(eventTime/.40)*(1-smooth((eventTime-1.25)/.65));
    const entering=journey?.to==='house' ? smooth((time-journey.start)/.39) : 0;
    world.frontDoor.hinge.rotation.y=-Math.max(doorOpen,entering)*1.58;
    const speed = state.reducedMotion || emergence>=1 || emergence<=0 ? 0 : activeId!==null ? 1.65 : 1.85;
    pose(outside,{time,dt,speed,mood:rotate===1 && eventTime<3.42?'interacting':'idle',rotation:lerp(activeId!==null?.23:-2.82,.36,rotate),reduced:state.reducedMotion});
    if (activeId!==null && !delivered && eventTime>=2.41 && !journey) {
      delivered=true;
      onArrivalMessage?.(activeId);
    }
  }
  function updateInside(dt) {
    const v=inside.twin;
    const reduced=state.reducedMotion;
    const mood=state.mood;
    const registryId=state.tool==='memory'?'memory-tool':state.tool;
    const working=mood==='working';
    const idle=mood==='idle' && !state.panel;
    const stroll=idle&&!reduced?smooth((time%22-9.4)/2.2)*(1-smooth((time%22-15.8)/2.5)):0;
    let tx=working?(inside.toolX[registryId]??.6):stroll*.72;
    let tz=working?-1.98:.91-stroll*.49;
    if(working && v.root.position.z>-.50) tx*=.20;
    if(!working && abs(v.root.position.x)>2.15) tz=-.95;
    const vx=tx-v.root.position.x, vz=tz-v.root.position.z;
    const remaining=hypot(vx,vz);
    const step=reduced?1:Math.min(1,dt*2.57/Math.max(remaining,.16));
    v.root.position.x+=vx*step;
    v.root.position.z+=vz*step;
    v.root.position.y=.414;
    const speed=remaining>.15&&!reduced?2.1:0;
    const cameraAngle=atan2(camera.position.x-v.root.position.x,camera.position.z-v.root.position.z);
    const rotation=speed?atan2(vx,vz):working?PI-.08:cameraAngle+(idle?.085*sin(time*.72):0);
    const elapsed=time-moodStarted;
    const playingMood=mood==='interacting'&&elapsed>1.24||mood==='celebrating'&&elapsed>1.16?'idle':mood;
    const glance=idle?smooth((time%11-4.2)/.55)*(1-smooth((time%11-5.7)/.82))*.26:0;
    pose(v,{time:mood==='interacting'||mood==='celebrating'?elapsed:time,dt,speed,mood:playingMood,rotation,reduced,look:glance});
    const damp=reduced?1:damping(dt,10.5);
    inside.memory.lid.rotation.x=lerp(inside.memory.lid.rotation.x,state.panel==='memory'?-1.14:0,damp);
    inside.artifact.lid.rotation.x=lerp(inside.artifact.lid.rotation.x,state.panel==='artifacts'?-1.14:0,damp);
    inside.artifact.glint.visible=state.unread&&(reduced||sin(time*4.2)>.01);
    inside.exitDoor.hinge.rotation.y=lerp(inside.exitDoor.hinge.rotation.y,journey?.to==='world'?-1.37:hovered==='door'?-.14:0,damp);
    for(let i=0;i<inside.frameHighlights.length;i++) inside.frameHighlights[i].visible=hovered===toolIds[i]||registryId===toolIds[i]&&(state.panel==='tool'||working);
    for(let i=0;i<inside.flames.length;i++) inside.flames[i].scale.y=.13*(reduced?1:.92+.11*sin(time*7.7+i*1.7));
  }
  function animate(now) {
    frame=requestAnimationFrame(animate);
    const dt=lastTime===null?1/60:clamp((now-lastTime)/1000,0,.075);
    lastTime=now;
    time+=dt;
    let travel=0, arrived=null;
    if(journey) {
      const progress=state.reducedMotion?1:clamp((time-journey.start)/.91);
      if(progress>=.51&&!journey.swapped) {view=journey.to;journey.swapped=true;}
      travel=progress<.51?smooth(progress/.51):.50*(1-smooth((progress-.51)/.49));
      if(progress===1) {arrived=view;journey=null;travel=0;}
    }
    const isWorld=view==='world';
    const flanking=state.panel==='chat'&&!isWorld&&aspect>1.1 ? Math.min(3.2,aspect*1.67) : 0;
    chatShift=lerp(chatShift,flanking,state.reducedMotion?1:damping(dt,8.1));
    if(state.reducedMotion) lean.set(0,0);
    else lean.lerp(pointer,damping(dt,2.25));
    focus.copy(isWorld?worldTarget:houseTarget);
    eyeDelta.copy(isWorld?worldEye:houseEye);
    focus.x+=isWorld?lean.x*.28:lean.x*.16+chatShift;
    focus.y+=lean.y*.15;
    eyeDelta.x+=lean.x*(isWorld?.62:.21);
    eyeDelta.y+=lean.y*(isWorld?.29:.17);
    const extended=isWorld && state.environment;
    if(extended) {
      const {yaw,pitch}=orbit;
      focus.set(0,1.35,3.2);
      eyeDelta.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(31);
    }
    if(travel) focus.lerp(position.set(isWorld?0:-3.82,isWorld?1.12:1.69,isWorld?2.96:2.7),travel*(isWorld?.68:.53));
    const villageSpan=extended?Math.min(36,Math.max(21,(village.extent*2+2.7)/Math.max(.86,aspect))*orbit.zoom):0;
    if(extended) {
      const distance=Math.max(36,villageSpan/(2*Math.tan(orbit.pitch))+5);
      eyeDelta.setLength(distance);
      camera.far=Math.max(116,distance+55);
      world.scene.fog.near=eyeDelta.length()+4;
      world.scene.fog.far=eyeDelta.length()+28;
    }
    const span=(villageSpan || (isWorld?Math.max(15.95,11.6/aspect):Math.max(10.60,12.2/aspect)))*(1-.36*travel);
    camera.left=-span*aspect/2;
    camera.right=span*aspect/2;
    camera.top=span/2;
    camera.bottom=-span/2;
    camera.position.copy(focus).add(eyeDelta);
    camera.lookAt(focus);
    camera.updateProjectionMatrix();
    const stage=isWorld?world:inside;
    const walking=state.environment && village.tick(state.environment,time,dt,state.reducedMotion);
    if(state.environment) village.clock.update(state.environment.clock,camera,span,aspect,dt,state.reducedMotion);
    if(isWorld) updateWorld(dt,walking);
    else {
      updateInside(dt);
      if(state.environment) inside.syncBackdrop(world);
      renderer.render(inside.backdrop,camera);
      renderer.autoClear=false;
    }
    renderer.render(stage.scene,camera);
    renderer.autoClear=true;
    if(arrived) onArrive?.(arrived);
    onFrame?.();
  }
  frame=requestAnimationFrame(animate);
  return {setState,project,destroy() {
    cancelAnimationFrame(frame);
    sizeObserver.disconnect();
    canvas.removeEventListener('pointermove',move);
    canvas.removeEventListener('pointerleave',leave);
    canvas.removeEventListener('pointerdown',down);
    canvas.removeEventListener('pointerup',up);
    canvas.removeEventListener('pointercancel',up);
    canvas.removeEventListener('wheel',wheel);
    canvas.removeEventListener('click',click);
    canvas.style.cursor='';
    for(const scene of [world.scene,inside.scene,inside.backdrop]) scene.traverse((object)=>{if(object.isInstancedMesh) object.dispose();});
    for(const resource of assets.resources) resource.dispose();
    renderer.dispose();
  }};
}
