import * as THREE from 'three';

/**
 * PedestrianManager manages ambient NPC pedestrians walking sidewalks, plazas and parks.
 * Features:
 * - Sidewalk and plaza waypoint routes with building avoidance.
 * - Procedural leg/arm swing locomotion animation.
 * - Low-overhead stylized geometry with vibrant streetwear color palettes.
 * - Distance-based activation (LOD): simulated/visible within 60m of player.
 * - NPC Personality system with behavioral variations.
 * - Collision avoidance with buildings, other NPCs, vehicles, and player.
 * - Stuck detection and auto-recovery.
 * - State machine: idle, walking, waiting, interacting, fleeing.
 */
export class PedestrianManager {
  constructor(scene, buildingColliders = []) {
    this.scene = scene;
    this.buildingColliders = buildingColliders;
    this.pedestrians = [];
    this.routes = this._buildPedestrianRoutes();
    this.raycaster = new THREE.Raycaster();
    this.tempVec = new THREE.Vector3();

    // Shared geometries
    this.headGeom = new THREE.SphereGeometry(0.2, 10, 10);
    this.torsoGeom = new THREE.BoxGeometry(0.5, 0.65, 0.28);
    this.limbGeom = new THREE.BoxGeometry(0.16, 0.65, 0.16);

    // Color palettes (Streetwear vibe)
    this.skinColors = [0xd6a374, 0xb87d4b, 0x8d5524, 0xf0cbb0];
    this.hoodieColors = [0xff0054, 0x00f5d4, 0x7b2cbf, 0xffbe0b, 0x3a86ff, 0x2ec4b6, 0xe71d36];
    this.pantsColors = [0x1a1a24, 0x2b2d42, 0x4a4e69, 0xdfe2fe];

    // NPC Personality types
    this.personalityTypes = [
      'friendly', 'shy', 'energetic', 'busy', 'curious',
      'lazy', 'social', 'professional', 'distracted'
    ];

    this._spawnPedestrians();
  }

  _buildPedestrianRoutes() {
    return [
      // Route 0: Downtown Central Plaza Loop
      [
        { x: -10, z: 18 },
        { x: 10, z: 18 },
        { x: 10, z: 36 },
        { x: -10, z: 36 },
      ],
      // Route 1: Downtown Central Plaza Reverse Loop
      [
        { x: -8, z: 34 },
        { x: 8, z: 34 },
        { x: 8, z: 20 },
        { x: -8, z: 20 },
      ],
      // Route 2: Central East-West Sidewalk (North side at z = 9.5)
      [
        { x: -160, z: 9.5 },
        { x: 160, z: 9.5 },
      ],
      // Route 3: Central East-West Sidewalk (South side at z = -9.5)
      [
        { x: 160, z: -9.5 },
        { x: -160, z: -9.5 },
      ],
      // Route 4: Central North-South Sidewalk (East side at x = 9.5)
      [
        { x: 9.5, z: -160 },
        { x: 9.5, z: 160 },
      ],
      // Route 5: Central North-South Sidewalk (West side at x = -9.5)
      [
        { x: -9.5, z: 160 },
        { x: -9.5, z: -160 },
      ],
      // Route 6: Zen Park Nature Walk
      [
        { x: 120, z: 120 },
        { x: 150, z: 120 },
        { x: 150, z: 150 },
        { x: 120, z: 150 },
      ],
      // Route 7: Entertainment District Neon Promenade
      [
        { x: -140, z: -110 },
        { x: -110, z: -110 },
        { x: -110, z: -140 },
        { x: -140, z: -140 },
      ],
    ];
  }

