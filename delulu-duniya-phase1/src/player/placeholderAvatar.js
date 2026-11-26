import * as THREE from 'three';
import { disposeObject3D } from './modelUtils.js';

/** The original Phase 1 procedural avatar, kept as the fallback when player.glb is unavailable. */
export function createPlaceholderAvatar() {
  const mat = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const jacketMat = mat(0x83bda9, 0.75);
  const skinMat = mat(0xc99a79, 0.9);
  const pantsMat = mat(0x27313c, 0.9);
  const hairMat = mat(0x302b28, 0.85);

  const group = new THREE.Group();
  group.name = 'placeholder-avatar';
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.72, 4, 8), jacketMat);
  torso.position.y = 1.35; torso.castShadow = true; group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), skinMat);
  head.position.y = 2.12; head.castShadow = true; group.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.275, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 2.2; group.add(hair);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.58, 4, 7), pantsMat);
    leg.position.set(side * 0.19, 0.48, 0); leg.castShadow = true; group.add(leg);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.58, 4, 7), jacketMat);
    arm.position.set(side * 0.48, 1.42, 0); arm.rotation.z = side * 0.12; arm.castShadow = true; group.add(arm);
  }

  let phase = 0;
  return {
    object: group,
    materials: [jacketMat, skinMat, pantsMat, hairMat],
    // Tiny stride bob so the fallback still reads as "moving" (the old code bobbed player.y).
    update(dt, { grounded, speed }) {
      if (grounded && speed > 0.3) {
        phase += dt * (6 + speed * 1.2);
        group.position.y = Math.abs(Math.sin(phase)) * 0.05;
      } else {
        group.position.y = 0;
      }
    },
    dispose() { disposeObject3D(group); },
  };
}
