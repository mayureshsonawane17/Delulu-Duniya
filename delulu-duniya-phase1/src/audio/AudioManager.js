export const RADIO_STATIONS = [
  { id: 'lofi', name: 'DELULU LO-FI', genre: 'Chillhop & Beats', track: 'Daydreaming in Downtown', bpm: 75, color: '#00f5d4' },
  { id: 'synthwave', name: 'CYBER SYNTHWAVE', genre: 'Retro Electro 84', track: 'Highway Neon Sunset', bpm: 120, color: '#ff007f' },
  { id: 'street', name: 'STREET BEATS', genre: 'Urban Hip-Hop', track: 'Metropolis Asphalt Drift', bpm: 92, color: '#ffb703' },
  { id: 'night', name: 'NIGHT DRIVE', genre: 'Atmospheric Synth', track: 'Starlight Through the Mist', bpm: 64, color: '#7209b7' },
  { id: 'off', name: 'RADIO OFF', genre: 'Silent', track: 'No Station Selected', bpm: 0, color: '#64748b' },
];

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.engineGain = null;
    this.ambientGain = null;
    this.radioGain = null;

    this.volumes = {
      master: 0.8,
      sfx: 0.85,
      engine: 0.7,
      ambient: 0.4,
      music: 0.7,
    };

    this.isMuted = false;
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineRunning = false;
    this.footstepTimer = 0;

    // Drone audio state
    this.droneOsc = null;
    this.droneGain = null;

    // In-Vehicle Radio State
    this.currentStationIndex = 0; // Starts on DELULU LO-FI
    this.isRadioPlaying = false;
    this.wasRadioPlayingBeforeExit = true;
    this.radioTimer = null;
    this.radioStep = 0;
    this.onRadioChange = () => {};

    // Location-based Ambient State
    this.ambientNodes = {
      cityRumble: null,
      waterLap: null,
      clubBass: null,
      crickets: null,
      cricketsGain: null,
      waterGain: null,
      clubGain: null,
      cityGain: null,
    };

    // Lazily init on first user interaction
    this.initOnInteraction = () => {
      this.init();
      window.removeEventListener('click', this.initOnInteraction);
      window.removeEventListener('keydown', this.initOnInteraction);
    };
    window.addEventListener('click', this.initOnInteraction);
    window.addEventListener('keydown', this.initOnInteraction);
  }

  init() {
    if (this.ctx) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master bus
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volumes.master;
      this.masterGain.connect(this.ctx.destination);

      // SFX bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.volumes.sfx;
      this.sfxGain.connect(this.masterGain);

      // Engine bus
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0; // starts silent until in vehicle
      this.engineGain.connect(this.masterGain);

      // Ambient bus
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = this.volumes.ambient;
      this.ambientGain.connect(this.masterGain);

      // In-Vehicle Radio / Music bus
      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = this.volumes.music;
      this.radioGain.connect(this.masterGain);

      this.initLocationAmbience();
    } catch (e) {
      console.warn('[Audio] WebAudio initialization not supported or blocked:', e);
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(channel, val) {
    this.volumes[channel] = Math.max(0, Math.min(1, val));
    if (this.isMuted) return;

    if (channel === 'master' && this.masterGain) this.masterGain.gain.value = this.volumes.master;
    if (channel === 'sfx' && this.sfxGain) this.sfxGain.gain.value = this.volumes.sfx;
    if (channel === 'engine' && this.engineGain) this.engineGain.gain.value = this.engineRunning ? this.volumes.engine : 0;
    if (channel === 'ambient' && this.ambientGain) this.ambientGain.gain.value = this.volumes.ambient;
    if (channel === 'music' && this.radioGain) this.radioGain.gain.value = this.volumes.music;
  }

  setMuted(muted) {
    this.isMuted = !!muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.isMuted ? 0 : this.volumes.master;
    }
  }

  // ==========================================
  // IN-VEHICLE RADIO SYSTEM (5 STATIONS)
  // ==========================================
  getCurrentStation() {
    return RADIO_STATIONS[this.currentStationIndex];
  }

  cycleRadioStation() {
    this.currentStationIndex = (this.currentStationIndex + 1) % RADIO_STATIONS.length;
    const station = this.getCurrentStation();
    this.playRadioStation(station);
    this.onRadioChange(station);
    return station;
  }

  setRadioStation(index) {
    if (index >= 0 && index < RADIO_STATIONS.length) {
      this.currentStationIndex = index;
      const station = this.getCurrentStation();
      this.playRadioStation(station);
      this.onRadioChange(station);
      return station;
    }
    return this.getCurrentStation();
  }

  playRadioStation(station) {
    this.stopRadioPattern();
    if (station.id === 'off' || !this.ctx) {
      this.isRadioPlaying = false;
      return;
    }

    this.resume();
    this.isRadioPlaying = true;
    this.radioStep = 0;

    // Calculate step interval based on station BPM (16th notes: (60 / bpm) / 4)
    const stepIntervalMs = Math.floor((60000 / (station.bpm || 80)) / 4);

    this.radioTimer = setInterval(() => {
      if (!this.isRadioPlaying || !this.ctx) return;
      this.triggerRadioStep(station.id, this.radioStep);
      this.radioStep = (this.radioStep + 1) % 16;
    }, stepIntervalMs);
  }

  triggerRadioStep(stationId, step) {
    if (!this.ctx || this.isMuted || !this.radioGain) return;
    const t = this.ctx.currentTime;

    if (stationId === 'lofi') {
      // Warm chill chords on beat 0 and beat 8
      if (step === 0 || step === 8) {
        const chordNotes = step === 0 ? [146.83, 220, 261.63, 329.63] : [130.81, 196, 246.94, 293.66]; // Dm9 / Cmaj9
        chordNotes.forEach((freq) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const filter = this.ctx.createBiquadFilter();

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(450, t);

          gain.gain.setValueAtTime(0.08, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.radioGain);
          osc.start(t);
          osc.stop(t + 0.9);
        });
      }
      // Soft vinyl snare click on beats 4 and 12
      if (step === 4 || step === 12) {
        this._playNoiseClick(t, 0.04, 800, 0.06);
      }
      // Soft low-thud kick on beats 0 and 10
      if (step === 0 || step === 10) {
        this._playSynthKick(t, 90, 42, 0.12, 0.14);
      }
    } else if (stationId === 'synthwave') {
      // 16th-note driving bass arpeggio
      const bassNotes = [55, 55, 110, 55, 65.41, 65.41, 130.81, 65.41, 73.42, 73.42, 146.83, 73.42, 82.41, 82.41, 164.81, 82.41];
      const freq = bassNotes[step];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600 + Math.sin(step) * 200, t);
      filter.Q.value = 3.5;

      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.radioGain);
      osc.start(t);
      osc.stop(t + 0.11);

      // Four-on-the-floor synthwave kick (beats 0, 4, 8, 12)
      if (step % 4 === 0) {
        this._playSynthKick(t, 130, 45, 0.15, 0.18);
      }
      // Snare clap on beats 4 and 12
      if (step === 4 || step === 12) {
        this._playNoiseClick(t, 0.08, 1400, 0.12);
      }
    } else if (stationId === 'street') {
      // Punchy street kick on 0, 6, 10
      if (step === 0 || step === 6 || step === 10) {
        this._playSynthKick(t, 115, 38, 0.18, 0.22);
      }
      // Crisp trap-style snare on 4 and 12
      if (step === 4 || step === 12) {
        this._playNoiseClick(t, 0.06, 2200, 0.14);
      }
      // High-hat clicks on even steps
      if (step % 2 === 0) {
        this._playNoiseClick(t, 0.02, 6500, 0.05);
      }
      // Sub-bass 808 note on beat 0 and 8
      if (step === 0 || step === 8) {
        const subOsc = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(step === 0 ? 46.25 : 55.0, t); // F#1 / A1
        subGain.gain.setValueAtTime(0.24, t);
        subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        subOsc.connect(subGain);
        subGain.connect(this.radioGain);
        subOsc.start(t);
        subOsc.stop(t + 0.48);
      }
    } else if (stationId === 'night') {
      // Slow atmospheric ambient chord every 16 steps
      if (step === 0) {
        [87.31, 130.81, 164.81, 196.0].forEach((freq) => { // F minor 7
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const filter = this.ctx.createBiquadFilter();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(320, t);
          filter.frequency.exponentialRampToValueAtTime(580, t + 1.5);
          filter.frequency.exponentialRampToValueAtTime(300, t + 3.0);

          gain.gain.setValueAtTime(0.09, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 3.2);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.radioGain);
          osc.start(t);
          osc.stop(t + 3.4);
        });
      }
    }
  }

  _playSynthKick(t, startFreq, endFreq, dur, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.radioGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _playNoiseClick(t, dur, filterFreq, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'square';
    osc.frequency.setValueAtTime(filterFreq, t);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t);

    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.radioGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  stopRadioPattern() {
    if (this.radioTimer) {
      clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
  }

  onVehicleEnter() {
    if (this.wasRadioPlayingBeforeExit) {
      const station = this.getCurrentStation();
      if (station.id !== 'off') {
        this.playRadioStation(station);
        this.onRadioChange(station);
      }
    }
  }

  onVehicleExit() {
    this.wasRadioPlayingBeforeExit = this.isRadioPlaying;
    this.stopRadioPattern();
    this.isRadioPlaying = false;
  }

  // ==========================================
  // LOCATION-BASED AMBIENT AUDIO SYSTEM
  // ==========================================
  initLocationAmbience() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    // 1. Downtown City Rumble (subtle low urban hum)
    const cityOsc = this.ctx.createOscillator();
    const cityFilter = this.ctx.createBiquadFilter();
    const cityGain = this.ctx.createGain();
    cityOsc.type = 'triangle';
    cityOsc.frequency.setValueAtTime(62, t);
    cityFilter.type = 'lowpass';
    cityFilter.frequency.setValueAtTime(120, t);
    cityGain.gain.setValueAtTime(0.08, t);
    cityOsc.connect(cityFilter);
    cityFilter.connect(cityGain);
    cityGain.connect(this.ambientGain);
    cityOsc.start();
    this.ambientNodes.cityGain = cityGain;

    // 2. Lake Water Lap (flowing stream/lap for Emerald Lake Park)
    const waterOsc = this.ctx.createOscillator();
    const waterFilter = this.ctx.createBiquadFilter();
    const waterGain = this.ctx.createGain();
    waterOsc.type = 'sine';
    waterOsc.frequency.setValueAtTime(180, t);
    waterFilter.type = 'bandpass';
    waterFilter.frequency.setValueAtTime(260, t);
    waterGain.gain.setValueAtTime(0.0, t); // initially silent until near lake
    waterOsc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(this.ambientGain);
    waterOsc.start();
    this.ambientNodes.waterGain = waterGain;

    // 3. Nighttime Crickets (high bandpass filtered soft chirp)
    const cricketsOsc = this.ctx.createOscillator();
    const cricketsFilter = this.ctx.createBiquadFilter();
    const cricketsGain = this.ctx.createGain();
    cricketsOsc.type = 'sine';
    cricketsOsc.frequency.setValueAtTime(4800, t);
    cricketsFilter.type = 'highpass';
    cricketsFilter.frequency.setValueAtTime(4200, t);
    cricketsGain.gain.setValueAtTime(0.0, t);
    cricketsOsc.connect(cricketsFilter);
    cricketsFilter.connect(cricketsGain);
    cricketsGain.connect(this.ambientGain);
    cricketsOsc.start();
    this.ambientNodes.cricketsGain = cricketsGain;
  }

  updateAmbient(playerX, playerZ, isNighttime = false) {
    if (!this.ctx || this.isMuted || !this.ambientNodes.cityGain) return;
    const t = this.ctx.currentTime;

    // Proximity to Emerald Lake (135, 135)
    const distToLake = Math.hypot(playerX - 135, playerZ - 135);
    const lakeTargetVol = distToLake < 65 ? (1 - distToLake / 65) * 0.18 : 0;
    this.ambientNodes.waterGain.gain.setTargetAtTime(lakeTargetVol, t, 0.4);

    // Downtown city hum is highest near center (0, 0)
    const distToCenter = Math.hypot(playerX, playerZ);
    const cityTargetVol = distToCenter < 120 ? (1 - distToCenter / 120) * 0.12 : 0.03;
    this.ambientNodes.cityGain.gain.setTargetAtTime(cityTargetVol, t, 0.4);

    // Nighttime crickets
    const cricketsTargetVol = isNighttime ? 0.04 : 0.0;
    this.ambientNodes.cricketsGain.gain.setTargetAtTime(cricketsTargetVol, t, 0.8);
  }

  playFootstep(speed = 1.0) {
    if (!this.ctx || this.isMuted) return;
    this.resume();

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + Math.random() * 25, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.08);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450, t);

    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.1);
  }

  playJump() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.16);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  playLand() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(35, t + 0.14);

    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  startEngine() {
    if (!this.ctx || this.isMuted || this.engineRunning) return;
    this.resume();
    const t = this.ctx.currentTime;

    // Sawtooth main engine rumble
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.setValueAtTime(55, t); // idle 55 Hz

    // Sub oscillator for bass punch
    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.setValueAtTime(27.5, t);

    // Lowpass filter to simulate engine block muffling
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(350, t);

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);

    this.engineGain.gain.setValueAtTime(this.volumes.engine * 0.7, t);
    this.engineOsc.start();
    this.engineSubOsc.start();
    this.engineRunning = true;
  }

  updateEngine(normalizedSpeed, isAccelerating) {
    if (!this.engineRunning || !this.ctx) return;
    const t = this.ctx.currentTime;

    // Pitch rises from 55 Hz (idle) to 260 Hz (redline)
    const baseFreq = 55 + normalizedSpeed * 180 + (isAccelerating ? 25 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.08);

    // Filter opens up as throttle increases
    const filterFreq = 300 + normalizedSpeed * 900 + (isAccelerating ? 300 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterFreq, t, 0.08);

    // Volume dynamically tracks acceleration
    const vol = this.volumes.engine * (0.6 + normalizedSpeed * 0.4);
    this.engineGain.gain.setTargetAtTime(vol, t, 0.05);
  }

  stopEngine() {
    if (!this.engineRunning || !this.ctx) return;
    try {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      setTimeout(() => {
        if (this.engineOsc) { this.engineOsc.stop(); this.engineOsc.disconnect(); }
        if (this.engineSubOsc) { this.engineSubOsc.stop(); this.engineSubOsc.disconnect(); }
        this.engineRunning = false;
      }, 120);
    } catch (_) {}
  }

  playHorn() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(420, t);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(530, t);

    gain.gain.setValueAtTime(0.3, t);
    gain.gain.setValueAtTime(0.3, t + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.5);
    osc2.stop(t + 0.5);
  }

  playUIClick() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(850, t);
    osc.frequency.exponentialRampToValueAtTime(450, t + 0.04);

    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playCountdownBeep(high = false) {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(high ? 880 : 440, t);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (high ? 0.35 : 0.15));

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + (high ? 0.4 : 0.2));
  }

  playRewardSound() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);

      gain.gain.setValueAtTime(0.2, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.25);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.28);
    });
  }

  playDialogueOpen() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    [587.33, 880.0].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.06);

      gain.gain.setValueAtTime(0.15, t + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.18);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.2);
    });
  }

  playQuestAccept() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.07);

      gain.gain.setValueAtTime(0.22, t + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.3);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + i * 0.07);
      osc.stop(t + i * 0.07 + 0.32);
    });
  }

  playObjectiveComplete() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    [659.25, 987.77].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);

      gain.gain.setValueAtTime(0.2, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.22);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.24);
    });
  }

  playMissionSuccess() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    // Ascending brass-like triumphant fanfare
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);

      gain.gain.setValueAtTime(0.24, t + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.4);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.45);
    });
  }

  playMissionFail() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    [329.63, 293.66, 261.63, 220].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t + i * 0.12);

      gain.gain.setValueAtTime(0.18, t + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.25);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + i * 0.12);
      osc.stop(t + i * 0.12 + 0.28);
    });
  }

  startAmbientDrone() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(75, this.ctx.currentTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(180, this.ctx.currentTime);

    gain.gain.value = 0.15;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambientGain);

    osc.start();
  }

  // --- COMBAT AUDIO (BOXING & ARENA) ---
  playPunch(isHeavy = false) {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;

    // Whoosh / punch transient
    const noiseOsc = this.ctx.createOscillator();
    const noiseFilter = this.ctx.createBiquadFilter();
    const noiseGain = this.ctx.createGain();

    noiseOsc.type = 'sawtooth';
    noiseOsc.frequency.setValueAtTime(isHeavy ? 220 : 340, t);
    noiseOsc.frequency.exponentialRampToValueAtTime(60, t + 0.12);

    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(500, t);
    noiseFilter.Q.value = 3.0;

    noiseGain.gain.setValueAtTime(isHeavy ? 0.45 : 0.32, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    noiseOsc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    noiseOsc.start(t);
    noiseOsc.stop(t + 0.15);

    // Deep sub impact thump
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(isHeavy ? 110 : 160, t);
    subOsc.frequency.exponentialRampToValueAtTime(30, t + 0.16);

    subGain.gain.setValueAtTime(isHeavy ? 0.6 : 0.4, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    subOsc.connect(subGain);
    subGain.connect(this.sfxGain);
    subOsc.start(t);
    subOsc.stop(t + 0.2);
  }

  playPunchBlocked() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(50, t + 0.08);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, t);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  playKnockout() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;

    // Heavy slow impact boom
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(130, t);
    boom.frequency.exponentialRampToValueAtTime(25, t + 0.65);

    boomGain.gain.setValueAtTime(0.7, t);
    boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);

    boom.connect(boomGain);
    boomGain.connect(this.sfxGain);
    boom.start(t);
    boom.stop(t + 0.75);

    // Bell chime
    const bell = this.ctx.createOscillator();
    const bellGain = this.ctx.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(740, t + 0.05);
    bellGain.gain.setValueAtTime(0.4, t + 0.05);
    bellGain.gain.exponentialRampToValueAtTime(0.001, t + 1.2);

    bell.connect(bellGain);
    bellGain.connect(this.sfxGain);
    bell.start(t + 0.05);
    bell.stop(t + 1.25);
  }

  // --- BOWLING AUDIO ---
  playBowlingRoll() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(75, t);
    osc.frequency.linearRampToValueAtTime(95, t + 1.2);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, t);

    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.35, t + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 1.45);
  }

  playBowlingPinsCrash() {
    if (!this.ctx || this.isMuted) return;
    this.resume();
    const t = this.ctx.currentTime;

    // Series of clattering wooden strikes
    [180, 240, 320, 410, 580].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const delay = t + i * 0.035;

      osc.type = 'square';
      osc.frequency.setValueAtTime(freq + Math.random() * 40, delay);
      osc.frequency.exponentialRampToValueAtTime(80, delay + 0.12);

      gain.gain.setValueAtTime(0.28, delay);
      gain.gain.exponentialRampToValueAtTime(0.001, delay + 0.15);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(delay);
      osc.stop(delay + 0.18);
    });
  }

  // --- DRONE RACING AUDIO ---
  startDroneTone() {
    if (!this.ctx || this.isMuted || this.droneOsc) return;
    this.resume();
    const t = this.ctx.currentTime;

    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.setValueAtTime(320, t);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, t);
    filter.Q.value = 2.0;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.18, t);

    this.droneOsc.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.sfxGain);

    this.droneOsc.start();
  }

  updateDroneTone(throttle = 0) {
    if (!this.droneOsc || !this.ctx) return;
    const t = this.ctx.currentTime;
    const targetFreq = 300 + throttle * 480;
    this.droneOsc.frequency.setTargetAtTime(targetFreq, t, 0.05);
    if (this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.15 + throttle * 0.15, t, 0.05);
    }
  }

  stopDroneTone() {
    if (!this.droneOsc) return;
    try {
      if (this.droneGain && this.ctx) {
        this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      setTimeout(() => {
        if (this.droneOsc) {
          this.droneOsc.stop();
          this.droneOsc.disconnect();
          this.droneOsc = null;
          this.droneGain = null;
        }
      }, 100);
    } catch (_) {}
  }
}
