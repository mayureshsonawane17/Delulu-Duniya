import * as THREE from 'three';
import './style.css';
import { MOVEMENT_CONFIG as MOVE } from './player/config.js';
import { PlayerCharacter } from './player/PlayerCharacter.js';
import { createCharacterLoadingUI } from './player/characterLoadingUI.js';

const $ = (id) => document.getElementById(id);
const container = $('game');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8c3cf);
scene.fog = new THREE.Fog(0xa8c3cf, 95, 310);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 500);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// Balanced browser-friendly lighting.
scene.add(new THREE.HemisphereLight(0xdceeff, 0x58635c, 1.65));
const sun = new THREE.DirectionalLight(0xffedcf, 2.0);
sun.position.set(-55, 90, 35);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -100; sun.shadow.camera.right = 100;
sun.shadow.camera.top = 100; sun.shadow.camera.bottom = -100;
sun.shadow.bias = -0.0002;
scene.add(sun);

// Materials and helpers.
const mat = (color, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const groundMat = mat(0x68746f);
const roadMat = mat(0x30383d, 0.95);
const sidewalkMat = mat(0x929b97);
const lineMat = mat(0xd7d2b8);
const glassMats = [mat(0x49616a, .3, .35), mat(0x5e747b, .28, .4), mat(0x394f5c, .35, .3)];
const concreteMats = [mat(0xb5b3aa), mat(0x9a9d99), mat(0xc2b9a7), mat(0x777f80), mat(0xb3c0bd)];
const darkMat = mat(0x27343a);
const greenMat = mat(0x426b4f);
const trunkMat = mat(0x66503d);
const whiteMat = mat(0xe6e2d7);
const buildingColliders = [];
const buildingMeshes = []; // cached for the camera obstruction raycast (avoids filtering scene.children every frame)
const clock = new THREE.Clock();

function box(name, x, y, z, sx, sy, sz, material, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.name = name; mesh.position.set(x, y, z);
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  scene.add(mesh); return mesh;
}
function addCollider(x, z, sx, sz) { buildingColliders.push({ minX: x-sx/2, maxX: x+sx/2, minZ: z-sz/2, maxZ: z+sz/2 }); }

const floor = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), groundMat);
floor.rotation.x = -Math.PI/2; floor.position.y = -0.08; floor.receiveShadow = true; scene.add(floor);

// Road network: broad crossing streets, sidewalks, dashed lane markings.
function road(x,z,w,d) {
  box('road', x, .005, z, w, .08, d, roadMat, false, true);
  const horizontal = w > d;
  if (horizontal) {
    for (let px=x-w/2+5; px<x+w/2-4; px+=10) box('lane-dash', px,.052,z,4,.015,.16,lineMat,false,false);
    box('sidewalk',x,.10,z-d/2-1.5,w,.22,2.4,sidewalkMat,false,true);
    box('sidewalk',x,.10,z+d/2+1.5,w,.22,2.4,sidewalkMat,false,true);
  } else {
    for (let pz=z-d/2+5; pz<z+d/2-4; pz+=10) box('lane-dash',x,.052,pz,.16,.015,4,lineMat,false,false);
    box('sidewalk',x-w/2-1.5,.10,z,2.4,.22,d,sidewalkMat,false,true);
    box('sidewalk',x+w/2+1.5,.10,z,2.4,.22,d,sidewalkMat,false,true);
  }
}
road(0,0,250,13);
road(0,-62,250,12);
road(0,62,250,12);
road(-72,0,12,250);
road(72,0,12,250);
road(0,-124,250,12);
road(0,124,250,12);

