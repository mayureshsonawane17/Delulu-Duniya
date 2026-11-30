import { DISTRICT_DEFS, getDistrictAt } from '../world/Districts.js';

export class Minimap {
  constructor(containerElement, labelElement) {
    this.container = containerElement;
    this.labelElement = labelElement;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 160;
    this.canvas.height = 160;
    this.canvas.style.borderRadius = '8px';
    this.canvas.style.display = 'block';

    // Replace static placeholder if present
    const grid = this.container.querySelector('.map-grid');
    if (grid) {
      grid.replaceWith(this.canvas);
    } else {
      this.container.appendChild(this.canvas);
    }

    this.ctx = this.canvas.getContext('2d');
    this.worldSize = 420; // -210 to +210 world coordinates
    this.scale = this.canvas.width / this.worldSize;
    this.lastDistrictId = null;
  }

  worldToMap(wx, wz) {
    const mx = (wx + this.worldSize / 2) * this.scale;
    const my = (wz + this.worldSize / 2) * this.scale;
    return { x: mx, y: my };
  }

  update(playerX, playerZ, playerYaw, remotePlayers = [], vehicles = [], interactiveLocations = [], activeWaypoint = null) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // 1. Background
    ctx.fillStyle = '#10161b';
    ctx.fillRect(0, 0, w, h);

    // 2. Draw District Zones
    for (const [key, dist] of Object.entries(DISTRICT_DEFS)) {
      const b = dist.bounds;
      const p1 = this.worldToMap(b.minX, b.minZ);
      const p2 = this.worldToMap(b.maxX, b.maxZ);
      ctx.fillStyle = dist.color + '18'; // 10% opacity tint
      ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      ctx.strokeStyle = dist.color + '44';
      ctx.lineWidth = 1;
      ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
    }

    // 3. Roads
    ctx.strokeStyle = '#323f47';
    ctx.lineWidth = 4;
    // Central crossing avenues
    const c1 = this.worldToMap(-210, 0);
    const c2 = this.worldToMap(210, 0);
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.stroke();

    const c3 = this.worldToMap(0, -210);
    const c4 = this.worldToMap(0, 210);
    ctx.beginPath();
    ctx.moveTo(c3.x, c3.y);
    ctx.lineTo(c4.x, c4.y);
    ctx.stroke();

    // Secondary district avenues
    ctx.lineWidth = 2.5;
    for (const off of [-135, -65, 65, 135]) {
      const r1 = this.worldToMap(-200, off);
      const r2 = this.worldToMap(200, off);
      ctx.beginPath();
      ctx.moveTo(r1.x, r1.y);
      ctx.lineTo(r2.x, r2.y);
      ctx.stroke();

      const r3 = this.worldToMap(off, -200);
      const r4 = this.worldToMap(off, 200);
      ctx.beginPath();
      ctx.moveTo(r3.x, r3.y);
      ctx.lineTo(r4.x, r4.y);
      ctx.stroke();
    }

    // 4. Park Lake
    const lakePos = this.worldToMap(135, 135);
    ctx.fillStyle = '#2b808e88';
    ctx.beginPath();
    ctx.arc(lakePos.x, lakePos.y, 22 * this.scale, 0, Math.PI * 2);
    ctx.fill();

    // 5. Interactive Minigame Location Markers
    for (const loc of interactiveLocations) {
      const lp = this.worldToMap(loc.x, loc.z);
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Parked / Active Vehicles (yellow dots)
    for (const v of vehicles) {
      const vp = this.worldToMap(v.x, v.z);
      ctx.fillStyle = '#ffb703';
      ctx.fillRect(vp.x - 2, vp.y - 2, 4, 4);
    }

    // 7. Remote Players (cyan dots)
    for (const rp of remotePlayers) {
      const rpp = this.worldToMap(rp.x, rp.z);
      ctx.fillStyle = '#00b4d8';
      ctx.beginPath();
      ctx.arc(rpp.x, rpp.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7b. Active Mission / GPS Waypoint
    if (activeWaypoint) {
      const wp = this.worldToMap(activeWaypoint.x, activeWaypoint.z);
      const color = activeWaypoint.color || '#00f5d4';

      // Pulsing outer ring
      const pulse = 5 + Math.sin(Date.now() / 180) * 2.5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, pulse, 0, Math.PI * 2);
      ctx.stroke();

      // Center diamond
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y - 4.5);
      ctx.lineTo(wp.x + 4, wp.y);
      ctx.lineTo(wp.x, wp.y + 4.5);
      ctx.lineTo(wp.x - 4, wp.y);
      ctx.closePath();
      ctx.fill();
    }

    // 8. Local Player (bright arrow)
    const pp = this.worldToMap(playerX, playerZ);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(playerYaw);

    // Glow aura
    ctx.fillStyle = 'rgba(255, 0, 127, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    // Directional chevron
    ctx.fillStyle = '#ff007f';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4, -5);
    ctx.lineTo(0, -3);
    ctx.lineTo(4, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 9. District Label HUD
    const currentDistrict = getDistrictAt(playerX, playerZ);
    if (this.labelElement && currentDistrict.id !== this.lastDistrictId) {
      this.lastDistrictId = currentDistrict.id;
      this.labelElement.textContent = currentDistrict.name.toUpperCase();
      this.labelElement.style.color = currentDistrict.color;
    }
  }
}
