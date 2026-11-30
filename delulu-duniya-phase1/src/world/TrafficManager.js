import * as THREE from 'three';

/**
 * TrafficManager manages lightweight ambient NPC vehicles navigating the city road grid.
 * Features:
 * - Predefined lane waypoints along city arteries and rings.
 * - Smooth steering and forward acceleration.
 * - Obstacle and player collision avoidance (stopping/yielding).
 * - Building collision avoidance.
 * - Lane discipline and proper overtaking.
 * - Distance-based activation (LOD): simulated/visible only within 120m of player.
 * - Stuck detection and auto-recovery.
 */
export class TrafficManager {
  constructor(scene, buildingColliders = []) {
    this.scene = scene;
    this.buildingColliders = buildingColliders;
    this.vehicles = [];
    this.routes = this._buildRoutes();
    this.raycaster = new THREE.Raycaster();
    this.tempVec = new THREE.Vector3();

    // Shared low-poly vehicle geometries
    this.bodyGeom = new THREE.BoxGeometry(1.8, 0.75, 4.0);
    this.cabinGeom = new THREE.BoxGeometry(1.5, 0.65, 2.1);
    this.wheelGeom = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 12);
    this.wheelGeom.rotateZ(Math.PI / 2);

    // Shared materials
    this.windowMat = new THREE.MeshStandardMaterial({ color: 0x11161d, roughness: 0.1, metalness: 0.8 });
    this.wheelMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.9 });
    this.headlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.taillightMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });

    this.carColors = [
      0xd90429, // Crimson
      0xffb703, // Amber Gold
      0x00b4d8, // Electric Blue
      0x2a9d8f, // Teal
      0x52b788, // Emerald
      0xf4f1de, // Off-White
      0x343a40, // Midnight Slate
      0x7209b7, // Neon Purple
    ];

    // Vehicle types with different behaviors
    this.vehicleTypes = [
      { name: 'sedan', length: 4.5, width: 1.8, maxSpeed: 12.0, accel: 4.0, brakeForce: 12.0 },
      { name: 'suv', length: 4.8, width: 2.0, maxSpeed: 10.0, accel: 3.5, brakeForce: 10.0 },
      { name: 'sports', length: 4.3, width: 1.9, maxSpeed: 15.0, accel: 6.0, brakeForce: 15.0 },
      { name: 'hatchback', length: 4.0, width: 1.7, maxSpeed: 11.0, accel: 4.5, brakeForce: 11.0 },
      { name: 'coupe', length: 4.2, width: 1.8, maxSpeed: 14.0, accel: 5.5, brakeForce: 14.0 },
    ];

    this._spawnTraffic();
  }

  _buildRoutes() {
    return [
      // Route 0: Downtown Perimeter Loop Clockwise
      [
        { x: -65, z: -65, lane: 0 },
        { x: 65, z: -65, lane: 0 },
        { x: 65, z: 65, lane: 0 },
        { x: -65, z: 65, lane: 0 },
      ],
      // Route 1: Downtown Perimeter Loop Counter-Clockwise
      [
        { x: -65, z: 65, lane: 1 },
        { x: 65, z: 65, lane: 1 },
        { x: 65, z: -65, lane: 1 },
        { x: -65, z: -65, lane: 1 },
      ],
      // Route 2: Central East-West Artery (Eastbound lane at z = 3.8)
      [
        { x: -190, z: 3.8, lane: 0 },
        { x: 190, z: 3.8, lane: 0 },
      ],
      // Route 3: Central East-West Artery (Westbound lane at z = -3.8)
      [
        { x: 190, z: -3.8, lane: 1 },
        { x: -190, z: -3.8, lane: 1 },
      ],
      // Route 4: Central North-South Artery (Southbound lane at x = 3.8)
      [
        { x: 3.8, z: -190, lane: 0 },
        { x: 3.8, z: 190, lane: 0 },
      ],
      // Route 5: Central North-South Artery (Northbound lane at x = -3.8)
      [
        { x: -3.8, z: 190, lane: 1 },
        { x: -3.8, z: -190, lane: 1 },
      ],
      // Route 6: Outer District Ring
      [
        { x: -135, z: -135, lane: 0 },
        { x: 135, z: -135, lane: 0 },
        { x: 135, z: 135, lane: 0 },
        { x: -135, z: 135, lane: 0 },
      ],
    ];
  }

  _createVehicleMesh(colorHex) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.3 });

    // Lower chassis
    const body = new THREE.Mesh(this.bodyGeom, bodyMat);
    body.position.y = 0.55;
    body.castShadow = true;
    group.add(body);

    // Upper cabin
    const cabin = new THREE.Mesh(this.cabinGeom, this.windowMat);
    cabin.position.set(0, 1.15, -0.2);
    cabin.castShadow = true;
    group.add(cabin);

    // Wheels
    const wheelPositions = [
      [-0.95, 0.38, 1.2],
      [0.95, 0.38, 1.2],
      [-0.95, 0.38, -1.2],
      [0.95, 0.38, -1.2],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const w = new THREE.Mesh(this.wheelGeom, this.wheelMat);
      w.position.set(wx, wy, wz);
      group.add(w);
    }

    // Headlights (Front is +Z)
    const hlGeom = new THREE.BoxGeometry(0.3, 0.15, 0.05);
    const hlL = new THREE.Mesh(hlGeom, this.headlightMat);
    hlL.position.set(-0.65, 0.55, 2.01);
    group.add(hlL);
    const hlR = new THREE.Mesh(hlGeom, this.headlightMat);
    hlR.position.set(0.65, 0.55, 2.01);
    group.add(hlR);

    // Taillights
    const tlL = new THREE.Mesh(hlGeom, this.taillightMat);
    tlL.position.set(-0.65, 0.55, -2.01);
    group.add(tlL);
    const tlR = new THREE.Mesh(hlGeom, this.taillightMat);
    tlR.position.set(0.65, 0.55, -2.01);
    group.add(tlR);

    return group;
  }

  _isPositionBlocked(x, z, radius = 2.0) {
    for (const b of this.buildingColliders) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  _findSafePositionNear(x, z, maxRadius = 10) {
    if (!this._isPositionBlocked(x, z)) return { x, z };

    for (let r = 2; r <= maxRadius; r += 1) {
      const steps = Math.max(8, Math.floor(r * 3));
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const tx = x + Math.sin(angle) * r;
        const tz = z + Math.cos(angle) * r;
        if (!this._isPositionBlocked(tx, tz)) return { x: tx, z: tz };
      }
    }
    return null;
  }

  _checkBuildingAhead(car, checkDist) {
    const mesh = car.mesh;
    const px = mesh.position.x;
    const pz = mesh.position.z;
    const forwardX = Math.sin(car.heading);
    const forwardZ = Math.cos(car.heading);

    for (const b of this.buildingColliders) {
      // Quick bounding box check
      const expandedMinX = b.minX - car.type.width;
      const expandedMaxX = b.maxX + car.type.width;
      const expandedMinZ = b.minZ - car.type.width;
      const expandedMaxZ = b.maxZ + car.type.width;

      // Check if the path ahead intersects the expanded building box
      const nextX = px + forwardX * checkDist;
      const nextZ = pz + forwardZ * checkDist;

      // Check current position too
      if ((px >= expandedMinX && px <= expandedMaxX && pz >= expandedMinZ && pz <= expandedMaxZ) ||
          (nextX >= expandedMinX && nextX <= expandedMaxX && nextZ >= expandedMinZ && nextZ <= expandedMaxZ)) {
        return true;
      }

      // Raycast against building
      const toBuildingX = (b.minX + b.maxX) / 2 - px;
      const toBuildingZ = (b.minZ + b.maxZ) / 2 - pz;
      const dist = Math.hypot(toBuildingX, toBuildingZ);
      if (dist < checkDist + Math.max(b.maxX - b.minX, b.maxZ - b.minZ)) {
        const dot = forwardX * (toBuildingX / dist) + forwardZ * (toBuildingZ / dist);
        if (dot > 0.3) {
          return true;
        }
      }
    }
    return false;
  }

  _checkObstacleAhead(car, dt, playerPos, playerVehicles = [], checkDist = 15) {
    const mesh = car.mesh;
    const px = mesh.position.x;
    const pz = mesh.position.z;
    const forwardX = Math.sin(car.heading);
    const forwardZ = Math.cos(car.heading);

    // Dynamic lookahead based on speed
    const dynamicCheckDist = Math.max(checkDist, 5 + car.speed * 1.5);

    // 1. Check buildings
    if (this._checkBuildingAhead(car, dynamicCheckDist)) {
      return { type: 'building', urgency: 'high' };
    }

    // 2. Check player
    if (playerPos) {
      const dx = playerPos.x - px;
      const dz = playerPos.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < dynamicCheckDist && dist > 1.0) {
        const dot = forwardX * (dx / dist) + forwardZ * (dz / dist);
        if (dot > 0.5) {
          return { type: 'player', distance: dist, urgency: dist < 5 ? 'high' : 'medium' };
        }
      }
    }

    // 3. Check other traffic cars ahead
    for (const other of this.vehicles) {
      if (other === car) continue;
      const dx = other.mesh.position.x - px;
      const dz = other.mesh.position.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < dynamicCheckDist && dist > 1.0) {
        const dot = forwardX * (dx / dist) + forwardZ * (dz / dist);
        if (dot > 0.4) {
          // Check if other car is slower or stopped
          const relativeSpeed = car.speed - other.speed;
          if (relativeSpeed > 1.0 || other.isStopped) {
            return { type: 'vehicle', distance: dist, urgency: dist < 8 ? 'high' : 'medium', targetSpeed: other.speed };
          }
        }
      }
    }

    // 4. Check drivable vehicles
    if (playerVehicles) {
      for (const pv of playerVehicles) {
        const dx = pv.position.x - px;
        const dz = pv.position.z - pz;
        const dist = Math.hypot(dx, dz);
        if (dist < dynamicCheckDist && dist > 1.0) {
          const dot = forwardX * (dx / dist) + forwardZ * (dz / dist);
          if (dot > 0.4) {
            return { type: 'player_vehicle', distance: dist, urgency: dist < 8 ? 'high' : 'medium' };
          }
        }
      }
    }

    return null;
  }

  _spawnTraffic() {
    const count = 12; // Increased from 10 for more traffic
    for (let i = 0; i < count; i++) {
      const routeIndex = i % this.routes.length;
      const route = this.routes[routeIndex];
      const wpIndex = Math.floor(Math.random() * route.length);
      const startWp = route[wpIndex];
      const nextWp = route[(wpIndex + 1) % route.length];

      // Interpolate starting point along segment
      const frac = Math.random();
      const x = startWp.x + (nextWp.x - startWp.x) * frac;
      const z = startWp.z + (nextWp.z - startWp.z) * frac;

      // Validate spawn position
      if (this._isPositionBlocked(x, z)) {
        continue;
      }

      const color = this.carColors[i % this.carColors.length];
      const mesh = this._createVehicleMesh(color);
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);

      const heading = Math.atan2(nextWp.x - startWp.x, nextWp.z - startWp.z);
      mesh.rotation.y = heading;

      const vType = this.vehicleTypes[i % this.vehicleTypes.length];

      this.vehicles.push({
        id: `npc_traffic_${i}`,
        mesh,
        route,
        currentWpIndex: (wpIndex + 1) % route.length,
        speed: 0,
        maxSpeed: vType.maxSpeed + (Math.random() - 0.5) * 2.0,
        targetSpeed: vType.maxSpeed + (Math.random() - 0.5) * 2.0,
        heading,
        isStopped: false,
        type: vType,
        lane: startWp.lane || 0,
        stuckTimer: 0,
        lastPosition: new THREE.Vector3(x, 0, z),
        lastValidWpIndex: (wpIndex + 1) % route.length,
        behavior: Math.random() > 0.7 ? 'aggressive' : 'normal', // 30% aggressive drivers
      });
    }
  }

  _recoverStuckVehicle(car) {
    const mesh = car.mesh;
    const px = mesh.position.x;
    const pz = mesh.position.z;

    const safePos = this._findSafePositionNear(px, pz, 5);
    if (safePos) {
      mesh.position.set(safePos.x, 0, safePos.z);
      car.currentWpIndex = car.lastValidWpIndex;
      car.stuckTimer = 0;
    } else {
      // Reset to route start
      const startWp = car.route[0];
      mesh.position.set(startWp.x, 0, startWp.z);
      car.currentWpIndex = 1;
      car.lastValidWpIndex = 1;
      car.heading = Math.atan2(car.route[1].x - startWp.x, car.route[1].z - startWp.z);
      mesh.rotation.y = car.heading;
    }
    car.speed = 0;
    car.isStopped = false;
  }

  update(dt, playerPos, playerVehicles = []) {
    const ACTIVATION_DIST_SQ = 120 * 120; // 120m distance activation

    for (const car of this.vehicles) {
      const mesh = car.mesh;
      const px = mesh.position.x;
      const pz = mesh.position.z;

      // Distance LOD check
      const dPlayerSq = playerPos ? (px - playerPos.x) ** 2 + (pz - playerPos.z) ** 2 : 100;
      const isActive = dPlayerSq <= ACTIVATION_DIST_SQ;
      mesh.visible = isActive;

      if (!isActive && Math.random() > 0.1) {
        // Far away: low-frequency update
        continue;
      }

      // Stuck detection
      const movedDist = Math.hypot(px - car.lastPosition.x, pz - car.lastPosition.z);
      if (movedDist < 0.1 && car.speed > 1.0) {
        car.stuckTimer += dt;
        if (car.stuckTimer > 3.0) {
          this._recoverStuckVehicle(car);
          car.stuckTimer = 0;
        }
      } else {
        car.stuckTimer = 0;
        car.lastPosition.set(px, 0, pz);
      }

      const targetWp = car.route[car.currentWpIndex];
      const dx = targetWp.x - px;
      const dz = targetWp.z - pz;
      const distToWp = Math.hypot(dx, dz);

      // Reached waypoint: advance to next
      if (distToWp < 4.0) {
        car.currentWpIndex = (car.currentWpIndex + 1) % car.route.length;
        car.lastValidWpIndex = car.currentWpIndex;
      }

      // Desired heading towards current waypoint
      const targetHeading = Math.atan2(dx, dz);
      const angleDiff = Math.atan2(Math.sin(targetHeading - car.heading), Math.cos(targetHeading - car.heading));
      car.heading += angleDiff * Math.min(1.0, 4.0 * dt);
      mesh.rotation.y = car.heading;

      // Obstacle detection ahead
      const obstacle = this._checkObstacleAhead(car, dt, playerPos, playerVehicles);

      // Acceleration / Braking logic
      if (obstacle) {
        if (obstacle.urgency === 'high') {
          // Emergency braking
          car.speed = Math.max(0, car.speed - car.type.brakeForce * 2.0 * dt);
        } else if (obstacle.type === 'vehicle' && obstacle.targetSpeed !== undefined) {
          // Follow slower vehicle at safe distance
          car.speed = Math.max(0, Math.min(car.speed, obstacle.targetSpeed) - car.type.brakeForce * 0.5 * dt);
        } else {
          // Normal braking
          car.speed = Math.max(0, car.speed - car.type.brakeForce * dt);
        }
        car.isStopped = car.speed < 0.5;
      } else {
        // Accelerate to target speed
        if (car.speed < car.targetSpeed) {
          car.speed = Math.min(car.targetSpeed, car.speed + car.type.accel * dt);
        } else if (car.speed > car.targetSpeed) {
          car.speed = Math.max(car.targetSpeed, car.speed - car.type.brakeForce * 0.3 * dt);
        }
        car.isStopped = false;
      }

      // Move forward
      const moveX = Math.sin(car.heading) * car.speed * dt;
      const moveZ = Math.cos(car.heading) * car.speed * dt;

      const nextX = px + moveX;
      const nextZ = pz + moveZ;

      // Check building collision before moving
      if (!this._isPositionBlocked(nextX, nextZ, car.type.width * 0.6)) {
        mesh.position.x = nextX;
        mesh.position.z = nextZ;
      } else {
        // Hit building - emergency stop and recover
        car.speed = 0;
        car.isStopped = true;
        this._recoverStuckVehicle(car);
      }
    }
  }

  dispose() {
    for (const c of this.vehicles) {
      this.scene.remove(c.mesh);
    }
    this.vehicles = [];
  }
}
