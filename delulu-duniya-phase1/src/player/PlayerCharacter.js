import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CHARACTER_CONFIG } from './config.js';
import { AnimationController } from './animationController.js';
import { createPlaceholderAvatar } from './placeholderAvatar.js';
import { disposeObject3D, mapClips, normalizeModel, prepareModelMeshes, stripRootMotion } from './modelUtils.js';

class MissingAssetError extends Error {}

/**
 * Owns the visual character. `root` is the existing physics group (position + yaw are driven by main.js).
 * Hierarchy:  root -> pivot (model yaw offset) -> placeholder | glb model
 *
 * The placeholder is shown immediately, then swapped for the GLB once it loads.
 * If loading fails the placeholder simply stays and the game keeps running.
 */
export class PlayerCharacter {
  /**
   * @param {THREE.Object3D} root
   * @param {{ onStatus?: (s: {phase: 'loading'|'ready'|'fallback', progress: number|null, message?: string}) => void, config?: object }} [opts]
   */
  constructor(root, opts = {}) {
    this.root = root;
    this.config = opts.config || CHARACTER_CONFIG;
    this.onStatus = opts.onStatus || (() => {});
    this.pivot = new THREE.Group();
    this.pivot.name = 'character-pivot';
    this.pivot.rotation.y = this.config.modelYawOffset;
    root.add(this.pivot);

    this.placeholder = createPlaceholderAvatar();
    this.pivot.add(this.placeholder.object);
    this.materials = [...this.placeholder.materials];

    this.model = null;
    this.mixer = null;
    this.controller = null;
    this.firstPerson = false;
    this.disposed = false;
    this.source = 'placeholder';
  }

  get state() { return this.controller ? this.controller.state : this.source; }

  async load() {
    const cfg = this.config;
    this.onStatus({ phase: 'loading', progress: null });
    try {
      await this._checkAssetExists(cfg.modelUrl);
      const gltf = await new GLTFLoader().loadAsync(cfg.modelUrl, (e) => {
        this.onStatus({ phase: 'loading', progress: e.lengthComputable && e.total ? e.loaded / e.total : null });
      });
      if (this.disposed) { disposeObject3D(gltf.scene); return 'disposed'; }
      this._installModel(gltf);
      this.onStatus({ phase: 'ready', progress: 1 });
      return 'glb';
    } catch (err) {
      if (this.disposed) return 'disposed';
      const missing = err instanceof MissingAssetError;
      console.warn(`[character] ${missing ? 'player.glb not found' : 'failed to load player.glb'} — using placeholder avatar.`, missing ? '' : err);
      this.onStatus({
        phase: 'fallback',
        progress: null,
        message: missing ? 'Character model not found — using placeholder' : 'Character model failed to load — using placeholder',
      });
      return 'placeholder';
    }
  }

  // Vite answers unknown paths with index.html (HTTP 200), so check the content type too.
  async _checkAssetExists(url) {
    let res;
    try { res = await fetch(url, { method: 'HEAD' }); } catch { return; } // network oddity: let the loader try
    const type = res.headers.get('content-type') || '';
    if (!res.ok || type.includes('text/html')) throw new MissingAssetError(url);
  }

  _installModel(gltf) {
    const cfg = this.config;
    const model = gltf.scene;
    normalizeModel(model, cfg.targetHeight);
    const materials = prepareModelMeshes(model, cfg);

    const clips = gltf.animations || [];
    if (cfg.stripRootMotion) clips.forEach(stripRootMotion);

    // Swap placeholder -> model only once everything above succeeded.
    this.pivot.remove(this.placeholder.object);
    this.placeholder.dispose();
    this.placeholder = null;
    this.pivot.add(model);
    this.model = model;
    this.materials = materials;
    this.source = 'glb';
    this.setFirstPersonView(this.firstPerson);
    if (this.customization) this.setCustomization(this.customization);

    if (clips.length === 0) {
      console.warn('[character] player.glb has no animations; the model will not animate.');
      return;
    }
    const clipMap = mapClips(clips, cfg);
    console.info('[character] GLB clips:', clips.map((c) => c.name));
    console.info('[character] state -> clip:', Object.fromEntries(Object.entries(clipMap).map(([k, v]) => [k, v ? v.name : null])));
    const missing = Object.keys(clipMap).filter((k) => !clipMap[k]);
    if (missing.length) console.warn(`[character] No clip for: ${missing.join(', ')}. Set CHARACTER_CONFIG.animationNames in src/player/config.js.`);

    this.mixer = new THREE.AnimationMixer(model);
    this.controller = new AnimationController(this.mixer, clipMap, cfg);
    this.clips = clips;
    this.clipMap = clipMap;
  }

  getBaseAsset() {
    return {
      model: this.model,
      clips: this.clips,
      clipMap: this.clipMap,
      config: this.config,
    };
  }

  update(dt, input) {
    if (this.controller) this.controller.update(dt, input);
    else if (this.placeholder) this.placeholder.update(dt, input);
  }

  /**
   * First-person: stop drawing the body to the camera but keep it casting its shadow.
   * (colorWrite/depthWrite are plain GL state flags, so no shader recompiles.)
   */
  setFirstPersonView(on) {
    this.firstPerson = on;
    for (const m of this.materials) {
      m.colorWrite = !on;
      m.depthWrite = !on;
    }
  }

  /**
   * Apply outfit and appearance customization to character materials.
   * @param {{ hoodieColor?: string|number, accentColor?: string|number, pantsColor?: string|number, sneakerColor?: string|number, hairColor?: string|number, skinColor?: string|number }} options
   */
  setCustomization(options = {}) {
    this.customization = { ...(this.customization || {}), ...options };
    if (!this.model) return;
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m || !m.color) continue;
        const name = (m.name || '').toLowerCase();
        if (options.hoodieColor != null && (name.includes('hoodie_main') || name.includes('hoodie'))) m.color.set(options.hoodieColor);
        if (options.accentColor != null && (name.includes('accent') || name.includes('hoodie_accent'))) m.color.set(options.accentColor);
        if (options.pantsColor != null && name.includes('pants')) m.color.set(options.pantsColor);
        if (options.sneakerColor != null && name.includes('sneaker_upper')) m.color.set(options.sneakerColor);
        if (options.hairColor != null && name.includes('hair')) m.color.set(options.hairColor);
        if (options.skinColor != null && name.includes('skin')) m.color.set(options.skinColor);
      }
    });
  }

  dispose() {
    this.disposed = true;
    if (this.controller) { this.controller.dispose(); this.controller = null; }
    if (this.mixer && this.model) this.mixer.uncacheRoot(this.model);
    this.mixer = null;
    if (this.model) { this.pivot.remove(this.model); disposeObject3D(this.model); this.model = null; }
    if (this.placeholder) { this.pivot.remove(this.placeholder.object); this.placeholder.dispose(); this.placeholder = null; }
    this.root.remove(this.pivot);
  }
}
