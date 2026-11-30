import * as THREE from 'three';
import './style.css';
import { MOVEMENT_CONFIG as MOVE } from './player/config.js';
import { PlayerCharacter } from './player/PlayerCharacter.js';
import { createCharacterLoadingUI } from './player/characterLoadingUI.js';
import { DayNightCycle } from './world/DayNightCycle.js';
import { CityManager } from './world/CityManager.js';
import { Minimap } from './ui/Minimap.js';
import { VehicleManager } from './vehicles/VehicleManager.js';
import { AudioManager } from './audio/AudioManager.js';
import { RemotePlayerManager } from './multiplayer/RemotePlayerManager.js';
import { MultiplayerClient } from './multiplayer/MultiplayerClient.js';
import { MinigameManager } from './minigames/MinigameManager.js';
import { UIManager } from './ui/UIManager.js';
import { TrafficManager } from './world/TrafficManager.js';
import { PedestrianManager } from './world/PedestrianManager.js';
import { InteriorManager } from './world/InteriorManager.js';
import { NPCManager } from './world/NPCManager.js';
import { DeliveryManager } from './missions/DeliveryManager.js';
import { BountyBoardManager } from './missions/BountyBoardManager.js';
import { FullScreenMap } from './ui/FullScreenMap.js';
import { SettingsManager } from './ui/SettingsManager.js';
import { RadioWidget } from './ui/RadioWidget.js';

const $ = (id) => document.getElementById(id);
const container = $('game');

// 1. Scene, Camera & WebGL Renderer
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

// 2. Lighting & Day/Night Cycle
const hemiLight = new THREE.HemisphereLight(0xdceeff, 0x58635c, 1.65);
scene.add(hemiLight);

const sun = new THREE.DirectionalLight(0xffedcf, 2.0);
sun.position.set(-55, 90, 35);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -110;
sun.shadow.camera.right = 110;
sun.shadow.camera.top = 110;
sun.shadow.camera.bottom = -110;
sun.shadow.bias = -0.0002;
scene.add(sun);

const dayNightCycle = new DayNightCycle(scene, sun, hemiLight, { dayDuration: 420 });

// 3. Audio Subsystem
const audioManager = new AudioManager();

// 4. City Manager (5 Connected Districts, Roads, Landmarks, Lighting)
const cityManager = new CityManager(scene, dayNightCycle);
const buildingColliders = cityManager.buildingColliders;
const buildingMeshes = cityManager.buildingMeshes;

// 5. Vehicles Subsystem
const vehicleManager = new VehicleManager(scene, buildingColliders, cityManager.vehicleSpawns);

// Traffic & Pedestrians Subsystems
const trafficManager = new TrafficManager(scene, buildingColliders);
const pedestrianManager = new PedestrianManager(scene, buildingColliders);

// Walkable Interiors & Doorway Transition Subsystem
const interiorManager = new InteriorManager(scene, buildingColliders, showToast, audioManager);

// 6. Multiplayer & Remote Players
const remotePlayerManager = new RemotePlayerManager(scene);

function showToast(message) {
  const t = $('toast');
  if (!t) return;
  t.textContent = message;
  t.classList.remove('hidden');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => t.classList.add('hidden'), 2200);
}

const multiplayerClient = new MultiplayerClient({
  remotePlayerManager,
  vehicleManager,
  onProfileUpdate: (p) => {
    if (uiManager) uiManager.updatePlayerHUD(p);
    if (character && p.customization) character.setCustomization(p.customization);
  },
  onChatMessage: (m) => {
    if (uiManager) uiManager.addChatMessage(m.sender, m.text);
  },
  onAnnouncement: (text) => {
    showToast(text);
    if (audioManager) audioManager.playRewardSound();
  },
});

// 7. Mini-Games Framework
const minigameManager = new MinigameManager(scene, audioManager, multiplayerClient, showToast);

