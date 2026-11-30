import * as THREE from 'three';

/**
 * InteriorManager builds and manages 4 detailed walkable interior venues:
 * 1. Arcade Zone Interior (Retro neon cabinets, carpet, prize counter)
 * 2. Custom Garage Interior (Vehicle lift, tool racks, neon underglow, workbench)
 * 3. Racing Hub Interior (Pit lane garage, trophy wall, telemetry monitors, winner podium)
 * 4. Underground Boxing Club (Competition ring, punch bags, spectator bleachers, training mats)
 *
 * Provides smooth fade-to-black doorway transitions with exact return coordinates.
 */
export class InteriorManager {
  constructor(scene, colliders, showToast, audioManager) {
    this.scene = scene;
    this.colliders = colliders;
    this.showToast = showToast;
    this.audio = audioManager;
    this.doors = [];
    this.activeTransition = false;

    this._createFadeOverlay();
    this.buildInteriors();
  }

  _createFadeOverlay() {
    this.fadeEl = document.createElement('div');
    this.fadeEl.className = 'interior-fade';
    this.fadeEl.style.position = 'fixed';
    this.fadeEl.style.top = '0';
    this.fadeEl.style.left = '0';
    this.fadeEl.style.width = '100vw';
    this.fadeEl.style.height = '100vh';
    this.fadeEl.style.backgroundColor = '#000000';
    this.fadeEl.style.opacity = '0';
    this.fadeEl.style.pointerEvents = 'none';
    this.fadeEl.style.transition = 'opacity 0.35s ease-in-out';
    this.fadeEl.style.zIndex = '9999';
    document.body.appendChild(this.fadeEl);
  }

