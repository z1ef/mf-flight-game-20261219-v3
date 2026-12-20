// Vera, the rival glider: she flies the same ring line with a seeded
// skill wobble and gentle rubber-banding, so the race stays alive without
// ever feeling scripted. Her progress is what the HUD gap bar reports.
import { RIVAL_NAME } from './config.js';
import { thermalLiftAt } from './course.js';
import { clamp, makeRng } from './random.js';

export function newRival(course) {
  const rng = makeRng(course.seed * 31 + course.index * 977 + 5);
  return {
    name: RIVAL_NAME,
    x: course.start.x + 55,
    y: course.start.y + 14,
    z: course.start.z - 30,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: course.def.rivalSpeed,
    vy: 0,
    nextRing: 0,
    finished: false,
    finishTime: null,
    wobblePhase: rng() * Math.PI * 2,
    wobbleAmp: 18 + rng() * 26,
    trail: [],
  };
}

function steerToward(r, tx, ty, tz, dt, turnRate) {
  const dx = tx - r.x;
  const dz = tz - r.z;
  const desired = Math.atan2(dx, dz);
  let diff = desired - r.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = clamp(diff, -turnRate * dt, turnRate * dt);
  r.heading += turn;
  r.roll += (clamp(diff * 1.4, -0.95, 0.95) - r.roll) * Math.min(1, dt * 4);
  const dist = Math.hypot(dx, dz) || 1;
  const climbWanted = clamp((ty - r.y) / Math.max(60, dist), -0.35, 0.35);
  r.pitch += (climbWanted - r.pitch) * Math.min(1, dt * 2.5);
}

export function stepRival(r, course, playerProgress, time, dt) {
  if (r.finished) return;
  const target = r.nextRing < course.rings.length ? course.rings[r.nextRing] : course.finish;
  // Seeded wobble: Vera's line breathes around the perfect line.
  const wob = Math.sin(time * 0.35 + r.wobblePhase) * r.wobbleAmp;
  steerToward(r, target.x + wob * target.nz, target.y + Math.sin(time * 0.5 + r.wobblePhase) * 9, target.z - wob * target.nx, dt, 0.62);

  // Rubber-band gently around the player's progress.
  const myProgress = r.nextRing * 10000 + Math.max(0, 9000 - Math.hypot(r.x - target.x, r.y - target.y, r.z - target.z));
  const gap = playerProgress - myProgress;
  const band = clamp(gap / 2600, -0.07, 0.09);
  const speedTarget = course.def.rivalSpeed * (1 + band) * (1 + 0.05 * Math.sin(time * 0.22 + r.wobblePhase));
  r.speed += (speedTarget - r.speed) * Math.min(1, dt * 0.8);

  const { lift } = thermalLiftAt(course, r.x, r.y, r.z);
  r.vy = Math.sin(r.pitch) * r.speed - 1.3 + lift * 0.85;
  r.x += Math.sin(r.heading) * r.speed * dt;
  r.z += Math.cos(r.heading) * r.speed * dt;
  r.y += r.vy * dt;
  r.y = clamp(r.y, 60, 880);

  r.trail.push({ x: r.x, y: r.y, z: r.z });
  if (r.trail.length > 70) r.trail.shift();

  const d = Math.hypot(r.x - target.x, r.y - target.y, r.z - target.z);
  if (d < target.r * 1.25) {
    if (r.nextRing < course.rings.length) r.nextRing++;
    else { r.finished = true; r.finishTime = time; }
  }
}

export function rivalProgress(r, course) {
  const target = r.nextRing < course.rings.length ? course.rings[r.nextRing] : course.finish;
  return r.nextRing * 10000 + Math.max(0, 9000 - Math.hypot(r.x - target.x, r.y - target.y, r.z - target.z));
}