// 7b. Interactive NPCs, Delivery Missions & Daily Bounty Board
let deliveryManager;
let bountyBoardManager;
const npcManager = new NPCManager(scene, audioManager, (action, payload) => {
  if (action === 'open_delivery_menu') {
    if (deliveryManager) deliveryManager.openSelectionMenu();
  } else if (action === 'open_bounty_board') {
    if (bountyBoardManager) bountyBoardManager.open();
  } else if (action === 'start_racing') {
    minigameManager.startRace(player, vehicleManager);
  } else if (action === 'start_fishing') {
    minigameManager.startFishing();
  } else if (action === 'start_arcade') {
    minigameManager.startArcadeArena(player);
  } else if (action === 'focus_football') {
    showToast('⚽ Head over to the caged Football Arena in the Park District!');
  }
});

deliveryManager = new DeliveryManager(scene, audioManager, multiplayerClient, showToast);
bountyBoardManager = new BountyBoardManager(scene, audioManager, multiplayerClient, showToast);

// 8. Player Setup
const player = new THREE.Group();
player.position.set(0, 0, 23);
scene.add(player);

const character = new PlayerCharacter(player, {
  onStatus: createCharacterLoadingUI((msg) => showToast(msg)),
});
if (import.meta.env?.DEV) window.__character = character;
character.load().then((result) => {
  if (result === 'glb') {
    const asset = character.getBaseAsset();
    remotePlayerManager.setBaseModel(asset.model, asset.clips, asset.config);
  }
});

// 9. Minimap
const minimap = new Minimap($('hud').querySelector('.mini-map'), $('hud').querySelector('.map-label'));

// 10. UI Manager
const uiManager = new UIManager({
  renderer,
  scene,
  audioManager,
  multiplayerClient,
  showToast,
});

// 10b. Full-Screen Interactive City Map & GPS
const fullScreenMap = new FullScreenMap(scene, audioManager, showToast);

// 10c. In-Vehicle Radio Widget
const radioWidget = new RadioWidget(audioManager);

// 10d. Comprehensive Settings Manager
const settingsManager = new SettingsManager({
  audioManager,
  renderer,
  scene,
  camera,
  showToast,
  onSettingsChange: (changed) => {
    if (changed.controls) {
      keybinds = { ...defaults, ...changed.controls };
    }
    if (changed.mouse) {
      sensitivity = changed.mouse.sensitivity || 1.0;
    }
  },
});

// Movement and collision controls
const keysDown = new Set();
const defaults = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  camera: 'KeyV',
  interact: 'KeyE',
  garage: 'KeyG',
  horn: 'KeyH',
  map: 'KeyM',
  radio: 'KeyR',
  settings: 'KeyP',
};
let keybinds = { ...defaults, ...settingsManager.settings.controls };
let velocityY = 0;
let grounded = true;
let cameraMode = 'third';
let yaw = 0;
let pitch = -0.12;
let sensitivity = settingsManager.settings.mouse.sensitivity || 1.0;
let pointerLocked = false;
let moveSpeed = 0;
let horizontalSpeed = 0;
const animInput = { grounded: true, velocityY: 0, speed: 0 };
const playerRadius = 0.48;

const clock = new THREE.Clock();
const moveDir = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();
const cameraDesired = new THREE.Vector3();
const raycaster = new THREE.Raycaster();

function collidesAt(x, z) {
  for (const b of buildingColliders) {
    const cx = Math.max(b.minX, Math.min(x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < playerRadius * playerRadius) return true;
  }
  return false;
}

function moveWithCollision(dx, dz) {
  const nx = player.position.x + dx;
  if (!collidesAt(nx, player.position.z)) player.position.x = nx;
  const nz = player.position.z + dz;
  if (!collidesAt(player.position.x, nz)) player.position.z = nz;

  // District boundaries (-195 to +195)
  player.position.x = THREE.MathUtils.clamp(player.position.x, -195, 195);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -195, 195);
}

