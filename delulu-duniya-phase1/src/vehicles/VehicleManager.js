import * as THREE from 'three';
import { Vehicle } from './Vehicle.js';

export class VehicleManager {
  constructor(scene, buildingColliders, vehicleSpawns = []) {
    this.scene = scene;
    this.buildingColliders = buildingColliders;
    this.vehicles = [];
    this.activeVehicle = null;
    this.cameraMode = 0; // 0: chase, 1: cockpit/hood, 2: far chase

    this.spawnDefaultFleet(vehicleSpawns);
  }

  spawnDefaultFleet(spawns) {
    spawns.forEach((s, idx) => {
      this.spawnVehicle(`v_${idx}`, s.type, s.x, s.z, s.heading);
    });
  }

  spawnVehicle(id, type, x, z, heading) {
    const v = new Vehicle(id, type, x, z, heading, this.scene, this.buildingColliders);
    this.vehicles.push(v);
    return v;
  }

  getNearestVehicle(playerPos, maxDist = 4.0) {
    let nearest = null;
    let minDist = maxDist;
    for (const v of this.vehicles) {
      if (v === this.activeVehicle) continue;
      const d = Math.hypot(playerPos.x - v.position.x, playerPos.z - v.position.z);
      if (d < minDist) {
        minDist = d;
        nearest = v;
      }
    }
    return nearest;
  }

  enterVehicle(vehicle, playerRoot, character) {
    this.activeVehicle = vehicle;
    vehicle.enter(playerRoot);
    if (character) {
      character.setFirstPersonView(true); // hide character body while driving
    }
  }

  exitVehicle(playerRoot, character) {
    if (!this.activeVehicle) return null;
    const v = this.activeVehicle;
    v.exit();

    // Place player beside car (on driver side, rotated by heading)
    const sideAngle = v.heading + Math.PI / 2;
    playerRoot.position.x = v.position.x + Math.cos(sideAngle) * 2.2;
    playerRoot.position.z = v.position.z - Math.sin(sideAngle) * 2.2;
    playerRoot.position.y = 0;

    if (character) {
      character.setFirstPersonView(false); // restore body visibility
    }

    this.activeVehicle = null;
    return v;
  }

  cycleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 3;
    return this.cameraMode;
  }

  updateCamera(camera, dt) {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    const heading = v.heading;

    // Car forward vector
    const forwardX = Math.cos(heading);
    const forwardZ = -Math.sin(heading);

    if (this.cameraMode === 0) {
      // Third-person smooth chase camera
      const targetPos = new THREE.Vector3(
        v.position.x - forwardX * 6.5,
        v.position.y + 2.8,
        v.position.z - forwardZ * 6.5
      );
      camera.position.lerp(targetPos, 1 - Math.exp(-12 * dt));
      const lookTarget = new THREE.Vector3(
        v.position.x + forwardX * 3.5,
        v.position.y + 1.2,
        v.position.z + forwardZ * 3.5
      );
      camera.lookAt(lookTarget);
    } else if (this.cameraMode === 1) {
      // Hood / Cockpit camera
      const hoodPos = new THREE.Vector3(
        v.position.x + forwardX * 0.4,
        v.position.y + 1.4,
        v.position.z + forwardZ * 0.4
      );
      camera.position.copy(hoodPos);
      const lookTarget = new THREE.Vector3(
        v.position.x + forwardX * 12.0,
        v.position.y + 1.2,
        v.position.z + forwardZ * 12.0
      );
      camera.lookAt(lookTarget);
    } else {
      // Far chase camera
      const farPos = new THREE.Vector3(
        v.position.x - forwardX * 10.5,
        v.position.y + 4.5,
        v.position.z - forwardZ * 10.5
      );
      camera.position.lerp(farPos, 1 - Math.exp(-8 * dt));
      camera.lookAt(v.position.x, v.position.y + 1.2, v.position.z);
    }
  }

  update(dt, input = {}) {
    // Only update active vehicle with driving controls
    if (this.activeVehicle) {
      this.activeVehicle.update(dt, input);
    }
  }
}
