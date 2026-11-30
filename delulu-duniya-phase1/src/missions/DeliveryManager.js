import * as THREE from 'three';

export const DELIVERY_MISSIONS = [
  {
    id: 'delivery_downtown_docs',
    title: 'Downtown Corporate Dispatches',
    district: 'Downtown',
    difficulty: 'Easy',
    difficultyColor: '#00f5d4',
    description: 'Urgent encrypted legal documents need to travel from Delulu Tower to the Downtown Civic Offices.',
    pickup: { x: 36, y: 0.1, z: 26, name: 'Delulu Tower Lobby' },
    stops: [
      { x: -36, y: 0.1, z: 36, name: 'Civic Offices Reception' },
    ],
    timeLimit: 75,
    xpReward: 100,
    coinReward: 60,
  },
  {
    id: 'delivery_residential_food',
    title: 'Oakwood Gourmet Express',
    district: 'Residential',
    difficulty: 'Easy',
    difficultyColor: '#00f5d4',
    description: 'Hot cyber-ramen order from Downtown Central Cafe to Oakwood Residences apartment block A.',
    pickup: { x: 13, y: 0.1, z: 11, name: 'Central Plaza Food Kiosk' },
    stops: [
      { x: 105, y: 0.1, z: -96, name: 'Oakwood Block A Courtyard' },
    ],
    timeLimit: 90,
    xpReward: 120,
    coinReward: 75,
  },
  {
    id: 'delivery_entertainment_parcel',
    title: 'Neon VIP Lounge Parcel',
    district: 'Entertainment',
    difficulty: 'Medium',
    difficultyColor: '#ffb703',
    description: 'High-roller arcade tokens and VIP passes moving from Arcade Arena to Neon Strike Bowling.',
    pickup: { x: -115, y: 0.1, z: -100, name: 'Arcade Arena Ticket Booth' },
    stops: [
      { x: -95, y: 0.1, z: -105, name: 'Bowling Lounge VIP Desk' },
    ],
    timeLimit: 90,
    xpReward: 200,
    coinReward: 130,
  },
  {
    id: 'delivery_industrial_parts',
    title: 'Bayview Drone Replacement Cores',
    district: 'Industrial',
    difficulty: 'Medium',
    difficultyColor: '#ffb703',
    description: 'Custom brushless drone motors transported from the Customs Garage to the Drone Launch Pad.',
    pickup: { x: -150, y: 0.1, z: 80, name: 'Customs Garage Tool Bay' },
    stops: [
      { x: -110, y: 0.1, z: 135, name: 'Drone Circuit Pit Launch' },
    ],
    timeLimit: 100,
    xpReward: 220,
    coinReward: 140,
  },
  {
    id: 'delivery_park_supplies',
    title: 'Emerald Lake Angler Tackle',
    district: 'Park',
    difficulty: 'Medium',
    difficultyColor: '#ffb703',
    description: 'Fresh cyber-bait and braided titanium fishing line needed at the wooden lake pier.',
    pickup: { x: 9, y: 0.1, z: 17, name: 'Plaza Supply Bench' },
    stops: [
      { x: 135, y: 0.75, z: 112, name: 'Lake Fishing Pier' },
    ],
    timeLimit: 110,
    xpReward: 220,
    coinReward: 140,
  },
  {
    id: 'delivery_multistop_courier',
    title: 'Grand Metropolis Multi-Stop Courier',
    district: 'City-Wide',
    difficulty: 'Hard',
    difficultyColor: '#ff007f',
    description: 'High-priority city courier run across 3 districts: Oakwood Residences, Entertainment Race Hub, and Bayview Freight.',
    pickup: { x: 0, y: 0.1, z: -28, name: 'Downtown Central Transit Station' },
    stops: [
      { x: 125, y: 0.1, z: -135, name: 'Stop 1: Oakwood Parking Desk' },
      { x: -165, y: 0.1, z: -104, name: 'Stop 2: Race Hub Paddock' },
      { x: -150, y: 0.1, z: 105, name: 'Stop 3: Bayview Freight Warehouse' },
    ],
    timeLimit: 180,
    xpReward: 380,
    coinReward: 240,
  },
];

