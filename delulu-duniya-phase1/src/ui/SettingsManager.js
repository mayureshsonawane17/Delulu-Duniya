/**
 * SettingsManager provides a complete, polished, tabbed game settings interface.
 * Categories:
 * 1. Audio: Master, Music, SFX, Engine, Ambient sliders + Mute toggle.
 * 2. Graphics: Quality Presets (Low, Med, High, Ultra), Shadows, View Distance, Render Scale.
 * 3. Controls: Full key rebinding with conflict detection and reset to defaults.
 * 4. Mouse: Sensitivity, Invert Y-axis, Camera settings.
 * All settings are persisted to localStorage ('delulu_settings').
 */
export class SettingsManager {
  constructor(options = {}) {
    this.audioManager = options.audioManager;
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.camera = options.camera;
    this.onSettingsChange = options.onSettingsChange || (() => {});
    this.showToast = options.showToast || (() => {});

    // Default configuration
    this.defaultKeybinds = {
      forward: 'KeyW',
      back: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      sprint: 'ShiftLeft',
      jump: 'Space',
      camera: 'KeyV',
      interact: 'KeyE',
      garage: 'KeyG',
      horn: 'KeyH',
      map: 'KeyM',
      radio: 'KeyR',
      settings: 'KeyP',
    };

    this.settings = {
      audio: {
        master: 80,
        music: 75,
        sfx: 85,
        engine: 70,
        ambient: 50,
        muted: false,
      },
      graphics: {
        preset: 'high', // low, medium, high, ultra
        shadows: 'medium', // off, medium, high
        viewDistance: 310, // 160, 240, 310, 420
        renderScale: 1.0, // 0.75, 1.0, 1.25
        fpsTarget: 60,
      },
      controls: { ...this.defaultKeybinds },
      mouse: {
        sensitivity: 1.0,
        invertY: false,
        smoothing: true,
      },
    };

    this.activeTab = 'audio';
    this.listeningKeybind = null; // currently re-binding action
    this.isOpen = false;

    this.loadFromStorage();
    this.createUI();
    this.applyAllSettings();
  }

  loadFromStorage() {
    try {
      const raw = localStorage.getItem('delulu_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.audio) Object.assign(this.settings.audio, parsed.audio);
        if (parsed.graphics) Object.assign(this.settings.graphics, parsed.graphics);
        if (parsed.controls) Object.assign(this.settings.controls, parsed.controls);
        if (parsed.mouse) Object.assign(this.settings.mouse, parsed.mouse);
      }
    } catch (e) {
      console.warn('[Settings] Failed to parse local storage settings:', e);
    }
  }

  saveToStorage() {
    try {
      localStorage.setItem('delulu_settings', JSON.stringify(this.settings));
    } catch (e) {
      console.warn('[Settings] Failed to write settings to local storage:', e);
    }
  }

