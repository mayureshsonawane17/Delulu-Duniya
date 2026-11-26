import * as THREE from 'three';
import { createPlaceholderAvatar } from '../player/placeholderAvatar.js';

export class RemotePlayerManager {
  constructor(scene) {
    this.scene = scene;
    this.remotePlayers = new Map(); // id -> { root, avatar, nameSprite, targetX, targetY, targetZ, targetYaw, currentYaw }
  }

  createNameSprite(name, level = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(16, 24, 32, 0.75)';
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
    const spriteMat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.2, 0.8, 1);
    sprite.position.y = 2.4;
    return sprite;
  }

  addPlayer(playerData) {
    if (this.remotePlayers.has(playerData.id)) return;

    const group = new THREE.Group();
    group.position.set(playerData.x, playerData.y || 0, playerData.z);
    group.rotation.y = playerData.yaw || 0;

    // Use procedural avatar for remote players for lightweight multi-agent rendering
    const avatar = createPlaceholderAvatar();
    group.add(avatar.object);

    const nameSprite = this.createNameSprite(playerData.username, 1);
    group.add(nameSprite);

    this.scene.add(group);

    const record = {
      id: playerData.id,
      username: playerData.username,
      root: group,
      avatar,
      nameSprite,
      targetX: playerData.x,
      targetY: playerData.y || 0,
      targetZ: playerData.z,
      targetYaw: playerData.yaw || 0,
      currentYaw: playerData.yaw || 0,
      speed: 0,
      animState: playerData.animState || 'idle',
      drivingVehicleId: playerData.drivingVehicleId || null,
    };

    if (playerData.customization && avatar.materials) {
      this.applyCustomization(record, playerData.customization);
    }

    this.remotePlayers.set(playerData.id, record);
    return record;
  }

  applyCustomization(record, cust) {
    if (!cust || !record.avatar) return;
    const mats = record.avatar.materials;
    if (mats && mats.length >= 2) {
      if (cust.hoodieColor) mats[0].color.set(cust.hoodieColor);
      if (cust.pantsColor && mats[3]) mats[3].color.set(cust.pantsColor);
    }
  }

  updatePlayerState(playerData) {
    const p = this.remotePlayers.get(playerData.id);
    if (!p) {
      this.addPlayer(playerData);
      return;
    }
    p.targetX = playerData.x;
    p.targetY = playerData.y || 0;
    p.targetZ = playerData.z;
    p.targetYaw = playerData.yaw;
    p.speed = playerData.speed || 0;
    p.animState = playerData.animState || 'idle';
    p.drivingVehicleId = playerData.drivingVehicleId || null;

    if (playerData.customization) {
      this.applyCustomization(p, playerData.customization);
    }
  }

  removePlayer(id) {
    const p = this.remotePlayers.get(id);
    if (!p) return;
    this.scene.remove(p.root);
    if (p.avatar && p.avatar.dispose) p.avatar.dispose();
    this.remotePlayers.delete(id);
  }

  update(dt) {
    for (const p of this.remotePlayers.values()) {
      // Smooth interpolation towards target position
      const t = 1 - Math.exp(-14 * dt);
      p.root.position.x += (p.targetX - p.root.position.x) * t;
      p.root.position.y += (p.targetY - p.root.position.y) * t;
      p.root.position.z += (p.targetZ - p.root.position.z) * t;

      // Angular interpolation
      const dyaw = Math.atan2(Math.sin(p.targetYaw - p.currentYaw), Math.cos(p.targetYaw - p.currentYaw));
      p.currentYaw += dyaw * t;
      p.root.rotation.y = p.currentYaw;

      // Hide remote avatar if driving
      p.avatar.object.visible = !p.drivingVehicleId;

      // Update procedural animation
      if (p.avatar.update) {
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
