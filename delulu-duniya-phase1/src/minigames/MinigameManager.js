import * as THREE from 'three';

export class MinigameManager {
  constructor(scene, audioManager, multiplayerClient, showToast) {
    this.scene = scene;
    this.audio = audioManager;
    this.multiplayer = multiplayerClient;
    this.showToast = showToast;

    this.activeGame = null;
    this.gameSession = null;

    // UI overlay elements (created dynamically)
    this.createUIOverlay();

    // Football game ball
    this.football = null;
    this.footballVelocity = new THREE.Vector3();
    this.footballGoalScore = { red: 0, blue: 0 };
    this.initFootball();

    // Setup real-time multiplayer mini-game listeners
    if (this.multiplayer?.on) {
      this.initMultiplayerListeners();
    }

    // Reusable temp vectors
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
  }

  initMultiplayerListeners() {
    if (!this.multiplayer) return;

    // 1. Street Racing
    this.multiplayer.on('race_lobby_update', (msg) => {
      if (this.activeGame === 'racing') {
        const title = document.getElementById('mgTitle');
        const sub = document.getElementById('mgSub');
        if (title) title.textContent = 'STREET RACING CHAMPIONSHIP';
        if (sub) sub.textContent = `${msg.racers.length} RACERS ON GRID · STARTING SOON`;
      }
    });

    this.multiplayer.on('race_countdown', (countdown) => {
      if (this.activeGame === 'racing') {
        const timer = document.getElementById('mgTimer');
        if (timer) timer.textContent = countdown > 0 ? `START IN ${countdown}...` : 'GO!';
        if (this.audio) this.audio.playCountdownBeep(countdown === 0);
      }
    });

    this.multiplayer.on('race_start', (msg) => {
      if (this.activeGame === 'racing' && this.gameSession) {
        this.gameSession.isCountingDown = false;
        this.gameSession.startTime = msg.startTime || Date.now();
        const timer = document.getElementById('mgTimer');
        if (timer) timer.textContent = '0.0s';
        if (this.audio) this.audio.playCountdownBeep(true);
      }
    });

    this.multiplayer.on('race_leaderboard', (racers) => {
      if (this.activeGame === 'racing') {
        const sub = document.getElementById('mgSub');
        if (sub && racers.length > 0) {
          const leader = racers[0];
          sub.textContent = `LEADER: ${leader.username} (LAP ${leader.lap}) · YOUR LAP: ${this.gameSession?.currentLap || 1}`;
        }
      }
    });

    this.multiplayer.on('race_finish_result', (msg) => {
      if (this.activeGame === 'racing') {
        const sec = (msg.totalTimeMs / 1000).toFixed(2);
        if (this.cpMesh) { this.scene.remove(this.cpMesh); this.cpMesh = null; }
        this.overlay.classList.add('hidden');
        this.activeGame = null;
        this.gameSession = null;

        const modal = this.resultsModal;
        const suffix = msg.position === 1 ? 'ST' : msg.position === 2 ? 'ND' : msg.position === 3 ? 'RD' : 'TH';
        modal.querySelector('#resEyebrow').textContent = 'RACE FINISHED!';
        modal.querySelector('#resTitle').textContent = `${msg.position}${suffix} PLACE FINISH`;
        modal.querySelector('#resStats').innerHTML = `
          <div>Time: <strong>${sec}s</strong></div>
          <div style="color: #ffaa00; margin-top: 6px;">Rewards: +${msg.coins} Coins · +${msg.xp} XP</div>
        `;
        modal.classList.remove('hidden');
      }
    });

    // 2. 1v1 Boxing
    this.multiplayer.on('boxing_status', (msg) => {
      if (this.activeGame === 'boxing') {
        this.showToast(msg);
      }
    });

    this.multiplayer.on('boxing_match_start', (msg) => {
      if (this.activeGame === 'boxing' && this.gameSession) {
        const opp = msg.fighterA.id === this.multiplayer.playerId ? msg.fighterB : msg.fighterA;
        this.gameSession.isMultiplayer = true;
        this.gameSession.opponentId = opp.id;
        this.gameSession.opponentHp = 100;
        this.gameSession.playerHp = 100;
        if (this.gameSession.opponent) this.gameSession.opponent.visible = false;

        const oppNameEl = document.getElementById('combatOpponentName');
        if (oppNameEl) oppNameEl.textContent = `${opp.username} (PLAYER)`;
        this.updateCombatHUD();
        this.showToast(`🥊 1v1 BOUT STARTED vs ${opp.username}! [L-CLICK] Punch · [R-CLICK / F] Block`);
        if (this.audio) this.audio.playCountdownBeep(true);
      }
    });

    this.multiplayer.on('boxing_damage', (msg) => {
      if (this.activeGame === 'boxing' && this.gameSession?.isMultiplayer) {
        if (msg.targetId === this.multiplayer.playerId) {
          this.gameSession.playerHp = msg.targetHp;
          if (this.audio) {
            if (msg.isBlocked) this.audio.playPunchBlocked();
            else this.audio.playPunch(true);
          }
        } else if (msg.attackerId === this.multiplayer.playerId) {
          this.gameSession.opponentHp = msg.targetHp;
          if (this.audio) {
            if (msg.isBlocked) this.audio.playPunchBlocked();
            else this.audio.playPunch(true);
          }
        }
        this.updateCombatHUD();
      }
    });

    this.multiplayer.on('boxing_ko', (msg) => {
      if (this.activeGame === 'boxing' && this.gameSession) {
        this.gameSession.isFinished = true;
        const isWinner = msg.winnerId === this.multiplayer.playerId;
        this.combatHud.classList.add('hidden');
        this.activeGame = null;
        this.gameSession = null;

        const modal = this.resultsModal;
        modal.querySelector('#resEyebrow').textContent = isWinner ? '1v1 KNOCKOUT VICTORY!' : 'KNOCKED OUT!';
        modal.querySelector('#resTitle').textContent = isWinner ? 'CHAMPION' : 'DEFEATED';
        modal.querySelector('#resStats').innerHTML = `
          <div>Winner: <strong>${msg.winnerName}</strong></div>
          <div style="color: #ffaa00; margin-top: 6px;">${isWinner ? 'Rewards: +180 Coins · +300 XP' : 'Consolation: +40 Coins · +80 XP'}</div>
        `;
        modal.classList.remove('hidden');
        if (this.audio) this.audio.playLevelUp();
      }
    });

    this.multiplayer.on('boxing_forfeit', (msg) => {
      if (this.activeGame === 'boxing') {
        this.showToast(msg.message || 'Opponent left the ring.');
        this.forfeitActiveGame();
      }
    });

    // 3. Arcade Arena
    this.multiplayer.on('arcade_scoreboard', (players) => {
      if (this.activeGame === 'arcade') {
        const top = players.slice(0, 3).map((p) => `${p.username}: ${p.score}`).join(' · ');
        const modeTitle = document.getElementById('combatModeTitle');
        if (modeTitle) modeTitle.textContent = `ARCADE ARENA · ${top || 'FFA'}`;
      }
    });

    this.multiplayer.on('arcade_frag', (msg) => {
      if (this.activeGame === 'arcade') {
        this.showToast(`💥 ${msg.killerName} fragged ${msg.victimName}!`);
        if (msg.killerId === this.multiplayer.playerId) {
          if (this.gameSession) this.gameSession.score += 100;
          if (this.audio) this.audio.playRewardSound();
        }
      }
    });

    this.multiplayer.on('arcade_respawn', (msg) => {
      if (this.activeGame === 'arcade' && this.playerRoot) {
        this.playerRoot.position.set(msg.x, 0.1, msg.z);
        if (this.gameSession) this.gameSession.playerHp = 100;
        this.updateCombatHUD();
        this.showToast('Respawned in Arena!');
      }
    });
  }