export class DeliveryManager {
  constructor(scene, audioManager, multiplayerClient, showToast) {
    this.scene = scene;
    this.audio = audioManager;
    this.multiplayer = multiplayerClient;
    this.showToast = showToast;

    this.activeMission = null;
    this.stage = 0; // 0: Go to pickup, 1..N: Go to stop
    this.timeRemaining = 0;
    this.elapsedTime = 0;
    this.isCarryingPackage = false;

    // 3D Visual Marker references
    this.packageMesh = null;
    this.beaconMesh = null;
    this.beaconLight = null;

    this.createUI();
    this.initMultiplayerListeners();
  }

  createUI() {
    // 1. Mission Selection / Job Board Modal
    this.selectionModal = document.createElement('div');
    this.selectionModal.className = 'delivery-selection-modal hidden';
    this.selectionModal.style.position = 'fixed';
    this.selectionModal.style.top = '50%';
    this.selectionModal.style.left = '50%';
    this.selectionModal.style.transform = 'translate(-50%, -50%)';
    this.selectionModal.style.width = 'min(720px, 94vw)';
    this.selectionModal.style.maxHeight = '85vh';
    this.selectionModal.style.backgroundColor = 'rgba(12, 17, 24, 0.94)';
    this.selectionModal.style.backdropFilter = 'blur(16px)';
    this.selectionModal.style.border = '1px solid rgba(0, 245, 212, 0.4)';
    this.selectionModal.style.borderRadius = '16px';
    this.selectionModal.style.padding = '24px 28px';
    this.selectionModal.style.color = '#ffffff';
    this.selectionModal.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.selectionModal.style.zIndex = '95';
    this.selectionModal.style.boxShadow = '0 12px 50px rgba(0, 0, 0, 0.8), 0 0 25px rgba(0, 245, 212, 0.2)';
    this.selectionModal.style.overflowY = 'auto';

    this.selectionModal.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; border-bottom: 1px solid rgba(255,255,255,0.12); padding-bottom: 12px;">
        <div>
          <span style="font-size: 11px; font-weight: 800; color: #00f5d4; letter-spacing: 1.5px; text-transform: uppercase;">DELULU LOGISTICS DISPATCH</span>
          <h2 style="margin: 4px 0 0; font-size: 22px; font-weight: 800;">Available Delivery Contracts</h2>
        </div>
        <button id="closeDeliveryModal" style="background: none; border: none; color: #94a3b8; font-size: 22px; cursor: pointer; padding: 4px 8px;">✕</button>
      </div>
      <div id="deliveryCardsList" style="display: flex; flex-direction: column; gap: 12px;"></div>
    `;
    document.body.appendChild(this.selectionModal);

    this.selectionModal.querySelector('#closeDeliveryModal').addEventListener('click', () => {
      this.closeSelectionMenu();
    });

    // 2. Active Quest Tracker Widget (Upper-Left HUD)
    this.trackerWidget = document.createElement('div');
    this.trackerWidget.className = 'mission-tracker-widget hidden';
    this.trackerWidget.style.position = 'fixed';
    this.trackerWidget.style.top = '118px';
    this.trackerWidget.style.left = '24px';
    this.trackerWidget.style.width = '290px';
    this.trackerWidget.style.backgroundColor = 'rgba(10, 15, 22, 0.85)';
    this.trackerWidget.style.backdropFilter = 'blur(10px)';
    this.trackerWidget.style.border = '1px solid rgba(0, 245, 212, 0.4)';
    this.trackerWidget.style.borderLeft = '4px solid #00f5d4';
    this.trackerWidget.style.borderRadius = '10px';
    this.trackerWidget.style.padding = '12px 14px';
    this.trackerWidget.style.color = '#ffffff';
    this.trackerWidget.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.trackerWidget.style.zIndex = '45';
    this.trackerWidget.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.5)';
    this.trackerWidget.style.pointerEvents = 'auto';

    this.trackerWidget.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
        <span id="trackerBadge" style="font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 4px; background: rgba(0,245,212,0.2); color: #00f5d4;">DELIVERY</span>
        <span id="trackerTimer" style="font-size: 13px; font-weight: 800; color: #ffb703; font-variant-numeric: tabular-nums;">01:30</span>
      </div>
      <div id="trackerTitle" style="font-size: 14px; font-weight: 800; color: #ffffff; margin-bottom: 4px;">Mission Title</div>
      <div id="trackerObjective" style="font-size: 12px; color: #cbd5e1; line-height: 1.4; margin-bottom: 6px;">Objective text</div>
      <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 6px;">
        <span id="trackerDistance" style="font-size: 11px; font-weight: 700; color: #00f5d4;">120m away</span>
        <button id="trackerAbandonBtn" style="background: none; border: none; color: #ef4444; font-size: 10px; font-weight: 700; cursor: pointer; text-transform: uppercase;">[X] Abandon</button>
      </div>
    `;
    document.body.appendChild(this.trackerWidget);

    this.trackerWidget.querySelector('#trackerAbandonBtn').addEventListener('click', () => {
      this.abandonMission();
    });

    // 3. Completion Results Modal
    this.completionModal = document.createElement('div');
    this.completionModal.className = 'mission-completion-modal hidden';
    this.completionModal.style.position = 'fixed';
    this.completionModal.style.top = '50%';
    this.completionModal.style.left = '50%';
    this.completionModal.style.transform = 'translate(-50%, -50%)';
    this.completionModal.style.width = 'min(480px, 90vw)';
    this.completionModal.style.backgroundColor = 'rgba(12, 17, 24, 0.94)';
    this.completionModal.style.backdropFilter = 'blur(16px)';
    this.completionModal.style.border = '2px solid #00f5d4';
    this.completionModal.style.borderRadius = '16px';
    this.completionModal.style.padding = '28px 32px';
    this.completionModal.style.textAlign = 'center';
    this.completionModal.style.color = '#ffffff';
    this.completionModal.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.completionModal.style.zIndex = '98';
    this.completionModal.style.boxShadow = '0 12px 60px rgba(0, 0, 0, 0.9), 0 0 30px rgba(0, 245, 212, 0.3)';

    this.completionModal.innerHTML = `
      <div style="font-size: 44px; margin-bottom: 8px;">📦✨</div>
      <div style="font-size: 12px; font-weight: 800; color: #00f5d4; letter-spacing: 2px;">CONTRACT FULFILLED</div>
      <h2 id="compTitle" style="font-size: 24px; font-weight: 800; margin: 4px 0 12px;">Delivery Complete!</h2>
      <div id="compDetails" style="font-size: 14px; color: #94a3b8; margin-bottom: 20px;">Delivered safely and on time.</div>
      <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 14px; margin-bottom: 22px;">
        <div style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">Rewards Earned</div>
        <div id="compRewards" style="font-size: 18px; font-weight: 800; color: #ffb703;">+120 Coins · +200 XP</div>
      </div>
      <button id="compDoneBtn" style="width: 100%; padding: 12px; background: #00f5d4; border: none; border-radius: 8px; color: #0a0f16; font-size: 14px; font-weight: 800; cursor: pointer; text-transform: uppercase; letter-spacing: 1px;">Claim & Return</button>
    `;
    document.body.appendChild(this.completionModal);

    this.completionModal.querySelector('#compDoneBtn').addEventListener('click', () => {
      this.completionModal.classList.add('hidden');
      if (this.audio) this.audio.playUIClick();
    });
  }