// Building generator with glass bands, roof equipment and lit window grids.
function createBuilding(x,z,w,d,h,index) {
  const baseMat = concreteMats[index % concreteMats.length];
  const body = box('building',x,h/2+.18,z,w,h,d,baseMat,true,true);
  buildingMeshes.push(body);
  addCollider(x,z,w*.88,d*.88);
  // Repeated window panels on street-facing facades.
  const floors = Math.max(2, Math.floor(h/3.4));
  const colsX = Math.max(2, Math.floor(w/2.8));
  const colsZ = Math.max(2, Math.floor(d/2.8));
  for (let f=0; f<floors; f++) {
    const y = 1.5 + f*3.2;
    if (y > h-1) break;
    for (let c=0;c<colsX;c++) {
      const px=x-w/2+(c+.5)*w/colsX;
      box('window',px,y,z-d/2-.025,.95,1.55,.045,glassMats[(c+index)%glassMats.length],false,false);
      box('window',px,y,z+d/2+.025,.95,1.55,.045,glassMats[(c+index+1)%glassMats.length],false,false);
    }
    for (let c=0;c<colsZ;c++) {
      const pz=z-d/2+(c+.5)*d/colsZ;
      box('window',x-w/2-.025,y,pz,.045,1.55,.95,glassMats[(c+index)%glassMats.length],false,false);
      box('window',x+w/2+.025,y,pz,.045,1.55,.95,glassMats[(c+index+1)%glassMats.length],false,false);
    }
  }
  // Roof cap and small mechanical units.
  box('roof-cap',x,h+.28,z,w*.92,.25,d*.92,darkMat,false,true);
  if (h>15) {
    box('roof-unit',x+w*.2,h+.9,z-d*.15,w*.18,1.1,d*.18,mat(0x687477),false,false);
    box('roof-unit',x-w*.2,h+.65,z+d*.15,w*.12,.65,d*.14,mat(0x788181),false,false);
  }
  return body;
}

// Dense but bounded first city district. Road corridors stay clear for exploration.
const blocks = [
  [-38,-38], [38,-38], [-38,38], [38,38],
  [-108,-38], [108,-38], [-108,38], [108,38],
  [-38,-100], [38,-100], [-38,100], [38,100],
  [-108,-100], [108,-100], [-108,100], [108,100]
];
blocks.forEach(([cx,cz], bi) => {
  const count = 2 + (bi%3);
  for(let i=0;i<count;i++) {
    const offsetX = (i-(count-1)/2)*12;
    const w = 9 + (i%2)*2;
    const d = 9 + ((i+1)%2)*2;
    const h = 13 + ((bi*7+i*11)%8)*3.1;
    createBuilding(cx+offsetX,cz,w,d,h,bi+i);
  }
});

// Landmark: central plaza with fountain, benches and planted beds.
const plazaMat = mat(0x9b9f98);
box('plaza',0,.04,0,36,.12,29,plazaMat,false,true);
const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2,4.6,.55,32), mat(0x687b7d));
fountainBase.position.set(0,.35,0); fountainBase.castShadow=true; fountainBase.receiveShadow=true; scene.add(fountainBase);
const water = new THREE.Mesh(new THREE.CylinderGeometry(3.75,3.75,.12,32), new THREE.MeshStandardMaterial({color:0x4e9da6,roughness:.22,metalness:.2}));
water.position.set(0,.68,0); scene.add(water);
const fountainCore = new THREE.Mesh(new THREE.CylinderGeometry(.35,.55,1.5,16),mat(0xabb8b5));
fountainCore.position.set(0,1.35,0); fountainCore.castShadow=true; scene.add(fountainCore);

// Benches and planters.
for (const [x,z] of [[-12,-9],[12,-9],[-12,9],[12,9]]) {
  box('planter',x,.45,z,4,.8,3,mat(0x596b5e),false,true);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.18,.25,2.8,8),trunkMat);
  trunk.position.set(x,2,z); trunk.castShadow=true; scene.add(trunk);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.8,10,8),greenMat);
  crown.position.set(x,3.9,z); crown.castShadow=true; scene.add(crown);
}
for (const [x,z] of [[-8,-16],[8,-16],[-8,16],[8,16]]) {
  box('bench-seat',x,.65,z,3,.18,.7,mat(0x795e43),false,true);
  box('bench-back',x,1.15,z+.28,3,.9,.15,mat(0x795e43),false,true);
}

// Street trees and lamp posts along selected sidewalks.
function tree(x,z,scale=1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.16*scale,.22*scale,2.5*scale,7),trunkMat);
  trunk.position.set(x,1.25*scale,z); trunk.castShadow=true; scene.add(trunk);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25*scale,1),greenMat);
  crown.position.set(x,3*scale,z); crown.castShadow=true; scene.add(crown);
}
function lamp(x,z) {
  box('lamp-post',x,3.1,z,.13,6.2,.13,darkMat,false,false);
  box('lamp-arm',x+.55,6.05,z,1.2,.12,.12,darkMat,false,false);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.23,8,8), new THREE.MeshBasicMaterial({color:0xffe4a5}));
  bulb.position.set(x+1.05,5.95,z); scene.add(bulb);
}
for(let p=-112;p<=112;p+=28) {
  if(Math.abs(p)>18) { tree(p,-11,.85); tree(p,11,.85); lamp(p+5,-9); lamp(p+5,9); }
  if(Math.abs(p)>18) { tree(-11,p,.85); tree(11,p,.85); }
}

