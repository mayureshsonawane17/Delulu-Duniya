// All tunable values for the Phase 2 character + animation system live here.

const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';

export const CHARACTER_CONFIG = {
  modelUrl: `${BASE}assets/characters/player.glb`,

  // Model is scaled so its height matches this (metres). Feet are snapped to y = 0.
  targetHeight: 1.8,

  // glTF characters face +Z. If your model faces the other way, set Math.PI.
  modelYawOffset: 0,

  // Remove horizontal root motion (Mixamo-style hips drift) so clips play "in place"
  // and the game's own movement code stays the only thing that moves the player.
  stripRootMotion: true,

  // Without an environment map, highly metallic PBR materials render almost black.
  clampMetalness: true,

  // ANIMATION NAME MAPPING.
  // Put the exact clip name from your GLB here to override auto-detection, e.g.
  //   walk: 'Armature|Walking'
  // Leave null to auto-detect by name (see autoDetectPatterns).
  animationNames: {
    idle: null,
    walk: null,
    run: null,
    sprint: null,
    jump: null,
    fall: null,
    land: null,
  },

  // Case-insensitive patterns used when a name above is null. First clip that matches wins.
  autoDetectPatterns: {
    land:   [/land/i],
    sprint: [/sprint/i, /fast.?run/i],
    fall:   [/fall/i, /in.?air/i, /airborne/i, /drop/i],
    jump:   [/jump/i, /leap/i, /hop/i],
    run:    [/run/i, /jog/i],
    walk:   [/walk/i],
    idle:   [/idle/i, /stand/i, /breath/i, /rest/i],
  },

  // If a state has no clip, use the first available substitute (null = state is skipped).
  fallbacks: {
    sprint: ['run', 'walk'],
    run: ['walk', 'sprint'],
    walk: ['run', 'sprint'],
    jump: ['fall'],
    fall: ['jump'],
    land: [],
    idle: [],
  },

  // Crossfade durations (seconds) when ENTERING a state.
  fades: {
    idle: 0.22,
    walk: 0.2,
    run: 0.2,
    sprint: 0.18,
    jump: 0.1,
    fall: 0.18,
    land: 0.08,
  },

  // Horizontal speed (m/s) thresholds between gaits, plus hysteresis to stop flicker.
  thresholds: {
    idleToWalk: 0.3,
    walkToRun: 3.6,
    runToSprint: 7.0,
    hysteresis: 0.25,
  },

  // Speed (m/s) at which each locomotion clip looks right at timeScale 1.
  // Tune these to your clips to remove foot sliding.
  referenceSpeeds: { walk: 2.2, run: 4.8, sprint: 8.0 },
  timeScaleLimits: { min: 0.6, max: 1.6 },
  timeScaleSmoothing: 10,

  // Vertical velocity (m/s) deadzone around the jump apex, so jump -> fall does not flicker.
  airVelocityDeadzone: 0.5,

  landing: {
    minAirTime: 0.25,        // shorter hops do not trigger a landing animation
    maxDuration: 0.5,        // landing clip is sped up to fit this
    moveCancelAfter: 0.14,   // moving input can interrupt landing after this long
  },
};

// Movement tuning used by src/main.js (speeds match the original Phase 1 values).
export const MOVEMENT_CONFIG = {
  runSpeed: 5.2,
  sprintSpeed: 9.0,
  startSpeed: 1.8,      // speed the instant you press a move key (so you ramp walk -> run)
  acceleration: 9.0,    // m/s^2 while speeding up
  sprintRelease: 30.0,  // m/s^2 slowing from sprint to run
  turnSharpness: 12,    // facing smoothing
};