  initMultiplayerListeners() {
    if (!this.multiplayer?.on) return;

    this.multiplayer.on('delivery_started', (msg) => {
      const m = DELIVERY_MISSIONS.find((x) => x.id === msg.missionId);
      if (m) this._startLocalMission(m);
    });

    this.multiplayer.on('delivery_picked_up', (msg) => {
      this.stage = 1;
      this.isCarryingPackage = true;
      if (this.audio) this.audio.playObjectiveComplete();
      this.showToast('📦 Package secured! Proceed to the delivery destination.');
      this._updateVisualMarkers();
    });

    this.multiplayer.on('delivery_result', (msg) => {
      if (msg.success) {
        this.finishMission(true, msg.coins, msg.xp);
      } else {
        this.finishMission(false);
      }
    });
  }

  openSelectionMenu() {
    const list = this.selectionModal.querySelector('#deliveryCardsList');
    list.innerHTML = '';

    DELIVERY_MISSIONS.forEach((m) => {
      const card = document.createElement('div');
      card.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
      card.style.border = '1px solid rgba(255, 255, 255, 0.1)';
      card.style.borderRadius = '12px';
      card.style.padding = '14px 18px';
      card.style.display = 'flex';
      card.style.justifyContent = 'space-between';
      card.style.alignItems = 'center';
      card.style.gap = '16px';

      const stopsCount = m.stops.length;
      card.innerHTML = `
        <div style="flex: 1;">
          <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 4px; background: ${m.difficultyColor}22; color: ${m.difficultyColor}; border: 1px solid ${m.difficultyColor}66;">${m.difficulty.toUpperCase()}</span>
            <span style="font-size: 11px; color: #94a3b8;">${m.district} · ${stopsCount} ${stopsCount > 1 ? 'Stops' : 'Destination'} · ⏱️ ${m.timeLimit}s</span>
          </div>
          <div style="font-size: 15px; font-weight: 800; color: #ffffff; margin-bottom: 4px;">${m.title}</div>
          <div style="font-size: 12px; color: #94a3b8; line-height: 1.4;">${m.description}</div>
        </div>
        <div style="text-align: right; min-width: 120px;">
          <div style="font-size: 13px; font-weight: 800; color: #ffb703; margin-bottom: 8px;">+${m.coinReward} Coins<br><span style="color:#00f5d4; font-size:11px;">+${m.xpReward} XP</span></div>
          <button class="accept-job-btn" style="padding: 8px 16px; background: #00f5d4; border: none; border-radius: 6px; color: #0a0f16; font-size: 12px; font-weight: 800; cursor: pointer;">ACCEPT</button>
        </div>
      `;

      card.querySelector('.accept-job-btn').addEventListener('click', () => {
        this.acceptMission(m.id);
        this.closeSelectionMenu();
      });

      list.appendChild(card);
    });

    this.selectionModal.classList.remove('hidden');
    if (this.audio) this.audio.playUIClick();
  }