// Street-level storefronts and signs around plaza.
function sign(text,x,y,z,color=0x83e0c0) {
  const canvas = document.createElement('canvas'); canvas.width=512; canvas.height=128;
  const ctx=canvas.getContext('2d'); ctx.fillStyle='#14252b'; ctx.fillRect(0,0,512,128);
  ctx.strokeStyle='#83e0c0'; ctx.lineWidth=5; ctx.strokeRect(5,5,502,118);
  ctx.fillStyle='#f1f7f4'; ctx.font='bold 48px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(text,256,66);
  const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(8,2),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
  m.position.set(x,y,z); scene.add(m);
}
sign('CITY PLAZA',0,5.2,-14);
sign('GARAGE',-30,4,-18);
sign('RACE HUB',30,4,-18);

// A parked decorative car: simple low-poly silhouette, not yet drivable.
function createDisplayCar(x,z,color=0x9c3d36) {
  const carMat=mat(color,.36,.35);
  const group=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(4.2,.75,2),carMat); body.position.y=.9; body.castShadow=true; group.add(body);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(2.2,.85,1.65),mat(0x334a55,.25,.35)); cabin.position.set(-.25,1.62,0); cabin.castShadow=true; group.add(cabin);
  for(const wx of [-1.35,1.35]) for(const wz of [-1,1]) {
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.28,12),mat(0x171a1b));
    wheel.rotation.x=Math.PI/2; wheel.position.set(wx,.48,wz); group.add(wheel);
  }
  group.position.set(x,0,z); scene.add(group);
  return group;
}
createDisplayCar(-21,4,0x8c3434); createDisplayCar(21,4,0x2d657b);

// Player: `player` is the physics root (position + yaw). The visible character
// (placeholder first, then the GLB) lives under it — see src/player/PlayerCharacter.js.
const player = new THREE.Group();
player.position.set(0,0,23); scene.add(player);
const character = new PlayerCharacter(player, { onStatus: createCharacterLoadingUI((msg) => showToast(msg)) });
if (import.meta.env?.DEV) window.__character = character; // dev console helper: __character.state

// Movement and collision: vertical gravity + AABB building collision + ground plane.
const keysDown = new Set();
const defaults = {forward:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',sprint:'ShiftLeft',jump:'Space',camera:'KeyV',interact:'KeyE'};
let keybinds = {...defaults};
let velocityY=0, grounded=true, cameraMode='third';
let yaw=0, pitch=-0.12, sensitivity=1, pointerLocked=false;
let moveSpeed=0;        // intended horizontal speed (ramps walk -> run -> sprint)
let horizontalSpeed=0;  // speed actually travelled (drops when blocked by a wall); drives animation
const animInput = { grounded: true, velocityY: 0, speed: 0 };
const playerRadius=.48, playerHeight=2.45;
const direction=new THREE.Vector3(), moveDir=new THREE.Vector3();
const cameraTarget=new THREE.Vector3();
const cameraDesired=new THREE.Vector3();
const raycaster=new THREE.Raycaster();
const forwardVec=new THREE.Vector3(), rightVec=new THREE.Vector3();

function collidesAt(x,z) {
  for(const b of buildingColliders) {
    const cx=Math.max(b.minX,Math.min(x,b.maxX));
    const cz=Math.max(b.minZ,Math.min(z,b.maxZ));
    const dx=x-cx, dz=z-cz;
    if(dx*dx+dz*dz < playerRadius*playerRadius) return true;
  }
  return false;
}
function moveWithCollision(dx,dz) {
  const nx=player.position.x+dx;
  if(!collidesAt(nx,player.position.z)) player.position.x=nx;
  const nz=player.position.z+dz;
  if(!collidesAt(player.position.x,nz)) player.position.z=nz;
  // Keep the playable prototype inside its initial district.
  player.position.x=THREE.MathUtils.clamp(player.position.x,-137,137);
  player.position.z=THREE.MathUtils.clamp(player.position.z,-137,137);
}

function updateCamera(dt) {
  const eyeY=1.72;
  const lookDir=new THREE.Vector3(
    Math.sin(yaw)*Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw)*Math.cos(pitch)
  );
  cameraTarget.set(player.position.x,player.position.y+eyeY,player.position.z);
  if(cameraMode==='first') {
    camera.position.lerp(cameraTarget,1-Math.exp(-18*dt));
    camera.position.copy(cameraTarget);
    camera.lookAt(cameraTarget.clone().add(lookDir.multiplyScalar(10)));
  } else {
    const back=new THREE.Vector3(-Math.sin(yaw),0,Math.cos(yaw));
    cameraDesired.copy(cameraTarget).addScaledVector(back,6.2).add(new THREE.Vector3(0,2.15,0));
    // Camera obstruction check: shorten camera arm if a building is between player and camera.
    const rayDir=cameraDesired.clone().sub(cameraTarget);
    const rayLen=rayDir.length(); rayDir.normalize();
    raycaster.set(cameraTarget,rayDir); raycaster.far=rayLen;
    const hits=raycaster.intersectObjects(buildingMeshes,false);
    if(hits.length) cameraDesired.copy(cameraTarget).addScaledVector(rayDir,Math.max(1,hits[0].distance-.35));
    camera.position.lerp(cameraDesired,1-Math.exp(-10*dt));
    camera.lookAt(cameraTarget.x, cameraTarget.y+.1, cameraTarget.z);
  }
}