function updateCamera(dt) {
  if (minigameManager.activeGame === 'drone' && minigameManager.gameSession?.drone) {
    const drone = minigameManager.gameSession.drone;
    const droneYaw = minigameManager.gameSession.yaw;
    const droneBack = new THREE.Vector3(Math.sin(droneYaw), 0, Math.cos(droneYaw));
    cameraDesired.copy(drone.position).addScaledVector(droneBack, 6.5).add(new THREE.Vector3(0, 2.2, 0));
    camera.position.lerp(cameraDesired, 1 - Math.exp(-12 * dt));
    camera.lookAt(drone.position.x, drone.position.y + 0.35, drone.position.z);
    return;
  }

  if (vehicleManager.activeVehicle) {
    vehicleManager.updateCamera(camera, dt);
    return;
  }

  const eyeY = 1.72;
  const lookDir = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch)
  );
  cameraTarget.set(player.position.x, player.position.y + eyeY, player.position.z);

  if (cameraMode === 'first') {
    camera.position.lerp(cameraTarget, 1 - Math.exp(-18 * dt));
    camera.position.copy(cameraTarget);
    camera.lookAt(cameraTarget.clone().add(lookDir.multiplyScalar(10)));
  } else {
    const back = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    cameraDesired.copy(cameraTarget).addScaledVector(back, 6.2).add(new THREE.Vector3(0, 2.15, 0));

    // Obstruction raycasting
    const rayDir = cameraDesired.clone().sub(cameraTarget);
    const rayLen = rayDir.length();
    rayDir.normalize();
    raycaster.set(cameraTarget, rayDir);
    raycaster.far = rayLen;
    const hits = raycaster.intersectObjects(buildingMeshes, false);
    if (hits.length) {
      cameraDesired.copy(cameraTarget).addScaledVector(rayDir, Math.max(1, hits[0].distance - 0.35));
    }
    camera.position.lerp(cameraDesired, 1 - Math.exp(-10 * dt));
    camera.lookAt(cameraTarget.x, cameraTarget.y + 0.1, cameraTarget.z);
  }
}

function updateHUD() {
  const isDriving = !!vehicleManager.activeVehicle;
  if (isDriving) {
    $('cameraLabel').textContent = 'VEHICLE CHASE VIEW';
    $('cameraToggle').textContent = 'VEHICLE CAM';
  } else {
    $('cameraLabel').textContent = cameraMode === 'third' ? 'THIRD-PERSON VIEW' : 'FIRST-PERSON VIEW';
    $('cameraToggle').textContent = cameraMode === 'third' ? 'THIRD PERSON' : 'FIRST PERSON';
  }
  $('crosshair').classList.toggle('visible', cameraMode === 'first' && pointerLocked && !isDriving);
  const nearDoor = interiorManager ? interiorManager.getNearestDoor(player.position) : null;
  if (nearDoor) {
    $('bottomHint').textContent = `[E] ${nearDoor.type === 'enter' ? 'ENTER' : 'EXIT'} ${nearDoor.venue.toUpperCase()}`;
    return;
  }
  const deliveryTarget = deliveryManager ? deliveryManager.getCurrentTarget() : null;
  if (deliveryTarget && Math.hypot(player.position.x - deliveryTarget.x, player.position.z - deliveryTarget.z) <= 3.8) {
    $('bottomHint').textContent = deliveryManager.stage === 0 ? `[E] PICK UP PACKAGE` : `[E] DELIVER PACKAGE`;
    return;
  }
  const nearNPC = npcManager ? npcManager.getNearestNPC(player.position, 3.4) : null;
  if (nearNPC) {
    $('bottomHint').textContent = `[E] TALK TO ${nearNPC.npc.name.toUpperCase()} (${nearNPC.npc.role.toUpperCase()})`;
    return;
  }
  if (bountyBoardManager && bountyBoardManager.checkInteraction(player.position)) {
    $('bottomHint').textContent = `[E] VIEW DAILY BOUNTIES`;
    return;
  }
  const customWp = fullScreenMap ? fullScreenMap.customWaypoint : null;
  if (customWp) {
    const dist = Math.hypot(player.position.x - customWp.x, player.position.z - customWp.z);
    $('bottomHint').textContent = `🎯 GPS DESTINATION: ${customWp.name} (${dist.toFixed(0)}m away)`;
    return;
  }
  $('bottomHint').textContent = pointerLocked
    ? isDriving ? 'Driving · Press V for camera · E to exit · H for horn · R for Radio' : 'Explore the city · Press V for camera · G for Garage · M for Map · P for Settings'
    : 'Click the world to capture mouse · Explore the city';
}