  createUIOverlay() {
    // 1. Standard Race & Challenge HUD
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

    // 2. Combat Fight HUD (Boxing & Arcade Arena)
    this.combatHud = document.createElement('div');
    this.combatHud.className = 'hidden';
    this.combatHud.style.position = 'fixed';
    this.combatHud.style.top = '15px';
    this.combatHud.style.left = '50%';
    this.combatHud.style.transform = 'translateX(-50%)';
    this.combatHud.style.width = 'min(92vw, 680px)';
    this.combatHud.style.zIndex = '50';
    this.combatHud.style.pointerEvents = 'none';
    this.combatHud.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.combatHud.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(10,12,18,0.88); backdrop-filter: blur(8px); padding: 10px 18px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.15); box-shadow: 0 8px 32px rgba(0,0,0,0.6);">
        <!-- Player Stats -->
        <div style="flex: 1; text-align: left;">
          <div id="combatPlayerName" style="font-weight: 800; font-size: 14px; color: #00f5d4; text-transform: uppercase;">YOU</div>
          <div style="height: 14px; background: rgba(255,255,255,0.12); border-radius: 7px; overflow: hidden; margin: 4px 0;">
            <div id="combatPlayerHpBar" style="width: 100%; height: 100%; background: linear-gradient(90deg, #00f5d4, #05b293); transition: width 0.12s ease-out;"></div>
          </div>
          <div style="height: 6px; background: rgba(255,255,255,0.08); border-radius: 3px; overflow: hidden;">
            <div id="combatPlayerStaminaBar" style="width: 100%; height: 100%; background: #ffd166;"></div>
          </div>
        </div>

        <!-- Timer / Round -->
        <div style="margin: 0 16px; text-align: center; min-width: 72px;">
          <div id="combatRoundTimer" style="font-size: 28px; font-weight: 900; color: #ffffff; text-shadow: 0 0 12px rgba(255,255,255,0.6);">60</div>
          <div id="combatModeTitle" style="font-size: 10px; font-weight: 700; color: #ff007f; letter-spacing: 1.5px;">ROUND 1</div>
        </div>

        <!-- Opponent Stats -->
        <div style="flex: 1; text-align: right;">
          <div id="combatOpponentName" style="font-weight: 800; font-size: 14px; color: #ff007f; text-transform: uppercase;">IRON DELULU</div>
          <div style="height: 14px; background: rgba(255,255,255,0.12); border-radius: 7px; overflow: hidden; margin: 4px 0;">
            <div id="combatOpponentHpBar" style="width: 100%; height: 100%; background: linear-gradient(90deg, #ff007f, #f72585); transition: width 0.12s ease-out; margin-left: auto;"></div>
          </div>
          <div style="height: 6px; background: rgba(255,255,255,0.08); border-radius: 3px; overflow: hidden;">
            <div id="combatOpponentStaminaBar" style="width: 100%; height: 100%; background: #ffd166; margin-left: auto;"></div>
          </div>
        </div>
      </div>
      <div id="combatControlsHint" style="text-align: center; margin-top: 6px; font-size: 12px; font-weight: 600; color: #e2e8f0; text-shadow: 0 1px 4px #000;">
        [LEFT CLICK] Punch / Jab &nbsp;|&nbsp; [RIGHT CLICK / F] Guard Block &nbsp;|&nbsp; [SPACE] Dodge
      </div>
    `;
    document.body.appendChild(this.combatHud);

    // 3. Bowling HUD
    this.bowlingHud = document.createElement('div');
    this.bowlingHud.className = 'hidden';
    this.bowlingHud.style.position = 'fixed';
    this.bowlingHud.style.bottom = '85px';
    this.bowlingHud.style.left = '50%';
    this.bowlingHud.style.transform = 'translateX(-50%)';
    this.bowlingHud.style.textAlign = 'center';
    this.bowlingHud.style.zIndex = '50';
    this.bowlingHud.style.pointerEvents = 'none';
    this.bowlingHud.innerHTML = `
      <div style="background: rgba(10,12,18,0.85); backdrop-filter: blur(8px); padding: 12px 24px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.2);">
        <div style="font-size: 16px; font-weight: 800; color: #ffd166;">NEON STRIKE BOWLING</div>
        <div id="bowlingPrompt" style="font-size: 14px; color: #ffffff; margin-top: 4px;">Aim: [A / D] &nbsp;·&nbsp; Hold [SPACE] to charge power & release!</div>
        <div style="width: 240px; height: 12px; background: rgba(255,255,255,0.15); border-radius: 6px; overflow: hidden; margin: 8px auto 0;">
          <div id="bowlingPowerBar" style="width: 0%; height: 100%; background: linear-gradient(90deg, #00f5d4, #ff007f); transition: width 0.05s linear;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(this.bowlingHud);