function showToast(message) {
  const t=$('toast'); t.textContent=message; t.classList.remove('hidden');
  clearTimeout(showToast.timer); showToast.timer=setTimeout(()=>t.classList.add('hidden'),1800);
}
function updateHUD() {
  $('cameraLabel').textContent=cameraMode==='third'?'THIRD-PERSON VIEW':'FIRST-PERSON VIEW';
  $('cameraToggle').textContent=cameraMode==='third'?'THIRD PERSON':'FIRST PERSON';
  $('crosshair').classList.toggle('visible',cameraMode==='first' && pointerLocked);
  $('bottomHint').textContent=pointerLocked?'Explore the city · Press V to switch camera':'Click the world to capture mouse · Explore the city';
}
function setCamera(mode) { cameraMode=mode; character.setFirstPersonView(mode==='first'); updateHUD(); }
function toggleCamera(){ setCamera(cameraMode==='third'?'first':'third'); showToast(cameraMode==='third'?'Third-person camera':'First-person camera'); }

renderer.domElement.addEventListener('click',()=> {
  if(!$('settings').classList.contains('hidden')) return;
  if(!pointerLocked) renderer.domElement.requestPointerLock?.();
});
document.addEventListener('pointerlockchange',()=> {
  pointerLocked=document.pointerLockElement===renderer.domElement;
  updateHUD();
});
document.addEventListener('mousemove',(e)=>{
  if(!pointerLocked || !$('settings').classList.contains('hidden')) return;
  yaw-=e.movementX*0.0022*sensitivity;
  pitch-=e.movementY*0.0018*sensitivity;
  pitch=THREE.MathUtils.clamp(pitch,-1.05,.75);
});
document.addEventListener('keydown',(e)=>{
  if(e.code==='Escape') return;
  if(document.activeElement?.tagName==='INPUT') return;
  keysDown.add(e.code);
  if(e.code===keybinds.camera) toggleCamera();
  if(e.code===keybinds.jump && grounded) { velocityY=7.2; grounded=false; }
});
document.addEventListener('keyup',(e)=>keysDown.delete(e.code));
window.addEventListener('blur',()=>keysDown.clear());

// Shortest-path angle smoothing (plain lerp on angles spins the long way round at the ±π seam).
function dampAngle(current, target, sharpness, dt) {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + delta * (1 - Math.exp(-sharpness * dt));
}

