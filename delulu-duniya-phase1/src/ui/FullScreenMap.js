import { DISTRICT_DEFS, getDistrictAt } from '../world/Districts.js';
import * as THREE from 'three';

/**
 * FullScreenMap provides a full-screen interactive 2D tactical city map and GPS system.
 * Features:
 * - Shortcut key M (or HUD button) to toggle full-screen map.
 * - Interactive Pan (mouse drag) and Zoom (mouse wheel / buttons).
 * - Center on Player (C key or button).
 * - Visualizes all 5 connected districts, roads, avenues, waterways, and park greenery.
 * - Displays all minigames, interiors, garages, interactive NPCs, and live multiplayer players.
 * - Click anywhere to set/clear custom GPS Waypoint.
 * - Real-time 3D vertical beacon light pillar in the game world with ground glow rings.
 * - Compass/distance HUD indicator and auto-arrival detection within 5m.
 * - Escape or M key to close cleanly.
 */
export class FullScreenMap {
  constructor(scene, audioManager, showToast) {
    this.scene = scene;
    this.audio = audioManager;
    this.showToast = showToast;

    this.isOpen = false;
    this.activeFilter = 'all'; // 'all', 'minigames', 'npcs', 'services'

    // Map transformation
    this.worldSize = 420; // -210 to +210
    this.zoom = 1.0;
    this.minZoom = 0.6;
    this.maxZoom = 4.0;
    this.panX = 0; // map center offset in canvas pixels
    this.panY = 0;
    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.hoveredMarker = null;

    // Custom GPS Waypoint
    this.customWaypoint = null; // { x, z, name, color }

    // 3D Waypoint Visual Mesh in the scene
    this.beaconMesh = null;

    // Cache of static POIs
    this.poiLocations = [
      { id: 'racing', name: 'Street Racing Circuit Hub', category: 'minigames', icon: '🏁', x: -160, z: -150, color: '#00d2ff', district: 'Entertainment' },
      { id: 'boxing', name: '1v1 Underground Boxing Ring', category: 'minigames', icon: '🥊', x: -165, z: -165, color: '#ff0055', district: 'Entertainment' },
      { id: 'arcade', name: 'Neon Arcade Holographic Arena', category: 'minigames', icon: '🕹️', x: -115, z: -107, color: '#ff007f', district: 'Entertainment' },
      { id: 'bowling', name: 'Neon Strike Bowling Alley', category: 'minigames', icon: '🎳', x: -95, z: -105, color: '#7209b7', district: 'Entertainment' },
      { id: 'football', name: 'Street Football Caged Arena', category: 'minigames', icon: '⚽', x: 65, z: 90, color: '#52b788', district: 'Park' },
      { id: 'fishing', name: 'Emerald Lake Angler Pier', category: 'minigames', icon: '🎣', x: 135, z: 112, color: '#00f5d4', district: 'Park' },
      { id: 'parkour', name: 'Rooftop Parkour Challenge', category: 'minigames', icon: '🏃', x: 135, z: 168, color: '#ff9f1c', district: 'Park' },
      { id: 'drone', name: 'Industrial Drone Circuit Pad', category: 'minigames', icon: '🚀', x: -110, z: 135, color: '#ffdd00', district: 'Industrial' },
      { id: 'garage', name: 'Bayview Customs Garage', category: 'services', icon: '🔧', x: -150, z: 80, color: '#f77f00', district: 'Industrial' },
      { id: 'bounty_kiosk', name: 'Civic Daily Bounty Board', category: 'services', icon: '⭐', x: -10, z: 15, color: '#ffb703', district: 'Downtown' },
      { id: 'central_plaza', name: 'Downtown Central Civic Plaza', category: 'services', icon: '🏛️', x: 0, z: 20, color: '#00d2ff', district: 'Downtown' },
    ];

    // 7 NPCs
    this.npcLocations = [
      { id: 'npc_malik', name: 'Malik (Logistics Dispatcher)', category: 'npcs', icon: '📦', x: 12, z: 20, color: '#00f5d4', district: 'Downtown' },
      { id: 'npc_viper', name: 'Viper (Racing Organizer)', category: 'npcs', icon: '🏎️', x: -160, z: -150, color: '#ff0055', district: 'Entertainment' },
      { id: 'npc_coach', name: 'Coach Jax (Football Coach)', category: 'npcs', icon: '📣', x: 65, z: 90, color: '#52b788', district: 'Park' },
      { id: 'npc_pixel', name: 'Pixel (Arcade Champion)', category: 'npcs', icon: '👾', x: -120, z: -115, color: '#ff007f', district: 'Entertainment' },
      { id: 'npc_finn', name: 'Old Man Finn (Lake Angler)', category: 'npcs', icon: '🎣', x: 140, z: 110, color: '#00b4d8', district: 'Park' },
      { id: 'npc_aria', name: 'Aria (City Guide)', category: 'npcs', icon: '🧭', x: 0, z: 18, color: '#ffdd00', district: 'Downtown' },
      { id: 'npc_kavya', name: 'Kavya (Bounty Coordinator)', category: 'npcs', icon: '📜', x: -12, z: 17, color: '#ffb703', district: 'Downtown' },
    ];

    this.createUI();
    this.init3DBeacon();
  }