  _createPedestrianMesh(skinHex, hoodieHex, pantsHex) {
    const group = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.6 });
    const hoodieMat = new THREE.MeshStandardMaterial({ color: hoodieHex, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.8 });

    // Torso
    const torso = new THREE.Mesh(this.torsoGeom, hoodieMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    group.add(torso);

    // Head
    const head = new THREE.Mesh(this.headGeom, skinMat);
    head.position.y = 1.55;
    head.castShadow = true;
    group.add(head);

    // Left Arm
    const leftArm = new THREE.Mesh(this.limbGeom, hoodieMat);
    leftArm.position.set(-0.35, 1.0, 0);
    leftArm.geometry.center();
    group.add(leftArm);

    // Right Arm
    const rightArm = new THREE.Mesh(this.limbGeom, hoodieMat);
    rightArm.position.set(0.35, 1.0, 0);
    rightArm.geometry.center();
    group.add(rightArm);

    // Left Leg
    const leftLeg = new THREE.Mesh(this.limbGeom, pantsMat);
    leftLeg.position.set(-0.16, 0.4, 0);
    leftLeg.geometry.center();
    leftLeg.castShadow = true;
    group.add(leftLeg);

    // Right Leg
    const rightLeg = new THREE.Mesh(this.limbGeom, pantsMat);
    rightLeg.position.set(0.16, 0.4, 0);
    rightLeg.geometry.center();
    rightLeg.castShadow = true;
    group.add(rightLeg);

    return {
      group,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      head,
    };
  }

  _assignPersonality(index) {
    const personality = this.personalityTypes[index % this.personalityTypes.length];
    const configs = {
      friendly: { walkSpeed: 1.3, idleChance: 0.15, reactionRadius: 4.0, socialRadius: 5.0 },
      shy: { walkSpeed: 1.0, idleChance: 0.25, reactionRadius: 3.0, socialRadius: 2.0 },
      energetic: { walkSpeed: 1.8, idleChance: 0.05, reactionRadius: 5.0, socialRadius: 4.0 },
      busy: { walkSpeed: 1.6, idleChance: 0.08, reactionRadius: 2.5, socialRadius: 1.5 },
      curious: { walkSpeed: 1.2, idleChance: 0.20, reactionRadius: 6.0, socialRadius: 3.0 },
      lazy: { walkSpeed: 0.9, idleChance: 0.35, reactionRadius: 2.0, socialRadius: 1.0 },
      social: { walkSpeed: 1.4, idleChance: 0.12, reactionRadius: 4.5, socialRadius: 6.0 },
      professional: { walkSpeed: 1.5, idleChance: 0.10, reactionRadius: 3.0, socialRadius: 2.0 },
      distracted: { walkSpeed: 1.1, idleChance: 0.30, reactionRadius: 3.5, socialRadius: 2.5 },
    };
    return { ...configs[personality], personality };
  }

  _spawnPedestrians() {
    const count = 20; // Increased from 14 for more lively city
    for (let i = 0; i < count; i++) {
      const routeIndex = i % this.routes.length;
      const route = this.routes[routeIndex];
      const wpIndex = Math.floor(Math.random() * route.length);
      const startWp = route[wpIndex];
      const nextWp = route[(wpIndex + 1) % route.length];

      const frac = Math.random();
      const x = startWp.x + (nextWp.x - startWp.x) * frac;
      const z = startWp.z + (nextWp.z - startWp.z) * frac;

      // Validate spawn position - not inside building
      if (this._isPositionBlocked(x, z)) {
        continue; // Skip this spawn
      }

      const skin = this.skinColors[i % this.skinColors.length];
      const hoodie = this.hoodieColors[i % this.hoodieColors.length];
      const pants = this.pantsColors[i % this.pantsColors.length];

      const parts = this._createPedestrianMesh(skin, hoodie, pants);
      parts.group.position.set(x, 0, z);
      this.scene.add(parts.group);

      const heading = Math.atan2(nextWp.x - startWp.x, nextWp.z - startWp.z);
      parts.group.rotation.y = heading;

      const personality = this._assignPersonality(i);

      this.pedestrians.push({
        id: `pedestrian_${i}`,
        parts,
        mesh: parts.group,
        route,
        currentWpIndex: (wpIndex + 1) % route.length,
        baseSpeed: personality.walkSpeed,
        speed: personality.walkSpeed,
        heading,
        walkCycle: Math.random() * Math.PI * 2,
        personality: personality.personality,
        personalityConfig: personality,
        state: 'walking', // 'walking', 'idle', 'waiting', 'interacting', 'fleeing'
        stateTimer: 0,
        idleDuration: 0,
        targetInteraction: null,
        stuckTimer: 0,
        lastPosition: new THREE.Vector3(x, 0, z),
        lastValidWpIndex: (wpIndex + 1) % route.length,
        sidewalkOffset: (Math.random() - 0.5) * 1.5, // Slight variation from center of sidewalk
      });
    }
  }

  _isPositionBlocked(x, z, radius = 0.6) {
    for (const b of this.buildingColliders) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  _findSafePositionNear(x, z, maxRadius = 5) {
    // Try current position first
    if (!this._isPositionBlocked(x, z)) return { x, z };

    // Spiral search for valid position
    for (let r = 1; r <= maxRadius; r += 0.5) {
      const steps = Math.max(8, Math.floor(r * 4));
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const tx = x + Math.sin(angle) * r;
        const tz = z + Math.cos(angle) * r;
        if (!this._isPositionBlocked(tx, tz)) return { x: tx, z: tz };
      }
    }
    return null; // No safe position found
  }

  _checkObstacleAhead(ped, dt, playerPos, vehicles = [], otherPeds = []) {
    const mesh = ped.mesh;
    const px = mesh.position.x;
    const pz = mesh.position.z;
    const forwardX = Math.sin(ped.heading);
    const forwardZ = Math.cos(ped.heading);
    const checkDist = 3.0 + ped.speed * dt * 2; // Dynamic lookahead based on speed

    // Check buildings
    for (const b of this.buildingColliders) {
      // Check if building is in front
      const toBuildingX = b.minX - px;
      const toBuildingZ = b.minZ - pz;
      const dist = Math.hypot(toBuildingX, toBuildingZ);
      if (dist < checkDist) {
        const dot = forwardX * (toBuildingX / dist) + forwardZ * (toBuildingZ / dist);
        if (dot > 0.3) { // Building roughly in front
          // Check if path intersects building bounds expanded by pedestrian radius
          const expandedMinX = b.minX - 0.6;
          const expandedMaxX = b.maxX + 0.6;
          const expandedMinZ = b.minZ - 0.6;
          const expandedMaxZ = b.maxZ + 0.6;

          // Raycast against expanded building box
          const nextX = px + forwardX * checkDist;
          const nextZ = pz + forwardZ * checkDist;
          if (nextX >= expandedMinX && nextX <= expandedMaxX &&
              nextZ >= expandedMinZ && nextZ <= expandedMaxZ) {
            return { type: 'building', x: px, z: pz };
          }
        }
      }
    }

    // Check player
    if (playerPos) {
      const dx = playerPos.x - px;
      const dz = playerPos.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < checkDist && dist > 0.5) {
        const dot = forwardX * (dx / dist) + forwardZ * (dz / dist);
        if (dot > 0.5) {
          return { type: 'player', x: playerPos.x, z: playerPos.z, distance: dist };
        }
      }
    }

    // Check vehicles
    for (const v of vehicles) {
      const dx = v.position.x - px;
      const dz = v.position.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < checkDist && dist > 0.5) {
        const dot = forwardX * (dx / dist) + forwardZ * (dz / dist);
        if (dot > 0.4) {
          return { type: 'vehicle', x: v.position.x, z: v.position.z, distance: dist, speed: v.speed || 0 };
        }
      }
    }

    // Check other pedestrians (separation)
    for (const other of otherPeds) {
      if (other === ped) continue;
      const dx = other.mesh.position.x - px;
      const dz = other.mesh.position.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.5 && dist > 0.1) {
        const dot = forwardX * (dx / dist) + forwardZ * (dz / dist);
        if (dot > 0.3) {
          return { type: 'pedestrian', x: other.mesh.position.x, z: other.mesh.position.z, distance: dist };
        }
      }
    }

    return null;
  }

  _steerAroundObstacle(ped, obstacle, dt) {
    if (!obstacle) return false;

    const mesh = ped.mesh;
    const px = mesh.position.x;
    const pz = mesh.position.z;

    // Calculate steering direction (away from obstacle)
    const awayX = px - obstacle.x;
    const awayZ = pz - obstacle.z;
    const awayDist = Math.hypot(awayX, awayZ);
    if (awayDist < 0.01) return false;

    const awayNormX = awayX / awayDist;
    const awayNormZ = awayZ / awayDist;

    // Desired heading away from obstacle
    const desiredHeading = Math.atan2(awayNormX, awayNormZ);
    const angleDiff = Math.atan2(Math.sin(desiredHeading - ped.heading), Math.cos(desiredHeading - ped.heading));

    // Strong steering correction
    ped.heading += angleDiff * Math.min(1.0, 8.0 * dt);
    mesh.rotation.y = ped.heading;

    // Slow down when avoiding
    ped.speed = Math.max(0.5, ped.baseSpeed * 0.3);

    return true;
  }

  update(dt, playerPos, vehicles = []) {
    const ACTIVATION_DIST_SQ = 60 * 60; // 60m distance activation

    for (const ped of this.pedestrians) {
      const mesh = ped.mesh;
      const px = mesh.position.x;
      const pz = mesh.position.z;

      // Distance LOD check
      const dPlayerSq = playerPos ? (px - playerPos.x) ** 2 + (pz - playerPos.z) ** 2 : 100;
      const isActive = dPlayerSq <= ACTIVATION_DIST_SQ;
      mesh.visible = isActive;

      if (!isActive) {
        // Beyond 60m: skip limb animation but still update position slowly
        continue;
      }

      // Stuck detection - check if position hasn't changed significantly
      const movedDist = Math.hypot(px - ped.lastPosition.x, pz - ped.lastPosition.z);
      if (movedDist < 0.05 && ped.speed > 0.5) {
        ped.stuckTimer += dt;
        if (ped.stuckTimer > 2.0) {
          // Stuck! Try to recover
          this._recoverStuckPedestrian(ped);
          ped.stuckTimer = 0;
        }
      } else {
        ped.stuckTimer = 0;
        ped.lastPosition.set(px, 0, pz);
      }

      // State machine
      ped.stateTimer += dt;

      switch (ped.state) {
        case 'walking': {
          // Check for obstacles
          const obstacle = this._checkObstacleAhead(ped, dt, playerPos, vehicles, this.pedestrians);

          if (obstacle) {
            // React based on personality
            if (ped.personalityConfig.personality === 'shy' || ped.personalityConfig.personality === 'lazy') {
              ped.state = 'waiting';
              ped.stateTimer = 0;
              ped.idleDuration = 1.0 + Math.random() * 2.0;
              ped.speed = 0;
            } else if (ped.personalityConfig.personality === 'energetic' || ped.personalityConfig.personality === 'busy') {
              // Try to steer around
              this._steerAroundObstacle(ped, obstacle, dt);
            } else {
              // Default: wait briefly
              ped.state = 'waiting';
              ped.stateTimer = 0;
              ped.idleDuration = 0.5 + Math.random() * 1.5;
              ped.speed = 0;
            }
            break;
          }

          // Random idle behavior based on personality
          if (Math.random() < ped.personalityConfig.idleChance * dt) {
            ped.state = 'idle';
            ped.stateTimer = 0;
            ped.idleDuration = 2.0 + Math.random() * 4.0;
            ped.speed = 0;
            break;
          }

          const targetWp = ped.route[ped.currentWpIndex];
          const dx = targetWp.x - px;
          const dz = targetWp.z - pz;
          const distToWp = Math.hypot(dx, dz);

          // Advance waypoint
          if (distToWp < 1.5) {
            ped.currentWpIndex = (ped.currentWpIndex + 1) % ped.route.length;
            ped.lastValidWpIndex = ped.currentWpIndex;
          }

          // Desired heading towards waypoint
          const targetHeading = Math.atan2(dx, dz);
          let angleDiff = Math.atan2(Math.sin(targetHeading - ped.heading), Math.cos(targetHeading - ped.heading));

          // Apply sidewalk offset for more natural movement
          if (ped.sidewalkOffset !== 0) {
            const perpendicularHeading = targetHeading + Math.PI / 2;
            const offsetX = Math.sin(perpendicularHeading) * ped.sidewalkOffset;
            const offsetZ = Math.cos(perpendicularHeading) * ped.sidewalkOffset;
            const offsetTargetX = targetWp.x + offsetX;
            const offsetTargetZ = targetWp.z + offsetZ;
            const offsetDx = offsetTargetX - px;
            const offsetDz = offsetTargetZ - pz;
            const offsetHeading = Math.atan2(offsetDx, offsetDz);
            angleDiff = Math.atan2(Math.sin(offsetHeading - ped.heading), Math.cos(offsetHeading - ped.heading));
          }

          ped.heading += angleDiff * Math.min(1.0, 4.0 * dt);
          mesh.rotation.y = ped.heading;

          // Move forward
          const moveX = Math.sin(ped.heading) * ped.speed * dt;
          const moveZ = Math.cos(ped.heading) * ped.speed * dt;

          // Check collision before moving
          const nextX = px + moveX;
          const nextZ = pz + moveZ;

          if (!this._isPositionBlocked(nextX, nextZ)) {
            mesh.position.x = nextX;
            mesh.position.z = nextZ;
          } else {
            // Hit building - try to find alternate path
            ped.state = 'waiting';
            ped.stateTimer = 0;
            ped.idleDuration = 0.5;
            ped.speed = 0;
          }

          // Natural swinging locomotion animation
          ped.walkCycle += dt * ped.speed * 6.0;
          const swing = Math.sin(ped.walkCycle) * 0.5;

          ped.parts.leftLeg.rotation.x = swing;
          ped.parts.rightLeg.rotation.x = -swing;
          ped.parts.leftArm.rotation.x = -swing * 0.7;
          ped.parts.rightArm.rotation.x = swing * 0.7;

          // Slight vertical bounce
          mesh.position.y = Math.abs(Math.cos(ped.walkCycle)) * 0.04;
          break;
        }

        case 'idle': {
          // Idle animation - look around, shift weight
          ped.walkCycle += dt * 0.5;
          const idleSway = Math.sin(ped.walkCycle * 0.7) * 0.1;
          ped.parts.leftArm.rotation.x = idleSway * 0.5;
          ped.parts.rightArm.rotation.x = -idleSway * 0.5;
          ped.parts.head.rotation.y = Math.sin(ped.walkCycle * 0.3) * 0.3;

          if (ped.stateTimer >= ped.idleDuration) {
            ped.state = 'walking';
            ped.speed = ped.baseSpeed;
            ped.stateTimer = 0;
          }
          break;
        }

        case 'waiting': {
          // Waiting for obstacle to clear
          ped.speed = 0;
          ped.walkCycle += dt * 0.3;

          // Check if obstacle is gone
          const obstacle = this._checkObstacleAhead(ped, dt, playerPos, vehicles, this.pedestrians);
          if (!obstacle && ped.stateTimer >= ped.idleDuration) {
            ped.state = 'walking';
            ped.speed = ped.baseSpeed;
            ped.stateTimer = 0;
          } else if (ped.stateTimer > 5.0) {
            // Waited too long, try different route
            ped.currentWpIndex = (ped.currentWpIndex + 1) % ped.route.length;
            ped.state = 'walking';
            ped.speed = ped.baseSpeed;
            ped.stateTimer = 0;
          }
          break;
        }

        case 'interacting': {
          // Interaction with player or other NPC
          ped.speed = 0;
          if (ped.stateTimer >= ped.idleDuration) {
            ped.state = 'walking';
            ped.speed = ped.baseSpeed;
            ped.targetInteraction = null;
            ped.stateTimer = 0;
          }
          break;
        }

        case 'fleeing': {
          // Flee from danger (e.g., fast vehicle)
          ped.speed = ped.baseSpeed * 2.0;
          ped.walkCycle += dt * ped.speed * 8.0;
          const swing = Math.sin(ped.walkCycle) * 0.7;
          ped.parts.leftLeg.rotation.x = swing;
          ped.parts.rightLeg.rotation.x = -swing;
          ped.parts.leftArm.rotation.x = -swing;
          ped.parts.rightArm.rotation.x = swing;

          if (ped.stateTimer >= ped.idleDuration) {
            ped.state = 'walking';
            ped.speed = ped.baseSpeed;
            ped.stateTimer = 0;
          }
          break;
        }
      }

      // Player interaction check
      if (playerPos && ped.state === 'walking' || ped.state === 'idle') {
        const dx = playerPos.x - px;
        const dz = playerPos.z - pz;
        const dist = Math.hypot(dx, dz);

        if (dist < ped.personalityConfig.reactionRadius) {
          // React to player based on personality
          if (ped.personalityConfig.personality === 'friendly' || ped.personalityConfig.personality === 'curious') {
            // Turn to look at player
            const lookHeading = Math.atan2(dx, dz);
            const angleDiff = Math.atan2(Math.sin(lookHeading - ped.heading), Math.cos(lookHeading - ped.heading));
            ped.heading += angleDiff * Math.min(1.0, 3.0 * dt);
            mesh.rotation.y = ped.heading;
          } else if (ped.personalityConfig.personality === 'shy') {
            // Move away slightly
            ped.state = 'waiting';
            ped.idleDuration = 1.0;
            ped.stateTimer = 0;
          }
        }

        // Social interaction with other NPCs
        if (dist < ped.personalityConfig.socialRadius && ped.personalityConfig.personality === 'social') {
          // Could add NPC-NPC interaction here
        }
      }
    }
  }

  _recoverStuckPedestrian(ped) {
    const mesh = ped.mesh;
    const px = mesh.position.x;
    const pz = mesh.position.z;

    // Try to find a valid nearby position
    const safePos = this._findSafePositionNear(px, pz, 3);
    if (safePos) {
      mesh.position.set(safePos.x, 0, safePos.z);
      ped.currentWpIndex = ped.lastValidWpIndex;
      ped.stuckTimer = 0;
    } else {
      // Reset to start of route
      const startWp = ped.route[0];
      mesh.position.set(startWp.x, 0, startWp.z);
      ped.currentWpIndex = 1;
      ped.lastValidWpIndex = 1;
      ped.heading = Math.atan2(ped.route[1].x - startWp.x, ped.route[1].z - startWp.z);
      mesh.rotation.y = ped.heading;
    }
    ped.speed = ped.baseSpeed;
    ped.state = 'walking';
  }

  dispose() {
    for (const p of this.pedestrians) {
      this.scene.remove(p.mesh);
    }
    this.pedestrians = [];
  }
}
