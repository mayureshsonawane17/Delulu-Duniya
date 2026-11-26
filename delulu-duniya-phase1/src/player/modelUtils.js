import * as THREE from 'three';

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

const ROOT_BONE_PATTERN = /(hips|pelvis)$|(^|[_:.\-])root$/i;

/** Scale to target height, centre on X/Z, put feet on y = 0. Call before parenting. */
export function normalizeModel(model, targetHeight) {
  model.updateMatrixWorld(true);
  _box.setFromObject(model, true); // precise: uses skinned vertex positions
  _box.getSize(_size);
  if (!Number.isFinite(_size.y) || _size.y <= 0.0001) throw new Error('Model has no measurable height');
  model.scale.multiplyScalar(targetHeight / _size.y);
  model.updateMatrixWorld(true);
  _box.setFromObject(model, true);
  _box.getCenter(_center);
  model.position.x -= _center.x;
  model.position.z -= _center.z;
  model.position.y -= _box.min.y;
  model.updateMatrixWorld(true);
}

/** Pin the hips/root X and Z translation to its first frame (keeps vertical bob). */
export function stripRootMotion(clip) {
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const { nodeName } = THREE.PropertyBinding.parseTrackName(track.name);
    if (!ROOT_BONE_PATTERN.test(nodeName)) continue;
    const v = track.values;
    const x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  }
}

export function prepareModelMeshes(model, { clampMetalness }) {
  const materials = new Set();
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = false;
    if (o.isSkinnedMesh) o.frustumCulled = false; // bounds are stale while animating
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (!m) continue;
      if (clampMetalness && m.metalness > 0.6) m.metalness = 0.3;
      materials.add(m);
    }
  });
  return [...materials];
}

/**
 * Map each state to an AnimationClip.
 * Explicit names win, then regex auto-detect (unused clips preferred), then fallbacks.
 */
export function mapClips(clips, config) {
  const { animationNames, autoDetectPatterns, fallbacks } = config;
  const byName = new Map(clips.map((c) => [c.name, c]));
  const used = new Set();
  const result = {};
  const order = ['land', 'sprint', 'fall', 'jump', 'run', 'walk', 'idle'];

  for (const state of order) {
    let clip = null;
    const explicit = animationNames[state];
    if (explicit) {
      clip = byName.get(explicit) || null;
      if (!clip) console.warn(`[character] animationNames.${state} = "${explicit}" not found in GLB.`);
    }
    if (!clip) {
      for (const re of autoDetectPatterns[state] || []) {
        clip = clips.find((c) => !used.has(c) && re.test(c.name)) || clips.find((c) => re.test(c.name)) || null;
        if (clip) break;
      }
    }
    if (clip) used.add(clip);
    result[state] = clip;
  }
  for (const state of order) {
    if (result[state]) continue;
    for (const sub of fallbacks[state] || []) {
      if (result[sub]) { result[state] = result[sub]; break; }
    }
  }
  return result;
}

export function disposeObject3D(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const key in m) {
        const v = m[key];
        if (v && v.isTexture) v.dispose();
      }
      m.dispose();
    }
    if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose();
  });
}