function setCamera(mode) {
  cameraMode = mode;
  character.setFirstPersonView(mode === 'first');
  updateHUD();
}

function toggleCamera() {
  if (vehicleManager.activeVehicle) {
    const m = vehicleManager.cycleCamera();
    showToast(`Vehicle Camera ${m + 1}/3`);
  } else {
    setCamera(cameraMode === 'third' ? 'first' : 'third');
    showToast(cameraMode === 'third' ? 'Third-person camera' : 'First-person camera');
  }
}

// Pointer lock & combat mouse events
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('mousedown', (e) => {
  if (pointerLocked && minigameManager.activeGame) {
    if (e.button === 0) {
      minigameManager.handleCombatPunch(player);
    } else if (e.button === 2) {
      minigameManager.handleCombatBlock(true);
    }
  }
});
window.addEventListener('mouseup', (e) => {
  if (minigameManager.activeGame && e.button === 2) {
    minigameManager.handleCombatBlock(false);
  }
});

renderer.domElement.addEventListener('click', () => {
  if (!$('settings').classList.contains('hidden') || !uiManager.shopModal.classList.contains('hidden')) return;
  if (!pointerLocked) renderer.domElement.requestPointerLock?.();
});
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  updateHUD();
});
document.addEventListener('mousemove', (e) => {
  if (!pointerLocked || !$('settings').classList.contains('hidden')) return;
  yaw -= e.movementX * 0.0022 * sensitivity;
  pitch -= e.movementY * 0.0018 * sensitivity;
  pitch = THREE.MathUtils.clamp(pitch, -1.05, 0.75);
});

// Key bindings
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (fullScreenMap && fullScreenMap.isOpen) {
      fullScreenMap.close();
      return;
    }
    if (settingsManager && settingsManager.isOpen) {
      settingsManager.close();
      return;
    }
    if (npcManager && npcManager.isDialogueOpen) {
      npcManager.closeDialogue();
      return;
    }
    if (bountyBoardManager && bountyBoardManager.isOpen) {
      bountyBoardManager.close();
      return;
    }
    if (deliveryManager && deliveryManager.isSelectionOpen) {
      deliveryManager.closeSelectionMenu();
      return;
    }
    if (minigameManager.activeGame) {
      minigameManager.forfeitActiveGame(player, vehicleManager, character);
    }
    return;
  }
  if (document.activeElement?.tagName === 'INPUT') return;
  keysDown.add(e.code);

  if (e.code === keybinds.camera) toggleCamera();
  if (e.code === keybinds.garage) uiManager.openShop(multiplayerClient.profile);
  if (e.code === keybinds.map) {
    if (fullScreenMap.isOpen) fullScreenMap.close();
    else fullScreenMap.open(player.position.x, player.position.z);
  }
  if (e.code === keybinds.settings) {
    if (settingsManager.isOpen) settingsManager.close();
    else settingsManager.open();
  }
  if (e.code === keybinds.radio && vehicleManager.activeVehicle) {
    const station = audioManager.cycleRadioStation();
    showToast(`📻 Radio: ${station.name}`);
  }

  // Bowling controls
  if (minigameManager.activeGame === 'bowling') {
    minigameManager.handleBowlingInput(e.code, true);
  }

  // Combat block toggle (F key)
  if (e.code === 'KeyF') {
    minigameManager.handleCombatBlock(true);
  }

  // Horn
  if (e.code === keybinds.horn && vehicleManager.activeVehicle) {
    audioManager.playHorn();
  }

  // Jump
  if (e.code === keybinds.jump && grounded && !vehicleManager.activeVehicle) {
    velocityY = 7.2;
    grounded = false;
    audioManager.playJump();
  }

  // Enter/Exit Interaction (E)
  if (e.code === keybinds.interact) {
    handleInteract();
  }
});
document.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
  if (minigameManager.activeGame === 'bowling') {
    minigameManager.handleBowlingInput(e.code, false);
  }
  if (e.code === 'KeyF') {
    minigameManager.handleCombatBlock(false);
  }
});
window.addEventListener('blur', () => keysDown.clear());