    // 4. Drone Racing HUD
    this.droneHud = document.createElement('div');
    this.droneHud.className = 'hidden';
    this.droneHud.style.position = 'fixed';
    this.droneHud.style.bottom = '85px';
    this.droneHud.style.left = '50%';
    this.droneHud.style.transform = 'translateX(-50%)';
    this.droneHud.style.textAlign = 'center';
    this.droneHud.style.zIndex = '50';
    this.droneHud.style.pointerEvents = 'none';
    this.droneHud.innerHTML = `
      <div style="background: rgba(10,12,18,0.85); backdrop-filter: blur(8px); padding: 10px 20px; border-radius: 12px; border: 1px solid #00f5d4;">
        <div style="font-size: 15px; font-weight: 800; color: #00f5d4;">FPV DRONE CIRCUIT</div>
        <div style="font-size: 13px; color: #e2e8f0; margin-top: 2px;">[W/S] Pitch / Forward &nbsp;·&nbsp; [A/D] Yaw / Steer &nbsp;·&nbsp; [SPACE] Ascend &nbsp;·&nbsp; [SHIFT] Descend</div>
      </div>
    `;
    document.body.appendChild(this.droneHud);

    // 5. Results Modal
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

  // ==========================================
  // STREET RACING
  // ==========================================
  startRace(playerRoot, vehicleManager) {
    if (this.activeGame) return;
    this.activeGame = 'racing';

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

    if (this.multiplayer?.isConnected) {
      this.multiplayer.joinRace();
    }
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

  // ==========================================
  // PARKOUR
  // ==========================================
  startParkour(playerRoot) {
    if (this.activeGame) return;
    this.activeGame = 'parkour';

    playerRoot.position.set(123, 1.2, 175);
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

  // ==========================================
  // LAKE FISHING
  // ==========================================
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

  // ==========================================
  // 1v1 PHYSICS BOXING
  // ==========================================
  startBoxing(playerRoot) {
    if (this.activeGame) return;
    this.activeGame = 'boxing';

    // Teleport player into the ring at corner (-165, 0.88, -167.5)
    playerRoot.position.set(-165, 0.88, -167.5);

    // Build stylized 3D opponent boxer mesh in opposite corner (-165, 0.88, -162.5)
    const opponentGroup = new THREE.Group();
    opponentGroup.position.set(-165, 0.88, -162.5);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc89666, roughness: 0.6 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.8 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.4, metalness: 0.2 });

    // Torso & Shorts
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.4), skinMat);
    torso.position.y = 1.25;
    torso.castShadow = true;
    opponentGroup.add(torso);

    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.5, 0.42), shortsMat);
    shorts.position.y = 0.75;
    shorts.castShadow = true;
    opponentGroup.add(shorts);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.38, 0.35), skinMat);
    head.position.y = 1.8;
    head.castShadow = true;
    opponentGroup.add(head);

    // Guard Arms with Boxing Gloves
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.45, 1.35, 0.2);
    const lGlove = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), gloveMat);
    lGlove.position.set(0, -0.15, 0.25);
    leftArm.add(lGlove);
    opponentGroup.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.45, 1.35, 0.2);
    const rGlove = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), gloveMat);
    rGlove.position.set(0, -0.15, 0.25);
    rightArm.add(rGlove);
    opponentGroup.add(rightArm);

    this.scene.add(opponentGroup);

    this.gameSession = {
      type: 'boxing',
      opponent: opponentGroup,
      opponentArmL: leftArm,
      opponentArmR: rightArm,
      opponentHp: 100,
      opponentMaxHp: 100,
      opponentStamina: 100,
      opponentState: 'idle', // 'idle', 'guard', 'punching', 'knockout'
      opponentAttackCooldown: 1.2,
      opponentBobTime: 0,
      playerHp: 100,
      playerMaxHp: 100,
      playerStamina: 100,
      playerBlocking: false,
      punchCooldown: 0,
      roundTimer: 60,
      isFinished: false,
    };

    // Update & display Combat HUD
    this.combatHud.classList.remove('hidden');
    document.getElementById('combatModeTitle').textContent = 'ROUND 1 · 1v1 BOUT';
    document.getElementById('combatOpponentName').textContent = 'IRON DELULU (AI)';
    this.updateCombatHUD();

    if (this.audio) this.audio.playCountdownBeep(true);
    this.playerRoot = playerRoot;
    if (this.multiplayer?.isConnected) {
      this.multiplayer.enterBoxingRing();
    }
  }

  // ==========================================
  // ARCADE ARENA (WAVE SURVIVAL COMBAT)
  // ==========================================
  startArcadeArena(playerRoot) {
    if (this.activeGame) return;
    this.activeGame = 'arcade';

    playerRoot.position.set(-115, 0.1, -107);

    // Spawn 2 Holographic Training Bots
    const bots = [];
    const botPositions = [[-117, -112], [-113, -112]];
    botPositions.forEach(([bx, bz], i) => {
      const g = new THREE.Group();
      g.position.set(bx, 0.1, bz);

      const botMat = new THREE.MeshStandardMaterial({
        color: 0x00f5d4,
        emissive: 0x00f5d4,
        emissiveIntensity: 0.35,
        wireframe: true,
      });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.25, 1.2, 8), botMat);
      torso.position.y = 1.1;
      g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 8), botMat);
      head.position.y = 1.85;
      g.add(head);

      this.scene.add(g);
      bots.push({ group: g, hp: 50, maxHp: 50, isDead: false });
    });

    this.gameSession = {
      type: 'arcade',
      bots,
      wave: 1,
      score: 0,
      combo: 0,
      playerHp: 100,
      playerMaxHp: 100,
      playerStamina: 100,
      playerBlocking: false,
      punchCooldown: 0,
      roundTimer: 45,
    };

    this.combatHud.classList.remove('hidden');
    document.getElementById('combatModeTitle').textContent = 'ARCADE ARENA · WAVE 1';
    document.getElementById('combatOpponentName').textContent = 'CYBER DRONES';
    this.updateCombatHUD();
    this.playerRoot = playerRoot;
    if (this.multiplayer?.isConnected) {
      this.multiplayer.joinArcadeArena();
    }
  }

  // ==========================================
  // NEON STRIKE BOWLING
  // ==========================================
  startBowling(playerRoot) {
    if (this.activeGame) return;
    this.activeGame = 'bowling';

    const laneX = -95;
    const laneZ = -105;
    playerRoot.position.set(laneX, 0.15, laneZ + 2.5);

    // 1. Spawn Bowling Ball at approach
    const ballGeom = new THREE.SphereGeometry(0.24, 16, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      roughness: 0.15,
      metalness: 0.6,
    });
    const ball = new THREE.Mesh(ballGeom, ballMat);
    ball.position.set(laneX, 0.32, laneZ + 1.2);
    ball.castShadow = true;
    this.scene.add(ball);

    // 2. Spawn 10 Bowling Pins at far end in standard 4-row triangle
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.4 });
    const pinStripeMat = new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.4 });
    const pins = [];

    const pinOffsets = [
      // Row 1 (head pin)
      { x: 0, z: -12.5 },
      // Row 2
      { x: -0.28, z: -13.0 }, { x: 0.28, z: -13.0 },
      // Row 3
      { x: -0.56, z: -13.5 }, { x: 0, z: -13.5 }, { x: 0.56, z: -13.5 },
      // Row 4
      { x: -0.84, z: -14.0 }, { x: -0.28, z: -14.0 }, { x: 0.28, z: -14.0 }, { x: 0.84, z: -14.0 },
    ];

    pinOffsets.forEach((p, idx) => {
      const pinGroup = new THREE.Group();
      pinGroup.position.set(laneX + p.x, 0.15, laneZ + p.z);

      // Body & Head
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 12), pinMat);
      body.position.y = 0.21;
      pinGroup.add(body);

      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12), pinStripeMat);
      stripe.position.y = 0.32;
      pinGroup.add(stripe);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), pinMat);
      head.position.y = 0.45;
      pinGroup.add(head);

      this.scene.add(pinGroup);
      pins.push({
        group: pinGroup,
        baseX: laneX + p.x,
        baseZ: laneZ + p.z,
        isKnocked: false,
        velX: 0,
        velZ: 0,
        rotVel: 0,
      });
    });

    this.gameSession = {
      type: 'bowling',
      laneX,
      laneZ,
      ball,
      pins,
      state: 'aiming', // 'aiming', 'charging', 'rolling', 'evaluating'
      aimOffset: 0,
      aimDirection: 1,
      power: 0,
      ballVel: new THREE.Vector3(),
      pinsKnocked: 0,
    };

    this.bowlingHud.classList.remove('hidden');
    document.getElementById('bowlingPowerBar').style.width = '0%';
    document.getElementById('bowlingPrompt').textContent = 'Aim: [A / D] · Hold [SPACE] to charge power & release!';
    this.showToast('🎳 Neon Strike Bowling! Aim and roll for a strike!');
  }

  // ==========================================
  // DRONE RACING CIRCUIT
  // ==========================================
  startDroneRace(playerRoot) {
    if (this.activeGame) return;
    this.activeGame = 'drone';

    const launchX = -110;
    const launchZ = 135;
    playerRoot.position.set(launchX, 0.35, launchZ);

    // 1. Spawn 3D Quadcopter Drone
    const drone = new THREE.Group();
    drone.position.set(launchX, 1.2, launchZ);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.4, metalness: 0.7 });
    const rotorMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4, wireframe: true });

    // Chassis core
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 0.65), frameMat);
    drone.add(core);

    // 4 Arms & Rotors
    const rotors = [];
    const armPositions = [
      [-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]
    ];
    armPositions.forEach(([ax, az]) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.5), frameMat);
      arm.position.set(ax * 0.5, 0, az * 0.5);
      arm.rotation.y = Math.atan2(ax, az);
      drone.add(arm);

      const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 8), rotorMat);
      prop.position.set(ax, 0.1, az);
      drone.add(prop);
      rotors.push(prop);
    });

    // Glowing front LED camera
    const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff0055 }));
    camLed.position.set(0, 0, -0.35);
    drone.add(camLed);

    this.scene.add(drone);

    // 2. Aerial Checkpoint Rings through the Industrial District
    const rings = [
      { x: -110, y: 5.5, z: 120, radius: 4.5 },
      { x: -135, y: 8.5, z: 110, radius: 4.5 }, // over Warehouse 1
      { x: -165, y: 11.5, z: 130, radius: 5.0 }, // high altitude over containers
      { x: -160, y: 7.0, z: 160, radius: 4.5 }, // behind Warehouse 2
      { x: -125, y: 8.0, z: 165, radius: 4.5 }, // between cranes
      { x: -110, y: 4.0, z: 135, radius: 5.0 }, // dive to finish launchpad
    ];

    this.gameSession = {
      type: 'drone',
      drone,
      rotors,
      rings,
      currentRing: 0,
      velocity: new THREE.Vector3(),
      yaw: 0,
      pitch: 0,
      roll: 0,
      startTime: Date.now(),
      totalRings: rings.length,
    };

    if (this.audio) this.audio.startDroneTone();
    this.overlay.classList.remove('hidden');
    document.getElementById('mgTitle').textContent = 'CYBER DRONE CIRCUIT';
    document.getElementById('mgSub').textContent = `RING 1/${rings.length} · TIME TRIAL`;
    this.droneHud.classList.remove('hidden');
    this.showDroneRingMarker(rings[0]);
    this.showToast('🚀 FPV Drone Circuit Active! Fly through all glowing rings!');
  }

  showDroneRingMarker(ring) {
    if (this.droneRingMesh) this.scene.remove(this.droneRingMesh);
    const geom = new THREE.TorusGeometry(ring.radius, 0.28, 8, 32);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00f5d4, wireframe: true });
    this.droneRingMesh = new THREE.Mesh(geom, mat);
    this.droneRingMesh.position.set(ring.x, ring.y, ring.z);
    this.scene.add(this.droneRingMesh);
  }

  // ==========================================
  // INPUT HANDLERS
  // ==========================================
  handleCombatPunch(playerRoot) {
    if (!this.gameSession || (this.gameSession.type !== 'boxing' && this.gameSession.type !== 'arcade')) return;
    const s = this.gameSession;
    if (s.isFinished || s.punchCooldown > 0 || s.playerStamina < 12) return;

    s.punchCooldown = 0.35;
    s.playerStamina = Math.max(0, s.playerStamina - 12);

    if (s.type === 'boxing') {
      if (s.isMultiplayer && this.multiplayer?.isConnected) {
        this.multiplayer.sendBoxingAction('punch');
        return;
      }

      const pRoot = playerRoot || this.playerRoot;
      if (!pRoot) return;
      const opp = s.opponent;
      const dx = opp.position.x - pRoot.position.x;
      const dz = opp.position.z - pRoot.position.z;
      const dist = Math.hypot(dx, dz);

      // Attack distance threshold: punch connects within 2.2m
      const MAX_PUNCH_DISTANCE = 2.2;

      // Facing orientation check: player must face the opponent
      const forwardX = -Math.sin(pRoot.rotation.y);
      const forwardZ = -Math.cos(pRoot.rotation.y);
      const toOppX = dx / Math.max(0.01, dist);
      const toOppZ = dz / Math.max(0.01, dist);
      const dot = forwardX * toOppX + forwardZ * toOppZ;
      const isFacing = dot > 0.15; // within ~80 deg cone

      if (dist <= MAX_PUNCH_DISTANCE && isFacing && s.opponentHp > 0) {
        const isBlocked = s.opponentState === 'guard';
        const dmg = isBlocked ? 5 : 18;
        s.opponentHp = Math.max(0, s.opponentHp - dmg);

        if (isBlocked) {
          if (this.audio) this.audio.playPunchBlocked();
        } else {
          if (this.audio) this.audio.playPunch(true);
          // Flinch opponent backwards away from player
          opp.position.x += toOppX * 0.2;
          opp.position.z += toOppZ * 0.2;
        }

        // Knockout check
        if (s.opponentHp <= 0) {
          this.knockoutOpponent();
        }
      } else {
        // Miss whoosh sound
        if (this.audio) this.audio.playPunch(false);
      }
    } else if (s.type === 'arcade') {
      const pRoot = playerRoot || this.playerRoot;
      let hitAny = false;
      for (const bot of s.bots) {
        if (!bot.isDead && bot.hp > 0) {
          const d = pRoot ? pRoot.position.distanceTo(bot.group.position) : 1.5;
          if (d <= 2.5) {
            bot.hp -= 25;
            hitAny = true;
            if (this.audio) this.audio.playPunch(true);
            if (bot.hp <= 0) {
              bot.isDead = true;
              this.scene.remove(bot.group);
              s.score += 150;
              if (this.audio) this.audio.playRewardSound();
            }
            break;
          }
        }
      }
      if (!hitAny && this.audio) {
        this.audio.playPunch(false);
      }
      if (s.bots.every((b) => b.isDead)) {
        this.finishArcade();
      }
    }

    this.updateCombatHUD();
  }

  forfeitActiveGame(playerRoot, vehicleManager, character) {
    if (!this.activeGame && !this.gameSession) return;
    const game = this.activeGame;
    const s = this.gameSession;

    if (game === 'racing') {
      if (this.cpMesh) { this.scene.remove(this.cpMesh); this.cpMesh = null; }
      if (s?.car && vehicleManager) {
        vehicleManager.exitVehicle(playerRoot, character);
        const idx = vehicleManager.vehicles.indexOf(s.car);
        if (idx !== -1) vehicleManager.vehicles.splice(idx, 1);
        this.scene.remove(s.car.root);
      }
      this.overlay.classList.add('hidden');
    } else if (game === 'parkour') {
      this.overlay.classList.add('hidden');
      if (playerRoot) playerRoot.position.set(135, 0, 160);
    } else if (game === 'fishing') {
      this.overlay.classList.add('hidden');
    } else if (game === 'boxing') {
      this.combatHud.classList.add('hidden');
      if (s?.opponent) this.scene.remove(s.opponent);
      if (playerRoot) playerRoot.position.set(-165, 0, -172);
    } else if (game === 'arcade') {
      this.combatHud.classList.add('hidden');
      if (s?.bots) s.bots.forEach((b) => this.scene.remove(b.group));
    } else if (game === 'bowling') {
      this.bowlingHud.classList.add('hidden');
      if (s?.ball) this.scene.remove(s.ball);
      if (s?.pins) s.pins.forEach((p) => this.scene.remove(p.group));
    } else if (game === 'drone') {
      this.droneHud.classList.add('hidden');
      this.overlay.classList.add('hidden');
      if (this.audio) this.audio.stopDroneTone();
      if (this.droneRingMesh) { this.scene.remove(this.droneRingMesh); this.droneRingMesh = null; }
      if (s?.drone) this.scene.remove(s.drone);
    }

    if (s?.type === 'boxing' && this.multiplayer?.isConnected) {
      this.multiplayer.leaveBoxingRing();
    } else if (s?.type === 'arcade' && this.multiplayer?.isConnected) {
      this.multiplayer.leaveArcadeArena();
    }

    this.activeGame = null;
    this.gameSession = null;
    if (character) character.setFirstPersonView(false);
    this.showToast('Mini-game exited.');
    if (this.audio) this.audio.playUIClick();
  }

  handleCombatBlock(isBlocking) {
    if (!this.gameSession || (this.gameSession.type !== 'boxing' && this.gameSession.type !== 'arcade')) return;
    this.gameSession.playerBlocking = isBlocking;
    if (this.gameSession.isMultiplayer && this.multiplayer?.isConnected) {
      this.multiplayer.sendBoxingAction('block', isBlocking);
    }
  }

  handleBowlingInput(code, isDown) {
    if (!this.gameSession || this.gameSession.type !== 'bowling') return;
    const s = this.gameSession;

    if (s.state === 'aiming') {
      if (code === 'KeyA') s.aimOffset = Math.max(-0.85, s.aimOffset - 0.15);
      if (code === 'KeyD') s.aimOffset = Math.min(0.85, s.aimOffset + 0.15);
      s.ball.position.x = s.laneX + s.aimOffset;

      if (code === 'Space' && isDown) {
        s.state = 'charging';
      }
    } else if (s.state === 'charging') {
      if (code === 'Space' && !isDown) {
        // Release to roll!
        s.state = 'rolling';
        const rollSpeed = 11 + (s.power / 100) * 14;
        s.ballVel.set(0, 0, -rollSpeed);
        if (this.audio) this.audio.playBowlingRoll();
        document.getElementById('bowlingPrompt').textContent = 'Rolling down the lane!';
      }
    }
  }

  handleDroneInput(keysDown, dt) {
    if (!this.gameSession || this.gameSession.type !== 'drone') return;
    const s = this.gameSession;
    const d = s.drone;

    const pitchSpeed = 16.0;
    const turnSpeed = 2.4;
    const vertSpeed = 8.0;

    let throttle = 0;

    // Pitch forward / backward
    if (keysDown.has('KeyW')) {
      s.velocity.z -= Math.cos(s.yaw) * pitchSpeed * dt;
      s.velocity.x -= Math.sin(s.yaw) * pitchSpeed * dt;
      s.pitch = THREE.MathUtils.lerp(s.pitch, 0.35, 8 * dt);
      throttle = 1.0;
    } else if (keysDown.has('KeyS')) {
      s.velocity.z += Math.cos(s.yaw) * pitchSpeed * 0.6 * dt;
      s.velocity.x += Math.sin(s.yaw) * pitchSpeed * 0.6 * dt;
      s.pitch = THREE.MathUtils.lerp(s.pitch, -0.25, 8 * dt);
      throttle = 0.5;
    } else {
      s.pitch = THREE.MathUtils.lerp(s.pitch, 0, 6 * dt);
    }

    // Yaw turn left / right
    if (keysDown.has('KeyA')) {
      s.yaw += turnSpeed * dt;
      s.roll = THREE.MathUtils.lerp(s.roll, -0.4, 8 * dt);
    } else if (keysDown.has('KeyD')) {
      s.yaw -= turnSpeed * dt;
      s.roll = THREE.MathUtils.lerp(s.roll, 0.4, 8 * dt);
    } else {
      s.roll = THREE.MathUtils.lerp(s.roll, 0, 6 * dt);
    }

    // Ascend / Descend
    if (keysDown.has('Space')) {
      s.velocity.y += vertSpeed * dt;
      throttle = Math.max(throttle, 0.8);
    } else if (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight')) {
      s.velocity.y -= vertSpeed * dt;
    }

    // Natural drag
    s.velocity.x *= (1 - 1.8 * dt);
    s.velocity.z *= (1 - 1.8 * dt);
    s.velocity.y *= (1 - 2.5 * dt);

    d.position.addScaledVector(s.velocity, dt);
    d.position.y = THREE.MathUtils.clamp(d.position.y, 0.8, 32);

    d.rotation.set(s.pitch, s.yaw, s.roll);

    // Spin drone rotor blades
    for (const p of s.rotors) {
      p.rotation.y += 45 * dt * (1 + throttle);
    }

    if (this.audio) this.audio.updateDroneTone(throttle);

    // Checkpoint ring collision
    const targetRing = s.rings[s.currentRing];
    if (targetRing) {
      const dist = d.position.distanceTo(this._v1.set(targetRing.x, targetRing.y, targetRing.z));
      if (dist < targetRing.radius + 1.2) {
        if (this.audio) this.audio.playRewardSound();
        s.currentRing += 1;
        if (s.currentRing >= s.rings.length) {
          this.finishDroneRace();
          return;
        }
        this.showDroneRingMarker(s.rings[s.currentRing]);
        this.showToast(`🎯 Passed Ring ${s.currentRing}/${s.rings.length}!`);
      }
    }
  }

  // ==========================================
  // UPDATE LOOP (EVERY FRAME)
  // ==========================================
  update(dt, playerRoot, vehicleManager, keysDown) {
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
        if (this.multiplayer?.isConnected) {
          this.multiplayer.sendRaceCheckpoint(s.currentCheckpoint, s.currentLap);
        }
        if (s.currentCheckpoint >= s.checkpoints.length) {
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

      const distToEnd = Math.hypot(playerRoot.position.x - 146, playerRoot.position.z - 175);
      if (distToEnd < 2.5 && playerRoot.position.y >= 3.8) {
        this.finishParkour(Number(elapsed));
        return;
      }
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

    // --- 1v1 BOXING AI & TIMING ---
    else if (s.type === 'boxing') {
      if (s.isFinished) return;

      // Round Timer
      s.roundTimer -= dt;
      const timeInt = Math.max(0, Math.ceil(s.roundTimer));
      document.getElementById('combatRoundTimer').textContent = timeInt;
      if (timeInt <= 0) {
        this.finishBoxing(s.playerHp > s.opponentHp);
        return;
      }

      // Stamina & Cooldowns
      s.punchCooldown = Math.max(0, s.punchCooldown - dt);
      s.playerStamina = Math.min(100, s.playerStamina + 18 * dt);
      s.opponentStamina = Math.min(100, s.opponentStamina + 20 * dt);

      // AI Opponent behavior
      const opp = s.opponent;
      const dx = playerRoot.position.x - opp.position.x;
      const dz = playerRoot.position.z - opp.position.z;
      const dist = Math.hypot(dx, dz);

      // Face player
      opp.rotation.y = Math.atan2(dx, dz);

      // Bob and weave
      s.opponentBobTime += dt * 3.5;
      opp.position.y = 0.88 + Math.sin(s.opponentBobTime) * 0.04;

      // Keep within ring ropes (-168.5 to -161.5)
      opp.position.x = THREE.MathUtils.clamp(opp.position.x, -168.5, -161.5);
      opp.position.z = THREE.MathUtils.clamp(opp.position.z, -168.5, -161.5);

      // Step closer if distant
      if (dist > 1.8) {
        opp.position.x += (dx / dist) * 1.5 * dt;
        opp.position.z += (dz / dist) * 1.5 * dt;
        s.opponentState = 'idle';
      } else {
        // In striking distance
        s.opponentAttackCooldown -= dt;
        if (s.opponentAttackCooldown <= 0) {
          s.opponentAttackCooldown = 1.3 + Math.random() * 0.8;

          // Opponent strikes player!
          const playerBlocked = s.playerBlocking;
          const dmg = playerBlocked ? 4 : 14;
          s.playerHp = Math.max(0, s.playerHp - dmg);

          if (playerBlocked) {
            if (this.audio) this.audio.playPunchBlocked();
          } else {
            if (this.audio) this.audio.playPunch(false);
          }

          if (s.playerHp <= 0) {
            this.finishBoxing(false);
            return;
          }
        }
      }

      this.updateCombatHUD();
    }

    // --- ARCADE ARENA ---
    else if (s.type === 'arcade') {
      s.roundTimer -= dt;
      document.getElementById('combatRoundTimer').textContent = Math.max(0, Math.ceil(s.roundTimer));
      if (s.roundTimer <= 0) {
        this.finishArcade();
        return;
      }
      s.punchCooldown = Math.max(0, s.punchCooldown - dt);
      s.playerStamina = Math.min(100, s.playerStamina + 20 * dt);
      this.updateCombatHUD();
    }

    // --- BOWLING PHYSICS ---
    else if (s.type === 'bowling') {
      if (s.state === 'charging') {
        s.power = Math.min(100, s.power + 85 * dt);
        document.getElementById('bowlingPowerBar').style.width = `${s.power}%`;
      } else if (s.state === 'rolling') {
        const b = s.ball;
        b.position.addScaledVector(s.ballVel, dt);

        // Check collision with pins at pin rack (z < laneZ - 12)
        if (b.position.z <= s.laneZ - 12.0) {
          let newlyKnocked = 0;
          for (const p of s.pins) {
            if (!p.isKnocked) {
              const d = Math.hypot(b.position.x - p.group.position.x, b.position.z - p.group.position.z);
              if (d < 0.38) {
                p.isKnocked = true;
                p.group.rotation.x = 1.45;
                p.group.position.y = 0.08;
                p.group.position.x += (Math.random() - 0.5) * 0.3;
                newlyKnocked += 1;
              }
            }
          }

          if (newlyKnocked > 0 && this.audio) {
            this.audio.playBowlingPinsCrash();
          }

          // Ball reached back cushion
          if (b.position.z <= s.laneZ - 14.5) {
            s.state = 'evaluating';
            this.finishBowling();
          }
        }
      }
    }

    // --- DRONE RACING ---
    else if (s.type === 'drone') {
      if (keysDown) {
        this.handleDroneInput(keysDown, dt);
      }
      const elapsed = ((Date.now() - s.startTime) / 1000).toFixed(1);
      document.getElementById('mgTimer').textContent = `${elapsed}s`;
    }
  }

  updateCombatHUD() {
    if (!this.gameSession) return;
    const s = this.gameSession;
    const pHp = (s.playerHp / s.playerMaxHp) * 100;
    const pStam = (s.playerStamina / 100) * 100;
    document.getElementById('combatPlayerHpBar').style.width = `${pHp}%`;
    document.getElementById('combatPlayerStaminaBar').style.width = `${pStam}%`;

    if (s.type === 'boxing') {
      const oHp = (s.opponentHp / s.opponentMaxHp) * 100;
      const oStam = (s.opponentStamina / 100) * 100;
      document.getElementById('combatOpponentHpBar').style.width = `${oHp}%`;
      document.getElementById('combatOpponentStaminaBar').style.width = `${oStam}%`;
    }
  }

  knockoutOpponent() {
    const s = this.gameSession;
    s.isFinished = true;
    if (this.audio) this.audio.playKnockout();

    // Knockout collapse animation
    const opp = s.opponent;
    opp.rotation.x = -Math.PI / 2;
    opp.position.y = 0.4;

    this.showToast('💥 KNOCKOUT! Opponent is down!');
    setTimeout(() => this.finishBoxing(true), 1200);
  }

  finishBoxing(victory = true) {
    this.combatHud.classList.add('hidden');
    if (this.gameSession?.opponent) {
      this.scene.remove(this.gameSession.opponent);
    }
    this.activeGame = null;
    this.gameSession = null;

    if (victory && this.multiplayer) {
      this.multiplayer.reportBoxingFinish(true);
    }

    const modal = this.resultsModal;
    modal.querySelector('#resEyebrow').textContent = victory ? 'CHAMPIONSHIP VICTORY!' : 'BOUT OVER';
    modal.querySelector('#resTitle').textContent = victory ? 'KNOCKOUT WIN!' : 'DEFEAT BY DECISION';
    modal.querySelector('#resStats').innerHTML = `
      <div>Outcome: <strong>${victory ? 'Victory by KO' : 'Defeated'}</strong></div>
      <div style="color: #ff007f; margin-top: 6px;">Rewards: ${victory ? '+180 Coins · +300 XP' : '+30 Coins · +50 XP'}</div>
    `;
    modal.classList.remove('hidden');
    if (victory && this.audio) this.audio.playRewardSound();
  }

  finishArcade() {
    this.combatHud.classList.add('hidden');
    if (this.gameSession?.bots) {
      this.gameSession.bots.forEach((b) => this.scene.remove(b.group));
    }
    const score = this.gameSession?.score || 150;
    this.activeGame = null;
    this.gameSession = null;

    if (this.multiplayer) {
      this.multiplayer.reportArcadeFinish(score);
    }

    const modal = this.resultsModal;
    modal.querySelector('#resEyebrow').textContent = 'ARCADE CLEARED!';
    modal.querySelector('#resTitle').textContent = 'TRAINING BOT SURVIVOR';
    modal.querySelector('#resStats').innerHTML = `
      <div>Score: <strong>${score} pts</strong></div>
      <div style="color: #00f5d4; margin-top: 6px;">Rewards: +160 Coins · +220 XP</div>
    `;
    modal.classList.remove('hidden');
    if (this.audio) this.audio.playRewardSound();
  }

  finishBowling() {
    this.bowlingHud.classList.add('hidden');
    const s = this.gameSession;
    let knocked = 0;
    if (s?.pins) {
      knocked = s.pins.filter((p) => p.isKnocked).length;
      // Clean up meshes
      setTimeout(() => {
        if (s.ball) this.scene.remove(s.ball);
        s.pins.forEach((p) => this.scene.remove(p.group));
      }, 3500);
    }
    this.activeGame = null;
    this.gameSession = null;

    const isStrike = knocked === 10;
    if (this.multiplayer) {
      this.multiplayer.reportBowlingFinish(knocked, isStrike);
    }

    const modal = this.resultsModal;
    modal.querySelector('#resEyebrow').textContent = isStrike ? 'PERFECT STRIKE!' : 'FRAME FINISHED';
    modal.querySelector('#resTitle').textContent = isStrike ? 'STRIKE! 10 PINS DOWN!' : `${knocked} / 10 PINS CLEARED`;
    modal.querySelector('#resStats').innerHTML = `
      <div>Pins Knocked: <strong>${knocked}</strong></div>
      <div style="color: #ffd166; margin-top: 6px;">Rewards: ${isStrike ? '+140 Coins · +200 XP' : '+70 Coins · +100 XP'}</div>
    `;
    modal.classList.remove('hidden');
    if (this.audio) this.audio.playRewardSound();
  }

  finishDroneRace() {
    this.droneHud.classList.add('hidden');
    this.overlay.classList.add('hidden');
    if (this.audio) this.audio.stopDroneTone();
    if (this.droneRingMesh) {
      this.scene.remove(this.droneRingMesh);
      this.droneRingMesh = null;
    }
    const elapsed = ((Date.now() - this.gameSession?.startTime) / 1000).toFixed(2);
    if (this.gameSession?.drone) {
      this.scene.remove(this.gameSession.drone);
    }
    this.activeGame = null;
    this.gameSession = null;

    if (this.multiplayer) {
      this.multiplayer.reportDroneFinish(Number(elapsed));
    }

    const modal = this.resultsModal;
    modal.querySelector('#resEyebrow').textContent = 'CIRCUIT COMPLETED!';
    modal.querySelector('#resTitle').textContent = 'ACE DRONE PILOT';
    modal.querySelector('#resStats').innerHTML = `
      <div>Course Time: <strong>${elapsed}s</strong></div>
      <div style="color: #00f5d4; margin-top: 6px;">Rewards: +250 Coins · +400 XP</div>
    `;
    modal.classList.remove('hidden');
    if (this.audio) this.audio.playRewardSound();
  }

  updateFootballPhysics(dt, playerRoot) {
    if (!this.football) return;
    const b = this.football;
    const friction = 2.5;

    b.position.x += this.footballVelocity.x * dt;
    b.position.z += this.footballVelocity.z * dt;

    this.footballVelocity.x -= this.footballVelocity.x * Math.min(1.0, friction * dt);
    this.footballVelocity.z -= this.footballVelocity.z * Math.min(1.0, friction * dt);

    const minX = -130.5;
    const maxX = -99.5;
    const minZ = -175.5;
    const maxZ = -154.5;

    if (b.position.x <= minX && Math.abs(b.position.z - (-165)) < 2.5) {
      this.scoreGoal('East');
      return;
    }
    if (b.position.x >= maxX && Math.abs(b.position.z - (-165)) < 2.5) {
      this.scoreGoal('West');
      return;
    }

    if (b.position.x < minX) { b.position.x = minX; this.footballVelocity.x *= -0.7; }
    if (b.position.x > maxX) { b.position.x = maxX; this.footballVelocity.x *= -0.7; }
    if (b.position.z < minZ) { b.position.z = minZ; this.footballVelocity.z *= -0.7; }
    if (b.position.z > maxZ) { b.position.z = maxZ; this.footballVelocity.z *= -0.7; }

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

    this.football.position.set(-115, 0.45, -165);
    this.footballVelocity.set(0, 0, 0);
  }

  finishRace(timeMs) {
    const sec = (timeMs / 1000).toFixed(2);
    if (this.cpMesh) { this.scene.remove(this.cpMesh); this.cpMesh = null; }
    this.overlay.classList.add('hidden');
    this.activeGame = null;
    this.gameSession = null;

    if (this.multiplayer?.isConnected) {
      this.multiplayer.sendRaceFinishLine(timeMs);
    } else if (this.multiplayer) {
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
