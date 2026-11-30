import * as THREE from 'three';

/**
 * NPCManager handles interactive non-player characters in Delulu Duniya.
 * Features:
 * - 7 unique characters with distinct roles, locations, appearances and personalities.
 * - Overhead 3D billboard badges displaying Name and Role tag.
 * - Dynamic dialogue trees with player choices and action triggers.
 * - Subtle idle breathing and head tracking towards the player.
 * - Clean HTML/CSS dialogue modal with Escape key dismissal.
 */
export class NPCManager {
  constructor(scene, audioManager, onAction = () => {}) {
    this.scene = scene;
    this.audio = audioManager;
    this.onAction = onAction; // (actionName, payload) => {}
    this.npcs = [];
    this.activeNpc = null;
    this.isDialogueOpen = false;

    this.createDialogueUI();
    this.initNPCs();
  }

  createDialogueUI() {
    this.dialogueModal = document.createElement('div');
    this.dialogueModal.className = 'npc-dialogue-modal hidden';
    this.dialogueModal.style.position = 'fixed';
    this.dialogueModal.style.bottom = '40px';
    this.dialogueModal.style.left = '50%';
    this.dialogueModal.style.transform = 'translateX(-50%)';
    this.dialogueModal.style.width = 'min(640px, 92vw)';
    this.dialogueModal.style.backgroundColor = 'rgba(12, 17, 24, 0.88)';
    this.dialogueModal.style.backdropFilter = 'blur(12px)';
    this.dialogueModal.style.border = '1px solid rgba(0, 245, 212, 0.35)';
    this.dialogueModal.style.borderRadius = '16px';
    this.dialogueModal.style.padding = '22px 26px';
    this.dialogueModal.style.color = '#ffffff';
    this.dialogueModal.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.dialogueModal.style.zIndex = '90';
    this.dialogueModal.style.boxShadow = '0 10px 40px rgba(0, 0, 0, 0.65), 0 0 20px rgba(0, 245, 212, 0.15)';
    this.dialogueModal.style.pointerEvents = 'auto';

    this.dialogueModal.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 10px;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <div id="npcAvatarIcon" style="width: 44px; height: 44px; border-radius: 50%; background: #00f5d4; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 800; color: #10161b;">D</div>
          <div>
            <div id="npcName" style="font-size: 19px; font-weight: 800; color: #ffffff; letter-spacing: 0.5px;">NAME</div>
            <div id="npcRole" style="font-size: 11px; font-weight: 700; color: #00f5d4; text-transform: uppercase; letter-spacing: 1px;">ROLE</div>
          </div>
        </div>
        <button id="npcCloseBtn" style="background: none; border: none; color: #8a99a8; font-size: 20px; cursor: pointer; padding: 4px 8px; border-radius: 6px;">✕</button>
      </div>

      <div id="npcText" style="font-size: 15px; line-height: 1.55; color: #e2e8f0; margin-bottom: 18px; min-height: 48px;">
        Dialogue text goes here...
      </div>

      <div id="npcChoices" style="display: flex; flex-direction: column; gap: 8px;">
        <!-- Dialogue option buttons -->
      </div>

      <div style="margin-top: 14px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between;">
        <span>Press <kbd style="background: rgba(255,255,255,0.12); padding: 2px 6px; border-radius: 4px; color: #fff;">Esc</kbd> to close</span>
        <span>DELULU DUNIYA CITIZEN NETWORK</span>
      </div>
    `;

    document.body.appendChild(this.dialogueModal);

    this.dialogueModal.querySelector('#npcCloseBtn').addEventListener('click', () => this.closeDialogue());
  }

  _createBadgeSprite(name, role, accentColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(10, 15, 22, 0.88)';
    ctx.roundRect(4, 4, 248, 64, 12);
    ctx.fill();

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3;
    ctx.roundRect(4, 4, 248, 64, 12);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 28);

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(role.toUpperCase(), 128, 52);

    const tex = new THREE.CanvasTexture(canvas);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    const spriteMat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2.8, 0.8, 1);
    sprite.position.y = 2.45;
    return sprite;
  }

  _createNPCMesh(appearance) {
    const group = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({ color: appearance.skinColor, roughness: 0.6 });
    const hoodieMat = new THREE.MeshStandardMaterial({ color: appearance.hoodieColor, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: appearance.pantsColor, roughness: 0.8 });
    const accentMat = new THREE.MeshStandardMaterial({ color: appearance.accentColor, roughness: 0.5 });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.3), hoodieMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    group.add(torso);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.55, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), skinMat);
    head.castShadow = true;
    headGroup.add(head);

    // Cap / Hat / Accessory
    if (appearance.hasCap) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), accentMat);
      cap.position.y = 0.16;
      headGroup.add(cap);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.16), accentMat);
      brim.position.set(0, 0.13, 0.22);
      headGroup.add(brim);
    }
    group.add(headGroup);

    // Arms
    const armGeom = new THREE.BoxGeometry(0.16, 0.65, 0.16);
    const armL = new THREE.Mesh(armGeom, hoodieMat);
    armL.position.set(-0.36, 1.0, 0);
    group.add(armL);

    const armR = new THREE.Mesh(armGeom, hoodieMat);
    armR.position.set(0.36, 1.0, 0);
    group.add(armR);

    // Legs
    const legGeom = new THREE.BoxGeometry(0.18, 0.68, 0.18);
    const legL = new THREE.Mesh(legGeom, pantsMat);
    legL.position.set(-0.16, 0.4, 0);
    group.add(legL);

    const legR = new THREE.Mesh(legGeom, pantsMat);
    legR.position.set(0.16, 0.4, 0);
    group.add(legR);

    return { group, headGroup, torso };
  }

  initNPCs() {
    const npcDefinitions = [
      // 1. Delivery Manager (Downtown Central Plaza)
      {
        id: 'npc_delivery_manager',
        name: 'Dexter Courier',
        role: 'Delivery Manager',
        icon: '📦',
        color: '#00f5d4',
        x: 8,
        y: 0.05,
        z: 12,
        yaw: Math.PI,
        appearance: {
          skinColor: 0xd6a374,
          hoodieColor: 0x00f5d4,
          pantsColor: 0x1f2428,
          accentColor: 0xffaa00,
          hasCap: true,
        },
        getDialogue: (gameState) => ({
          text: "Yo! Delulu Logistics runs 24/7 across all 5 districts. We've got document dispatches, restaurant drop-offs, and heavy freight runs. You got wheels or strong legs? I've got cash and XP for you.",
          options: [
            { text: "📦 I'm ready for delivery work. Show me available orders.", action: 'open_delivery_menu' },
            { text: "What vehicle is best for deliveries?", response: "For Downtown and Oakwood food drops, any car or the Cyber Phantom motorcycle lets you weave through traffic fast. For heavy freight, grab an SUV from the parking lot!" },
            { text: "Catch you later, Dexter.", action: 'close' },
          ],
        }),
      },

      // 2. Daily Quest Coordinator (Downtown Civic Plaza, next to Bounty Board)
      {
        id: 'npc_bounty_coordinator',
        name: 'Officer Bountiful',
        role: 'Daily Quest Coordinator',
        icon: '📋',
        color: '#ffb703',
        x: -8,
        y: 0.05,
        z: 15,
        yaw: 0,
        appearance: {
          skinColor: 0xb87d4b,
          hoodieColor: 0xffb703,
          pantsColor: 0x2b2d42,
          accentColor: 0xd90429,
          hasCap: true,
        },
        getDialogue: (gameState) => ({
          text: "Welcome to Delulu City Hall! I coordinate the Civic Bounty Board. Every day we refresh 3 high-yield community bounties covering racing, sports, combat, and deliveries. Complete them to stack coins and level up your rep!",
          options: [
            { text: "📋 Check today's Daily Bounty Board.", action: 'open_bounty_board' },
            { text: "How do daily bounties work?", response: "Play the city! Score goals, win races, reel in fish, or complete couriers. The server tracks your stats live, and you can claim bonus XP and Coins right here every day." },
            { text: "Understood, Officer. Back to the streets.", action: 'close' },
          ],
        }),
      },

      // 3. City Guide (Downtown Plaza Spawn Area)
      {
        id: 'npc_city_guide',
        name: 'Zara Delulu',
        role: 'City Guide',
        icon: '🧭',
        color: '#ff007f',
        x: 2,
        y: 0.05,
        z: 20,
        yaw: Math.PI,
        appearance: {
          skinColor: 0xf0cbb0,
          hoodieColor: 0xff007f,
          pantsColor: 0x11161d,
          accentColor: 0x00f5d4,
          hasCap: false,
        },
        getDialogue: (gameState) => ({
          text: "Hey newcomer! Welcome to DELULU DUNIYA! I'm Zara. This city is packed with 5 connected districts, drivable sports cars and bikes, 8 mini-game arenas, and secret venues. What do you need directions to?",
          options: [
            { text: "Where can I get a car or motorcycle?", response: "Right across the street at the Downtown Parking lot (Z = -32)! There's a Viper GT Sports car, an Executive Sedan, and a Cyber Phantom 1200 motorcycle ready to drive with [E]." },
            { text: "Tell me about the 5 districts.", response: "We're in Downtown Commercial! To the North-West is Neon Entertainment (Racing, Arcade, Boxing, Bowling, Football). To the North-East is Oakwood Residential. South-West is Bayview Industrial (Drone racing and Customs Garage). South-East is Emerald Park (Lake fishing and Rooftop parkour)!" },
            { text: "Where can I customize my character outfit?", response: "Press [G] at any time to open your Wardrobe & Style Garage! You can buy cyber hoodies, cargo pants, kicks, and fresh car paint using coins you earn." },
            { text: "Thanks Zara, I'm heading out!", action: 'close' },
          ],
        }),
      },

      // 4. Racing Enthusiast (Entertainment Race Hub)
      {
        id: 'npc_racing_enthusiast',
        name: 'Torque Travis',
        role: 'Racing Champion',
        icon: '🏎️',
        color: '#00d2ff',
        x: -160,
        y: 0.05,
        z: -102,
        yaw: -Math.PI / 2,
        appearance: {
          skinColor: 0x8d5524,
          hoodieColor: 0x00d2ff,
          pantsColor: 0x1a1a24,
          accentColor: 0xff0054,
          hasCap: true,
        },
        getDialogue: (gameState) => ({
          text: "Listen to that engine roar! This is the starting grid for the Delulu Grand Prix. We race 2 laps through Downtown, Arcade Hairpin, and North Boulevard. Top 3 racers take home the podium bag. You got the guts to burn rubber?",
          options: [
            { text: "🏎️ Start Street Racing Championship right now!", action: 'start_racing' },
            { text: "What's the best racing line for the circuit?", response: "Take the Turn 1 West corner tight around -160, then floor it down Downtown Straight. Feather your drift with [SPACE] around Arcade Hairpin so you don't slam into the barrier!" },
            { text: "Just admiring the cars, Travis.", action: 'close' },
          ],
        }),
      },

      // 5. Football Coach (Entertainment Caged Court)
      {
        id: 'npc_football_coach',
        name: 'Coach Russo',
        role: 'Street Football Coach',
        icon: '⚽',
        color: '#52b788',
        x: -115,
        y: 0.05,
        z: -158,
        yaw: 0,
        appearance: {
          skinColor: 0xd6a374,
          hoodieColor: 0x2d6a4f,
          pantsColor: 0x1b4332,
          accentColor: 0x74c69d,
          hasCap: true,
        },
        getDialogue: (gameState) => ({
          text: "Feet moving, head up! The caged court is open for 3v3 street soccer. Ball physics are live—dribble with your character, line up your angle, and blast it past the keeper into the back of the net!",
          options: [
            { text: "⚽ Let me hit the pitch and score some goals!", action: 'focus_football' },
            { text: "Are there rewards for scoring goals?", response: "You bet! Every goal scored awards +100 Coins and +150 XP, plus a server-wide celebration banner so everyone knows you're balling!" },
            { text: "Good luck with practice, Coach.", action: 'close' },
          ],
        }),
      },

      // 6. Arcade Manager (Entertainment Arcade Arena)
      {
        id: 'npc_arcade_manager',
        name: 'Pixel Penny',
        role: 'Arcade Arena Master',
        icon: '👾',
        color: '#7209b7',
        x: -115,
        y: 0.05,
        z: -100,
        yaw: Math.PI,
        appearance: {
          skinColor: 0xf0cbb0,
          hoodieColor: 0x7209b7,
          pantsColor: 0x240046,
          accentColor: 0xff007f,
          hasCap: false,
        },
        getDialogue: (gameState) => ({
          text: "Welcome to the Arcade Arena! Inside, we run holographic combat training and multi-player FFA brawl sessions. Left click to throw jabs, right click or [F] to block. Clear survival waves to set top scores!",
          options: [
            { text: "👾 Enter Arcade Arena Wave Combat!", action: 'start_arcade' },
            { text: "What's inside the Arcade venue?", response: "Check out the doorway at [E] to walk directly into the Retro Arcade Lounge! We've got neon cabinets, token counters, and glowing synthwave carpet." },
            { text: "Just browsing the cabinets, Penny.", action: 'close' },
          ],
        }),
      },

      // 7. Fisherman (Emerald Park Lake Pier)
      {
        id: 'npc_fisherman',
        name: 'Captain Finn',
        role: 'Veteran Angler',
        icon: '🎣',
        color: '#2a9d8f',
        x: 133,
        y: 0.8,
        z: 112,
        yaw: -Math.PI / 2,
        appearance: {
          skinColor: 0xb87d4b,
          hoodieColor: 0x264653,
          pantsColor: 0x2a9d8f,
          accentColor: 0xe76f51,
          hasCap: true,
        },
        getDialogue: (gameState) => ({
          text: "Ahoy there, landlubber. The waters of Emerald Lake are teeming with rare cyber-trout and neon bass. Cast your line from the wooden deck, watch for the bite ripple, and strike at the exact moment to reel 'em in.",
          options: [
            { text: "🎣 Cast a line into the lake!", action: 'start_fishing' },
            { text: "Any tips for catching the legendary Neon Bass?", response: "Patience is key, kid. When your cyber-bobber bobs and you hear the bite splash, hit [SPACE] or click immediately within the strike window!" },
            { text: "Tight lines, Captain.", action: 'close' },
          ],
        }),
      },
    ];

    for (const def of npcDefinitions) {
      const parts = this._createNPCMesh(def.appearance);
      parts.group.position.set(def.x, def.y, def.z);
      parts.group.rotation.y = def.yaw;

      const badge = this._createBadgeSprite(def.name, def.role, def.color);
      parts.group.add(badge);

      this.scene.add(parts.group);

      this.npcs.push({
        ...def,
        mesh: parts.group,
        headGroup: parts.headGroup,
        torso: parts.torso,
        baseYaw: def.yaw,
        idleTimer: Math.random() * Math.PI * 2,
      });
    }
  }

  getNearestNPC(playerPos, maxDist = 3.2) {
    let nearest = null;
    let minDist = maxDist;

    for (const npc of this.npcs) {
      const d = Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z);
      if (d < minDist) {
        minDist = d;
        nearest = npc;
      }
    }
    return nearest;
  }

  openDialogue(npc, gameState = {}) {
    this.activeNpc = npc;
    this.isDialogueOpen = true;

    if (this.audio) this.audio.playDialogueOpen();

    const avatarEl = this.dialogueModal.querySelector('#npcAvatarIcon');
    const nameEl = this.dialogueModal.querySelector('#npcName');
    const roleEl = this.dialogueModal.querySelector('#npcRole');
    const textEl = this.dialogueModal.querySelector('#npcText');
    const choicesEl = this.dialogueModal.querySelector('#npcChoices');

    avatarEl.textContent = npc.icon;
    avatarEl.style.background = npc.color;
    nameEl.textContent = npc.name;
    roleEl.textContent = npc.role;
    roleEl.style.color = npc.color;

    const dialogueData = npc.getDialogue(gameState);
    textEl.textContent = dialogueData.text;

    choicesEl.innerHTML = '';
    dialogueData.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'npc-choice-btn';
      btn.style.textAlign = 'left';
      btn.style.padding = '10px 14px';
      btn.style.backgroundColor = 'rgba(255, 255, 255, 0.06)';
      btn.style.border = '1px solid rgba(255, 255, 255, 0.12)';
      btn.style.borderRadius = '8px';
      btn.style.color = '#ffffff';
      btn.style.fontSize = '14px';
      btn.style.cursor = 'pointer';
      btn.style.transition = 'all 0.18s ease';
      btn.innerHTML = `<span style="color: ${npc.color}; font-weight: 800; margin-right: 8px;">[${idx + 1}]</span> ${opt.text}`;

      btn.addEventListener('mouseenter', () => {
        btn.style.backgroundColor = 'rgba(255, 255, 255, 0.15)';
        btn.style.borderColor = npc.color;
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.backgroundColor = 'rgba(255, 255, 255, 0.06)';
        btn.style.borderColor = 'rgba(255, 255, 255, 0.12)';
      });

      btn.addEventListener('click', () => {
        if (opt.response) {
          textEl.textContent = opt.response;
          if (this.audio) this.audio.playUIClick();
        }
        if (opt.action) {
          if (opt.action === 'close') {
            this.closeDialogue();
          } else {
            this.closeDialogue();
            this.onAction(opt.action, { npcId: npc.id });
          }
        }
      });

      choicesEl.appendChild(btn);
    });

    this.dialogueModal.classList.remove('hidden');
  }

  closeDialogue() {
    this.dialogueModal.classList.add('hidden');
    this.isDialogueOpen = false;
    this.activeNpc = null;
    if (this.audio) this.audio.playUIClick();
  }

  update(dt, playerPos) {
    for (const npc of this.npcs) {
      npc.idleTimer += dt * 2.0;

      // Subtle breathing motion
      npc.torso.position.y = 1.05 + Math.sin(npc.idleTimer) * 0.015;

      // Head look-at player when within 8 meters
      if (playerPos) {
        const dx = playerPos.x - npc.x;
        const dz = playerPos.z - npc.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 8.0) {
          const targetHeading = Math.atan2(dx, dz);
          const relativeAngle = Math.atan2(Math.sin(targetHeading - npc.baseYaw), Math.cos(targetHeading - npc.baseYaw));
          // Clamp head rotation to natural 65 degrees
          const clampedAngle = Math.max(-1.1, Math.min(1.1, relativeAngle));
          npc.headGroup.rotation.y = clampedAngle;
        } else {
          npc.headGroup.rotation.y *= 0.95;
        }
      }
    }
  }

  dispose() {
    for (const npc of this.npcs) {
      this.scene.remove(npc.mesh);
    }
    this.npcs = [];
    if (this.dialogueModal && this.dialogueModal.parentElement) {
      this.dialogueModal.parentElement.removeChild(this.dialogueModal);
    }
  }
}