function handleInteract() {
  if (npcManager && npcManager.isDialogueOpen) {
    npcManager.closeDialogue();
    return;
  }
  if (bountyBoardManager && bountyBoardManager.isOpen) {
    bountyBoardManager.close();
    return;
  }

  // If currently driving, exit vehicle
  if (vehicleManager.activeVehicle) {
    const v = vehicleManager.exitVehicle(player, character);
    if (v) {
      audioManager.stopEngine();
      audioManager.onVehicleExit();
      radioWidget.hide();
      multiplayerClient.sendVehicleExit(v.id, player.position.x, player.position.z);
      showToast('Exited vehicle');
      updateHUD();
    }
    return;
  }

  // Check delivery mission pickup or dropoff interaction
  if (deliveryManager && deliveryManager.checkInteraction(player.position)) {
    return;
  }

  // Check nearest NPC interaction
  const nearNPC = npcManager ? npcManager.getNearestNPC(player.position, 3.4) : null;
  if (nearNPC) {
    npcManager.openDialogue(nearNPC.npc);
    return;
  }

  // Check daily bounty board interaction
  if (bountyBoardManager && bountyBoardManager.checkInteraction(player.position)) {
    bountyBoardManager.open();
    return;
  }

  // Check interior venue doorway (Enter / Exit)
  const door = interiorManager ? interiorManager.getNearestDoor(player.position) : null;
  if (door) {
    interiorManager.teleport(door, player, () => updateHUD());
    return;
  }

  // Check nearby vehicle to enter
  const nearbyCar = vehicleManager.getNearestVehicle(player.position, 3.8);
  if (nearbyCar) {
    vehicleManager.enterVehicle(nearbyCar, player, character);
    audioManager.startEngine();
    audioManager.onVehicleEnter();
    radioWidget.show();
    multiplayerClient.sendVehicleEnter(nearbyCar.id);
    showToast(`Driving ${nearbyCar.config.name}`);
    updateHUD();
    return;
  }

  // Check interactive minigame locations
  for (const loc of cityManager.interactiveLocations) {
    const d = Math.hypot(player.position.x - loc.x, player.position.z - loc.z);
    if (d < loc.radius) {
      if (loc.id === 'street_racing') minigameManager.startRace(player, vehicleManager);
      else if (loc.id === 'parkour_run') minigameManager.startParkour(player);
      else if (loc.id === 'lake_fishing') minigameManager.startFishing();
      else if (loc.id === 'street_football') showToast('Street Football Arena: Dribble and kick the ball into the goals!');
      else if (loc.id === 'arcade_arena') minigameManager.startArcadeArena(player);
      else if (loc.id === 'physics_boxing') minigameManager.startBoxing(player);
      else if (loc.id === 'bowling_alley') minigameManager.startBowling(player);
      else if (loc.id === 'drone_racing') minigameManager.startDroneRace(player);
      return;
    }
  }
}

function dampAngle(current, target, sharpness, dt) {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + delta * (1 - Math.exp(-sharpness * dt));
}

let footstepAcc = 0;