  createUI() {
    this.modal = document.createElement('div');
    this.modal.id = 'deluluSettingsModal';
    this.modal.className = 'settings-backdrop hidden';
    this.modal.style.position = 'fixed';
    this.modal.style.top = '0';
    this.modal.style.left = '0';
    this.modal.style.width = '100vw';
    this.modal.style.height = '100vh';
    this.modal.style.backgroundColor = 'rgba(6, 10, 15, 0.88)';
    this.modal.style.backdropFilter = 'blur(14px)';
    this.modal.style.zIndex = '96';
    this.modal.style.display = 'none';
    this.modal.style.justifyContent = 'center';
    this.modal.style.alignItems = 'center';
    this.modal.style.color = '#ffffff';
    this.modal.style.fontFamily = 'system-ui, -apple-system, sans-serif';

    this.modal.innerHTML = `
      <div style="background: rgba(14, 20, 28, 0.96); border: 1px solid rgba(0, 245, 212, 0.4); border-radius: 18px; width: min(680px, 94vw); max-height: 88vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 16px 50px rgba(0,0,0,0.85), 0 0 30px rgba(0, 245, 212, 0.2);">
        
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 18px 24px; border-bottom: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2);">
          <div>
            <span style="font-size: 11px; font-weight: 800; color: #00f5d4; letter-spacing: 2px;">SYSTEM CONFIGURATION</span>
            <h2 style="margin: 2px 0 0; font-size: 20px; font-weight: 800;">Game Settings & Controls</h2>
          </div>
          <button id="closeSettingsHeaderBtn" style="background: none; border: none; color: #94a3b8; font-size: 24px; cursor: pointer; padding: 4px 8px;">✕</button>
        </div>

        <!-- Navigation Tabs -->
        <div style="display: flex; border-bottom: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.3); padding: 0 16px;">
          <button class="settings-tab-btn active" data-tab="audio" style="padding: 12px 18px; background: none; border: none; border-bottom: 3px solid #00f5d4; color: #00f5d4; font-size: 13px; font-weight: 800; cursor: pointer;">🔊 AUDIO</button>
          <button class="settings-tab-btn" data-tab="graphics" style="padding: 12px 18px; background: none; border: none; border-bottom: 3px solid transparent; color: #94a3b8; font-size: 13px; font-weight: 800; cursor: pointer;">🖥️ GRAPHICS</button>
          <button class="settings-tab-btn" data-tab="controls" style="padding: 12px 18px; background: none; border: none; border-bottom: 3px solid transparent; color: #94a3b8; font-size: 13px; font-weight: 800; cursor: pointer;">🎮 CONTROLS</button>
          <button class="settings-tab-btn" data-tab="mouse" style="padding: 12px 18px; background: none; border: none; border-bottom: 3px solid transparent; color: #94a3b8; font-size: 13px; font-weight: 800; cursor: pointer;">🖱️ MOUSE</button>
        </div>

        <!-- Content Area -->
        <div id="settingsContentArea" style="padding: 22px 26px; overflow-y: auto; flex: 1;">
          <!-- Dynamically injected tab content -->
        </div>

        <!-- Footer -->
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 14px 24px; border-top: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2);">
          <button id="resetDefaultsBtn" style="padding: 8px 16px; background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4); border-radius: 8px; color: #ef4444; font-size: 12px; font-weight: 700; cursor: pointer;">RESET TO DEFAULTS</button>
          <div style="display: flex; gap: 10px;">
            <button id="closeSettingsFooterBtn" style="padding: 8px 24px; background: #00f5d4; border: none; border-radius: 8px; color: #0a0f16; font-size: 12px; font-weight: 800; cursor: pointer;">DONE</button>
          </div>
        </div>

      </div>
    `;

    document.body.appendChild(this.modal);
    this.setupListeners();
    this.renderTab(this.activeTab);
  }