  get isSelectionOpen() {
    return this.selectionModal && !this.selectionModal.classList.contains('hidden');
  }

  closeSelectionMenu() {
    this.selectionModal.classList.add('hidden');
  }

  acceptMission(missionId) {
    if (this.activeMission) {
      this.showToast('Already carrying an active delivery mission!');
      return;
    }

    const mission = DELIVERY_MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;

    if (this.multiplayer?.isConnected) {
      this.multiplayer.send({ type: 'delivery_accept', missionId });
    } else {
      this._startLocalMission(mission);
    }
  }

  _startLocalMission(mission) {
    this.activeMission = mission;
    this.stage = 0; // Go to pickup
    this.isCarryingPackage = false;
    this.timeRemaining = mission.timeLimit;
    this.elapsedTime = 0;

    if (this.audio) this.audio.playQuestAccept();
    this.showToast(`📦 Contract Accepted: ${mission.title}! Proceed to pickup.`);

    this.trackerWidget.classList.remove('hidden');
    this.trackerWidget.querySelector('#trackerTitle').textContent = mission.title;
    this.trackerWidget.querySelector('#trackerBadge').textContent = `${mission.difficulty.toUpperCase()} DELIVERY`;
    this.trackerWidget.querySelector('#trackerBadge').style.color = mission.difficultyColor;

    this._updateVisualMarkers();
  }

