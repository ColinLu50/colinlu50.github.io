// Shared continuous 24-hour lighting and pointer state, advanced by the scene loop.
export const skyLooks = ['dawn', 'noon', 'sunset', 'night'];
export const lookHours = { dawn: 6.5, noon: 12.5, sunset: 18.15, night: 22.0 };

const hourStops = [
  { h: 0.0,   w: [0, 0, 0, 1] },
  { h: 4.5,   w: [0, 0, 0, 1] },
  { h: 5.5,   w: [.45, 0, 0, .55] },
  { h: 6.5,   w: [1, 0, 0, 0] },
  { h: 8.5,   w: [.42, .58, 0, 0] },
  { h: 10.5,  w: [0, 1, 0, 0] },
  { h: 14.5,  w: [0, 1, 0, 0] },
  { h: 16.5,  w: [0, .58, .42, 0] },
  { h: 18.15, w: [0, 0, 1, 0] },
  { h: 19.25, w: [0, 0, .42, .58] },
  { h: 20.5,  w: [0, 0, 0, 1] },
  { h: 24.0,  w: [0, 0, 0, 1] }
];

export function normalizeHour(hour) {
  const value = Number(hour);
  if (!Number.isFinite(value)) return 12.5;
  return ((value % 24) + 24) % 24;
}

export function weightsForHour(hour) {
  const h = normalizeHour(hour);
  for (let i = 0; i < hourStops.length - 1; i++) {
    const a = hourStops[i], b = hourStops[i + 1];
    if (h >= a.h && h <= b.h) {
      const span = b.h - a.h || 1;
      const t = (h - a.h) / span;
      const u = t * t * (3 - 2 * t);
      return {
        dawn: a.w[0] + (b.w[0] - a.w[0]) * u,
        noon: a.w[1] + (b.w[1] - a.w[1]) * u,
        sunset: a.w[2] + (b.w[2] - a.w[2]) * u,
        night: a.w[3] + (b.w[3] - a.w[3]) * u
      };
    }
  }
  return { dawn: 0, noon: 0, sunset: 0, night: 1 };
}

export function lookForHour(hour) {
  const w = weightsForHour(hour);
  let best = 'night', max = -1;
  for (const look of skyLooks) {
    if (w[look] > max) { max = w[look]; best = look; }
  }
  return best;
}

export function formatHour(hour) {
  const totalMinutes = Math.round(normalizeHour(hour) * 60) % 1440;
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

export class SkyMotion {
  constructor(look = 'noon') {
    this.weights = { dawn: 0, noon: 0, sunset: 0, night: 0 };
    this.pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.mode = 'look';
    this.hour = lookHours[look] ?? 12.5;
    this.targetHour = this.hour;
    this.select(look, true);
  }
  select(look, immediate = false) {
    if (!skyLooks.includes(look)) return;
    this.mode = 'look';
    this.look = look;
    this.targetHour = lookHours[look];
    this.transitioning = this.weights[look] !== 1;
    if (immediate) this.finish();
  }
  setHour(hour, immediate = false, { shortestPath = false } = {}) {
    const target = normalizeHour(hour);
    this.mode = 'hour';
    if (immediate) {
      this.hour = this.targetHour = target;
      this.weights = weightsForHour(target);
      this.look = lookForHour(target);
      this.transitioning = false;
      return;
    }
    const current = normalizeHour(this.hour);
    this.hour = current;
    if (shortestPath) {
      let delta = ((target - current + 36) % 24) - 12;
      this.targetHour = current + delta;
    } else {
      this.targetHour = target;
    }
    this.transitioning = Math.abs(this.targetHour - this.hour) > 1e-4;
    if (!this.transitioning) this.finish();
  }
  finish() {
    if (this.mode === 'hour') {
      const h = normalizeHour(this.targetHour);
      this.hour = this.targetHour = h;
      this.weights = weightsForHour(h);
      this.look = lookForHour(h);
      this.transitioning = false;
      return;
    }
    for (const look of skyLooks) this.weights[look] = +(look === this.look);
    this.hour = this.targetHour = lookHours[this.look] ?? 12.5;
    this.transitioning = false;
  }
  move(x, y) {
    this.pointer.targetX = Math.max(-1, Math.min(1, x)) * -14;
    this.pointer.targetY = Math.max(-1, Math.min(1, y)) * -9;
  }
  release(immediate = false) {
    this.pointer.targetX = this.pointer.targetY = 0;
    if (immediate) this.pointer.x = this.pointer.y = 0;
  }
  step(dt) {
    const lightingChanged = this.transitioning && dt > 0;
    if (lightingChanged) {
      if (this.mode === 'hour') {
        const blend = 1 - Math.exp(-5.4 * dt);
        this.hour += (this.targetHour - this.hour) * blend;
        if (Math.abs(this.targetHour - this.hour) < .002) {
          this.finish();
        } else {
          const h = normalizeHour(this.hour);
          this.weights = weightsForHour(h);
          this.look = lookForHour(h);
        }
      } else {
        const blend = 1 - Math.exp(-3 * dt);
        for (const look of skyLooks) {
          this.weights[look] += (+(look === this.look) - this.weights[look]) * blend;
        }
        if (1 - this.weights[this.look] < .002) this.finish();
      }
    }
    const follow = 1 - Math.exp(-3.8 * dt);
    this.pointer.x += (this.pointer.targetX - this.pointer.x) * follow;
    this.pointer.y += (this.pointer.targetY - this.pointer.y) * follow;
    return lightingChanged;
  }
}