function updatePlayer(dt) {
  if (vehicleManager.activeVehicle) {
    // Player is driving
    const drivingInput = {
      forward: keysDown.has(keybinds.forward),
      back: keysDown.has(keybinds.back),
      left: keysDown.has(keybinds.left),
      right: keysDown.has(keybinds.right),
      handbrake: keysDown.has(keybinds.jump),
    };
    vehicleManager.update(dt, drivingInput);
    const v = vehicleManager.activeVehicle;
    player.position.copy(v.position);
    player.rotation.y = v.heading;

    audioManager.updateEngine(v.normalizedSpeed, drivingInput.forward);
    uiManager.updateSpeedometer(v.speed, true);

    // Sync over network
    multiplayerClient.sendMovement(v.position.x, v.position.y, v.position.z, v.heading, v.speed, 'driving', v.id);
    return;
  }

  uiManager.updateSpeedometer(0, false);

  const forward = keysDown.has(keybinds.forward), back = keysDown.has(keybinds.back);
  const left = keysDown.has(keybinds.left), right = keysDown.has(keybinds.right);
  const sprint = keysDown.has(keybinds.sprint);
  const inputX = (right ? 1 : 0) - (left ? 1 : 0), inputZ = (forward ? 1 : 0) - (back ? 1 : 0);
  moveDir.set(inputX, 0, inputZ);
  const startX = player.position.x, startZ = player.position.z;
  const hasInput = moveDir.lengthSq() > 0;

  if (hasInput) {
    moveDir.normalize();
    const target = sprint ? MOVE.sprintSpeed : MOVE.runSpeed;
    if (moveSpeed < MOVE.startSpeed) moveSpeed = MOVE.startSpeed;
    if (moveSpeed < target) moveSpeed = Math.min(target, moveSpeed + MOVE.acceleration * dt);
    else moveSpeed = Math.max(target, moveSpeed - MOVE.sprintRelease * dt);

    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const dx = (moveDir.x * cos + moveDir.z * sin) * moveSpeed * dt;
    const dz = (moveDir.x * sin - moveDir.z * cos) * moveSpeed * dt;
    moveWithCollision(dx, dz);
    player.rotation.y = dampAngle(player.rotation.y, Math.atan2(dx, dz), MOVE.turnSharpness, dt);

    // Footsteps sound
    footstepAcc += dt * (sprint ? 2.4 : 1.6);
    if (footstepAcc >= 1.0 && grounded) {
      footstepAcc = 0;
      audioManager.playFootstep();
    }
  } else {
    moveSpeed = 0;
    footstepAcc = 0;
  }

  const travelled = Math.hypot(player.position.x - startX, player.position.z - startZ);
  horizontalSpeed += ((dt > 0 ? travelled / dt : 0) - horizontalSpeed) * (1 - Math.exp(-18 * dt));
  if (!hasInput) horizontalSpeed = 0;

  const wasGrounded = grounded;
  velocityY -= 18 * dt;
  player.position.y += velocityY * dt;
  if (player.position.y <= 0) {
    player.position.y = 0;
    velocityY = 0;
    grounded = true;
    if (!wasGrounded) audioManager.playLand();
  }

  // Check interaction prompts
  const nearbyCar = vehicleManager.getNearestVehicle(player.position, 3.8);
  const nearNPC = npcManager ? npcManager.getNearestNPC(player.position, 3.4) : null;
  const isNearBounty = bountyBoardManager ? bountyBoardManager.checkInteraction(player.position) : false;
  const deliveryTarget = deliveryManager ? deliveryManager.getCurrentTarget() : null;
  const isNearDelivery = deliveryTarget && Math.hypot(player.position.x - deliveryTarget.x, player.position.z - deliveryTarget.z) <= 3.8;

  if (isNearDelivery) {
    const prompt = deliveryManager.stage === 0 ? `[E] PICK UP PACKAGE` : `[E] DELIVER PACKAGE`;
    uiManager.showInteractionPrompt(prompt);
  } else if (nearNPC) {
    uiManager.showInteractionPrompt(`[E] TALK TO ${nearNPC.npc.name.toUpperCase()}`);
  } else if (isNearBounty) {
    uiManager.showInteractionPrompt(`[E] VIEW DAILY BOUNTIES`);
  } else if (nearbyCar) {
    uiManager.showInteractionPrompt(`[E] DRIVE ${nearbyCar.config.name.toUpperCase()}`);
  } else {
    let locPrompt = null;
    for (const loc of cityManager.interactiveLocations) {
      if (Math.hypot(player.position.x - loc.x, player.position.z - loc.z) < loc.radius) {
        locPrompt = `[E] ${loc.name.toUpperCase()}`;
        break;
      }
    }
    uiManager.showInteractionPrompt(locPrompt);
  }

  // Network sync
  multiplayerClient.sendMovement(
    player.position.x,
    player.position.y,
    player.position.z,
    player.rotation.y,
    horizontalSpeed,
    character.state
  );
}

