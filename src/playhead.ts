import { clamp } from './assets';

const MAX_SPEED = 0.8; // Portion of the story per second.
const RESPONSE = 0.135;

export class Playhead {
  position = 0;
  private time?: number;

  reset(position: number) {
    this.position = position;
    this.time = undefined;
  }

  follow(target: number, now: number, immediate = false) {
    if (immediate) {
      this.reset(target);
      return target;
    }
    const dt = clamp((now - (this.time ?? now - 16.7)) / 1000, 0, .045);
    this.time = now;
    const distance = target - this.position;
    if (Math.abs(distance) < .00022) this.position = target;
    else {
      const follow = distance * (1 - Math.exp(-dt / RESPONSE));
      this.position += clamp(follow, -MAX_SPEED * dt, MAX_SPEED * dt);
    }
    return this.position;
  }
}

export function filmWheel(delta: number) {
  const magnitude = Math.abs(delta);
  const gentle = Math.min(magnitude, 54) * .59;
  const extra = Math.min(Math.max(0, magnitude - 54) * .21, 64);
  return Math.sign(delta) * (gentle + extra);
}
