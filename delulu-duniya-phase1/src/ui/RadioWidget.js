/**
 * RadioWidget provides the on-screen In-Vehicle Radio HUD interface.
 * Shows:
 * - Station Name with neon accent color
 * - Current track and genre
 * - Animated retro-synth audio visualizer bars
 * - Hotkey guidance: [R] Change Station
 */
export class RadioWidget {
  constructor(audioManager) {
    this.audio = audioManager;
    this.container = null;
    this.bars = [];
    this.animFrame = null;
    this.isVisible = false;

    this.createUI();

    // Hook radio station change callback
    if (this.audio) {
      this.audio.onRadioChange = (station) => {
        this.updateStationDisplay(station);
      };
    }
  }

  createUI() {
    this.container = document.createElement('div');
    this.container.id = 'vehicleRadioWidget';
    this.container.className = 'vehicle-radio-widget hidden';
    this.container.style.position = 'fixed';
    this.container.style.bottom = '110px';
    this.container.style.right = '24px';
    this.container.style.width = '240px';
    this.container.style.backgroundColor = 'rgba(10, 14, 22, 0.88)';
    this.container.style.backdropFilter = 'blur(10px)';
    this.container.style.border = '1px solid rgba(0, 245, 212, 0.35)';
    this.container.style.borderRight = '4px solid #00f5d4';
    this.container.style.borderRadius = '10px';
    this.container.style.padding = '12px 14px';
    this.container.style.color = '#ffffff';
    this.container.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.container.style.zIndex = '40';
    this.container.style.boxShadow = '0 6px 24px rgba(0, 0, 0, 0.6)';
    this.container.style.display = 'none';
    this.container.style.pointerEvents = 'none';

    this.container.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
        <span id="radioFreq" style="font-size: 10px; font-weight: 800; color: #00f5d4; letter-spacing: 1px;">FM 104.2 METROPOLIS</span>
        <!-- Equalizer Bars -->
        <div id="eqBars" style="display: flex; gap: 3px; align-items: flex-end; height: 14px;">
          <div class="eq-bar" style="width: 3px; height: 6px; background: #00f5d4; border-radius: 1px;"></div>
          <div class="eq-bar" style="width: 3px; height: 10px; background: #00f5d4; border-radius: 1px;"></div>
          <div class="eq-bar" style="width: 3px; height: 14px; background: #00f5d4; border-radius: 1px;"></div>
          <div class="eq-bar" style="width: 3px; height: 8px; background: #00f5d4; border-radius: 1px;"></div>
          <div class="eq-bar" style="width: 3px; height: 12px; background: #00f5d4; border-radius: 1px;"></div>
        </div>
      </div>
      <div id="radioStationName" style="font-size: 13px; font-weight: 800; color: #ffffff; margin-bottom: 2px;">DELULU LO-FI</div>
      <div id="radioTrackName" style="font-size: 11px; color: #94a3b8; margin-bottom: 6px;">Daydreaming in Downtown</div>
      <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 4px; font-size: 10px; color: #64748b;">
        <span>VEHICLE RADIO</span>
        <span style="color: #00f5d4; font-weight: 700;">[R] Change Station</span>
      </div>
    `;

    document.body.appendChild(this.container);
    this.bars = Array.from(this.container.querySelectorAll('.eq-bar'));
  }

  show() {
    this.isVisible = true;
    this.container.style.display = 'block';
    this.container.classList.remove('hidden');
    if (this.audio) {
      this.updateStationDisplay(this.audio.getCurrentStation());
    }
    this.startVisualizer();
  }

  hide() {
    this.isVisible = false;
    this.container.style.display = 'none';
    this.container.classList.add('hidden');
    this.stopVisualizer();
  }

  updateStationDisplay(station) {
    if (!station || !this.container) return;
    const nameEl = this.container.querySelector('#radioStationName');
    const trackEl = this.container.querySelector('#radioTrackName');
    const freqEl = this.container.querySelector('#radioFreq');

    if (station.id === 'off') {
      nameEl.textContent = 'RADIO OFF';
      nameEl.style.color = '#94a3b8';
      trackEl.textContent = 'Muted';
      freqEl.textContent = 'STANDBY';
      this.bars.forEach((b) => (b.style.height = '2px'));
      this.stopVisualizer();
    } else {
      nameEl.textContent = station.name;
      nameEl.style.color = station.color || '#00f5d4';
      trackEl.textContent = `${station.track} · ${station.genre}`;
      freqEl.textContent = `FM ${station.bpm} DELULU`;
      this.container.style.borderRightColor = station.color || '#00f5d4';
      this.bars.forEach((b) => (b.style.background = station.color || '#00f5d4'));
      if (this.isVisible) this.startVisualizer();
    }
  }

  startVisualizer() {
    if (this.animFrame) return;
    const animate = () => {
      if (!this.isVisible) return;
      this.bars.forEach((b, i) => {
        const h = 3 + Math.floor(Math.random() * 11);
        b.style.height = `${h}px`;
      });
      this.animFrame = requestAnimationFrame(animate);
    };
    this.animFrame = requestAnimationFrame(animate);
  }

  stopVisualizer() {
    if (this.animFrame) {
      cancelAnimationFrame(this.animFrame);
      this.animFrame = null;
    }
  }

  dispose() {
    this.stopVisualizer();
    if (this.container && this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}