  setupListeners() {
    const close = () => this.close();
    this.modal.querySelector('#closeSettingsHeaderBtn').addEventListener('click', close);
    this.modal.querySelector('#closeSettingsFooterBtn').addEventListener('click', close);

    this.modal.querySelector('#resetDefaultsBtn').addEventListener('click', () => {
      this.resetToDefaults();
    });

    const tabBtns = this.modal.querySelectorAll('.settings-tab-btn');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        tabBtns.forEach((b) => {
          b.classList.remove('active');
          b.style.borderBottomColor = 'transparent';
          b.style.color = '#94a3b8';
        });
        btn.classList.add('active');
        btn.style.borderBottomColor = '#00f5d4';
        btn.style.color = '#00f5d4';
        this.activeTab = btn.dataset.tab;
        this.renderTab(this.activeTab);
        if (this.audioManager) this.audioManager.playUIClick();
      });
    });

    // Rebinding key listener
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || !this.listeningKeybind) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        this.listeningKeybind = null;
        this.renderTab('controls');
        return;
      }

      this.assignKeybind(this.listeningKeybind, e.code);
    });
  }

  renderTab(tab) {
    const area = this.modal.querySelector('#settingsContentArea');
    area.innerHTML = '';

    if (tab === 'audio') {
      area.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 18px;">
          ${this._renderSliderRow('Master Volume', 'audio', 'master', 0, 100, '%')}
          ${this._renderSliderRow('Music & Radio Volume', 'audio', 'music', 0, 100, '%')}
          ${this._renderSliderRow('Sound Effects (SFX)', 'audio', 'sfx', 0, 100, '%')}
          ${this._renderSliderRow('Vehicle Engine Volume', 'audio', 'engine', 0, 100, '%')}
          ${this._renderSliderRow('Ambient Environment', 'audio', 'ambient', 0, 100, '%')}
          
          <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08);">
            <div>
              <div style="font-size: 14px; font-weight: 700;">Mute All Audio</div>
              <div style="font-size: 12px; color: #94a3b8;">Silence game audio output</div>
            </div>
            <label style="position: relative; display: inline-block; width: 44px; height: 24px; cursor: pointer;">
              <input type="checkbox" id="muteToggle" ${this.settings.audio.muted ? 'checked' : ''} style="opacity: 0; width: 0; height: 0;">
              <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: ${this.settings.audio.muted ? '#00f5d4' : '#334155'}; border-radius: 24px; transition: .3s;"></span>
            </label>
          </div>
        </div>
      `;

      this._wireSliders('audio');
      const muteBox = area.querySelector('#muteToggle');
      muteBox.addEventListener('change', (e) => {
        this.settings.audio.muted = e.target.checked;
        this.applyAudioSettings();
        this.saveToStorage();
        this.renderTab('audio');
      });
    } else if (tab === 'graphics') {
      area.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 18px;">
          <!-- Quality Preset -->
          <div>
            <div style="font-size: 14px; font-weight: 700; margin-bottom: 8px;">Graphics Quality Preset</div>
            <div style="display: flex; gap: 10px;">
              ${['low', 'medium', 'high', 'ultra'].map((p) => `
                <button class="preset-btn ${this.settings.graphics.preset === p ? 'active' : ''}" data-preset="${p}" style="flex: 1; padding: 10px; border-radius: 8px; border: 1px solid ${this.settings.graphics.preset === p ? '#00f5d4' : 'rgba(255,255,255,0.15)'}; background: ${this.settings.graphics.preset === p ? '#00f5d422' : 'rgba(255,255,255,0.06)'}; color: #ffffff; font-size: 12px; font-weight: 800; text-transform: uppercase; cursor: pointer;">
                  ${p}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Shadow Quality -->
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <div style="font-size: 14px; font-weight: 700;">Dynamic Shadows</div>
              <div style="font-size: 12px; color: #94a3b8;">Sun and building shadow resolution</div>
            </div>
            <select id="shadowSelect" style="padding: 8px 14px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; color: #ffffff; font-size: 13px; font-weight: 700;">
              <option value="off" ${this.settings.graphics.shadows === 'off' ? 'selected' : ''}>Disabled (High FPS)</option>
              <option value="medium" ${this.settings.graphics.shadows === 'medium' ? 'selected' : ''}>Medium (Balanced)</option>
              <option value="high" ${this.settings.graphics.shadows === 'high' ? 'selected' : ''}>High (PCF Soft)</option>
            </select>
          </div>

          <!-- View Distance -->
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <div style="font-size: 14px; font-weight: 700;">Render Distance / Fog</div>
              <div style="font-size: 12px; color: #94a3b8;">City horizon visibility</div>
            </div>
            <select id="distSelect" style="padding: 8px 14px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; color: #ffffff; font-size: 13px; font-weight: 700;">
              <option value="160" ${this.settings.graphics.viewDistance === 160 ? 'selected' : ''}>Near (160m)</option>
              <option value="250" ${this.settings.graphics.viewDistance === 250 ? 'selected' : ''}>Medium (250m)</option>
              <option value="310" ${this.settings.graphics.viewDistance === 310 ? 'selected' : ''}>Far (310m - Default)</option>
              <option value="420" ${this.settings.graphics.viewDistance === 420 ? 'selected' : ''}>Ultra (420m - Full City)</option>
            </select>
          </div>

          <!-- Render Scale -->
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <div style="font-size: 14px; font-weight: 700;">Resolution Scale</div>
              <div style="font-size: 12px; color: #94a3b8;">Internal WebGL rendering buffer resolution</div>
            </div>
            <select id="scaleSelect" style="padding: 8px 14px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; color: #ffffff; font-size: 13px; font-weight: 700;">
              <option value="0.75" ${this.settings.graphics.renderScale === 0.75 ? 'selected' : ''}>0.75x (Performance)</option>
              <option value="1.0" ${this.settings.graphics.renderScale === 1.0 ? 'selected' : ''}>1.0x (Native 1080p)</option>
              <option value="1.25" ${this.settings.graphics.renderScale === 1.25 ? 'selected' : ''}>1.25x (Crisp Retina)</option>
            </select>
          </div>
        </div>
      `;

      // Preset buttons
      area.querySelectorAll('.preset-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.applyGraphicsPreset(btn.dataset.preset);
          this.renderTab('graphics');
        });
      });

      area.querySelector('#shadowSelect').addEventListener('change', (e) => {
        this.settings.graphics.shadows = e.target.value;
        this.applyGraphicsSettings();
        this.saveToStorage();
      });

      area.querySelector('#distSelect').addEventListener('change', (e) => {
        this.settings.graphics.viewDistance = Number(e.target.value);
        this.applyGraphicsSettings();
        this.saveToStorage();
      });

      area.querySelector('#scaleSelect').addEventListener('change', (e) => {
        this.settings.graphics.renderScale = Number(e.target.value);
        this.applyGraphicsSettings();
        this.saveToStorage();
      });
    } else if (tab === 'controls') {
      const keys = Object.entries(this.settings.controls);
      area.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">
            Click any row to bind a new key. Press <b>ESC</b> to cancel assignment.
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            ${keys.map(([action, code]) => `
              <div class="bind-row" data-action="${action}" style="display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: rgba(255,255,255,0.05); border: 1px solid ${this.listeningKeybind === action ? '#00f5d4' : 'rgba(255,255,255,0.1)'}; border-radius: 8px; cursor: pointer;">
                <span style="font-size: 13px; font-weight: 700; text-transform: capitalize;">${action.replace(/([A-Z])/g, ' $1')}</span>
                <span class="bind-key" style="font-size: 12px; font-weight: 800; background: ${this.listeningKeybind === action ? '#00f5d4' : 'rgba(255,255,255,0.1)'}; color: ${this.listeningKeybind === action ? '#0a0f16' : '#00f5d4'}; padding: 4px 8px; border-radius: 4px;">
                  ${this.listeningKeybind === action ? 'PRESS KEY...' : this.formatKeyCode(code)}
                </span>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      area.querySelectorAll('.bind-row').forEach((row) => {
        row.addEventListener('click', () => {
          this.listeningKeybind = row.dataset.action;
          this.renderTab('controls');
          if (this.audioManager) this.audioManager.playUIClick();
        });
      });
    } else if (tab === 'mouse') {
      area.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 18px;">
          ${this._renderSliderRow('Mouse Sensitivity', 'mouse', 'sensitivity', 0.2, 2.5, 'x', 0.1)}

          <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08);">
            <div>
              <div style="font-size: 14px; font-weight: 700;">Invert Vertical Pitch (Y-Axis)</div>
              <div style="font-size: 12px; color: #94a3b8;">Invert mouse look up/down motion</div>
            </div>
            <label style="position: relative; display: inline-block; width: 44px; height: 24px; cursor: pointer;">
              <input type="checkbox" id="invertYToggle" ${this.settings.mouse.invertY ? 'checked' : ''} style="opacity: 0; width: 0; height: 0;">
              <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: ${this.settings.mouse.invertY ? '#00f5d4' : '#334155'}; border-radius: 24px; transition: .3s;"></span>
            </label>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08);">
            <div>
              <div style="font-size: 14px; font-weight: 700;">Camera Look Smoothing</div>
              <div style="font-size: 12px; color: #94a3b8;">Smooth interpolation for fluid camera panning</div>
            </div>
            <label style="position: relative; display: inline-block; width: 44px; height: 24px; cursor: pointer;">
              <input type="checkbox" id="smoothingToggle" ${this.settings.mouse.smoothing ? 'checked' : ''} style="opacity: 0; width: 0; height: 0;">
              <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: ${this.settings.mouse.smoothing ? '#00f5d4' : '#334155'}; border-radius: 24px; transition: .3s;"></span>
            </label>
          </div>
        </div>
      `;

      this._wireSliders('mouse');
      area.querySelector('#invertYToggle').addEventListener('change', (e) => {
        this.settings.mouse.invertY = e.target.checked;
        this.saveToStorage();
        this.onSettingsChange({ mouse: this.settings.mouse });
      });
      area.querySelector('#smoothingToggle').addEventListener('change', (e) => {
        this.settings.mouse.smoothing = e.target.checked;
        this.saveToStorage();
        this.onSettingsChange({ mouse: this.settings.mouse });
      });
    }
  }

  _renderSliderRow(title, section, key, min, max, unit = '', step = 1) {
    const val = this.settings[section][key];
    return `
      <div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <span style="font-size: 14px; font-weight: 700;">${title}</span>
          <span id="${section}_${key}_val" style="font-size: 13px; font-weight: 800; color: #00f5d4;">${val}${unit}</span>
        </div>
        <input class="settings-slider" data-section="${section}" data-key="${key}" data-unit="${unit}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" style="width: 100%; accent-color: #00f5d4; cursor: pointer;" />
      </div>
    `;
  }

  _wireSliders(section) {
    const sliders = this.modal.querySelectorAll(`input[data-section="${section}"]`);
    sliders.forEach((slider) => {
      slider.addEventListener('input', (e) => {
        const k = e.target.dataset.key;
        const val = Number(e.target.value);
        this.settings[section][k] = val;
        const label = this.modal.querySelector(`#${section}_${k}_val`);
        if (label) label.textContent = `${val}${e.target.dataset.unit || ''}`;

        if (section === 'audio') this.applyAudioSettings();
        if (section === 'mouse') this.onSettingsChange({ mouse: this.settings.mouse });
        this.saveToStorage();
      });
    });
  }

  formatKeyCode(code) {
    return code
      .replace('Key', '')
      .replace('Digit', '')
      .replace('Arrow', '↑ ')
      .replace('Left', ' L')
      .replace('Right', ' R');
  }

  assignKeybind(action, newCode) {
    // Check if newCode is already assigned
    for (const [otherAction, existingCode] of Object.entries(this.settings.controls)) {
      if (existingCode === newCode && otherAction !== action) {
        this.showToast(`⚠️ Swapped ${newCode} with ${otherAction}`);
        this.settings.controls[otherAction] = this.settings.controls[action];
        break;
      }
    }

    this.settings.controls[action] = newCode;
    this.listeningKeybind = null;
    this.saveToStorage();
    this.onSettingsChange({ controls: this.settings.controls });
    this.renderTab('controls');
    if (this.audioManager) this.audioManager.playRewardSound();
  }

  applyGraphicsPreset(preset) {
    this.settings.graphics.preset = preset;
    if (preset === 'low') {
      this.settings.graphics.shadows = 'off';
      this.settings.graphics.viewDistance = 160;
      this.settings.graphics.renderScale = 0.75;
    } else if (preset === 'medium') {
      this.settings.graphics.shadows = 'medium';
      this.settings.graphics.viewDistance = 250;
      this.settings.graphics.renderScale = 1.0;
    } else if (preset === 'high') {
      this.settings.graphics.shadows = 'high';
      this.settings.graphics.viewDistance = 310;
      this.settings.graphics.renderScale = 1.0;
    } else if (preset === 'ultra') {
      this.settings.graphics.shadows = 'high';
      this.settings.graphics.viewDistance = 420;
      this.settings.graphics.renderScale = 1.25;
    }
    this.applyGraphicsSettings();
    this.saveToStorage();
    this.showToast(`Applied ${preset.toUpperCase()} graphics preset`);
  }

  applyAudioSettings() {
    if (!this.audioManager) return;
    const { master, music, sfx, engine, ambient, muted } = this.settings.audio;
    if (muted) {
      this.audioManager.setVolume('master', 0);
    } else {
      this.audioManager.setVolume('master', master / 100);
      this.audioManager.setVolume('music', music / 100);
      this.audioManager.setVolume('sfx', sfx / 100);
      this.audioManager.setVolume('engine', engine / 100);
      this.audioManager.setVolume('ambient', ambient / 100);
    }
  }

  applyGraphicsSettings() {
    const { shadows, viewDistance, renderScale } = this.settings.graphics;
    if (this.renderer) {
      this.renderer.shadowMap.enabled = shadows !== 'off';
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * renderScale);
    }
    if (this.scene && this.scene.fog) {
      this.scene.fog.far = viewDistance;
      this.scene.fog.near = viewDistance * 0.35;
    }
    if (this.camera) {
      this.camera.far = viewDistance + 100;
      this.camera.updateProjectionMatrix();
    }
    this.onSettingsChange({ graphics: this.settings.graphics });
  }

  applyAllSettings() {
    this.applyAudioSettings();
    this.applyGraphicsSettings();
    this.onSettingsChange({
      controls: this.settings.controls,
      mouse: this.settings.mouse,
    });
  }

  resetToDefaults() {
    this.settings.controls = { ...this.defaultKeybinds };
    this.settings.audio = { master: 80, music: 75, sfx: 85, engine: 70, ambient: 50, muted: false };
    this.settings.graphics = { preset: 'high', shadows: 'medium', viewDistance: 310, renderScale: 1.0, fpsTarget: 60 };
    this.settings.mouse = { sensitivity: 1.0, invertY: false, smoothing: true };
    this.applyAllSettings();
    this.saveToStorage();
    this.renderTab(this.activeTab);
    this.showToast('Settings reset to default');
    if (this.audioManager) this.audioManager.playRewardSound();
  }

  open() {
    this.isOpen = true;
    this.modal.style.display = 'flex';
    this.modal.classList.remove('hidden');
    document.exitPointerLock?.();
    this.renderTab(this.activeTab);
    if (this.audioManager) this.audioManager.playDialogueOpen();
  }

  close() {
    this.isOpen = false;
    this.modal.style.display = 'none';
    this.modal.classList.add('hidden');
    this.listeningKeybind = null;
    if (this.audioManager) this.audioManager.playUIClick();
  }
}
