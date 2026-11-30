import * as THREE from 'three';
import { DISTRICT_DEFS, getDistrictAt } from './Districts.js';

export class CityManager {
  constructor(scene, dayNightCycle) {
    this.scene = scene;
    this.dayNightCycle = dayNightCycle;
    this.buildingColliders = [];
    this.buildingMeshes = [];
    this.interactiveLocations = [];
    this.vehicleSpawns = [];
    this.trafficLights = [];

    // Shared materials
    this.mat = (color, roughness = 0.85, metalness = 0) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness });

    this.groundMat = this.mat(0x55635c);
    this.roadMat = this.mat(0x282e33, 0.95);
    this.sidewalkMat = this.mat(0x8a928e);
    this.lineMat = this.mat(0xe0dbb8);
    this.parkGrassMat = this.mat(0x3a6e43, 0.9);
    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x2b808e,
      roughness: 0.15,
      metalness: 0.4,
      transparent: true,
      opacity: 0.85,
    });
    this.curbMat = this.mat(0x737a77);
    this.darkMat = this.mat(0x1a2126);
    this.concreteMats = [
      this.mat(0xb2b0a6),
      this.mat(0x949793),
      this.mat(0xc5bca9),
      this.mat(0x6f7778),
      this.mat(0xaebbb8),
    ];
    this.residentialMats = [
      this.mat(0xb86c52), // warm brick
      this.mat(0xd4c4a5), // sand stucco
      this.mat(0x9c5c48), // red brick
      this.mat(0xc2b89d), // cream
    ];
    this.industrialMats = [
      this.mat(0x5c6970, 0.6, 0.4), // corrugated steel
      this.mat(0x4a555c, 0.7, 0.3),
      this.mat(0x6e7d82, 0.5, 0.5),
    ];
    this.containerColors = [0x9e2a2b, 0x1d3557, 0x457b9d, 0xe07a5f, 0x3d5a80, 0x2a9d8f];
    this.glassMats = [
      this.mat(0x3e5e6b, 0.25, 0.45),
      this.mat(0x52727d, 0.22, 0.5),
      this.mat(0x2b4554, 0.3, 0.4),
    ];

    this.buildCity();
  }

  box(name, x, y, z, sx, sy, sz, material, cast = true, receive = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    this.scene.add(mesh);
    return mesh;
  }

  addCollider(x, z, sx, sz, height = 30, name = 'building') {
    this.buildingColliders.push({
      minX: x - sx / 2,
      maxX: x + sx / 2,
      minZ: z - sz / 2,
      maxZ: z + sz / 2,
      height,
      name,
    });
  }

  buildCity() {
    this.buildGround();
    this.buildRoads();
    this.buildDowntown();
    this.buildResidential();
    this.buildEntertainment();
    this.buildIndustrial();
    this.buildPark();
    this.buildLightingAndDecor();
    this.buildDistrictGateways();
    this.buildStreetFurniture();
  }

  buildGround() {
    // Massive base world floor (500x500m)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), this.groundMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.05;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Park district lush green ground overlay
    const parkFloor = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), this.parkGrassMat);
    parkFloor.rotation.x = -Math.PI / 2;
    parkFloor.position.set(135, -0.03, 135);
    parkFloor.receiveShadow = true;
    this.scene.add(parkFloor);
  }

  road(x, z, w, d) {
    this.box('road', x, 0.005, z, w, 0.08, d, this.roadMat, false, true);
    const horizontal = w > d;
    if (horizontal) {
      // Lane dividers
      for (let px = x - w / 2 + 5; px < x + w / 2 - 4; px += 10) {
        this.box('lane-dash', px, 0.052, z, 4, 0.015, 0.18, this.lineMat, false, false);
      }
      // Sidewalks
      this.box('sidewalk', x, 0.1, z - d / 2 - 1.5, w, 0.22, 2.6, this.sidewalkMat, false, true);
      this.box('sidewalk', x, 0.1, z + d / 2 + 1.5, w, 0.22, 2.6, this.sidewalkMat, false, true);
    } else {
      // Lane dividers
      for (let pz = z - d / 2 + 5; pz < z + d / 2 - 4; pz += 10) {
        this.box('lane-dash', x, 0.052, pz, 0.18, 0.015, 4, this.lineMat, false, false);
      }
      // Sidewalks
      this.box('sidewalk', x - w / 2 - 1.5, 0.1, z, 2.6, 0.22, d, this.sidewalkMat, false, true);
      this.box('sidewalk', x + w / 2 + 1.5, 0.1, z, 2.6, 0.22, d, this.sidewalkMat, false, true);
    }
  }

  buildRoads() {
    // Primary Cross Arteries (420m length crossing the whole city)
    this.road(0, 0, 420, 16);
    this.road(0, 0, 16, 420);

    // Downtown perimeter ring
    this.road(0, -65, 260, 12);
    this.road(0, 65, 260, 12);
    this.road(-65, 0, 12, 260);
    this.road(65, 0, 12, 260);

    // District outer avenues connecting to corners
    this.road(0, -135, 420, 13);
    this.road(0, 135, 420, 13);
    this.road(-135, 0, 13, 420);
    this.road(135, 0, 13, 420);

    // Far outer boundary loop
    this.road(0, -200, 420, 14);
    this.road(0, 200, 420, 14);
    this.road(-200, 0, 14, 420);
    this.road(200, 0, 14, 420);
  }

  createBuilding(x, z, w, d, h, mats, style = 'modern') {
    const baseMat = mats[Math.floor(Math.random() * mats.length)];
    const body = this.box('building', x, h / 2 + 0.18, z, w, h, d, baseMat, true, true);
    this.buildingMeshes.push(body);
    this.addCollider(x, z, w * 0.9, d * 0.9, h);

    // Facade windows / textures
    const floors = Math.max(2, Math.floor(h / 3.4));
    const colsX = Math.max(2, Math.floor(w / 3.0));
    const colsZ = Math.max(2, Math.floor(d / 3.0));

    if (style === 'modern' || style === 'skyscraper') {
      for (let f = 0; f < floors; f++) {
        const y = 1.6 + f * 3.2;
        if (y > h - 1.2) break;
        const gMat = this.glassMats[f % this.glassMats.length];
        for (let c = 0; c < colsX; c++) {
          const px = x - w / 2 + (c + 0.5) * (w / colsX);
          this.box('window', px, y, z - d / 2 - 0.025, 0.9, 1.55, 0.045, gMat, false, false);
          this.box('window', px, y, z + d / 2 + 0.025, 0.9, 1.55, 0.045, gMat, false, false);
        }
        for (let c = 0; c < colsZ; c++) {
          const pz = z - d / 2 + (c + 0.5) * (d / colsZ);
          this.box('window', x - w / 2 - 0.025, y, pz, 0.045, 1.55, 0.9, gMat, false, false);
          this.box('window', x + w / 2 + 0.025, y, pz, 0.045, 1.55, 0.9, gMat, false, false);
        }
      }
    } else if (style === 'residential') {
      // Balconies and shutters
      for (let f = 1; f < floors; f++) {
        const y = f * 3.2;
        if (y > h - 1.5) break;
        this.box('balcony', x, y + 0.4, z + d / 2 + 0.7, w * 0.6, 0.8, 1.2, this.darkMat, false, true);
      }
    }

    // Roof features
    this.box('roof-cap', x, h + 0.28, z, w * 0.93, 0.3, d * 0.93, this.darkMat, false, true);
    if (h > 24) {
      // Antenna spire
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 7, 8), this.darkMat);
      spire.position.set(x, h + 3.8, z);
      this.scene.add(spire);
    }
    return body;
  }

  buildDowntown() {
    // Central Plaza
    this.box('plaza', 0, 0.04, 0, 38, 0.12, 32, this.mat(0xa2a69e), false, true);
    const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.0, 0.6, 32), this.mat(0x65777a));
    fountainBase.position.set(0, 0.35, 0);
    fountainBase.castShadow = true;
    fountainBase.receiveShadow = true;
    this.scene.add(fountainBase);
    this.addCollider(0, 0, 9, 9, 1.5, 'fountain');

    const water = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.12, 32), this.waterMat);
    water.position.set(0, 0.68, 0);
    this.scene.add(water);

    const fountainCore = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 1.8, 16), this.mat(0xb8c5c2));
    fountainCore.position.set(0, 1.45, 0);
    fountainCore.castShadow = true;
    this.scene.add(fountainCore);

    // Plaza Benches and Planters
    for (const [x, z] of [[-13, -11], [13, -11], [-13, 11], [13, 11]]) {
      this.box('planter', x, 0.45, z, 4, 0.8, 3, this.mat(0x56685c), false, true);
      this.tree(x, z, 1.1);
    }
    for (const [x, z] of [[-9, -17], [9, -17], [-9, 17], [9, 17]]) {
      this.box('bench-seat', x, 0.65, z, 3, 0.18, 0.7, this.mat(0x75593e), false, true);
      this.box('bench-back', x, 1.15, z + 0.28, 3, 0.9, 0.15, this.mat(0x75593e), false, true);
    }

    // Downtown Landmark Skyscraper: "DELULU TOWER" (65m tall)
    this.createBuilding(36, 36, 18, 18, 62, this.concreteMats, 'skyscraper');
    this.createSign('DELULU TOWER', 36, 8.5, 26, 0x00d2ff);

    // Surrounding Downtown Skyscrapers
    const downtownBlocks = [
      [-36, -36, 15, 15, 48],
      [36, -36, 16, 14, 52],
      [-36, 36, 14, 16, 44],
      [-36, -100, 14, 14, 38],
      [36, -100, 15, 14, 42],
      [-36, 100, 14, 15, 36],
      [36, 100, 15, 15, 40],
    ];
    downtownBlocks.forEach(([bx, bz, bw, bd, bh]) => {
      this.createBuilding(bx, bz, bw, bd, bh, this.concreteMats, 'modern');
    });

    // Downtown Parking Area (Spawn location)
    this.createParkingArea(0, -32, 24, 12, 'downtown');
    this.vehicleSpawns.push({ x: -6, z: -32, heading: 0, type: 'sports', district: 'downtown' });
    this.vehicleSpawns.push({ x: 6, z: -32, heading: 0, type: 'sedan', district: 'downtown' });
    this.vehicleSpawns.push({ x: 16, z: -32, heading: 0, type: 'motorcycle', district: 'downtown' });
  }

  buildResidential() {
    // North-East quadrant (x: 80 to 180, z: -180 to -80)
    const resBlocks = [
      [105, -105, 18, 14, 22],
      [145, -105, 16, 16, 26],
      [105, -165, 16, 14, 20],
      [145, -165, 18, 18, 28],
      [175, -135, 14, 20, 18],
    ];
    resBlocks.forEach(([rx, rz, rw, rd, rh]) => {
      this.createBuilding(rx, rz, rw, rd, rh, this.residentialMats, 'residential');
    });

    this.createSign('OAKWOOD RESIDENCES', 105, 5, -96, 0xffaa00);
    this.createParkingArea(125, -135, 20, 12, 'residential');
    this.vehicleSpawns.push({ x: 120, z: -135, heading: Math.PI / 2, type: 'suv', district: 'residential' });
    this.vehicleSpawns.push({ x: 132, z: -135, heading: Math.PI / 2, type: 'hatchback', district: 'residential' });
  }

  buildEntertainment() {
    // North-West quadrant (x: -180 to -80, z: -180 to -80)
    // 1. Arcade Arena Building
    const arcade = this.createBuilding(-115, -115, 24, 20, 18, this.concreteMats, 'modern');
    this.createSign('ARCADE ARENA', -115, 6.5, -104, 0xff007f);
    this.interactiveLocations.push({
      id: 'arcade_arena',
      name: 'Arcade Arena (1v1 / FFA)',
      x: -115,
      z: -103,
      radius: 3.5,
      district: 'entertainment',
    });

    // 2. Race Hub Facility
    this.createBuilding(-165, -115, 22, 18, 14, this.industrialMats, 'modern');
    this.createSign('RACE HUB', -165, 5.5, -105, 0x00ffcc);
    this.createRaceHubTrack(-145, -145);
    this.interactiveLocations.push({
      id: 'street_racing',
      name: 'Street Racing Championship',
      x: -165,
      z: -104,
      radius: 4.0,
      district: 'entertainment',
    });

    // 3. Street Football Caged Court
    this.createFootballCourt(-115, -165);
    this.interactiveLocations.push({
      id: 'street_football',
      name: 'Street Football 3v3',
      x: -115,
      z: -165,
      radius: 4.0,
      district: 'entertainment',
    });

    // 4. Boxing Club Pavilion
    this.createBoxingClub(-165, -165);
    this.interactiveLocations.push({
      id: 'physics_boxing',
      name: '1v1 Physics Boxing',
      x: -165,
      z: -165,
      radius: 3.5,
      district: 'entertainment',
    });

    // 5. Neon Strike Bowling Alley
    this.createBowlingAlley(-95, -115);
    this.interactiveLocations.push({
      id: 'bowling_alley',
      name: 'Neon Strike Bowling',
      x: -95,
      z: -105,
      radius: 4.0,
      district: 'entertainment',
    });

    // Entertainment Parking
    this.createParkingArea(-140, -100, 22, 12, 'entertainment');
    this.vehicleSpawns.push({ x: -140, z: -100, heading: Math.PI, type: 'sports', district: 'entertainment' });
    this.vehicleSpawns.push({ x: -148, z: -100, heading: Math.PI, type: 'motorcycle', district: 'entertainment' });
  }

  buildIndustrial() {
    // South-West quadrant (x: -180 to -80, z: 80 to 180)
    // Large Warehouses
    const wh1 = this.createBuilding(-110, 110, 28, 20, 12, this.industrialMats, 'industrial');
    const wh2 = this.createBuilding(-160, 110, 26, 22, 14, this.industrialMats, 'industrial');
    const wh3 = this.createBuilding(-110, 160, 30, 20, 13, this.industrialMats, 'industrial');
    this.createSign('FREIGHT DEPOT', -110, 5.2, 99, 0xffdd00);

    // Stacks of Shipping Containers
    for (let i = 0; i < 12; i++) {
      const cx = -150 - (i % 3) * 7.5;
      const cz = 145 + Math.floor(i / 3) * 4.2;
      const cColor = this.containerColors[i % this.containerColors.length];
      const cMat = this.mat(cColor, 0.4, 0.2);
      this.box('cargo-container', cx, 1.4, cz, 6.2, 2.6, 2.8, cMat, true, true);
      this.addCollider(cx, cz, 6.2, 2.8, 2.8, 'container');
      if (i % 2 === 0) {
        // Stack 2nd tier
        this.box('cargo-container-top', cx, 4.0, cz, 6.2, 2.6, 2.8, cMat, true, true);
      }
    }

    // Vehicle Test Track & Parking
    this.createParkingArea(-140, 80, 26, 14, 'industrial');
    this.vehicleSpawns.push({ x: -135, z: 80, heading: -Math.PI / 2, type: 'suv', district: 'industrial' });
    this.vehicleSpawns.push({ x: -145, z: 80, heading: -Math.PI / 2, type: 'sedan', district: 'industrial' });
    this.vehicleSpawns.push({ x: -155, z: 80, heading: -Math.PI / 2, type: 'hatchback', district: 'industrial' });

    // Drone Racing Launch Pad
    this.createDroneLaunchPad(-110, 135);
    this.interactiveLocations.push({
      id: 'drone_racing',
      name: 'Cyber Drone Circuit',
      x: -110,
      z: 135,
      radius: 4.0,
      district: 'industrial',
    });
  }

  buildPark() {
    // South-East quadrant (x: 80 to 180, z: 80 to 180)
    // 1. Central Park Lake (40m x 40m water feature)
    const lake = new THREE.Mesh(new THREE.CylinderGeometry(22, 24, 1.2, 32), this.waterMat);
    lake.position.set(135, 0.2, 135);
    this.scene.add(lake);
    this.addCollider(135, 135, 42, 42, 1.0, 'lake');

    // 2. Wooden Fishing Pier
    const pierMat = this.mat(0x6e523b, 0.85);
    this.box('pier-deck', 135, 0.75, 115, 5, 0.3, 16, pierMat, true, true);
    for (let p = 108; p <= 122; p += 3.5) {
      this.box('pier-post', 132.8, 0.3, p, 0.35, 1.2, 0.35, pierMat, false, true);
      this.box('pier-post', 137.2, 0.3, p, 0.35, 1.2, 0.35, pierMat, false, true);
    }
    this.interactiveLocations.push({
      id: 'lake_fishing',
      name: 'Lake Fishing Spot',
      x: 135,
      z: 112,
      radius: 3.5,
      district: 'park',
    });

    // 3. Parkour Obstacle Course (Scaffolding, jump platforms, balance beams)
    this.createParkourCourse(135, 175);
    this.interactiveLocations.push({
      id: 'parkour_run',
      name: 'Parkour Rooftop Challenge',
      x: 135,
      z: 168,
      radius: 4.0,
      district: 'park',
    });

    // Park Trees
    for (let tx = 85; tx <= 180; tx += 18) {
      for (let tz = 85; tz <= 180; tz += 18) {
        const distToLake = Math.hypot(tx - 135, tz - 135);
        if (distToLake > 25 && distToLake < 65) {
          this.tree(tx + (Math.sin(tx * 3) * 3), tz + (Math.cos(tz * 3) * 3), 0.9 + Math.random() * 0.4);
        }
      }
    }
  }

  createFootballCourt(cx, cz) {
    // Court ground
    const courtMat = this.mat(0x2d6a4f, 0.85);
    this.box('court-floor', cx, 0.05, cz, 32, 0.1, 22, courtMat, false, true);
    // Court line markings
    this.box('court-mid-line', cx, 0.11, cz, 0.15, 0.02, 22, this.lineMat, false, false);
    // Goal nets
    const frameMat = this.mat(0xededed);
    // Goal West
    this.box('goal-top-w', cx - 15.5, 2.2, cz, 0.2, 0.2, 5.0, frameMat, true, false);
    this.box('goal-post-w1', cx - 15.5, 1.1, cz - 2.5, 0.2, 2.2, 0.2, frameMat, true, false);
    this.box('goal-post-w2', cx - 15.5, 1.1, cz + 2.5, 0.2, 2.2, 0.2, frameMat, true, false);
    // Goal East
    this.box('goal-top-e', cx + 15.5, 2.2, cz, 0.2, 0.2, 5.0, frameMat, true, false);
    this.box('goal-post-e1', cx + 15.5, 1.1, cz - 2.5, 0.2, 2.2, 0.2, frameMat, true, false);
    this.box('goal-post-e2', cx + 15.5, 1.1, cz + 2.5, 0.2, 2.2, 0.2, frameMat, true, false);

    // Caged fence around court
    const fenceMat = this.mat(0x3d4043, 0.5, 0.5);
    this.box('fence-n', cx, 1.8, cz - 11.2, 32.4, 3.5, 0.2, fenceMat, false, true);
    this.box('fence-s', cx, 1.8, cz + 11.2, 32.4, 3.5, 0.2, fenceMat, false, true);
    this.box('fence-w', cx - 16.2, 1.8, cz, 0.2, 3.5, 22.4, fenceMat, false, true);
    this.box('fence-e', cx + 16.2, 1.8, cz, 0.2, 3.5, 22.4, fenceMat, false, true);
    this.addCollider(cx, cz, 33, 23, 3.5, 'football_court_fence');
  }

  createBoxingClub(cx, cz) {
    // Elevated boxing ring pavilion
    this.box('boxing-pavilion', cx, 0.4, cz, 16, 0.8, 16, this.mat(0x1a2126), false, true);
    // Canvas
    const canvasMat = this.mat(0x3a506b, 0.9);
    this.box('boxing-canvas', cx, 0.85, cz, 10, 0.15, 10, canvasMat, true, true);
    // 4 Corner ring posts
    const postMat = this.mat(0xc1121f);
    for (const px of [cx - 4.8, cx + 4.8]) {
      for (const pz of [cz - 4.8, cz + 4.8]) {
        this.box('ring-post', px, 1.8, pz, 0.35, 2.0, 0.35, postMat, true, false);
        this.addCollider(px, pz, 0.6, 0.6, 2.5, 'ring_post');
      }
    }
    // Ropes
    const ropeMat = this.mat(0xfdf0d5);
    for (const y of [1.3, 1.8, 2.3]) {
      this.box('rope-n', cx, y, cz - 4.8, 9.6, 0.08, 0.08, ropeMat, false, false);
      this.box('rope-s', cx, y, cz + 4.8, 9.6, 0.08, 0.08, ropeMat, false, false);
      this.box('rope-w', cx - 4.8, y, cz, 0.08, 0.08, 9.6, ropeMat, false, false);
      this.box('rope-e', cx + 4.8, y, cz, 0.08, 0.08, 9.6, ropeMat, false, false);
    }
  }

  createRaceHubTrack(cx, cz) {
    // Starting Arch & Checkpoint Portal
    const archMat = this.mat(0x00f5d4, 0.3, 0.8);
    this.box('race-arch-l', cx - 6.5, 3.5, cz, 0.6, 7.0, 0.6, archMat, true, true);
    this.box('race-arch-r', cx + 6.5, 3.5, cz, 0.6, 7.0, 0.6, archMat, true, true);
    this.box('race-arch-top', cx, 6.8, cz, 13.6, 0.8, 0.6, archMat, true, true);
    this.createSign('START / FINISH', cx, 6.8, cz, 0x00f5d4);

    // Track Checkpoints (defined as 3D trigger radii for the Street Racing minigame)
    this.raceCheckpoints = [
      { x: cx, z: cz, radius: 8.0, name: 'Start Line' },
      { x: -160, z: -40, radius: 8.0, name: 'Turn 1 West' },
      { x: -60, z: -40, radius: 8.0, name: 'Downtown Straight' },
      { x: -60, z: -160, radius: 8.0, name: 'North Boulevard' },
      { x: -160, z: -160, radius: 8.0, name: 'Arcade Hairpin' },
      { x: cx, z: cz, radius: 8.0, name: 'Final Lap Finish' },
    ];
  }

  createParkourCourse(cx, cz) {
    // Series of jumping pads, scaffolding, balance poles
    const padMat = this.mat(0xff9f1c, 0.5);
    const beamMat = this.mat(0x2ec4b6, 0.4);

    const pads = [
      { x: cx - 12, y: 0.8, z: cz, sx: 3, sz: 3 },
      { x: cx - 7, y: 1.6, z: cz + 3, sx: 2.5, sz: 2.5 },
      { x: cx - 1, y: 2.4, z: cz, sx: 2.5, sz: 2.5 },
      { x: cx + 5, y: 3.2, z: cz - 3, sx: 2.5, sz: 2.5 },
      { x: cx + 11, y: 4.2, z: cz, sx: 3.5, sz: 3.5 },
    ];
    pads.forEach((p, idx) => {
      this.box(`parkour-pad-${idx}`, p.x, p.y / 2, p.z, p.sx, p.y, p.sz, padMat, true, true);
      this.addCollider(p.x, p.z, p.sx, p.sz, p.y, `parkour_pad_${idx}`);
    });
    // High balance beam
    this.box('parkour-beam', cx + 5, 4.0, cz + 6, 1.0, 0.3, 10, beamMat, true, true);
  }

  createParkingArea(x, z, w, d, district) {
    // Marked asphalt parking bay
    this.box(`parking-bay-${district}`, x, 0.06, z, w, 0.05, d, this.mat(0x23272a), false, true);
    // Yellow parking stall lines
    const numStalls = Math.floor(w / 4);
    for (let i = 0; i < numStalls; i++) {
      const px = x - w / 2 + (i + 0.5) * (w / numStalls);
      this.box('stall-line', px, 0.09, z, 0.15, 0.02, d * 0.85, this.mat(0xffcc00), false, false);
    }
  }

  tree(x, z, scale = 1) {
    const trunkMat = this.mat(0x5a4634);
    const greenMat = this.mat(0x385e3b, 0.9);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.25 * scale, 2.5 * scale, 7), trunkMat);
    trunk.position.set(x, 1.25 * scale, z);
    trunk.castShadow = true;
    this.scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35 * scale, 1), greenMat);
    crown.position.set(x, 3.1 * scale, z);
    crown.castShadow = true;
    this.scene.add(crown);
  }

  createSign(text, x, y, z, color = 0x83e0c0) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#141d24';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 2),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    this.scene.add(m);
    if (this.dayNightCycle) {
      this.dayNightCycle.registerEmissive(m, 1.2);
    }
  }

  buildLightingAndDecor() {
    // Street lamps and trees along arterial avenues
    const darkMat = this.darkMat;
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe6a3 });

    for (let p = -180; p <= 180; p += 35) {
      if (Math.abs(p) > 20) {
        // Central avenues
        this.lamp(p, -10);
        this.lamp(p, 10);
        this.tree(p + 8, -11, 0.9);
        this.tree(p + 8, 11, 0.9);

        this.lamp(-10, p);
        this.lamp(10, p);
      }
    }
  }

  buildDistrictGateways() {
    const archMat = this.mat(0x1a2126, 0.5, 0.7);

    const createArch = (x, z, rotY, text, color) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;

      // Pillars
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8.5, 0.8), archMat);
      p1.position.set(-8.5, 4.25, 0);
      p1.castShadow = true;
      g.add(p1);

      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8.5, 0.8), archMat);
      p2.position.set(8.5, 4.25, 0);
      p2.castShadow = true;
      g.add(p2);

      // Top Crossbar
      const bar = new THREE.Mesh(new THREE.BoxGeometry(18.2, 1.2, 1.2), archMat);
      bar.position.set(0, 8.2, 0);
      bar.castShadow = true;
      g.add(bar);

      // Canvas Signboard
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0a0f16';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, 500, 116);
      ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      ctx.font = 'bold 36px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 64);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 2.5),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      );
      sign.position.set(0, 8.2, 0.65);
      g.add(sign);

      if (this.dayNightCycle) {
        this.dayNightCycle.registerEmissive(sign, 1.5);
      }

      this.scene.add(g);
      this.addCollider(x, z, 18, 2, 8.5, 'district_arch');
    };

    // 1. West Gateway: Neon Entertainment District
    createArch(-70, 0, Math.PI / 2, 'NEON ENTERTAINMENT', 0xff007f);

    // 2. East Gateway: Oakwood Residential
    createArch(70, 0, Math.PI / 2, 'OAKWOOD RESIDENCES', 0xffb703);

    // 3. South Gateway: Bayview Industrial Zone
    createArch(0, 70, 0, 'BAYVIEW INDUSTRIAL', 0xffea00);

    // 4. North Gateway: Downtown Commercial Hub
    createArch(0, -70, 0, 'DOWNTOWN COMMERCIAL', 0x00d2ff);

    // 5. Park Gateway: Emerald Lakeside
    createArch(70, 70, Math.PI / 4, 'EMERALD LAKESIDE PARK', 0x00f5d4);
  }

  buildStreetFurniture() {
    const benchWood = this.mat(0x6a4c35, 0.8);
    const benchMetal = this.mat(0x212529, 0.4, 0.8);
    const planterMat = this.mat(0x3a4046, 0.9);
    const plantGreen = this.mat(0x2d6a4f, 0.9);

    const createBench = (x, z, rotY) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;

      // Seat
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.6), benchWood);
      seat.position.y = 0.5;
      seat.castShadow = true;
      g.add(seat);

      // Backrest
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.1), benchWood);
      back.position.set(0, 0.85, -0.25);
      g.add(back);

      // Metal legs
      for (const lx of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.5), benchMetal);
        leg.position.set(lx, 0.25, 0);
        g.add(leg);
      }
      this.scene.add(g);
    };

    const createPlanter = (x, z) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);

      const pot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 1.4), planterMat);
      pot.position.y = 0.4;
      pot.castShadow = true;
      g.add(pot);

      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7), plantGreen);
      bush.position.y = 1.0;
      bush.castShadow = true;
      g.add(bush);

      this.scene.add(g);
      this.addCollider(x, z, 1.5, 1.5, 1.2, 'street_planter');
    };

    // Place benches and planters along Downtown and Central Plaza sidewalks
    const furnitureLocs = [
      { x: -14, z: 12, rot: Math.PI / 2 },
      { x: 14, z: 12, rot: -Math.PI / 2 },
      { x: -14, z: 28, rot: Math.PI / 2 },
      { x: 14, z: 28, rot: -Math.PI / 2 },
      { x: 28, z: -14, rot: 0 },
      { x: -28, z: -14, rot: 0 },
      { x: 28, z: 14, rot: Math.PI },
      { x: -28, z: 14, rot: Math.PI },
    ];
    furnitureLocs.forEach((f) => createBench(f.x, f.z, f.rot));

    const planterLocs = [
      { x: -14, z: 6 },
      { x: 14, z: 6 },
      { x: -14, z: 34 },
      { x: 14, z: 34 },
      { x: -22, z: -14 },
      { x: 22, z: -14 },
    ];
    planterLocs.forEach((p) => createPlanter(p.x, p.z));

    // Zebra Crosswalk Stripes at central crossing avenues
    const zebraMat = new THREE.MeshBasicMaterial({ color: 0xefede6 });
    for (const cz of [-11, 11]) {
      for (let sx = -9; sx <= 9; sx += 1.8) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 3.2), zebraMat);
        stripe.position.set(sx, 0.054, cz);
        this.scene.add(stripe);
      }
    }
    for (const cx of [-11, 11]) {
      for (let sz = -9; sz <= 9; sz += 1.8) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.02, 0.8), zebraMat);
        stripe.position.set(cx, 0.054, sz);
        this.scene.add(stripe);
      }
    }
  }

  createBowlingAlley(cx, cz) {
    // Hardwood polished bowling lane (18m length, 2.2m width)
    const laneWoodMat = this.mat(0xd4a373, 0.3, 0.1);
    this.box('bowling-lane-wood', cx, 0.1, cz - 6, 2.2, 0.15, 16, laneWoodMat, false, true);

    // Gutters (left & right)
    const gutterMat = this.mat(0x212529, 0.8, 0.3);
    this.box('gutter-left', cx - 1.35, 0.06, cz - 6, 0.4, 0.12, 16, gutterMat, false, true);
    this.box('gutter-right', cx + 1.35, 0.06, cz - 6, 0.4, 0.12, 16, gutterMat, false, true);

    // Foul Line & Approach Floor
    const approachMat = this.mat(0x343a40, 0.6);
    this.box('bowling-approach', cx, 0.1, cz + 3.5, 4.0, 0.15, 4.0, approachMat, false, true);
    this.box('bowling-foul-line', cx, 0.18, cz + 1.5, 2.2, 0.02, 0.1, this.mat(0xff0055), false, false);

    // Back Pin Deck & Pit Cushion
    const pitMat = this.mat(0x141619, 0.9);
    this.box('bowling-back-wall', cx, 1.2, cz - 14.2, 3.8, 2.2, 0.4, pitMat, true, true);
    this.box('bowling-pit-roof', cx, 2.3, cz - 13.0, 3.8, 0.2, 3.0, pitMat, false, true);

    // Ball Return Rack
    const rackMat = this.mat(0x00f5d4, 0.4, 0.8);
    this.box('ball-return-rack', cx - 1.8, 0.5, cz + 2.5, 0.3, 0.8, 3.0, rackMat, true, false);

    // Neon Bowling Sign
    this.createSign('NEON STRIKE', cx, 3.2, cz + 1.5, 0xff007f);
  }

  createDroneLaunchPad(cx, cz) {
    // Circular elevated carbon pad
    const padMat = this.mat(0x1a1e24, 0.7, 0.3);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.35, 16), padMat);
    pad.position.set(cx, 0.18, cz);
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Glowing Neon Perimeter Ring
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.09, 8, 32), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(cx, 0.36, cz);
    this.scene.add(ring);
    if (this.dayNightCycle) this.dayNightCycle.registerEmissive(ring, 1.5);

    // Center Cross Markings
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xffea00 });
    this.box('drone-cross-h', cx, 0.37, cz, 3.0, 0.02, 0.4, crossMat, false, false);
    this.box('drone-cross-v', cx, 0.37, cz, 0.4, 0.02, 3.0, crossMat, false, false);

    // Telemetry Pylons with beacon lights
    const pylonMat = this.mat(0x495057);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff0055 });
    for (const [px, pz] of [[cx - 3.8, cz - 3.8], [cx + 3.8, cz - 3.8], [cx - 3.8, cz + 3.8], [cx + 3.8, cz + 3.8]]) {
      this.box('drone-pylon', px, 0.9, pz, 0.25, 1.6, 0.25, pylonMat, true, false);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), beaconMat);
      beacon.position.set(px, 1.8, pz);
      this.scene.add(beacon);
      if (this.dayNightCycle) this.dayNightCycle.registerEmissive(beacon, 2.0);
    }

    this.createSign('DRONE RACING', cx, 3.0, cz - 4.5, 0x00f5d4);
  }

  lamp(x, z) {
    const pole = this.box('lamp-post', x, 3.1, z, 0.14, 6.2, 0.14, this.darkMat, false, false);
    this.box('lamp-arm', x + 0.6, 6.1, z, 1.3, 0.12, 0.12, this.darkMat, false, false);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffeaad }));
    bulb.position.set(x + 1.15, 6.0, z);
    this.scene.add(bulb);
    if (this.dayNightCycle) {
      this.dayNightCycle.registerEmissive(bulb, 1.8);
    }
  }
}
