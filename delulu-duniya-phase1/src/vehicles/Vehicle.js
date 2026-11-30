import * as THREE from 'three';

export const VEHICLE_CONFIGS = {
  sports: {
    name: 'Viper GT Sports',
    topSpeed: 28.0,
    reverseSpeed: 8.0,
    acceleration: 18.0,
    brakeDecel: 24.0,
    friction: 4.0,
    maxSteer: 0.62,
    turnSharpness: 3.5,
    bodyDimensions: [4.4, 0.75, 2.0],
    cabinDimensions: [2.2, 0.65, 1.6],
    cabinOffset: [-0.3, 0.95, 0],
    wheelRadius: 0.42,
    wheelWidth: 0.32,
    wheelBase: 2.7,
    trackWidth: 1.9,
    bodyColor: 0xd90429,
  },
  sedan: {
    name: 'Executive Sedan',
    topSpeed: 22.0,
    reverseSpeed: 7.0,
    acceleration: 13.0,
    brakeDecel: 20.0,
    friction: 3.5,
    maxSteer: 0.55,
    turnSharpness: 3.0,
    bodyDimensions: [4.6, 0.85, 1.95],
    cabinDimensions: [2.6, 0.8, 1.7],
    cabinOffset: [0.0, 1.05, 0],
    wheelRadius: 0.44,
    wheelWidth: 0.28,
    wheelBase: 2.8,
    trackWidth: 1.85,
    bodyColor: 0x1d3557,
  },
  suv: {
    name: 'Titan 4x4 SUV',
    topSpeed: 19.0,
    reverseSpeed: 6.5,
    acceleration: 11.0,
    brakeDecel: 18.0,
    friction: 3.8,
    maxSteer: 0.50,
    turnSharpness: 2.6,
    bodyDimensions: [4.8, 1.1, 2.15],
    cabinDimensions: [3.2, 0.95, 1.9],
    cabinOffset: [0.1, 1.35, 0],
    wheelRadius: 0.52,
    wheelWidth: 0.36,
    wheelBase: 2.9,
    trackWidth: 2.0,
    bodyColor: 0x2b2d42,
  },
  motorcycle: {
    name: 'Cyber Phantom 1200',
    isMotorcycle: true,
    topSpeed: 32.0,
    reverseSpeed: 5.0,
    acceleration: 24.0,
    brakeDecel: 28.0,
    friction: 3.2,
    maxSteer: 0.70,
    turnSharpness: 4.8,
    bodyDimensions: [2.2, 0.65, 0.55],
    cabinDimensions: [0.9, 0.45, 0.45],
    cabinOffset: [0.0, 0.6, 0],
    wheelRadius: 0.38,
    wheelWidth: 0.16,
    wheelBase: 1.55,
    trackWidth: 0.0,
    bodyColor: 0x00f5d4,
  },
  hatchback: {
    name: 'Delulu City Turbo Hatch',
    isMotorcycle: false,
    topSpeed: 21.0,
    reverseSpeed: 7.0,
    acceleration: 15.0,
    brakeDecel: 22.0,
    friction: 3.6,
    maxSteer: 0.60,
    turnSharpness: 3.6,
    bodyDimensions: [3.8, 0.82, 1.8],
    cabinDimensions: [2.3, 0.8, 1.6],
    cabinOffset: [-0.15, 0.95, 0],
    wheelRadius: 0.38,
    wheelWidth: 0.26,
    wheelBase: 2.3,
    trackWidth: 1.75,
    bodyColor: 0xffe600,
  },
};

export class Vehicle {
  constructor(id, type, x, z, heading, scene, buildingColliders) {
    this.id = id;
    this.type = type;
    this.config = VEHICLE_CONFIGS[type] || VEHICLE_CONFIGS.sedan;
    this.scene = scene;
    this.buildingColliders = buildingColliders;

    this.position = new THREE.Vector3(x, 0, z);
    this.heading = heading || 0;
    this.speed = 0;
    this.steeringAngle = 0;
    this.driver = null; // null if parked, or player object
    this.headlightsOn = false;
    this.braking = false;
    this.handbrake = false;
    this.damage = 0;

    this.root = new THREE.Group();
    this.root.name = `vehicle-${this.id}`;
    this.root.position.copy(this.position);
    this.root.rotation.y = this.heading;
    this.scene.add(this.root);

    this.wheels = [];
    this.frontWheelPivots = [];
    this.headlightMeshes = [];
    this.brakeLightMeshes = [];

    this.buildModel();
  }

