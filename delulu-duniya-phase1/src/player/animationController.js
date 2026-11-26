import { LoopOnce, LoopRepeat, MathUtils } from 'three';

const GAITS = ['idle', 'walk', 'run', 'sprint'];
const LOOPING = new Set(['idle', 'walk', 'run', 'sprint', 'fall']);
const LOCOMOTION = new Set(['walk', 'run', 'sprint']);

/**
 * Animation state machine: idle / walk / run / sprint / jump / fall / land.
 * Exactly one state is active; transitions crossfade. No per-frame allocations.
 *
 * update(dt, { grounded, velocityY, speed }) — speed is horizontal m/s actually moved.
 */
export class AnimationController {
  /**
   * @param {THREE.AnimationMixer} mixer
   * @param {Record<string, THREE.AnimationClip|null>} clipMap state -> clip (may share clips)
   * @param {object} config CHARACTER_CONFIG
   */
  constructor(mixer, clipMap, config) {
    this.mixer = mixer;
    this.cfg = config;
    this.state = null;
    this.gait = 'idle';
    this.airborne = false;
    this.airTime = 0;
    this.landTimer = 0;
    this.landElapsed = 0;
    this.timeScale = 1;
    this.current = null;
    this.actions = new Map();
    this._byClip = new Map();

    for (const state of ['idle', 'walk', 'run', 'sprint', 'jump', 'fall', 'land']) {
      const clip = clipMap[state];
      if (!clip) { this.actions.set(state, null); continue; }
      let action = this._byClip.get(clip);
      if (!action) {
        action = mixer.clipAction(clip);
        this._byClip.set(clip, action);
      }
      this.actions.set(state, action);
    }
    this.landClipDuration = this.actions.get('land')?.getClip().duration ?? 0;
    this._enter('idle');
  }

  hasState(state) { return !!this.actions.get(state); }

  update(dt, input) {
    const { grounded, velocityY, speed } = input;
    this._updateGait(speed);

    let next;
    if (!grounded) {
      if (!this.airborne) { this.airborne = true; this.airTime = 0; }
      this.airTime += dt;
      this.landTimer = 0;
      const dz = this.cfg.airVelocityDeadzone;
      if (velocityY > dz) next = 'jump';
      else if (velocityY < -dz) next = 'fall';
      else next = this.state === 'jump' || this.state === 'fall' ? this.state : 'fall';
    } else {
      if (this.airborne) {
        this.airborne = false;
        const L = this.cfg.landing;
        if (this.airTime >= L.minAirTime && this.hasState('land')) {
          this.landTimer = Math.min(this.landClipDuration, L.maxDuration);
          this.landElapsed = 0;
        }
        this.airTime = 0;
      }
      if (this.landTimer > 0) {
        this.landElapsed += dt;
        this.landTimer -= dt;
        if (this.gait !== 'idle' && this.landElapsed >= this.cfg.landing.moveCancelAfter) this.landTimer = 0;
      }
      next = this.landTimer > 0 ? 'land' : this.gait;
    }

    this._enter(next);
    this._updateTimeScale(dt, speed);
    this.mixer.update(dt);
  }

  _updateGait(speed) {
    const t = this.cfg.thresholds;
    const limits = [t.idleToWalk, t.walkToRun, t.runToSprint];
    const h = t.hysteresis;
    let i = GAITS.indexOf(this.gait);
    while (i < 3 && speed > limits[i] + h) i++;
    while (i > 0 && speed < limits[i - 1] - h) i--;
    this.gait = GAITS[i];
  }

  _enter(state) {
    if (state === this.state) return;
    const next = this.actions.get(state);
    const prev = this.current;
    const prevState = this.state;
    this.state = state;
    if (!next) return; // no clip for this state: keep the current one playing (never drop to T-pose)
    if (next === prev) { this._configure(next, state); return; }

    this._configure(next, state);
    next.reset();
    if (prev && LOCOMOTION.has(prevState) && LOCOMOTION.has(state)) {
      // Keep the footfall phase so walk <-> run <-> sprint does not pop.
      const pd = prev.getClip().duration, nd = next.getClip().duration;
      if (pd > 0 && nd > 0) next.time = ((prev.time % pd) / pd) * nd;
    }
    const fade = this.cfg.fades[state] ?? 0.2;
    next.fadeIn(fade).play();
    if (prev) prev.fadeOut(fade);
    this.current = next;
    this.timeScale = LOCOMOTION.has(state) ? next.timeScale : 1;
  }

  _configure(action, state) {
    if (LOOPING.has(state)) {
      action.setLoop(LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    action.enabled = true;
    action.setEffectiveWeight(1);
    if (state === 'land') {
      const target = Math.min(this.landClipDuration, this.cfg.landing.maxDuration);
      action.setEffectiveTimeScale(target > 0 ? this.landClipDuration / target : 1);
    } else if (!LOCOMOTION.has(state)) {
      action.setEffectiveTimeScale(1);
    }
  }

  _updateTimeScale(dt, speed) {
    if (!LOCOMOTION.has(this.state) || !this.current) return;
    const { min, max } = this.cfg.timeScaleLimits;
    const target = MathUtils.clamp(speed / this.cfg.referenceSpeeds[this.state], min, max);
    this.timeScale += (target - this.timeScale) * (1 - Math.exp(-this.cfg.timeScaleSmoothing * dt));
    this.current.setEffectiveTimeScale(this.timeScale);
  }

  dispose() {
    this.mixer.stopAllAction();
    for (const [clip] of this._byClip) this.mixer.uncacheClip(clip);
    this.actions.clear();
    this._byClip.clear();
    this.current = null;
  }
}
