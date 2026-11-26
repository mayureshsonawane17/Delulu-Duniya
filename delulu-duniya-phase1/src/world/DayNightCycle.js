import * as THREE from 'three';

export class DayNightCycle {
  constructor(scene, sun, hemiLight, options = {}) {
    this.scene = scene;
    this.sun = sun;
    this.hemiLight = hemiLight;
    this.dayDuration = options.dayDuration || 360; // 6 minutes per full 24h cycle
    this.timeOfDay = options.startTime || 11.5; // start at 11:30 AM (sunny daytime)
    this.isPaused = false;
    this.emissiveLights = [];

    // Sky and fog color gradients
    this.daySky = new THREE.Color(0xa8c3cf);
    this.sunsetSky = new THREE.Color(0xd97c48);
    this.nightSky = new THREE.Color(0x0c111a);
    this.nightFog = new THREE.Color(0x080c14);

    this.sunDayColor = new THREE.Color(0xfff2dc);
    this.sunSunsetColor = new THREE.Color(0xff7038);
    this.sunNightColor = new THREE.Color(0x223355);

    this.update(0);
  }

  registerEmissive(mesh, nightIntensity = 1.0) {
    this.emissiveLights.push({ mesh, nightIntensity });
  }

  setTime(hours) {
    this.timeOfDay = (hours % 24 + 24) % 24;
    this.update(0);
  }

  update(dt) {
    if (!this.isPaused && dt > 0) {
      this.timeOfDay = (this.timeOfDay + (dt / this.dayDuration) * 24) % 24;
    }

    const hour = this.timeOfDay;
    // Calculate sun angle: noon (12) is high up, midnight (0/24) is below horizon
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunHeight = Math.sin(sunAngle);
    const sunCos = Math.cos(sunAngle);

    // Orbit sun
    const orbitRadius = 140;
    this.sun.position.set(sunCos * orbitRadius, Math.max(-20, sunHeight * orbitRadius + 20), 45);

    // Day/Night blending factors
    // Dawn: 5.5 - 7.0, Day: 7.0 - 17.5, Sunset: 17.5 - 19.5, Night: 19.5 - 5.5
    let dayWeight = 0;
    let sunsetWeight = 0;
    let nightWeight = 0;

    if (hour >= 7 && hour < 17.5) {
      dayWeight = 1;
    } else if (hour >= 17.5 && hour < 19.5) {
      const t = (hour - 17.5) / 2.0;
      sunsetWeight = Math.sin(t * Math.PI);
      dayWeight = 1 - t;
      nightWeight = t;
    } else if (hour >= 5.5 && hour < 7.0) {
      const t = (hour - 5.5) / 1.5;
      sunsetWeight = Math.sin(t * Math.PI) * 0.8;
      dayWeight = t;
      nightWeight = 1 - t;
    } else {
      nightWeight = 1;
    }

    // Blend sky & fog
    const currentSky = new THREE.Color();
    currentSky.lerpColors(this.daySky, this.sunsetSky, sunsetWeight);
    currentSky.lerp(this.nightSky, nightWeight);

    this.scene.background = currentSky;
    if (this.scene.fog) {
      this.scene.fog.color.copy(currentSky);
      this.scene.fog.near = 90 - nightWeight * 20;
      this.scene.fog.far = 310 - nightWeight * 60;
    }

    // Sun intensity & color
    if (nightWeight > 0.8) {
      this.sun.intensity = 0.25; // moonlight
      this.sun.color.copy(this.sunNightColor);
      this.hemiLight.intensity = 0.45;
    } else if (sunsetWeight > 0.4) {
      this.sun.intensity = 1.3;
      this.sun.color.copy(this.sunSunsetColor);
      this.hemiLight.intensity = 1.1;
    } else {
      this.sun.intensity = 2.0;
      this.sun.color.copy(this.sunDayColor);
      this.hemiLight.intensity = 1.65;
    }

    // Emissives on/off (street lamps, neon signs, windows glow brighter at night)
    const isNight = nightWeight > 0.4;
    for (const item of this.emissiveLights) {
      if (item.mesh.material) {
        if (isNight) {
          item.mesh.material.emissiveIntensity = item.nightIntensity * (0.6 + nightWeight * 0.4);
        } else {
          item.mesh.material.emissiveIntensity = 0.05;
        }
      }
    }
  }

  get formattedTime() {
    const hours = Math.floor(this.timeOfDay);
    const minutes = Math.floor((this.timeOfDay - hours) * 60);
    const hStr = hours < 10 ? '0' + hours : '' + hours;
    const mStr = minutes < 10 ? '0' + minutes : '' + minutes;
    return `${hStr}:${mStr}`;
  }

  get isNighttime() {
    return this.timeOfDay < 5.5 || this.timeOfDay > 19.5;
  }
}