  buildModel() {
    const cfg = this.config;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: cfg.bodyColor,
      roughness: 0.35,
      metalness: 0.4,
    });
    this.bodyMat = bodyMat;

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.2,
      metalness: 0.6,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.8, roughness: 0.2 });

    // Chassis / Lower Body
    const bodyGeom = new THREE.BoxGeometry(...cfg.bodyDimensions);
    const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
    bodyMesh.position.y = cfg.wheelRadius + cfg.bodyDimensions[1] * 0.45;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.root.add(bodyMesh);

    // Cabin / Windows
    const cabinGeom = new THREE.BoxGeometry(...cfg.cabinDimensions);
    const cabinMesh = new THREE.Mesh(cabinGeom, glassMat);
    cabinMesh.position.set(
      cfg.cabinOffset[0],
      bodyMesh.position.y + cfg.cabinOffset[1],
      cfg.cabinOffset[2]
    );
    cabinMesh.castShadow = true;
    this.root.add(cabinMesh);

    // Sports car extras: Spoiler
    if (this.type === 'sports') {
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 1.8), darkMat);
      spoiler.position.set(-cfg.bodyDimensions[0] * 0.45, bodyMesh.position.y + 0.65, 0);
      spoiler.castShadow = true;
      this.root.add(spoiler);
    }

    // Hatchback extras: Roof spoiler
    if (this.type === 'hatchback') {
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 1.5), darkMat);
      spoiler.position.set(-cfg.bodyDimensions[0] * 0.42, bodyMesh.position.y + 1.25, 0);
      spoiler.castShadow = true;
      this.root.add(spoiler);
    }

    // Motorcycle extras: Handlebars & Exhaust
    if (this.config.isMotorcycle) {
      const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.85), darkMat);
      handlebar.position.set(cfg.bodyDimensions[0] * 0.25, bodyMesh.position.y + 0.72, 0);
      this.root.add(handlebar);

      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 8), darkMat);
      exhaust.rotation.z = Math.PI / 2;
      exhaust.position.set(-cfg.bodyDimensions[0] * 0.35, bodyMesh.position.y - 0.05, 0.3);
      this.root.add(exhaust);
    }

    // Wheels
    const halfBase = cfg.wheelBase / 2;
    const halfTrack = cfg.trackWidth / 2;
    const wheelPositions = this.config.isMotorcycle
      ? [
          { x: halfBase, z: 0, isFront: true },   // Bike Front Wheel
          { x: -halfBase, z: 0, isFront: false }, // Bike Rear Wheel
        ]
      : [
          { x: halfBase, z: -halfTrack, isFront: true },  // Front Left
          { x: halfBase, z: halfTrack, isFront: true },   // Front Right
          { x: -halfBase, z: -halfTrack, isFront: false },// Rear Left
          { x: -halfBase, z: halfTrack, isFront: false }, // Rear Right
        ];

    wheelPositions.forEach((wp, idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, cfg.wheelRadius, wp.z);
      this.root.add(pivot);

      // Wheel Tire + Rim
      const wheelGeom = new THREE.CylinderGeometry(cfg.wheelRadius, cfg.wheelRadius, cfg.wheelWidth, 16);
      const tireMesh = new THREE.Mesh(wheelGeom, wheelMat);
      tireMesh.rotation.x = Math.PI / 2;
      tireMesh.castShadow = true;
      pivot.add(tireMesh);

      const rimGeom = new THREE.CylinderGeometry(cfg.wheelRadius * 0.6, cfg.wheelRadius * 0.6, cfg.wheelWidth + 0.02, 12);
      const rimMesh = new THREE.Mesh(rimGeom, rimMat);
      rimMesh.rotation.x = Math.PI / 2;
      pivot.add(rimMesh);

      this.wheels.push(tireMesh);
      if (wp.isFront) {
        this.frontWheelPivots.push(pivot);
      }
    });

    // Headlights (Front: +X direction in vehicle local space)
    const hlX = cfg.bodyDimensions[0] / 2 + 0.02;
    const hlY = bodyMesh.position.y + (this.config.isMotorcycle ? 0.25 : 0.1);
    const hlOffsets = this.config.isMotorcycle ? [0] : [-cfg.trackWidth * 0.38, cfg.trackWidth * 0.38];
    for (const zOff of hlOffsets) {
      const hlMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.18, this.config.isMotorcycle ? 0.2 : 0.4),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffae0, emissiveIntensity: 0.1 })
      );
      hlMesh.position.set(hlX, hlY, zOff);
      this.root.add(hlMesh);
      this.headlightMeshes.push(hlMesh);
    }

    // Forward Projecting Spotlight for Night Driving
    const spotLight = new THREE.SpotLight(0xfffae0, 0, 40, Math.PI / 4, 0.35, 1.2);
    spotLight.position.set(hlX, hlY, 0);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(hlX + 20, 0, 0);
    this.root.add(spotLight);
    this.root.add(spotTarget);
    spotLight.target = spotTarget;
    this.spotLight = spotLight;

    // Cockpit Dashboard & Steering Wheel
    const driverZ = this.config.isMotorcycle ? 0 : -cfg.cabinDimensions[2] * 0.22;
    if (!this.config.isMotorcycle) {
      const dashGeom = new THREE.BoxGeometry(0.55, 0.32, cfg.cabinDimensions[2] * 0.85);
      const dashMesh = new THREE.Mesh(dashGeom, darkMat);
      dashMesh.position.set(cfg.cabinOffset[0] + 0.45, bodyMesh.position.y + 0.55, 0);
      this.root.add(dashMesh);

      const steeringTorus = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.03, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 })
      );
      steeringTorus.rotation.y = Math.PI / 2;
      steeringTorus.rotation.z = -0.32;
      steeringTorus.position.set(cfg.cabinOffset[0] + 0.22, bodyMesh.position.y + 0.72, driverZ);
      this.root.add(steeringTorus);
      this.steeringWheel = steeringTorus;
    }

    // Seated Driver Avatar (Visible when vehicle is occupied)
    const driverGroup = new THREE.Group();
    const driverSkinMat = new THREE.MeshStandardMaterial({ color: 0xd6a374, roughness: 0.6 });
    const driverHoodieMat = new THREE.MeshStandardMaterial({ color: 0x11161d, roughness: 0.7 });

    const driverTorso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, 0.28), driverHoodieMat);
    driverTorso.position.set(0, 0.3, 0);
    driverTorso.rotation.y = Math.PI / 2;
    driverGroup.add(driverTorso);

    const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), driverSkinMat);
    driverHead.position.set(0, 0.72, 0);
    driverGroup.add(driverHead);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.12), driverHoodieMat);
    armL.position.set(0.2, 0.35, -0.16);
    driverGroup.add(armL);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.12), driverHoodieMat);
    armR.position.set(0.2, 0.35, 0.16);
    driverGroup.add(armR);

    const driverY = bodyMesh.position.y + (this.config.isMotorcycle ? 0.38 : 0.22);
    const driverX = cfg.cabinOffset[0] - (this.config.isMotorcycle ? 0.05 : 0.15);
    driverGroup.position.set(driverX, driverY, driverZ);
    driverGroup.visible = false;
    this.root.add(driverGroup);
    this.seatedDriver = driverGroup;

    // Brake Lights (Rear: -X direction in vehicle local space)
    const blX = -cfg.bodyDimensions[0] / 2 - 0.02;
    const blOffsets = this.config.isMotorcycle ? [0] : [-cfg.trackWidth * 0.38, cfg.trackWidth * 0.38];
    for (const zOff of blOffsets) {
      const blMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.18, this.config.isMotorcycle ? 0.2 : 0.4),
        new THREE.MeshStandardMaterial({ color: 0x990000, emissive: 0xff0000, emissiveIntensity: 0.2 })
      );
      blMesh.position.set(blX, hlY, zOff);
      this.root.add(blMesh);
      this.brakeLightMeshes.push(blMesh);
    }
  }

  setColor(hexColor) {
    if (this.bodyMat) {
      this.bodyMat.color.set(hexColor);
    }
  }

  enter(driverObj) {
    this.driver = driverObj;
    if (this.seatedDriver) {
      this.seatedDriver.visible = true;
    }
  }

  exit() {
    const d = this.driver;
    this.driver = null;
    this.speed = 0;
    this.braking = false;
    this.handbrake = false;
    this.setBrakeLights(false);
    if (this.seatedDriver) {
      this.seatedDriver.visible = false;
    }
    return d;
  }

  setBrakeLights(active) {
    const intensity = active ? 2.5 : 0.2;
    for (const bl of this.brakeLightMeshes) {
      bl.material.emissiveIntensity = intensity;
    }
  }

  setHeadlights(on) {
    this.headlightsOn = on;
    const intensity = on ? 2.0 : 0.1;
    for (const hl of this.headlightMeshes) {
      hl.material.emissiveIntensity = intensity;
    }
    if (this.spotLight) {
      this.spotLight.intensity = on ? 2.8 : 0;
    }
  }

  collidesAt(x, z) {
    const radius = 1.4;
    for (const b of this.buildingColliders) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) {
        return true;
      }
    }
    return false;
  }

  update(dt, input = {}) {
    const cfg = this.config;

    // Inactive parked vehicles skip full physics update
    if (!this.driver && Math.abs(this.speed) < 0.01) {
      return;
    }

    // Input processing
    const forward = input.forward || false;
    const back = input.back || false;
    const left = input.left || false;
    const right = input.right || false;
    this.handbrake = input.handbrake || false;

    // Steering with smooth return to center
    let targetSteer = 0;
    if (left) targetSteer += cfg.maxSteer;
    if (right) targetSteer -= cfg.maxSteer;
    this.steeringAngle += (targetSteer - this.steeringAngle) * Math.min(1.0, cfg.turnSharpness * dt * 4.0);

    // Front wheels steering visual pivot
    for (const p of this.frontWheelPivots) {
      p.rotation.y = this.steeringAngle;
    }

    // Acceleration & Braking
    this.braking = false;
    if (forward) {
      if (this.speed < 0) {
        // Braking while going in reverse
        this.speed += cfg.brakeDecel * dt;
        this.braking = true;
      } else {
        this.speed = Math.min(cfg.topSpeed, this.speed + cfg.acceleration * dt);
      }
    } else if (back) {
      if (this.speed > 0.5) {
        // Braking while moving forward
        this.speed = Math.max(0, this.speed - cfg.brakeDecel * dt);
        this.braking = true;
      } else {
        // Reversing
        this.speed = Math.max(-cfg.reverseSpeed, this.speed - cfg.acceleration * 0.6 * dt);
      }
    } else {
      // Natural rolling friction deceleration
      if (this.speed > 0) this.speed = Math.max(0, this.speed - cfg.friction * dt);
      else if (this.speed < 0) this.speed = Math.min(0, this.speed + cfg.friction * dt);
    }

    if (this.handbrake) {
      this.speed *= Math.max(0, 1.0 - 5.0 * dt);
      this.braking = true;
    }

    this.setBrakeLights(this.braking || back);

    // Wheel rolling animation (rolling speed proportional to linear travel)
    const rollDelta = (this.speed * dt) / cfg.wheelRadius;
    for (const w of this.wheels) {
      w.rotation.y += rollDelta;
    }

    // Movement & Turning
    // Turning rate scales with speed (cannot turn while standing still)
    if (Math.abs(this.speed) > 0.05) {
      const turnFactor = Math.min(1.0, Math.abs(this.speed) / 4.0);
      const sign = this.speed >= 0 ? 1 : -1;
      this.heading += this.steeringAngle * turnFactor * dt * 2.2 * sign;
    }

    // Forward direction in Three.js world space: car faces its heading
    // Note: Heading 0 faces +X in local space
    const dirX = Math.cos(this.heading);
    const dirZ = -Math.sin(this.heading);

    const moveX = dirX * this.speed * dt;
    const moveZ = dirZ * this.speed * dt;

    const nx = this.position.x + moveX;
    const nz = this.position.z + moveZ;

    // Collision check against city buildings
    if (!this.collidesAt(nx, nz)) {
      this.position.x = THREE.MathUtils.clamp(nx, -195, 195);
      this.position.z = THREE.MathUtils.clamp(nz, -195, 195);
    } else {
      // Impact against wall: bounce back and lose momentum
      this.speed = -this.speed * 0.35;
      this.damage = Math.min(100, this.damage + 5);
    }

    // Synchronize 3D mesh
    this.root.position.copy(this.position);
    this.root.rotation.y = this.heading;

    // Suspension lean on steering (motorcycles lean sharply into turns)
    if (Math.abs(this.speed) > 1.5) {
      const leanMultiplier = this.config.isMotorcycle ? 0.45 : 0.10;
      const rollLean = -(this.steeringAngle * (this.speed / cfg.topSpeed)) * leanMultiplier;
      this.root.rotation.z = rollLean;
    } else {
      this.root.rotation.z = 0;
    }
  }

  get normalizedSpeed() {
    return Math.abs(this.speed) / this.config.topSpeed;
  }
}
