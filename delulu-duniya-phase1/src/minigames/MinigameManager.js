import * as THREE from 'three';

export class MinigameManager {
  constructor(scene, audioManager, multiplayerClient, showToast) {
    this.scene = scene;
    this.audio = audioManager;
    this.multiplayer = multiplayerClient;
    this.showToast = showToast;

    this.activeGame = null;
    this.gameSession = null;

    // Mini-game UI overlay elements (created dynamically)
    this.createUIOverlay();

    // Football game ball
    this.football = null;
    this.footballVelocity = new THREE.Vector3();
    this.footballGoalScore = { red: 0, blue: 0 };
    this.initFootball();
  }

  createUIOverlay() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'minigame-hud hidden';
    this.overlay.style.position = 'fixed';
    this.overlay.style.top = '75px';
    this.overlay.style.left = '50%';
    this.overlay.style.transform = 'translateX(-50%)';
    this.overlay.style.textAlign = 'center';
    this.overlay.style.zIndex = '40';
    this.overlay.style.pointerEvents = 'none';
    this.overlay.innerHTML = `
      <div id="mgTitle" style="font-size: 24px; font-weight: 800; color: #00f5d4; text-shadow: 0 0 10px rgba(0,245,212,0.5);">MINIGAME</div>
      <div id="mgTimer" style="font-size: 38px; font-weight: 900; color: #ffffff; font-variant-numeric: tabular-nums;">00:00.0</div>
      <div id="mgSub" style="font-size: 16px; color: #d1d5db; font-weight: 600;">CHECKPOINT 1/5</div>
    `;
    document.body.appendChild(this.overlay);

