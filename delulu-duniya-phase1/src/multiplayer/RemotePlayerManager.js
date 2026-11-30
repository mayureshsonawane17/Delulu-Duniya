import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createPlaceholderAvatar } from '../player/placeholderAvatar.js';
import { mapClips } from '../player/modelUtils.js';

export class RemotePlayerManager {
  constructor(scene) {
    this.scene = scene;
    this.remotePlayers = new Map(); // id -> playerRecord
    this.baseModel = null;
    this.clips = null;
    this.clipMap = null;
    this.config = null;
  }

  /**
   * Set base GLTF model & clips once loaded to upgrade all remote players to real GLB avatars.
   */
  setBaseModel(baseModel, clips, config) {
    this.baseModel = baseModel;
    this.clips = clips;
    this.config = config;
    if (clips && config) {
      this.clipMap = mapClips(clips, config);
    }

    // Upgrade any remote players that connected before GLB loaded
    for (const record of this.remotePlayers.values()) {
      if (!record.model && this.baseModel) {
        this._upgradePlayerToGlb(record);
      }
    }
  }

  createNameSprite(name, level = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(16, 24, 32, 0.82)';
    ctx.roundRect(4, 4, 248, 56, 12);
    ctx.fill();
    ctx.strokeStyle = '#00d2ff';
    ctx.lineWidth = 3;
    ctx.roundRect(4, 4, 248, 56, 12);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${name} [Lv.${level}]`, 128, 32);

    const tex = new THREE.CanvasTexture(canvas);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    const spriteMat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.2, 0.8, 1);
    sprite.position.y = 2.4;
    return sprite;
  }

  _upgradePlayerToGlb(record) {
    if (!this.baseModel || record.model) return;

    // Remove placeholder avatar if present
    if (record.avatar) {
      record.root.remove(record.avatar.object);
      if (record.avatar.dispose) record.avatar.dispose();
      record.avatar = null;
    }

    // Clone the normalized character hierarchy with independent skeleton
    const cloned = clone(this.baseModel);
    cloned.position.set(0, 0, 0);

    // If custom colors exist, clone materials so other players aren't affected
    if (record.customization && Object.keys(record.customization).length > 0) {
      this.applyCustomizationToModel(cloned, record.customization);
    }

    // Create independent AnimationMixer for this remote player
    const mixer = new THREE.AnimationMixer(cloned);
    const actions = new Map();

    if (this.clipMap) {
      const looping = new Set(['idle', 'walk', 'run', 'sprint', 'fall']);
      for (const [state, clip] of Object.entries(this.clipMap)) {
        if (!clip) continue;
        const act = mixer.clipAction(clip);
        if (looping.has(state)) {
          act.setLoop(THREE.LoopRepeat, Infinity);
        } else {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = true;
        }
        actions.set(state, act);
      }
    }

    // Start with idle action
    const idleAction = actions.get('idle');
    if (idleAction) {
      idleAction.play();
    }

    record.model = cloned;
    record.mixer = mixer;
    record.actions = actions;
    record.currentState = 'idle';
    record.throttleCounter = 0;
    record.accumulatedDt = 0;

    record.root.add(cloned);
  }

  applyCustomizationToModel(model, options = {}) {
    if (!model || !options) return;
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (Array.isArray(o.material)) {
        o.material = o.material.map((m) => m.clone());
      } else if (o.material) {
        o.material = o.material.clone();
      }
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m || !m.color) continue;
        const name = (m.name || '').toLowerCase();
        if (options.hoodieColor != null && (name.includes('hoodie_main') || name.includes('hoodie'))) m.color.set(options.hoodieColor);
        if (options.accentColor != null && (name.includes('accent') || name.includes('hoodie_accent'))) m.color.set(options.accentColor);
        if (options.pantsColor != null && name.includes('pants')) m.color.set(options.pantsColor);
        if (options.sneakerColor != null && name.includes('sneaker_upper')) m.color.set(options.sneakerColor);
        if (options.hairColor != null && name.includes('hair')) m.color.set(options.hairColor);
        if (options.skinColor != null && name.includes('skin')) m.color.set(options.skinColor);
      }
    });
  }

  addPlayer(playerData) {
    if (this.remotePlayers.has(playerData.id)) return this.remotePlayers.get(playerData.id);

    const group = new THREE.Group();
    group.position.set(playerData.x, playerData.y || 0, playerData.z);
    group.rotation.y = playerData.yaw || 0;

    const level = playerData.level || 1;
    const nameSprite = this.createNameSprite(playerData.username, level);
    group.add(nameSprite);

    this.scene.add(group);

    const record = {
      id: playerData.id,
      username: playerData.username,
      level,
      root: group,
      avatar: null,
      model: null,
      mixer: null,
      actions: null,
      currentState: 'idle',
      nameSprite,
      targetX: playerData.x,
      targetY: playerData.y || 0,
      targetZ: playerData.z,
      targetYaw: playerData.yaw || 0,
      currentYaw: playerData.yaw || 0,
      speed: 0,
      animState: playerData.animState || 'idle',
      drivingVehicleId: playerData.drivingVehicleId || null,
      customization: playerData.customization || null,
      throttleCounter: 0,
      accumulatedDt: 0,
    };

    if (this.baseModel) {
      this._upgradePlayerToGlb(record);
    } else {
      // Fallback placeholder while GLB is downloading
      const avatar = createPlaceholderAvatar();
      group.add(avatar.object);
      record.avatar = avatar;
      if (playerData.customization && avatar.materials) {
        if (playerData.customization.hoodieColor && avatar.materials[0]) avatar.materials[0].color.set(playerData.customization.hoodieColor);
        if (playerData.customization.pantsColor && avatar.materials[3]) avatar.materials[3].color.set(playerData.customization.pantsColor);
      }
    }

    this.remotePlayers.set(playerData.id, record);
    return record;
  }

  updatePlayerState(playerData) {
    let p = this.remotePlayers.get(playerData.id);
    if (!p) {
      p = this.addPlayer(playerData);
      return;
    }
    p.targetX = playerData.x;
    p.targetY = playerData.y || 0;
    p.targetZ = playerData.z;
    p.targetYaw = playerData.yaw;
    p.speed = playerData.speed || 0;
    p.animState = playerData.animState || 'idle';
    p.drivingVehicleId = playerData.drivingVehicleId || null;

    if (playerData.level && playerData.level !== p.level) {
      p.level = playerData.level;
      if (p.nameSprite) {
        p.root.remove(p.nameSprite);
        if (p.nameSprite.material.map) p.nameSprite.material.map.dispose();
        p.nameSprite.material.dispose();
        p.nameSprite = this.createNameSprite(p.username, p.level);
        p.root.add(p.nameSprite);
      }
    }

    if (playerData.customization) {
      p.customization = playerData.customization;
      if (p.model) {
        this.applyCustomizationToModel(p.model, p.customization);
      } else if (p.avatar && p.avatar.materials) {
        if (p.customization.hoodieColor && p.avatar.materials[0]) p.avatar.materials[0].color.set(p.customization.hoodieColor);
        if (p.customization.pantsColor && p.avatar.materials[3]) p.avatar.materials[3].color.set(p.customization.pantsColor);
      }
    }
  }

  _playState(record, nextState) {
    if (!record.actions || record.currentState === nextState) return;
    const next = record.actions.get(nextState);
    const prev = record.actions.get(record.currentState);
    if (!next) return;

    next.reset();
    const locomotion = new Set(['walk', 'run', 'sprint']);
    if (prev && locomotion.has(record.currentState) && locomotion.has(nextState)) {
      const pd = prev.getClip().duration, nd = next.getClip().duration;
      if (pd > 0 && nd > 0) next.time = ((prev.time % pd) / pd) * nd;
    }
    next.fadeIn(0.2).play();
    if (prev) prev.fadeOut(0.2);
    record.currentState = nextState;
  }

  removePlayer(id) {
    const p = this.remotePlayers.get(id);
    if (!p) return;
    this.scene.remove(p.root);
    if (p.avatar && p.avatar.dispose) p.avatar.dispose();
    if (p.mixer) p.mixer.stopAllAction();
    if (p.nameSprite) {
      if (p.nameSprite.material.map) p.nameSprite.material.map.dispose();
      p.nameSprite.material.dispose();
    }
    this.remotePlayers.delete(id);
  }

  update(dt, localPlayerPos = null) {
    for (const p of this.remotePlayers.values()) {
      // 1. Smooth interpolation towards target network position
      const t = 1 - Math.exp(-14 * dt);
      p.root.position.x += (p.targetX - p.root.position.x) * t;
      p.root.position.y += (p.targetY - p.root.position.y) * t;
      p.root.position.z += (p.targetZ - p.root.position.z) * t;

      // 2. Smooth angular interpolation (shortest arc)
      const dyaw = Math.atan2(Math.sin(p.targetYaw - p.currentYaw), Math.cos(p.targetYaw - p.currentYaw));
      p.currentYaw += dyaw * t;
      p.root.rotation.y = p.currentYaw;

      // 3. Vehicle visibility toggle
      const isDriving = !!p.drivingVehicleId;
      if (p.model) p.model.visible = !isDriving;
      if (p.avatar && p.avatar.object) p.avatar.object.visible = !isDriving;
      if (p.nameSprite) {
        p.nameSprite.position.y = isDriving ? 2.8 : 2.4;
      }

      // 4. Resolve desired animation state
      let desiredState = p.animState || 'idle';
      if (!p.animState || p.animState === 'idle') {
        if (p.speed > 6.5) desiredState = 'sprint';
        else if (p.speed > 3.0) desiredState = 'run';
        else if (p.speed > 0.25) desiredState = 'walk';
        else desiredState = 'idle';
      }

      // 5. Animation updates with distance-based LOD throttling
      const dist = localPlayerPos ? p.root.position.distanceTo(localPlayerPos) : 10;

      if (p.model && p.mixer) {
        this._playState(p, desiredState);

        if (dist < 35) {
          // Full animation updates within 35 meters
          p.mixer.update(dt);
        } else if (dist < 85) {
          // Throttled animation updates between 35 and 85 meters: update every 3rd frame
          p.throttleCounter = (p.throttleCounter || 0) + 1;
          p.accumulatedDt = (p.accumulatedDt || 0) + dt;
          if (p.throttleCounter >= 3) {
            p.mixer.update(p.accumulatedDt);
            p.accumulatedDt = 0;
            p.throttleCounter = 0;
          }
        } else {
          // Static pose beyond 85 meters (skip mixer computation)
        }
      } else if (p.avatar && p.avatar.update) {
        // Fallback procedural animation update
        p.avatar.update(dt, {
          speed: p.speed,
          grounded: true,
          velocityY: 0,
        });
      }
    }
  }

  getPlayerList() {
    return Array.from(this.remotePlayers.values()).map((p) => ({
      id: p.id,
      username: p.username,
      x: p.root.position.x,
      z: p.root.position.z,
    }));
  }

  clear() {
    for (const id of Array.from(this.remotePlayers.keys())) {
      this.removePlayer(id);
    }
  }
}
