import * as THREE from 'three';

/**
 * BountyBoardManager manages the physical Daily Bounty Kiosk in Downtown Civic Plaza
 * and the daily challenges interface.
 */
export class BountyBoardManager {
  constructor(scene, audioManager, multiplayerClient, showToast) {
    this.scene = scene;
    this.audio = audioManager;
    this.multiplayer = multiplayerClient;
    this.showToast = showToast;

    // Kiosk position in Downtown Civic Plaza
    this.position = { x: -10, y: 0, z: 15 };
    this.kioskMesh = null;
    this.dailyQuests = [];
    this.isOpen = false;

    this.buildKioskModel();
    this.createUI();
    this.initMultiplayerListeners();
  }

  buildKioskModel() {
    const group = new THREE.Group();
    group.position.set(this.position.x, this.position.y, this.position.z);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, metalness: 0.8, roughness: 0.3 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x05131a,
      emissive: 0x00f5d4,
      emissiveIntensity: 0.35,
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0xffb703,
      emissiveIntensity: 0.8,
    });

    // Base pedestal
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 1.2), metalMat);
    base.position.y = 0.2;
    base.castShadow = true;
    group.add(base);

    // Kiosk main body
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.6, 0.5), metalMat);
    body.position.y = 1.6;
    body.castShadow = true;
    group.add(body);

    // Glowing electronic display screen
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 0.08), screenMat);
    screen.position.set(0, 1.7, 0.23);
    group.add(screen);

    // Header marquee sign
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 0.25), neonMat);
    sign.position.set(0, 3.0, 0.1);
    group.add(sign);

    // 3D Billboard Sprite: "DAILY BOUNTIES"
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(10, 15, 22, 0.88)';
    ctx.roundRect(4, 4, 248, 56, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 3;
    ctx.roundRect(4, 4, 248, 56, 10);
    ctx.stroke();

    ctx.fillStyle = '#ffb703';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DAILY BOUNTIES', 128, 32);

    const tex = new THREE.CanvasTexture(canvas);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    sprite.scale.set(2.8, 0.7, 1);
    sprite.position.y = 3.6;
    group.add(sprite);

    // Ground glow ring
    const ringGeom = new THREE.TorusGeometry(1.6, 0.08, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb703, wireframe: true });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    this.scene.add(group);
    this.kioskMesh = group;
  }

  createUI() {
    this.modal = document.createElement('div');
    this.modal.className = 'daily-bounties-modal hidden';
    this.modal.style.position = 'fixed';
    this.modal.style.top = '50%';
    this.modal.style.left = '50%';
    this.modal.style.transform = 'translate(-50%, -50%)';
    this.modal.style.width = 'min(640px, 92vw)';
    this.modal.style.backgroundColor = 'rgba(12, 17, 24, 0.94)';
    this.modal.style.backdropFilter = 'blur(16px)';
    this.modal.style.border = '1px solid rgba(255, 183, 3, 0.45)';
    this.modal.style.borderRadius = '16px';
    this.modal.style.padding = '26px 30px';
    this.modal.style.color = '#ffffff';
    this.modal.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.modal.style.zIndex = '96';
    this.modal.style.boxShadow = '0 12px 50px rgba(0, 0, 0, 0.85), 0 0 25px rgba(255, 183, 3, 0.2)';

    this.modal.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; border-bottom: 1px solid rgba(255,255,255,0.12); padding-bottom: 12px;">
        <div>
          <span style="font-size: 11px; font-weight: 800; color: #ffb703; letter-spacing: 1.5px; text-transform: uppercase;">CIVIC DISPATCH & ADVANCEMENT</span>
          <h2 style="margin: 4px 0 0; font-size: 22px; font-weight: 800;">Today's Daily Bounties</h2>
        </div>
        <button id="closeBountyModal" style="background: none; border: none; color: #94a3b8; font-size: 22px; cursor: pointer; padding: 4px 8px;">✕</button>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(255, 183, 3, 0.08); border: 1px solid rgba(255, 183, 3, 0.25); border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; font-size: 12px; color: #cbd5e1;">
        <span>Complete bounties before daily reset to claim bonus XP and Coins!</span>
        <span id="bountyResetTimer" style="font-weight: 800; color: #ffb703;">Resets in: 24h</span>
      </div>

      <div id="bountiesList" style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 18px;"></div>

      <div style="text-align: right;">
        <button id="bountyDoneBtn" style="padding: 10px 24px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; color: #ffffff; font-size: 13px; font-weight: 700; cursor: pointer;">CLOSE</button>
      </div>
    `;
    document.body.appendChild(this.modal);

    const close = () => this.close();
    this.modal.querySelector('#closeBountyModal').addEventListener('click', close);
    this.modal.querySelector('#bountyDoneBtn').addEventListener('click', close);
  }

  initMultiplayerListeners() {
    if (!this.multiplayer?.on) return;

    this.multiplayer.on('daily_bounties_data', (msg) => {
      this.dailyQuests = msg.quests || [];
      if (this.isOpen) this.renderQuests();
    });

    this.multiplayer.on('daily_bounty_claimed', (msg) => {
      this.dailyQuests = msg.quests || [];
      if (this.audio) this.audio.playRewardSound();
      this.showToast(`🎉 Claimed bounty: +${msg.coins} Coins, +${msg.xp} XP!`);
      if (this.isOpen) this.renderQuests();
    });

    this.multiplayer.on('bounty_completed', (msg) => {
      this.showToast(`⭐ BOUNTY COMPLETED: ${msg.title}! Return to Bounty Board to claim.`);
      if (this.audio) this.audio.playObjectiveComplete();
      if (this.multiplayer?.isConnected) {
        this.multiplayer.send({ type: 'daily_bounties_get' });
      }
    });
  }

  open() {
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    if (this.audio) this.audio.playUIClick();

    if (this.multiplayer?.isConnected) {
      this.multiplayer.send({ type: 'daily_bounties_get' });
    } else {
      // Local fallback daily quests
      if (this.dailyQuests.length === 0) {
        this.dailyQuests = [
          {
            id: 'bounty_race',
            title: 'Street Racing Contender',
            description: 'Complete 1 Street Race in the Entertainment District.',
            category: 'RACING',
            categoryColor: '#00d2ff',
            progress: 0,
            target: 1,
            xp: 250,
            coins: 150,
            claimed: false,
          },
          {
            id: 'bounty_football',
            title: 'Street Football Striker',
            description: 'Score 2 Goals into the caged court nets.',
            category: 'FOOTBALL',
            categoryColor: '#52b788',
            progress: 0,
            target: 2,
            xp: 200,
            coins: 120,
            claimed: false,
          },
          {
            id: 'bounty_courier',
            title: 'Delulu City Dispatcher',
            description: 'Fulfill 2 courier delivery contracts.',
            category: 'DELIVERY',
            categoryColor: '#ffb703',
            progress: 0,
            target: 2,
            xp: 260,
            coins: 160,
            claimed: false,
          },
        ];
      }
      this.renderQuests();
    }
  }

  close() {
    this.isOpen = false;
    this.modal.classList.add('hidden');
    if (this.audio) this.audio.playUIClick();
  }

  renderQuests() {
    const list = this.modal.querySelector('#bountiesList');
    list.innerHTML = '';

    this.dailyQuests.forEach((q) => {
      const card = document.createElement('div');
      card.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
      card.style.border = '1px solid rgba(255, 255, 255, 0.1)';
      card.style.borderRadius = '12px';
      card.style.padding = '14px 18px';
      card.style.display = 'flex';
      card.style.justifyContent = 'space-between';
      card.style.alignItems = 'center';
      card.style.gap = '16px';

      const isCompleted = q.progress >= q.target;
      const isClaimed = !!q.claimed;
      const pct = Math.min(100, Math.floor((q.progress / q.target) * 100));

      card.innerHTML = `
        <div style="flex: 1;">
          <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 4px; background: ${q.categoryColor || '#ffb703'}22; color: ${q.categoryColor || '#ffb703'}; border: 1px solid ${q.categoryColor || '#ffb703'}66;">${q.category || 'BOUNTY'}</span>
            <span style="font-size: 12px; font-weight: 700; color: #cbd5e1;">Progress: ${q.progress} / ${q.target}</span>
          </div>
          <div style="font-size: 15px; font-weight: 800; color: #ffffff; margin-bottom: 3px;">${q.title}</div>
          <div style="font-size: 12px; color: #94a3b8; margin-bottom: 8px;">${q.description}</div>
          <div style="width: 100%; height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden;">
            <div style="width: ${pct}%; height: 100%; background: ${isCompleted ? '#00f5d4' : '#ffb703'}; transition: width 0.3s ease;"></div>
          </div>
        </div>
        <div style="text-align: right; min-width: 110px;">
          <div style="font-size: 13px; font-weight: 800; color: #ffb703; margin-bottom: 8px;">+${q.coins} Coins<br><span style="color:#00f5d4; font-size:11px;">+${q.xp} XP</span></div>
          ${
            isClaimed
              ? `<button disabled style="padding: 7px 14px; background: rgba(255,255,255,0.08); border: none; border-radius: 6px; color: #64748b; font-size: 11px; font-weight: 700; cursor: not-allowed;">CLAIMED ✓</button>`
              : isCompleted
              ? `<button class="claim-bounty-btn" data-qid="${q.id}" style="padding: 7px 14px; background: #00f5d4; border: none; border-radius: 6px; color: #0a0f16; font-size: 11px; font-weight: 800; cursor: pointer; box-shadow: 0 0 12px rgba(0,245,212,0.4);">CLAIM</button>`
              : `<button disabled style="padding: 7px 14px; background: rgba(255,255,255,0.08); border: none; border-radius: 6px; color: #94a3b8; font-size: 11px; font-weight: 700; cursor: not-allowed;">${q.progress}/${q.target}</button>`
          }
        </div>
      `;

      const claimBtn = card.querySelector('.claim-bounty-btn');
      if (claimBtn) {
        claimBtn.addEventListener('click', () => {
          this.claimBounty(q.id);
        });
      }

      list.appendChild(card);
    });
  }

  claimBounty(questId) {
    if (this.multiplayer?.isConnected) {
      this.multiplayer.send({ type: 'daily_bounty_claim', questId });
    } else {
      const q = this.dailyQuests.find((x) => x.id === questId);
      if (q && !q.claimed && q.progress >= q.target) {
        q.claimed = true;
        if (this.audio) this.audio.playRewardSound();
        this.showToast(`🎉 Claimed bounty: +${q.coins} Coins, +${q.xp} XP!`);
        this.renderQuests();
      }
    }
  }

  checkInteraction(playerPos) {
    const dist = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
    return dist <= 3.8;
  }

  dispose() {
    if (this.kioskMesh) {
      this.scene.remove(this.kioskMesh);
      this.kioskMesh = null;
    }
    if (this.modal?.parentElement) {
      this.modal.parentElement.removeChild(this.modal);
    }
  }
}