    // Results Modal
    this.resultsModal = document.createElement('div');
    this.resultsModal.className = 'settings-backdrop hidden';
    this.resultsModal.style.zIndex = '60';
    this.resultsModal.innerHTML = `
      <div class="settings-panel" style="text-align: center; max-width: 440px;">
        <span class="eyebrow" id="resEyebrow" style="color: #ff007f;">VICTORY</span>
        <h2 id="resTitle" style="margin-top: 5px;">RACE COMPLETED!</h2>
        <div id="resStats" style="margin: 20px 0; font-size: 18px; color: #e2e8f0; line-height: 1.8;"></div>
        <button id="resCloseBtn" class="primary-button" style="width: 100%;">CONTINUE PLAYING</button>
      </div>
    `;
    document.body.appendChild(this.resultsModal);
    this.resultsModal.querySelector('#resCloseBtn').addEventListener('click', () => {
      this.resultsModal.classList.add('hidden');
      if (this.audio) this.audio.playUIClick();
    });
  }

  initFootball() {
    // 3D soccer ball in the football court at (-115, 0.45, -165)
    const ballGeom = new THREE.SphereGeometry(0.42, 16, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.1,
    });
    this.football = new THREE.Mesh(ballGeom, ballMat);
    this.football.position.set(-115, 0.45, -165);
    this.football.castShadow = true;
    this.scene.add(this.football);
  }

  startRace(playerRoot, vehicleManager) {
    if (this.activeGame) return;
    this.activeGame = 'racing';

    // Spawn racing vehicle at Start Grid
    const startX = -145;
    const startZ = -145;
    const startHeading = 0; // facing East
    const raceCar = vehicleManager.spawnVehicle(`race_${Date.now()}`, 'sports', startX, startZ, startHeading);
    vehicleManager.enterVehicle(raceCar, playerRoot);

    this.gameSession = {
      type: 'racing',
      car: raceCar,
      checkpoints: [
        { x: -145, z: -145, radius: 10.0, name: 'Start/Finish' },
        { x: -160, z: -40, radius: 10.0, name: 'Turn 1 West' },
        { x: -60, z: -40, radius: 10.0, name: 'Downtown Straight' },
        { x: -60, z: -160, radius: 10.0, name: 'North Boulevard' },
        { x: -160, z: -160, radius: 10.0, name: 'Arcade Hairpin' },
      ],
      currentCheckpoint: 1,
      totalLaps: 2,
      currentLap: 1,
      startTime: 0,
      elapsedTime: 0,
      countdown: 3.5,
      isCountingDown: true,
    };

    this.overlay.classList.remove('hidden');
    document.getElementById('mgTitle').textContent = 'STREET RACING CHAMPIONSHIP';
    document.getElementById('mgSub').textContent = 'LAP 1/2 · GET READY!';

    this.showCheckpointMarker(this.gameSession.checkpoints[1]);
  }

  showCheckpointMarker(cp) {
    if (this.cpMesh) this.scene.remove(this.cpMesh);
    const geom = new THREE.TorusGeometry(3.5, 0.3, 8, 24);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00f5d4, wireframe: true });
    this.cpMesh = new THREE.Mesh(geom, mat);
    this.cpMesh.position.set(cp.x, 2.5, cp.z);
    this.cpMesh.rotation.y = Math.PI / 2;
    this.scene.add(this.cpMesh);
  }

  startParkour(playerRoot) {
    if (this.activeGame) return;
    this.activeGame = 'parkour';

    playerRoot.position.set(123, 1.2, 175); // teleport to start of obstacle course
    playerRoot.position.y = 1.0;

    this.gameSession = {
      type: 'parkour',
      startTime: Date.now(),
      checkpointsCount: 5,
      currentCp: 0,
    };

    this.overlay.classList.remove('hidden');
    document.getElementById('mgTitle').textContent = 'PARKOUR ROOFTOP RUN';
    document.getElementById('mgSub').textContent = 'REACH THE FINAL GOLDEN PLATFORM!';
    if (this.audio) this.audio.playCountdownBeep(true);
  }

  startFishing() {
    if (this.activeGame) return;
    this.activeGame = 'fishing';

    this.gameSession = {
      type: 'fishing',
      stage: 'casting',
      timer: 2.0,
      tension: 50,
    };

    this.overlay.classList.remove('hidden');
    document.getElementById('mgTitle').textContent = 'LAKE FISHING SPOT';
    document.getElementById('mgTimer').textContent = 'CASTING LINE...';
    document.getElementById('mgSub').textContent = 'Wait for a bite...';
  }

  update(dt, playerRoot, vehicleManager) {
    // 1. Update football physics independently
    this.updateFootballPhysics(dt, playerRoot);

    if (!this.activeGame || !this.gameSession) return;

    const s = this.gameSession;

    // --- STREET RACING ---
    if (s.type === 'racing') {
      if (s.isCountingDown) {
        s.countdown -= dt;
        const countInt = Math.ceil(s.countdown);
        if (countInt > 0) {
          document.getElementById('mgTimer').textContent = countInt;
          if (this.lastBeep !== countInt) {
            this.lastBeep = countInt;
            if (this.audio) this.audio.playCountdownBeep(false);
          }
        } else {
          s.isCountingDown = false;
          s.startTime = performance.now();
          document.getElementById('mgTimer').textContent = 'GO!';
          if (this.audio) this.audio.playCountdownBeep(true);
        }
        return;
      }

      s.elapsedTime = performance.now() - s.startTime;
      const sec = (s.elapsedTime / 1000).toFixed(1);
      document.getElementById('mgTimer').textContent = `${sec}s`;

      const targetCp = s.checkpoints[s.currentCheckpoint];
      const carPos = s.car.position;
      const dist = Math.hypot(carPos.x - targetCp.x, carPos.z - targetCp.z);

      if (dist < targetCp.radius) {
        if (this.audio) this.audio.playRewardSound();
        s.currentCheckpoint += 1;

        if (s.currentCheckpoint >= s.checkpoints.length) {
          // Finished a lap
          s.currentCheckpoint = 0;
          s.currentLap += 1;
          if (s.currentLap > s.totalLaps) {
            this.finishRace(s.elapsedTime);
            return;
          }
        }
        document.getElementById('mgSub').textContent = `LAP ${s.currentLap}/${s.totalLaps} · CP ${s.currentCheckpoint + 1}/${s.checkpoints.length}`;
        this.showCheckpointMarker(s.checkpoints[s.currentCheckpoint]);
      }
    }

    // --- PARKOUR ---
    else if (s.type === 'parkour') {
      const elapsed = ((Date.now() - s.startTime) / 1000).toFixed(1);
      document.getElementById('mgTimer').textContent = `${elapsed}s`;

      // Check if reached top pad at (146, 175)
      const distToEnd = Math.hypot(playerRoot.position.x - 146, playerRoot.position.z - 175);
      if (distToEnd < 2.5 && playerRoot.position.y >= 3.8) {
        this.finishParkour(Number(elapsed));
        return;
      }

      // If player fell to ground level (<0.2m)
      if (playerRoot.position.y <= 0.05 && distToEnd < 25) {
        this.showToast('Fell off! Resetting to start of course.');
        playerRoot.position.set(123, 1.2, 175);
      }
    }

    // --- FISHING ---
    else if (s.type === 'fishing') {
      s.timer -= dt;
      if (s.stage === 'casting' && s.timer <= 0) {
        s.stage = 'bite';
        s.timer = 3.0;
        document.getElementById('mgTimer').textContent = 'FISH BITE!';
        document.getElementById('mgSub').textContent = 'Press SPACE to reel in!';
        if (this.audio) this.audio.playCountdownBeep(true);
      } else if (s.stage === 'bite' && s.timer <= 0) {
        this.finishFishing(true);
      }
    }
  }

  updateFootballPhysics(dt, playerRoot) {
    if (!this.football) return;
    const b = this.football;
    const friction = 2.5;

    // Apply linear velocity
    b.position.x += this.footballVelocity.x * dt;
    b.position.z += this.footballVelocity.z * dt;

    // Friction deceleration
    this.footballVelocity.x -= this.footballVelocity.x * Math.min(1.0, friction * dt);
    this.footballVelocity.z -= this.footballVelocity.z * Math.min(1.0, friction * dt);

    // Ball bounds inside court (-131 to -99 on X, -176 to -154 on Z)
    const minX = -130.5;
    const maxX = -99.5;
    const minZ = -175.5;
    const maxZ = -154.5;

    // Check goal West (x <= minX and |z - (-165)| < 2.5)
    if (b.position.x <= minX && Math.abs(b.position.z - (-165)) < 2.5) {
      this.scoreGoal('East');
      return;
    }
    // Check goal East (x >= maxX and |z - (-165)| < 2.5)
    if (b.position.x >= maxX && Math.abs(b.position.z - (-165)) < 2.5) {
      this.scoreGoal('West');
      return;
    }

    // Bounce off court fences
    if (b.position.x < minX) { b.position.x = minX; this.footballVelocity.x *= -0.7; }
    if (b.position.x > maxX) { b.position.x = maxX; this.footballVelocity.x *= -0.7; }
    if (b.position.z < minZ) { b.position.z = minZ; this.footballVelocity.z *= -0.7; }
    if (b.position.z > maxZ) { b.position.z = maxZ; this.footballVelocity.z *= -0.7; }

    // Player collision with ball (kick ball)
    const dx = b.position.x - playerRoot.position.x;
    const dz = b.position.z - playerRoot.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.95 && dist > 0.01) {
      const force = 12.0;
      this.footballVelocity.x = (dx / dist) * force;
      this.footballVelocity.z = (dz / dist) * force;
      if (this.audio) this.audio.playFootstep();
    }
  }

  scoreGoal(team) {
    if (this.audio) this.audio.playRewardSound();
    this.showToast(`⚽ GOAL FOR ${team.toUpperCase()} TEAM!`);
    if (this.multiplayer) this.multiplayer.reportGoalScored();

    // Reset ball to center circle
    this.football.position.set(-115, 0.45, -165);
    this.footballVelocity.set(0, 0, 0);
  }

  finishRace(timeMs) {
    const sec = (timeMs / 1000).toFixed(2);
    if (this.cpMesh) { this.scene.remove(this.cpMesh); this.cpMesh = null; }
    this.overlay.classList.add('hidden');
    this.activeGame = null;
    this.gameSession = null;

    if (this.multiplayer) {
      this.multiplayer.reportRaceFinish(timeMs, 1);
    }

    const modal = this.resultsModal;
    modal.querySelector('#resEyebrow').textContent = 'RACE FINISHED!';
    modal.querySelector('#resTitle').textContent = '1ST PLACE VICTORY';
    modal.querySelector('#resStats').innerHTML = `
      <div>Time: <strong>${sec}s</strong></div>
      <div style="color: #ffaa00; margin-top: 6px;">Rewards: +200 Coins · +350 XP</div>
    `;
    modal.classList.remove('hidden');
  }

  finishParkour(timeSec) {
    this.overlay.classList.add('hidden');
    this.activeGame = null;
    this.gameSession = null;

    if (this.multiplayer) {
      this.multiplayer.reportParkourFinish(timeSec);
    }

    const modal = this.resultsModal;
    modal.querySelector('#resEyebrow').textContent = 'PARKOUR MASTER!';
    modal.querySelector('#resTitle').textContent = 'COURSE COMPLETED';
    modal.querySelector('#resStats').innerHTML = `
      <div>Time: <strong>${timeSec}s</strong></div>
      <div style="color: #00f5d4; margin-top: 6px;">Rewards: +150 Coins · +250 XP</div>
    `;
    modal.classList.remove('hidden');
  }

  finishFishing(caught = true) {
    this.overlay.classList.add('hidden');
    this.activeGame = null;
    this.gameSession = null;

    const modal = this.resultsModal;
    modal.querySelector('#resEyebrow').textContent = 'ANGLER REWARD';
    modal.querySelector('#resTitle').textContent = 'CAUGHT: NEON CYBER CARP!';
    modal.querySelector('#resStats').innerHTML = `
      <div>Weight: <strong>3.8 kg</strong></div>
      <div style="color: #00e676; margin-top: 6px;">Rewards: +120 Coins · +180 XP</div>
    `;
    modal.classList.remove('hidden');
    if (this.audio) this.audio.playRewardSound();
  }
}