  createUI() {
    this.modal = document.createElement('div');
    this.modal.id = 'fullScreenMapModal';
    this.modal.className = 'fullscreen-map-modal hidden';
    this.modal.style.position = 'fixed';
    this.modal.style.top = '0';
    this.modal.style.left = '0';
    this.modal.style.width = '100vw';
    this.modal.style.height = '100vh';
    this.modal.style.backgroundColor = 'rgba(6, 10, 15, 0.94)';
    this.modal.style.backdropFilter = 'blur(16px)';
    this.modal.style.zIndex = '85';
    this.modal.style.display = 'none';
    this.modal.style.flexDirection = 'column';
    this.modal.style.color = '#ffffff';
    this.modal.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    this.modal.style.userSelect = 'none';

    this.modal.innerHTML = `
      <!-- Map Header Bar -->
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 14px 28px; background: rgba(12, 18, 26, 0.85); border-bottom: 1px solid rgba(0, 245, 212, 0.25);">
        <div style="display: flex; align-items: center; gap: 16px;">
          <div>
            <span style="font-size: 11px; font-weight: 800; color: #00f5d4; letter-spacing: 2px;">DELULU SATELLITE GPS NAVIGATION</span>
            <h1 style="margin: 2px 0 0; font-size: 20px; font-weight: 900; letter-spacing: 0.5px;">DELULU METROPOLIS TACTICAL MAP</h1>
          </div>
          <div id="mapCoordsBadge" style="background: rgba(0, 245, 212, 0.1); border: 1px solid rgba(0, 245, 212, 0.3); border-radius: 6px; padding: 6px 12px; font-size: 12px; font-weight: 700; color: #00f5d4; font-variant-numeric: tabular-nums;">
            X: 0 | Z: 0
          </div>
        </div>

        <!-- Filter Buttons -->
        <div style="display: flex; gap: 8px; align-items: center;">
          <span style="font-size: 11px; font-weight: 800; color: #94a3b8; margin-right: 4px;">FILTER:</span>
          <button class="map-filter-btn active" data-filter="all" style="padding: 6px 12px; background: #00f5d4; border: none; border-radius: 6px; color: #0a0f16; font-size: 11px; font-weight: 800; cursor: pointer;">ALL</button>
          <button class="map-filter-btn" data-filter="minigames" style="padding: 6px 12px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 6px; color: #ffffff; font-size: 11px; font-weight: 700; cursor: pointer;">MINIGAMES</button>
          <button class="map-filter-btn" data-filter="npcs" style="padding: 6px 12px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 6px; color: #ffffff; font-size: 11px; font-weight: 700; cursor: pointer;">NPCS</button>
          <button class="map-filter-btn" data-filter="services" style="padding: 6px 12px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 6px; color: #ffffff; font-size: 11px; font-weight: 700; cursor: pointer;">SERVICES</button>
        </div>

        <!-- Action / Close -->
        <div style="display: flex; align-items: center; gap: 10px;">
          <button id="mapCenterBtn" title="Center on Player (C)" style="padding: 6px 14px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; color: #ffffff; font-size: 12px; font-weight: 700; cursor: pointer;">📍 CENTER (C)</button>
          <button id="mapClearWpBtn" title="Clear GPS Waypoint" style="padding: 6px 14px; background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4); border-radius: 6px; color: #ef4444; font-size: 12px; font-weight: 700; cursor: pointer;">❌ CLEAR GPS</button>
          <button id="closeFullMapBtn" style="background: none; border: none; color: #94a3b8; font-size: 26px; cursor: pointer; padding: 2px 8px; line-height: 1;">✕</button>
        </div>
      </div>

      <!-- Canvas Container -->
      <div id="mapCanvasContainer" style="flex: 1; position: relative; overflow: hidden; cursor: grab;">
        <canvas id="fullMapCanvas" style="display: block; width: 100%; height: 100%;"></canvas>

        <!-- Hover Tooltip -->
        <div id="mapTooltip" style="position: absolute; display: none; pointer-events: none; background: rgba(12, 17, 24, 0.95); border: 1px solid #00f5d4; border-radius: 8px; padding: 8px 12px; font-size: 12px; z-index: 10; box-shadow: 0 4px 20px rgba(0,0,0,0.8);">
          <div id="tooltipTitle" style="font-weight: 800; color: #00f5d4; margin-bottom: 2px;"></div>
          <div id="tooltipSub" style="color: #94a3b8; font-size: 11px;"></div>
        </div>

        <!-- On-Screen Controls Hint Overlay -->
        <div style="position: absolute; bottom: 18px; left: 24px; pointer-events: none; background: rgba(10, 15, 22, 0.85); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; padding: 10px 14px; font-size: 12px; color: #cbd5e1; display: flex; gap: 14px; align-items: center;">
          <span>🖱️ <b>Left Click</b>: Set GPS Waypoint</span>
          <span>·</span>
          <span>🖐️ <b>Drag</b>: Pan Map</span>
          <span>·</span>
          <span>🔍 <b>Scroll</b>: Zoom In / Out</span>
          <span>·</span>
          <span>⌨️ <b>M / ESC</b>: Close Map</span>
        </div>

        <!-- Zoom Floating Buttons -->
        <div style="position: absolute; bottom: 20px; right: 24px; display: flex; flex-direction: column; gap: 6px;">
          <button id="mapZoomInBtn" style="width: 38px; height: 38px; background: rgba(12, 18, 26, 0.88); border: 1px solid rgba(0, 245, 212, 0.4); border-radius: 8px; color: #00f5d4; font-size: 20px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center;">+</button>
          <button id="mapZoomOutBtn" style="width: 38px; height: 38px; background: rgba(12, 18, 26, 0.88); border: 1px solid rgba(0, 245, 212, 0.4); border-radius: 8px; color: #00f5d4; font-size: 20px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center;">−</button>
        </div>
      </div>
    `;

    document.body.appendChild(this.modal);

    this.canvas = this.modal.querySelector('#fullMapCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.tooltip = this.modal.querySelector('#mapTooltip');
    this.coordsBadge = this.modal.querySelector('#mapCoordsBadge');

    this.setupEventListeners();
  }

  setupEventListeners() {
    const close = () => this.close();
    this.modal.querySelector('#closeFullMapBtn').addEventListener('click', close);

    this.modal.querySelector('#mapCenterBtn').addEventListener('click', () => {
      this.panX = 0;
      this.panY = 0;
      this.zoom = 1.0;
      if (this.audio) this.audio.playUIClick();
    });

    this.modal.querySelector('#mapClearWpBtn').addEventListener('click', () => {
      this.clearCustomWaypoint();
      if (this.audio) this.audio.playUIClick();
    });

    this.modal.querySelector('#mapZoomInBtn').addEventListener('click', () => {
      this.zoom = Math.min(this.maxZoom, this.zoom * 1.25);
    });

    this.modal.querySelector('#mapZoomOutBtn').addEventListener('click', () => {
      this.zoom = Math.max(this.minZoom, this.zoom * 0.8);
    });

    // Filters
    const filterBtns = this.modal.querySelectorAll('.map-filter-btn');
    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        filterBtns.forEach((b) => {
          b.classList.remove('active');
          b.style.background = 'rgba(255,255,255,0.08)';
          b.style.color = '#ffffff';
          b.style.border = '1px solid rgba(255,255,255,0.15)';
        });
        btn.classList.add('active');
        btn.style.background = '#00f5d4';
        btn.style.color = '#0a0f16';
        btn.style.border = 'none';
        this.activeFilter = btn.dataset.filter;
        if (this.audio) this.audio.playUIClick();
      });
    });

    // Canvas Mouse Interaction (Pan, Zoom, Set Waypoint)
    const container = this.modal.querySelector('#mapCanvasContainer');

    container.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.isDragging = true;
        this.dragStartX = e.clientX - this.panX;
        this.dragStartY = e.clientY - this.panY;
        container.style.cursor = 'grabbing';
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.isDragging) {
        this.isDragging = false;
        container.style.cursor = 'grab';
      }
    });

    container.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      if (this.isDragging) {
        this.panX = e.clientX - this.dragStartX;
        this.panY = e.clientY - this.dragStartY;
      }

      // Calculate world coordinates from mouse
      const worldPos = this.canvasToWorld(mouseX, mouseY);
      this.coordsBadge.textContent = `CURSOR: X: ${worldPos.x.toFixed(0)} | Z: ${worldPos.z.toFixed(0)}`;

      // Check hover on markers
      this.checkMarkerHover(mouseX, mouseY);
    });

    container.addEventListener('wheel', (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      const prevZoom = this.zoom;
      this.zoom = THREE.MathUtils.clamp(this.zoom * zoomFactor, this.minZoom, this.maxZoom);

      // Zoom towards mouse cursor
      const rect = this.canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - this.canvas.width / 2 - this.panX;
      const mouseY = e.clientY - rect.top - this.canvas.height / 2 - this.panY;
      const scaleChange = this.zoom / prevZoom;
      this.panX -= mouseX * (scaleChange - 1);
      this.panY -= mouseY * (scaleChange - 1);
    }, { passive: false });

    // Click to place/remove waypoint
    container.addEventListener('click', (e) => {
      // Ignore if user was dragging
      if (Math.hypot(e.clientX - (this.dragStartX + this.panX), e.clientY - (this.dragStartY + this.panY)) > 6) {
        return;
      }

      const rect = this.canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const worldPos = this.canvasToWorld(mouseX, mouseY);

      // Check if clicking near existing custom waypoint to remove it
      if (this.customWaypoint) {
        const wpCanvas = this.worldToCanvas(this.customWaypoint.x, this.customWaypoint.z);
        if (Math.hypot(mouseX - wpCanvas.x, mouseY - wpCanvas.y) < 18) {
          this.clearCustomWaypoint();
          return;
        }
      }

      // Check if clicked an existing POI
      const clickedPoi = this.getMarkerAt(mouseX, mouseY);
      if (clickedPoi) {
        this.setCustomWaypoint(clickedPoi.x, clickedPoi.z, clickedPoi.name);
      } else {
        const dist = getDistrictAt(worldPos.x, worldPos.z);
        this.setCustomWaypoint(worldPos.x, worldPos.z, `Destination (${dist.name})`);
      }
    });

    window.addEventListener('resize', () => {
      if (this.isOpen) this.resizeCanvas();
    });
  }

  resizeCanvas() {
    const rect = this.modal.querySelector('#mapCanvasContainer').getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height;
  }

  open(playerX = 0, playerZ = 0) {
    this.isOpen = true;
    this.modal.style.display = 'flex';
    this.modal.classList.remove('hidden');
    document.exitPointerLock?.();
    this.resizeCanvas();

    // Center on player
    this.centerOn(playerX, playerZ);
    if (this.audio) this.audio.playDialogueOpen();
  }

  close() {
    this.isOpen = false;
    this.modal.style.display = 'none';
    this.modal.classList.add('hidden');
    this.tooltip.style.display = 'none';
    if (this.audio) this.audio.playUIClick();
  }

  centerOn(wx, wz) {
    const baseScale = (Math.min(this.canvas.width, this.canvas.height) * 0.88) / this.worldSize;
    this.panX = -wx * baseScale * this.zoom;
    this.panY = -wz * baseScale * this.zoom;
  }

  worldToCanvas(wx, wz) {
    const baseScale = (Math.min(this.canvas.width, this.canvas.height) * 0.88) / this.worldSize;
    const cx = this.canvas.width / 2 + this.panX + wx * baseScale * this.zoom;
    const cy = this.canvas.height / 2 + this.panY + wz * baseScale * this.zoom;
    return { x: cx, y: cy };
  }

  canvasToWorld(cx, cy) {
    const baseScale = (Math.min(this.canvas.width, this.canvas.height) * 0.88) / this.worldSize;
    const wx = (cx - this.canvas.width / 2 - this.panX) / (baseScale * this.zoom);
    const wz = (cy - this.canvas.height / 2 - this.panY) / (baseScale * this.zoom);
    return { x: wx, z: wz };
  }

  setCustomWaypoint(x, z, name = 'Custom Waypoint') {
    this.customWaypoint = {
      x,
      z,
      name,
      color: '#00f5d4',
      isCustom: true,
    };
    this.update3DBeacon();
    this.showToast(`🎯 GPS Waypoint Set: ${name}`);
    if (this.audio) this.audio.playQuestAccept();
  }

  clearCustomWaypoint() {
    if (!this.customWaypoint) return;
    this.customWaypoint = null;
    this.update3DBeacon();
    this.showToast('GPS Waypoint cleared');
  }

  getActiveWaypoint(deliveryTarget = null) {
    // Delivery target takes mission priority, otherwise player's custom waypoint
    if (deliveryTarget) {
      return {
        ...deliveryTarget,
        color: '#ffb703',
        isDelivery: true,
      };
    }
    return this.customWaypoint;
  }

  init3DBeacon() {
    const group = new THREE.Group();

    // 1. Vertical illuminated light pillar
    const pillarGeom = new THREE.CylinderGeometry(0.25, 0.45, 36, 16);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeom, pillarMat);
    pillar.position.y = 18;
    group.add(pillar);

    // 2. Ground concentric rotating rings
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.1, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0x00f5d4, wireframe: true })
    );
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = 0.12;
    group.add(ring1);

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x00f5d4 })
    );
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 0.14;
    group.add(ring2);

    // 3. Top Floating Marker Diamond
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.0, 0),
      new THREE.MeshBasicMaterial({ color: 0x00f5d4, wireframe: true })
    );
    diamond.position.y = 18;
    group.add(diamond);

    group.visible = false;
    this.scene.add(group);
    this.beaconMesh = group;
  }

  update3DBeacon() {
    if (!this.beaconMesh) return;
    if (this.customWaypoint) {
      this.beaconMesh.position.set(this.customWaypoint.x, 0, this.customWaypoint.z);
      this.beaconMesh.visible = true;
    } else {
      this.beaconMesh.visible = false;
    }
  }

  update(dt, playerX, playerZ, playerYaw, remotePlayers = [], deliveryTarget = null) {
    // Check auto-arrival at custom waypoint
    if (this.customWaypoint) {
      const dist = Math.hypot(playerX - this.customWaypoint.x, playerZ - this.customWaypoint.z);
      if (dist < 5.5) {
        this.showToast(`🎉 Reached Destination: ${this.customWaypoint.name}!`);
        if (this.audio) this.audio.playObjectiveComplete();
        this.clearCustomWaypoint();
      }
    }

    // Animate 3D beacon
    if (this.beaconMesh && this.beaconMesh.visible) {
      this.beaconMesh.rotation.y += dt * 1.5;
    }

    // Render full canvas if currently open
    if (this.isOpen) {
      this.renderCanvas(playerX, playerZ, playerYaw, remotePlayers, deliveryTarget);
    }
  }

  renderCanvas(playerX, playerZ, playerYaw, remotePlayers, deliveryTarget) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // 1. Grid Background
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, w, h);

    // Subtle tactical coordinate grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let gx = 0; gx < w; gx += gridSize) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // 2. District Zones & Boundaries
    for (const [key, dist] of Object.entries(DISTRICT_DEFS)) {
      const b = dist.bounds;
      const p1 = this.worldToCanvas(b.minX, b.minZ);
      const p2 = this.worldToCanvas(b.maxX, b.maxZ);
      const rw = p2.x - p1.x;
      const rh = p2.y - p1.y;

      // Fill with district color tint
      ctx.fillStyle = dist.color + '15';
      ctx.fillRect(p1.x, p1.y, rw, rh);

      // District Border
      ctx.strokeStyle = dist.color + '55';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p1.x, p1.y, rw, rh);

      // District Large Label
      const centerCanvas = this.worldToCanvas(dist.center.x, dist.center.z);
      ctx.fillStyle = dist.color + '66';
      ctx.font = `800 ${Math.max(12, Math.floor(18 * this.zoom))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dist.name.toUpperCase(), centerCanvas.x, centerCanvas.y - 40 * this.zoom);
    }

    // 3. Roads and Avenues
    ctx.strokeStyle = '#273138';
    ctx.lineWidth = Math.max(3, 8 * this.zoom);

    // Central crossing arterial avenues
    const c1 = this.worldToCanvas(-210, 0);
    const c2 = this.worldToCanvas(210, 0);
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.stroke();

    const c3 = this.worldToCanvas(0, -210);
    const c4 = this.worldToCanvas(0, 210);
    ctx.beginPath();
    ctx.moveTo(c3.x, c3.y);
    ctx.lineTo(c4.x, c4.y);
    ctx.stroke();

    // Outer district ring roads
    ctx.lineWidth = Math.max(2, 5 * this.zoom);
    const r1 = this.worldToCanvas(-130, -210);
    const r2 = this.worldToCanvas(-130, 210);
    ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.stroke();

    const r3 = this.worldToCanvas(130, -210);
    const r4 = this.worldToCanvas(130, 210);
    ctx.beginPath(); ctx.moveTo(r3.x, r3.y); ctx.lineTo(r4.x, r4.y); ctx.stroke();

    const r5 = this.worldToCanvas(-210, -130);
    const r6 = this.worldToCanvas(210, -130);
    ctx.beginPath(); ctx.moveTo(r5.x, r5.y); ctx.lineTo(r6.x, r6.y); ctx.stroke();

    const r7 = this.worldToCanvas(-210, 130);
    const r8 = this.worldToCanvas(210, 130);
    ctx.beginPath(); ctx.moveTo(r7.x, r7.y); ctx.lineTo(r8.x, r8.y); ctx.stroke();

    // 4. Emerald Lake Water Feature
    const lakeCenter = this.worldToCanvas(135, 135);
    const lakeRadius = 24 * (this.canvas.width * 0.88 / this.worldSize) * this.zoom;
    ctx.fillStyle = '#1e5f74cc';
    ctx.strokeStyle = '#00f5d488';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lakeCenter.x, lakeCenter.y, Math.max(10, lakeRadius), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. Active Waypoint Trail Line & Marker
    const activeWp = this.getActiveWaypoint(deliveryTarget);
    if (activeWp) {
      const pCanvas = this.worldToCanvas(playerX, playerZ);
      const wpCanvas = this.worldToCanvas(activeWp.x, activeWp.z);

      // Animated dashed GPS routing line
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -Date.now() / 40;
      ctx.strokeStyle = activeWp.color || '#00f5d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pCanvas.x, pCanvas.y);
      ctx.lineTo(wpCanvas.x, wpCanvas.y);
      ctx.stroke();
      ctx.restore();

      // Pulsing destination marker rings
      const pulse = 14 + Math.sin(Date.now() / 150) * 4;
      ctx.strokeStyle = activeWp.color || '#00f5d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wpCanvas.x, wpCanvas.y, pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = activeWp.color || '#00f5d4';
      ctx.beginPath();
      ctx.arc(wpCanvas.x, wpCanvas.y, 6, 0, Math.PI * 2);
      ctx.fill();

      // Distance tag
      const dist = Math.hypot(playerX - activeWp.x, playerZ - activeWp.z);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${activeWp.name} (${dist.toFixed(0)}m)`, wpCanvas.x, wpCanvas.y - pulse - 6);
    }

    // 6. Draw Points of Interest / Minigames / Services
    if (this.activeFilter === 'all' || this.activeFilter === 'minigames' || this.activeFilter === 'services') {
      for (const poi of this.poiLocations) {
        if (this.activeFilter !== 'all' && poi.category !== this.activeFilter) continue;
        const pos = this.worldToCanvas(poi.x, poi.z);

        // Marker background circle
        ctx.fillStyle = poi.color + '33';
        ctx.strokeStyle = poi.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Icon glyph
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(poi.icon, pos.x, pos.y);

        // POI label if zoomed in
        if (this.zoom > 1.25) {
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.fillText(poi.name, pos.x, pos.y + 22);
        }
      }
    }

    // 7. Draw NPCs
    if (this.activeFilter === 'all' || this.activeFilter === 'npcs') {
      for (const npc of this.npcLocations) {
        const pos = this.worldToCanvas(npc.x, npc.z);

        ctx.fillStyle = npc.color + '44';
        ctx.strokeStyle = npc.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(npc.icon, pos.x, pos.y);

        if (this.zoom > 1.35) {
          ctx.fillStyle = npc.color;
          ctx.font = 'bold 10px system-ui, sans-serif';
          ctx.fillText(npc.name, pos.x, pos.y + 19);
        }
      }
    }

    // 8. Draw Remote Players
    for (const rp of remotePlayers) {
      const rPos = this.worldToCanvas(rp.x, rp.z);

      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.arc(rPos.x, rPos.y, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#00f5d466';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rPos.x, rPos.y, 10, 0, Math.PI * 2);
      ctx.stroke();

      // Username tag
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(rp.username || 'Remote Player', rPos.x, rPos.y - 12);
    }

    // 9. Local Player Marker & Directional Cone
    const lp = this.worldToCanvas(playerX, playerZ);
    ctx.save();
    ctx.translate(lp.x, lp.y);

    // Directional viewing cone
    ctx.rotate(playerYaw);
    const coneGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 45 * this.zoom);
    coneGrad.addColorStop(0, 'rgba(255, 0, 127, 0.45)');
    coneGrad.addColorStop(1, 'rgba(255, 0, 127, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 45 * this.zoom, -Math.PI / 4 + Math.PI / 2, Math.PI / 4 + Math.PI / 2);
    ctx.closePath();
    ctx.fill();

    // Player Directional Arrow
    ctx.fillStyle = '#ff007f';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(-7, -8);
    ctx.lineTo(0, -4);
    ctx.lineTo(7, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // "YOU ARE HERE" Tag
    ctx.fillStyle = '#ff007f';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', lp.x, lp.y - 16);
  }

  checkMarkerHover(mx, my) {
    const marker = this.getMarkerAt(mx, my);
    if (marker) {
      this.tooltip.style.display = 'block';
      this.tooltip.style.left = `${mx + 16}px`;
      this.tooltip.style.top = `${my - 12}px`;
      this.tooltip.querySelector('#tooltipTitle').textContent = marker.name;
      this.tooltip.querySelector('#tooltipSub').textContent = `${marker.district} District · Click to set GPS`;
    } else {
      this.tooltip.style.display = 'none';
    }
  }

  getMarkerAt(mx, my) {
    const all = [...this.poiLocations, ...this.npcLocations];
    for (const item of all) {
      if (this.activeFilter !== 'all' && item.category !== this.activeFilter) continue;
      const pos = this.worldToCanvas(item.x, item.z);
      if (Math.hypot(mx - pos.x, my - pos.y) <= 18) {
        return item;
      }
    }
    return null;
  }

  dispose() {
    if (this.beaconMesh) {
      this.scene.remove(this.beaconMesh);
      this.beaconMesh = null;
    }
    if (this.modal && this.modal.parentElement) {
      this.modal.parentElement.removeChild(this.modal);
    }
  }
}