// Settings and Map buttons
function setupHeaderButtons() {
  const settingsBtn = $('settingsButton');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      document.exitPointerLock?.();
      if (settingsManager) {
        if (settingsManager.isOpen) settingsManager.close();
        else settingsManager.open();
      }
      if (audioManager) audioManager.playUIClick();
    });
  }

  const mapBtn = $('mapButton');
  if (mapBtn) {
    mapBtn.addEventListener('click', () => {
      document.exitPointerLock?.();
      if (fullScreenMap) {
        if (fullScreenMap.isOpen) fullScreenMap.close();
        else fullScreenMap.open(player.position.x, player.position.z);
      }
      if (audioManager) audioManager.playUIClick();
    });
  }

  // Clicking the minimap opens the full map
  const minimapEl = $('hud')?.querySelector('.mini-map');
  if (minimapEl) {
    minimapEl.style.cursor = 'pointer';
    minimapEl.setAttribute('title', 'Click to open Full City Map (M)');
    minimapEl.addEventListener('click', () => {
      document.exitPointerLock?.();
      if (fullScreenMap) {
        if (fullScreenMap.isOpen) fullScreenMap.close();
        else fullScreenMap.open(player.position.x, player.position.z);
      }
      if (audioManager) audioManager.playUIClick();
    });
  }

  $('closeSettings').addEventListener('click', () => $('settings').classList.add('hidden'));
  $('doneSettings').addEventListener('click', () => $('settings').classList.add('hidden'));
  $('cameraToggle').addEventListener('click', toggleCamera);
  $('sensitivity').addEventListener('input', (e) => (sensitivity = Number(e.target.value)));
}
setupHeaderButtons();

// Render loop
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);

  const isPaused = (settingsManager && settingsManager.isOpen) ||
                   (fullScreenMap && fullScreenMap.isOpen) ||
                   !$('settings').classList.contains('hidden') ||
                   !uiManager.shopModal.classList.contains('hidden');

  if (!isPaused) {
    updatePlayer(dt);
    if (!vehicleManager.activeVehicle) {
      animInput.grounded = grounded;
      animInput.velocityY = velocityY;
      animInput.speed = horizontalSpeed;
      character.update(dt, animInput);
    }
  }

  dayNightCycle.update(dt);
  if (vehicleManager.activeVehicle) {
    vehicleManager.activeVehicle.setHeadlights(dayNightCycle.isNighttime || true);
  }
  trafficManager.update(dt, player.position, vehicleManager.vehicles);
  pedestrianManager.update(dt, player.position, vehicleManager.vehicles);
  npcManager.update(dt, player.position);
  deliveryManager.update(dt, player.position);
  remotePlayerManager.update(dt, player.position);
  minigameManager.update(dt, player, vehicleManager, keysDown);
  updateCamera(dt);

  // Dynamic Location Ambient Audio
  audioManager.updateAmbient(player.position.x, player.position.z, dayNightCycle.isNighttime);

  // Full-Screen Map update
  fullScreenMap.update(
    dt,
    player.position.x,
    player.position.z,
    player.rotation.y,
    remotePlayerManager.getPlayerList(),
    deliveryManager ? deliveryManager.getCurrentTarget() : null
  );

  // Dynamic Minimap update
  const activeWp = fullScreenMap.getActiveWaypoint(deliveryManager ? deliveryManager.getCurrentTarget() : null);
  minimap.update(
    player.position.x,
    player.position.z,
    player.rotation.y,
    remotePlayerManager.getPlayerList(),
    vehicleManager.vehicles.map((v) => ({ x: v.position.x, z: v.position.z })),
    cityManager.interactiveLocations,
    activeWp
  );

  // F3 Debug
  uiManager.updateF3(player.position, player.rotation.y, horizontalSpeed, renderer.info);

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
});

setTimeout(() => {
  $('loading').style.opacity = '0';
  setTimeout(() => {
    $('loading').classList.add('hidden');
    $('hud').classList.remove('hidden');
  }, 650);
}, 700);

console.info('DELULU DUNIYA - Multi-District Open-World Multiplayer Active.');