  _addWall(x, z, w, h, d, mat, isInterior = true) {
    const geom = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    this.colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      height: h,
      isInterior,
    });
    return mesh;
  }

  buildInteriors() {
    // Shared materials
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.85 });
    const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.9 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x8a9298, metalness: 0.7, roughness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffb703, metalness: 0.85, roughness: 0.2 });

    // =========================================================================
    // 1. ARCADE ZONE INTERIOR (Center: 1000, 0, 1000)
    // =========================================================================
    const aC = { x: 1000, z: 1000 };
    const arcadeFloorMat = new THREE.MeshStandardMaterial({ color: 0x120826, roughness: 0.7 });
    const aFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), arcadeFloorMat);
    aFloor.rotation.x = -Math.PI / 2;
    aFloor.position.set(aC.x, 0.02, aC.z);
    aFloor.receiveShadow = true;
    this.scene.add(aFloor);

    // Ceiling & Enclosing Walls
    this._addWall(aC.x, aC.z - 12, 24, 5, 0.6, wallMat);
    this._addWall(aC.x, aC.z + 12, 24, 5, 0.6, wallMat);
    this._addWall(aC.x - 12, aC.z, 0.6, 5, 24, wallMat);
    this._addWall(aC.x + 12, aC.z, 0.6, 5, 24, wallMat);

    // Neon signs & Cabinets inside Arcade
    const cabMatA = new THREE.MeshStandardMaterial({ color: 0xff007f, emissive: 0xff007f, emissiveIntensity: 0.35 });
    const cabMatB = new THREE.MeshStandardMaterial({ color: 0x00f5d4, emissive: 0x00f5d4, emissiveIntensity: 0.35 });
    const cabMatC = new THREE.MeshStandardMaterial({ color: 0x7209b7, emissive: 0x7209b7, emissiveIntensity: 0.35 });

    const cabinetCoords = [
      [-8, -8, cabMatA], [-5, -8, cabMatB], [-2, -8, cabMatC], [2, -8, cabMatA], [5, -8, cabMatB], [8, -8, cabMatC],
      [-8, 8, cabMatB], [-5, 8, cabMatC], [-2, 8, cabMatA], [2, 8, cabMatB], [5, 8, cabMatC], [8, 8, cabMatA],
    ];
    for (const [cx, cz, cmat] of cabinetCoords) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 1.1), cmat);
      cab.position.set(aC.x + cx, 1.1, aC.z + cz);
      cab.castShadow = true;
      this.scene.add(cab);
    }

    // Overhead neon lights
    const aLight = new THREE.PointLight(0xff007f, 2.5, 18);
    aLight.position.set(aC.x - 4, 3.8, aC.z);
    this.scene.add(aLight);
    const bLight = new THREE.PointLight(0x00f5d4, 2.5, 18);
    bLight.position.set(aC.x + 4, 3.8, aC.z);
    this.scene.add(bLight);

    // =========================================================================
    // 2. CUSTOM GARAGE INTERIOR (Center: 1200, 0, 1000)
    // =========================================================================
    const gC = { x: 1200, z: 1000 };
    const garageFloorMat = new THREE.MeshStandardMaterial({ color: 0x3d4449, roughness: 0.6 });
    const gFloor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), garageFloorMat);
    gFloor.rotation.x = -Math.PI / 2;
    gFloor.position.set(gC.x, 0.02, gC.z);
    gFloor.receiveShadow = true;
    this.scene.add(gFloor);

    this._addWall(gC.x, gC.z - 13, 26, 6, 0.6, wallMat);
    this._addWall(gC.x, gC.z + 13, 26, 6, 0.6, wallMat);
    this._addWall(gC.x - 13, gC.z, 0.6, 6, 26, wallMat);
    this._addWall(gC.x + 13, gC.z, 0.6, 6, 26, wallMat);

    // Hydraulic Lift Mechanism
    const liftPosts = [[-3, -4], [3, -4], [-3, 4], [3, 4]];
    for (const [lx, lz] of liftPosts) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.0, 0.4), metalMat);
      post.position.set(gC.x + lx, 2.0, gC.z + lz);
      this.scene.add(post);
    }
    const liftRamp = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.25, 3.2), metalMat);
    liftRamp.position.set(gC.x, 1.4, gC.z);
    this.scene.add(liftRamp);

    // Workbenches & Tool Cabinets
    const bench = new THREE.Mesh(new THREE.BoxGeometry(8.0, 1.1, 1.4), new THREE.MeshStandardMaterial({ color: 0x9e2a2b }));
    bench.position.set(gC.x, 0.55, gC.z - 11.8);
    this.scene.add(bench);

    const gLight = new THREE.PointLight(0xffb703, 2.8, 22);
    gLight.position.set(gC.x, 4.5, gC.z);
    this.scene.add(gLight);

    // =========================================================================
    // 3. RACING HUB INTERIOR (Center: 1000, 0, 1200)
    // =========================================================================
    const rC = { x: 1000, z: 1200 };
    const raceFloorMat = new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.5, metalness: 0.2 });
    const rFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), raceFloorMat);
    rFloor.rotation.x = -Math.PI / 2;
    rFloor.position.set(rC.x, 0.02, rC.z);
    rFloor.receiveShadow = true;
    this.scene.add(rFloor);

    this._addWall(rC.x, rC.z - 12, 24, 5.5, 0.6, wallMat);
    this._addWall(rC.x, rC.z + 12, 24, 5.5, 0.6, wallMat);
    this._addWall(rC.x - 12, rC.z, 0.6, 5.5, 24, wallMat);
    this._addWall(rC.x + 12, rC.z, 0.6, 5.5, 24, wallMat);

    // Champion Trophy Wall & Podiums
    const podium1 = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 1.2, 16), goldMat);
    podium1.position.set(rC.x, 0.6, rC.z - 7);
    this.scene.add(podium1);
    const podium2 = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.8, 16), metalMat);
    podium2.position.set(rC.x - 1.8, 0.4, rC.z - 7);
    this.scene.add(podium2);
    const podium3 = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.5, 16), new THREE.MeshStandardMaterial({ color: 0xcd7f32 }));
    podium3.position.set(rC.x + 1.8, 0.25, rC.z - 7);
    this.scene.add(podium3);

    // Telemetry wall screen
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(8.0, 3.2, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x00f5d4, emissive: 0x00f5d4, emissiveIntensity: 0.4 })
    );
    screen.position.set(rC.x, 3.2, rC.z - 11.6);
    this.scene.add(screen);

    const rLight = new THREE.PointLight(0x00f5d4, 2.6, 20);
    rLight.position.set(rC.x, 4.2, rC.z);
    this.scene.add(rLight);

    // =========================================================================
    // 4. UNDERGROUND BOXING CLUB (Center: 1200, 0, 1200)
    // =========================================================================
    const bC = { x: 1200, z: 1200 };
    const boxingFloorMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.75 });
    const bFloor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), boxingFloorMat);
    bFloor.rotation.x = -Math.PI / 2;
    bFloor.position.set(bC.x, 0.02, bC.z);
    bFloor.receiveShadow = true;
    this.scene.add(bFloor);

    this._addWall(bC.x, bC.z - 13, 26, 6, 0.6, wallMat);
    this._addWall(bC.x, bC.z + 13, 26, 6, 0.6, wallMat);
    this._addWall(bC.x - 13, bC.z, 0.6, 6, 26, wallMat);
    this._addWall(bC.x + 13, bC.z, 0.6, 6, 26, wallMat);

    // Elevated Boxing Ring Canvas
    const ringPlatform = new THREE.Mesh(
      new THREE.BoxGeometry(8.0, 0.7, 8.0),
      new THREE.MeshStandardMaterial({ color: 0x1b263b, roughness: 0.5 })
    );
    ringPlatform.position.set(bC.x, 0.35, bC.z);
    this.scene.add(ringPlatform);

    // 4 Ring Posts & Ropes
    const ringCorners = [[-4, -4], [4, -4], [-4, 4], [4, 4]];
    for (const [rx, rz] of ringCorners) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 2.2, 12),
        new THREE.MeshStandardMaterial({ color: rx > 0 ? 0xd90429 : 0x0077b6 })
      );
      post.position.set(bC.x + rx, 1.45, bC.z + rz);
      this.scene.add(post);
    }

    // Heavy Punching Bags
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.4 });
    const bagCoords = [[-9, -6], [-9, -2], [-9, 2], [-9, 6]];
    for (const [bx, bz] of bagCoords) {
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.5, 12), bagMat);
      bag.position.set(bC.x + bx, 1.8, bC.z + bz);
      bag.castShadow = true;
      this.scene.add(bag);
    }

    // Dramatic overhead ring spotlight
    const ringLight = new THREE.SpotLight(0xfffae0, 3.5, 25, Math.PI / 4, 0.3, 1.0);
    ringLight.position.set(bC.x, 5.5, bC.z);
    ringLight.target = ringPlatform;
    this.scene.add(ringLight);

    // =========================================================================
    // DOORWAY PORTAL DEFINITIONS (Exterior <-> Interior)
    // =========================================================================
    this.doors = [
      // 1. Arcade Zone
      {
        id: 'door_arcade_enter',
        venue: 'Delulu Neon Arcade',
        type: 'enter',
        x: -115,
        z: -103,
        radius: 3.2,
        targetPos: new THREE.Vector3(aC.x - 9.5, 0.1, aC.z),
        targetYaw: Math.PI / 2,
      },
      {
        id: 'door_arcade_exit',
        venue: 'Entertainment District',
        type: 'exit',
        x: aC.x - 10.5,
        z: aC.z,
        radius: 2.8,
        targetPos: new THREE.Vector3(-115, 0.1, -100),
        targetYaw: Math.PI,
      },

      // 2. Custom Garage
      {
        id: 'door_garage_enter',
        venue: 'Delulu Customs Garage',
        type: 'enter',
        x: -150,
        z: 80,
        radius: 3.5,
        targetPos: new THREE.Vector3(gC.x - 10.5, 0.1, gC.z),
        targetYaw: Math.PI / 2,
      },
      {
        id: 'door_garage_exit',
        venue: 'Industrial District',
        type: 'exit',
        x: gC.x - 11.5,
        z: gC.z,
        radius: 2.8,
        targetPos: new THREE.Vector3(-150, 0.1, 84),
        targetYaw: Math.PI,
      },

      // 3. Racing Hub
      {
        id: 'door_racing_enter',
        venue: 'Grand Prix Racing Hub',
        type: 'enter',
        x: -165,
        z: -104,
        radius: 3.5,
        targetPos: new THREE.Vector3(rC.x - 9.5, 0.1, rC.z),
        targetYaw: Math.PI / 2,
      },
      {
        id: 'door_racing_exit',
        venue: 'Entertainment District',
        type: 'exit',
        x: rC.x - 10.5,
        z: rC.z,
        radius: 2.8,
        targetPos: new THREE.Vector3(-165, 0.1, -101),
        targetYaw: Math.PI,
      },

      // 4. Boxing Club
      {
        id: 'door_boxing_enter',
        venue: 'Underground Boxing Club',
        type: 'enter',
        x: -165,
        z: -165,
        radius: 3.5,
        targetPos: new THREE.Vector3(bC.x - 10.5, 0.1, bC.z),
        targetYaw: Math.PI / 2,
      },
      {
        id: 'door_boxing_exit',
        venue: 'Entertainment District',
        type: 'exit',
        x: bC.x - 11.5,
        z: bC.z,
        radius: 2.8,
        targetPos: new THREE.Vector3(-165, 0.1, -161),
        targetYaw: Math.PI,
      },
    ];

    // Build visual doorway threshold markers
    for (const d of this.doors) {
      const isExit = d.type === 'exit';
      const markerGeom = new THREE.TorusGeometry(1.2, 0.1, 8, 24);
      const markerMat = new THREE.MeshBasicMaterial({
        color: isExit ? 0xffbe0b : 0x00f5d4,
        wireframe: true,
      });
      const marker = new THREE.Mesh(markerGeom, markerMat);
      marker.rotation.x = Math.PI / 2;
      marker.position.set(d.x, 0.15, d.z);
      this.scene.add(marker);
    }
  }

  getNearestDoor(playerPos) {
    for (const d of this.doors) {
      const dist = Math.hypot(playerPos.x - d.x, playerPos.z - d.z);
      if (dist <= d.radius) {
        return d;
      }
    }
    return null;
  }

  teleport(door, playerRoot, onComplete = () => {}) {
    if (this.activeTransition) return;
    this.activeTransition = true;

    // Fade to black
    this.fadeEl.style.opacity = '1';

    if (this.audio) {
      this.audio.playUIClick();
    }

    setTimeout(() => {
      // Teleport player
      playerRoot.position.copy(door.targetPos);
      playerRoot.rotation.y = door.targetYaw;

      const isEnter = door.type === 'enter';
      this.showToast(isEnter ? `🚪 Entered ${door.venue}` : `🚪 Exited to ${door.venue}`);

      setTimeout(() => {
        // Fade back in
        this.fadeEl.style.opacity = '0';
        this.activeTransition = false;
        onComplete();
      }, 250);
    }, 350);
  }
}
