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

export function partitionCharacterMaterials(skinnedMesh) {
  const geo = skinnedMesh.geometry;
  if (!geo || !geo.index || !geo.attributes.position || !geo.attributes.skinIndex) return;
  // If already partitioned into multiple groups, skip
  if (geo.groups && geo.groups.length >= 6) return;

  const pos = geo.attributes.position;
  const skinIdx = geo.attributes.skinIndex;
  const indices = geo.index.array;
  const triangleCount = indices.length / 3;

  const matBuckets = Array.from({ length: 6 }, () => []);

  for (let i = 0; i < triangleCount; i++) {
    const a = indices[i * 3], b = indices[i * 3 + 1], c = indices[i * 3 + 2];
    const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const dominantJoint = skinIdx.getX(a);

    let matId = 0;
    if (dominantJoint === 16 || dominantJoint === 19 || cy < 0.16) {
      matId = 4; // Mat_Sneaker_Upper
    } else if (dominantJoint === 14 || dominantJoint === 15 || dominantJoint === 17 || dominantJoint === 18 || (cy >= 0.16 && cy < 0.88)) {
      matId = 3; // Mat_Cargo_Pants
    } else if (dominantJoint === 9 || dominantJoint === 13 || (Math.abs(cx) > 0.52 && cy < 1.05)) {
      matId = 0; // Mat_Skin (Hands)
    } else if (dominantJoint === 4 || (dominantJoint === 5 && cy < 1.66 && cz < -0.01)) {
      matId = 0; // Mat_Skin (Neck & Face)
    } else if (dominantJoint === 5) {
      matId = 5; // Mat_Hair
    } else if ((cy >= 0.98 && cy <= 1.15 && cz < -0.09) || (cy >= 1.38 && cy <= 1.50 && cz > 0.02) || (cy >= 0.95 && cy <= 1.06 && Math.abs(cx) > 0.44)) {
      matId = 2; // Mat_Hoodie_Accent
    } else {
      matId = 1; // Mat_Hoodie_Main
    }
    matBuckets[matId].push(a, b, c);
  }

  const newIndices = new Uint16Array(indices.length);
  let offset = 0;
  geo.clearGroups();

  for (let m = 0; m < 6; m++) {
    const bucket = matBuckets[m];
    const start = offset;
    for (let k = 0; k < bucket.length; k++) {
      newIndices[offset++] = bucket[k];
    }
    geo.addGroup(start, bucket.length, m);
  }
  geo.setIndex(new THREE.BufferAttribute(newIndices, 1));
  geo.index.needsUpdate = true;

  // Create 6 discrete PBR materials with the design spec colors
  const matSkin = new THREE.MeshStandardMaterial({ name: 'Mat_Skin', color: 0xc99a79, roughness: 0.55 });
  const matHoodie = new THREE.MeshStandardMaterial({ name: 'Mat_Hoodie_Main', color: 0x1a1c24, roughness: 0.82 });
  const matAccent = new THREE.MeshStandardMaterial({ name: 'Mat_Hoodie_Accent', color: 0x0df0d6, roughness: 0.55 });
  const matPants = new THREE.MeshStandardMaterial({ name: 'Mat_Cargo_Pants', color: 0x2e3338, roughness: 0.85 });
  const matSneaker = new THREE.MeshStandardMaterial({ name: 'Mat_Sneaker_Upper', color: 0xf1f1f1, roughness: 0.45 });
  const matHair = new THREE.MeshStandardMaterial({ name: 'Mat_Hair', color: 0x111111, roughness: 0.75 });

  skinnedMesh.material = [matSkin, matHoodie, matAccent, matPants, matSneaker, matHair];
}

export function prepareModelMeshes(model, { clampMetalness }) {
  const materials = new Set();
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = false;
    if (o.isSkinnedMesh) {
      o.frustumCulled = false; // bounds are stale while animating
      partitionCharacterMaterials(o);
    }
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