function updatePlayer(dt) {
  const forward=keysDown.has(keybinds.forward), back=keysDown.has(keybinds.back);
  const left=keysDown.has(keybinds.left), right=keysDown.has(keybinds.right);
  const sprint=keysDown.has(keybinds.sprint);
  const inputX=(right?1:0)-(left?1:0), inputZ=(forward?1:0)-(back?1:0);
  moveDir.set(inputX,0,inputZ);
  const startX=player.position.x, startZ=player.position.z;
  const hasInput=moveDir.lengthSq()>0;
  if(hasInput) {
    moveDir.normalize();
    // Speed ramps from a walk up to run (or sprint), so each gait is reached naturally.
    const target=sprint?MOVE.sprintSpeed:MOVE.runSpeed;
    if(moveSpeed<MOVE.startSpeed) moveSpeed=MOVE.startSpeed;
    if(moveSpeed<target) moveSpeed=Math.min(target,moveSpeed+MOVE.acceleration*dt);
    else moveSpeed=Math.max(target,moveSpeed-MOVE.sprintRelease*dt);
    const sin=Math.sin(yaw), cos=Math.cos(yaw);
    const dx=(moveDir.x*cos + moveDir.z*sin)*moveSpeed*dt;
    const dz=(moveDir.x*sin - moveDir.z*cos)*moveSpeed*dt;
    moveWithCollision(dx,dz);
    // Face the movement direction. glTF characters face +Z, so heading = atan2(dx, dz).
    // (Phase 1 used atan2(dx,-dz), which was mirrored on the Z axis; invisible on a symmetric placeholder.)
    player.rotation.y=dampAngle(player.rotation.y,Math.atan2(dx,dz),MOVE.turnSharpness,dt);
  } else {
    moveSpeed=0; // stop dead: no slide, and the idle animation takes over immediately
  }
  // Speed actually travelled (collisions can reduce it) — animations follow this, not the key press.
  const travelled=Math.hypot(player.position.x-startX,player.position.z-startZ);
  horizontalSpeed+=((dt>0?travelled/dt:0)-horizontalSpeed)*(1-Math.exp(-18*dt));
  if(!hasInput) horizontalSpeed=0;

  velocityY-=18*dt;
  player.position.y+=velocityY*dt;
  if(player.position.y<=0){player.position.y=0;velocityY=0;grounded=true;}
}

// Settings UI and rebind controls.
const actionNames={forward:'Move forward',back:'Move backward',left:'Move left',right:'Move right',sprint:'Sprint',jump:'Jump',camera:'Switch camera',interact:'Interact'};
let listeningAction=null;
function keyLabel(code) {
  const map={Space:'SPACE',ShiftLeft:'L-SHIFT',ShiftRight:'R-SHIFT',ControlLeft:'L-CTRL',AltLeft:'ALT'};
  return map[code] || code.replace('Key','').replace('Arrow','');
}
function renderKeybinds() {
  const host=$('keybinds'); host.innerHTML='';
  Object.keys(actionNames).forEach(action=>{
    const row=document.createElement('div'); row.className='keybind-item';
    const label=document.createElement('span'); label.textContent=actionNames[action];
    const btn=document.createElement('button'); btn.textContent=listeningAction===action?'PRESS KEY':keyLabel(keybinds[action]);
    if(listeningAction===action) btn.classList.add('listening');
    btn.addEventListener('click',()=>{listeningAction=action;renderKeybinds();});
    row.append(label,btn); host.appendChild(row);
  });
}
function openSettings(){document.exitPointerLock?.();$('settings').classList.remove('hidden');listeningAction=null;renderKeybinds();}
function closeSettings(){$('settings').classList.add('hidden');listeningAction=null;}
document.addEventListener('keydown',(e)=>{
  if(listeningAction) {
    e.preventDefault();
    if(e.code==='Escape'){listeningAction=null;renderKeybinds();return;}
    const duplicate=Object.entries(keybinds).find(([a,k])=>a!==listeningAction && k===e.code);
    if(duplicate){showToast('That key is already assigned');return;}
    keybinds[listeningAction]=e.code; listeningAction=null;renderKeybinds();showToast('Key binding updated');return;
  }
});
$('settingsButton').addEventListener('click',openSettings);
$('closeSettings').addEventListener('click',closeSettings);
$('doneSettings').addEventListener('click',closeSettings);
$('cameraToggle').addEventListener('click',toggleCamera);
$('resetKeys').addEventListener('click',()=>{keybinds={...defaults};renderKeybinds();showToast('Default controls restored');});
$('sensitivity').addEventListener('input',e=>sensitivity=Number(e.target.value));

// Render loop.
function animate() {
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.04);
  if($('settings').classList.contains('hidden')) {
    updatePlayer(dt);
    animInput.grounded=grounded; animInput.velocityY=velocityY; animInput.speed=horizontalSpeed;
    character.update(dt,animInput); // paused (settings open) = pose frozen
  }
  updateCamera(dt);
  renderer.render(scene,camera);
}
animate();

window.addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
});

setTimeout(()=>{
  $('loading').style.opacity='0';
  setTimeout(()=>{$('loading').classList.add('hidden');$('hud').classList.remove('hidden');},650);
},700);

// Load the GLB in the background; the placeholder avatar is used until (or unless) it arrives.
character.load();

console.info('Delulu Duniya Phase 2 initialized. Local prototype only; no multiplayer/backend yet.');
