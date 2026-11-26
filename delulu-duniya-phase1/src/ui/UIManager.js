import { COSMETIC_SHOP } from '../../../shared/src/constants.js';

export class UIManager {
  constructor(options = {}) {
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.audioManager = options.audioManager;
    this.multiplayerClient = options.multiplayerClient;
    this.onSettingsChange = options.onSettingsChange || (() => {});
    this.showToast = options.showToast || (() => {});

    this.f3Visible = false;
    this.fps = 60;
    this.frameCount = 0;
    this.lastFpsUpdate = performance.now();

    this.buildUI();
  }

  buildUI() {
    // 1. F3 Debug Overlay
    this.f3Element = document.createElement('div');
    this.f3Element.className = 'f3-debug hidden';
    document.body.appendChild(this.f3Element);

    // 2. Interaction Prompt ([E] ...)
    this.promptElement = document.createElement('div');
    this.promptElement.className = 'interact-prompt hidden';
    document.body.appendChild(this.promptElement);

    // 3. Speedometer
    this.speedometer = document.createElement('div');
    this.speedometer.className = 'speedometer hidden';
    this.speedometer.innerHTML = `
      <div class="speed-val" id="spVal">0</div>
      <div class="speed-unit">KM / H</div>
    `;
    document.body.appendChild(this.speedometer);

    // 4. Chat Box
    this.chatBox = document.createElement('div');
    this.chatBox.className = 'chat-box';
    this.chatBox.innerHTML = `
      <div class="chat-messages" id="chatMsgs"></div>
      <input type="text" class="chat-input" id="chatInput" placeholder="Press Enter to chat..." maxlength="120" />
    `;
    document.body.appendChild(this.chatBox);

    this.chatInput = this.chatBox.querySelector('#chatInput');
    this.chatMsgs = this.chatBox.querySelector('#chatMsgs');

    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation(); // don't trigger WASD while typing
      if (e.key === 'Enter') {
        const text = this.chatInput.value.trim();
        if (text && this.multiplayerClient) {
          this.multiplayerClient.sendChatMessage(text);
          this.chatInput.value = '';
          this.chatInput.blur();
        }
      }
    });

    // 5. Garage / Shop Modal
    this.buildShopModal();

    // 6. Hook F3 key
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F3') {
        e.preventDefault();
        this.f3Visible = !this.f3Visible;
        this.f3Element.classList.toggle('hidden', !this.f3Visible);
      }
      if (e.key === 'Enter' && document.activeElement !== this.chatInput) {
        e.preventDefault();
        this.chatInput.focus();
      }
    });
  }

  buildShopModal() {
    this.shopModal = document.createElement('div');
    this.shopModal.className = 'settings-backdrop hidden';
    this.shopModal.innerHTML = `
      <div class="settings-panel" style="max-width: 580px;">
        <div class="settings-head">
          <div><span class="eyebrow" style="color:#00f5d4;">DELULU STYLE GARAGE</span><h2>Wardrobe & Customization</h2></div>
          <button id="closeShopBtn" class="icon-button">✕</button>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <div>Your Balance: <strong id="shopCoinBalance" style="color:#ffb703; font-size:16px;">500 COINS</strong></div>
          <button id="claimDailyBtn" class="primary-button" style="padding:6px 12px; font-size:9px;">CLAIM DAILY GIFT</button>
        </div>
        <div class="shop-grid" id="shopCatalog"></div>
        <div class="settings-foot">
          <button id="closeShopDone" class="primary-button" style="width:100%;">DONE</button>
        </div>
      </div>
    `;
    document.body.appendChild(this.shopModal);

    const close = () => {
      this.shopModal.classList.add('hidden');
      if (this.audioManager) this.audioManager.playUIClick();
    };
    this.shopModal.querySelector('#closeShopBtn').addEventListener('click', close);
    this.shopModal.querySelector('#closeShopDone').addEventListener('click', close);

    this.shopModal.querySelector('#claimDailyBtn').addEventListener('click', () => {
      if (this.multiplayerClient) {
        this.multiplayerClient.claimDaily();
        if (this.audioManager) this.audioManager.playRewardSound();
      }
    });
  }

  openShop(profile) {
    this.shopModal.classList.remove('hidden');
    const catalog = this.shopModal.querySelector('#shopCatalog');
    catalog.innerHTML = '';

    const coinsEl = this.shopModal.querySelector('#shopCoinBalance');
    if (coinsEl && profile) coinsEl.textContent = `${profile.coins} COINS`;

    const owned = profile ? (profile.inventory || []) : [];

    COSMETIC_SHOP.forEach((item) => {
      const isOwned = owned.includes(item.id);
      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <div style="height: 12px; border-radius: 4px; background: ${item.hoodieColor || item.color || item.sneakerColor || '#fff'};"></div>
        <h4>${item.name}</h4>
        <div class="shop-cost">${isOwned ? 'OWNED' : item.cost + ' Coins'}</div>
        <button class="shop-btn ${isOwned ? 'owned' : ''}">${isOwned ? 'EQUIPPED' : 'PURCHASE'}</button>
      `;

      const btn = card.querySelector('.shop-btn');
      if (!isOwned) {
        btn.addEventListener('click', () => {
          if (this.multiplayerClient) {
            this.multiplayerClient.purchaseItem(item.id);
            if (this.audioManager) this.audioManager.playRewardSound();
          }
        });
      }

      catalog.appendChild(card);
    });
  }

  showInteractionPrompt(text) {
    if (!text) {
      this.promptElement.classList.add('hidden');
    } else {
      this.promptElement.textContent = text;
      this.promptElement.classList.remove('hidden');
    }
  }

  updateSpeedometer(speedMps, isVisible) {
    if (!isVisible) {
      this.speedometer.classList.add('hidden');
    } else {
      this.speedometer.classList.remove('hidden');
      const kmh = Math.round(speedMps * 3.6);
      this.speedometer.querySelector('#spVal').textContent = kmh;
    }
  }

  addChatMessage(sender, text) {
    const el = document.createElement('div');
    el.className = 'chat-msg';
    el.innerHTML = `<span class="chat-sender">${sender}:</span><span class="chat-text">${text}</span>`;
    this.chatMsgs.appendChild(el);
    this.chatMsgs.scrollTop = this.chatMsgs.scrollHeight;
  }

  updatePlayerHUD(profile) {
    if (!profile) return;
    const card = document.querySelector('.player-card');
    if (card) {
      card.querySelector('strong').textContent = profile.username.toUpperCase();
      card.querySelector('small').textContent = `LVL ${profile.level || 1} · ${profile.coins || 0} COINS · ${profile.xp || 0} XP`;
    }
  }

  updateF3(playerPos, playerYaw, speed, rendererInfo) {
    if (!this.f3Visible) return;

    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsUpdate >= 500) {
      this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate));
      this.frameCount = 0;
      this.lastFpsUpdate = now;
    }

    const calls = rendererInfo ? rendererInfo.render.calls : 0;
    const triangles = rendererInfo ? rendererInfo.render.triangles : 0;

    this.f3Element.innerHTML = `
      <div><strong>DELULU DUNIYA DEBUG (F3)</strong></div>
      <div>FPS: ${this.fps} | Draw Calls: ${calls} | Tris: ${triangles.toLocaleString()}</div>
      <div>Pos: X=${playerPos.x.toFixed(1)}, Y=${playerPos.y.toFixed(1)}, Z=${playerPos.z.toFixed(1)}</div>
      <div>Yaw: ${(playerYaw * 180 / Math.PI).toFixed(0)}° | Speed: ${speed.toFixed(1)} m/s</div>
      <div>Renderer: WebGL2 ACESFilmic</div>
    `;
  }
}