  _updateVisualMarkers() {
    // Clean up existing 3D markers
    this._clearVisualMarkers();

    if (!this.activeMission) return;

    if (this.stage === 0) {
      // 1. Pickup Package Marker at mission.pickup
      const pPos = this.activeMission.pickup;
      const boxGeom = new THREE.BoxGeometry(0.8, 0.6, 0.8);
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0xc89666,
        roughness: 0.8,
        emissive: 0x00f5d4,
        emissiveIntensity: 0.25,
      });
      const box = new THREE.Mesh(boxGeom, boxMat);
      box.position.set(pPos.x, pPos.y + 0.35, pPos.z);
      box.castShadow = true;
      this.scene.add(box);
      this.packageMesh = box;

      // Glowing pickup ring
      const ringGeom = new THREE.TorusGeometry(1.4, 0.08, 8, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4, wireframe: true });
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(pPos.x, pPos.y + 0.1, pPos.z);
      this.scene.add(ring);
      this.beaconMesh = ring;
    } else {
      // 2. Dropoff Destination Beacon
      const stopIndex = this.stage - 1;
      const target = this.activeMission.stops[stopIndex];
      if (!target) return;

      const group = new THREE.Group();
      group.position.set(target.x, target.y, target.z);

      // Vertical neon light pillar
      const pillarGeom = new THREE.CylinderGeometry(0.08, 0.08, 14, 8);
      const pillarMat = new THREE.MeshBasicMaterial({
        color: 0x00f5d4,
        transparent: true,
        opacity: 0.5,
      });
      const pillar = new THREE.Mesh(pillarGeom, pillarMat);
      pillar.position.y = 7;
      group.add(pillar);

      // Pulsing ground dropoff ring
      const ringGeom = new THREE.TorusGeometry(1.8, 0.12, 8, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4, wireframe: true });
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.15;
      group.add(ring);

      this.scene.add(group);
      this.beaconMesh = group;
    }
  }

  _clearVisualMarkers() {
    if (this.packageMesh) {
      this.scene.remove(this.packageMesh);
      this.packageMesh = null;
    }
    if (this.beaconMesh) {
      this.scene.remove(this.beaconMesh);
      this.beaconMesh = null;
    }
  }

  getCurrentTarget() {
    if (!this.activeMission) return null;
    if (this.stage === 0) {
      return {
        ...this.activeMission.pickup,
        type: 'pickup',
        color: '#ffb703',
      };
    } else {
      const stopIndex = this.stage - 1;
      const stop = this.activeMission.stops[stopIndex];
      return stop
        ? {
            ...stop,
            type: 'dropoff',
            color: '#00f5d4',
          }
        : null;
    }
  }

  checkInteraction(playerPos) {
    if (!this.activeMission) return false;

    const target = this.getCurrentTarget();
    if (!target) return false;

    const dist = Math.hypot(playerPos.x - target.x, playerPos.z - target.z);
    if (dist <= 3.5) {
      if (this.stage === 0) {
        // Collect package at pickup
        if (this.multiplayer?.isConnected) {
          this.multiplayer.send({ type: 'delivery_pickup', missionId: this.activeMission.id });
        } else {
          this.stage = 1;
          this.isCarryingPackage = true;
          if (this.audio) this.audio.playObjectiveComplete();
          this.showToast('📦 Package secured! Deliver to destination.');
          this._updateVisualMarkers();
        }
        return true;
      } else {
        // Dropoff at destination
        const isFinalStop = this.stage >= this.activeMission.stops.length;
        if (isFinalStop) {
          if (this.multiplayer?.isConnected) {
            this.multiplayer.send({ type: 'delivery_complete', missionId: this.activeMission.id });
          } else {
            this.finishMission(true, this.activeMission.coinReward, this.activeMission.xpReward);
          }
          return true;
        } else {
          // Multi-stop advance
          this.stage += 1;
          if (this.audio) this.audio.playObjectiveComplete();
          const nextStop = this.activeMission.stops[this.stage - 1];
          this.showToast(`📍 Stop Completed! Next: ${nextStop.name}`);
          this._updateVisualMarkers();
          return true;
        }
      }
    }
    return false;
  }

  finishMission(success, coins = 0, xp = 0) {
    if (!this.activeMission) return;

    this.trackerWidget.classList.add('hidden');
    this._clearVisualMarkers();

    if (success) {
      if (this.audio) this.audio.playMissionSuccess();
      const modal = this.completionModal;
      modal.querySelector('#compTitle').textContent = 'Delivery Succeeded!';
      modal.querySelector('#compDetails').textContent = `${this.activeMission.title} fulfilled in ${this.elapsedTime.toFixed(1)}s!`;
      modal.querySelector('#compRewards').textContent = `+${coins || this.activeMission.coinReward} Coins · +${xp || this.activeMission.xpReward} XP`;
      modal.classList.remove('hidden');
    } else {
      if (this.audio) this.audio.playMissionFail();
      this.showToast('⚠️ Contract Failed: Time Expired!');
    }

    this.activeMission = null;
    this.stage = 0;
    this.isCarryingPackage = false;
  }

  abandonMission() {
    if (!this.activeMission) return;

    if (this.multiplayer?.isConnected) {
      this.multiplayer.send({ type: 'delivery_abandon', missionId: this.activeMission.id });
    }

    this.showToast('Contract abandoned.');
    if (this.audio) this.audio.playUIClick();
    this.trackerWidget.classList.add('hidden');
    this._clearVisualMarkers();
    this.activeMission = null;
    this.stage = 0;
    this.isCarryingPackage = false;
  }

  update(dt, playerPos) {
    if (!this.activeMission) return;

    this.elapsedTime += dt;
    this.timeRemaining -= dt;

    // Time limit expiration
    if (this.timeRemaining <= 0) {
      this.finishMission(false);
      return;
    }

    // Format timer
    const mins = Math.floor(this.timeRemaining / 60);
    const secs = Math.floor(this.timeRemaining % 60);
    const timerText = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    const timerEl = this.trackerWidget.querySelector('#trackerTimer');
    if (timerEl) {
      timerEl.textContent = timerText;
      timerEl.style.color = this.timeRemaining < 25 ? '#ef4444' : '#ffb703';
    }

    // Update target distance & objective text
    const target = this.getCurrentTarget();
    if (target && playerPos) {
      const dist = Math.hypot(playerPos.x - target.x, playerPos.z - target.z);
      const distEl = this.trackerWidget.querySelector('#trackerDistance');
      if (distEl) distEl.textContent = `${dist.toFixed(0)}m away`;

      const objEl = this.trackerWidget.querySelector('#trackerObjective');
      if (objEl) {
        if (this.stage === 0) {
          objEl.textContent = `📦 Pick up package at ${target.name}`;
        } else {
          objEl.textContent = `📍 Deliver package to ${target.name}`;
        }
      }
    }

    // Animate 3D package hovering & beacon rotation
    if (this.packageMesh) {
      this.packageMesh.rotation.y += dt * 1.5;
      this.packageMesh.position.y = (this.activeMission?.pickup.y || 0) + 0.35 + Math.sin(this.elapsedTime * 3) * 0.08;
    }
    if (this.beaconMesh) {
      this.beaconMesh.rotation.y += dt * 0.8;
    }
  }

  dispose() {
    this._clearVisualMarkers();
    if (this.selectionModal?.parentElement) this.selectionModal.parentElement.removeChild(this.selectionModal);
    if (this.trackerWidget?.parentElement) this.trackerWidget.parentElement.removeChild(this.trackerWidget);
    if (this.completionModal?.parentElement) this.completionModal.parentElement.removeChild(this.completionModal);
  }
}
