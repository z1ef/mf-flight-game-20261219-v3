// The glider flight model: energy trading through a polar curve, stalls,
// thermal lift, gust shoves, ring-gate judging and the finish arch.
// Fixed-step and deterministic: same seed + same inputs = same flight.
import { FLIGHT, SCORE } from './config.js';
import { groundHeight, gustAt, thermalLiftAt } from './course.js';
import { clamp } from './random.js';

export const EV = {
  RING: 'ring',
  NEAR_MISS: 'near-miss',
  FINISH: 'finish',
  CRASH: 'crash',
  STALL: 'stall',
  THERMAL_IN: 'thermal-in',
  GUST: 'gust',
};

export function newFlight(course) {
  return {
    x: course.start.x, y: course.start.y, z: course.start.z,
    heading: course.start.heading,
    pitch: 0, // + climbs
    roll: 0,
    speed: FLIGHT.startSpeed,
    vy: 0,
    boost: 70,
    boosting: false,
    nextRing: 0,
    ringScore: 0,
    climbScore: 0,
    thermalClimb: 0,
    finished: false,
    finishTime: null,
    crashed: false,
    stalled: false,
    inThermal: false,
    gustPush: 0,
    shake: 0,
    flash: 0, // ring-pass flash timer
    message: null, // { text, t } floating centre message
    prevRingDist: null,
    trail: [],
  };
}

function polarSink(speed) {
  const d = speed - FLIGHT.bestGlideSpeed;
  return FLIGHT.baseSink + d * d * 0.0038;
}

export function stepFlight(f, course, input, time, dt, events) {
  if (f.crashed || f.finished) return;

  // --- controls: bank turns, pitch trades speed for height -------------
  const bankTarget = clamp(input.bank, -1, 1);
  f.roll += (bankTarget * 0.9 - f.roll) * Math.min(1, dt * 6);
  f.heading += Math.sin(f.roll) * FLIGHT.turnRate * dt * clamp(f.speed / 24, 0.5, 1.4);

  const pitchTarget = clamp(input.pitch, -1, 1) * FLIGHT.maxPitch;
  f.pitch += (pitchTarget - f.pitch) * Math.min(1, dt * FLIGHT.pitchRate * 3.2);

  // --- energy: dive buys speed, climb spends it -----------------------
  const gravityAlong = -Math.sin(f.pitch) * 9.81;
  f.speed += gravityAlong * dt * 0.45;
  f.speed -= (f.speed - FLIGHT.bestGlideSpeed) * 0.08 * dt;
  f.boosting = input.boost && f.boost > 1;
  if (f.boosting) {
    f.speed += FLIGHT.boostAccel * dt;
    f.boost = Math.max(0, f.boost - FLIGHT.boostDrain * dt);
  }
  f.speed = clamp(f.speed, FLIGHT.minSpeed, FLIGHT.maxSpeed);

  // --- stall: too slow and the nose drops -----------------------------
  const wasStalled = f.stalled;
  f.stalled = f.speed < FLIGHT.stallSpeed;
  if (f.stalled && !wasStalled) events.push({ type: EV.STALL });
  const effectivePitch = f.stalled ? Math.min(f.pitch, -0.28) : f.pitch;

  // --- vertical: polar sink, thermal lift, pitch climb -----------------
  const { lift, inside } = thermalLiftAt(course, f.x, f.y, f.z);
  const wasInThermal = f.inThermal;
  f.inThermal = lift > 0.4;
  if (f.inThermal && !wasInThermal) events.push({ type: EV.THERMAL_IN, lift });
  if (f.inThermal) {
    f.boost = Math.min(100, f.boost + FLIGHT.boostRechargeThermal * dt);
    const gained = lift * dt;
    f.thermalClimb += gained;
    f.climbScore += gained * SCORE.thermalMetre;
  } else {
    f.boost = Math.min(100, f.boost + FLIGHT.boostRechargeSlow * dt);
  }
  const climbFromPitch = Math.sin(effectivePitch) * f.speed;
  f.vy = climbFromPitch - polarSink(f.speed) + lift;
  if (f.stalled) f.vy -= 4.5;
  f.y += f.vy * dt;
  if (f.y > FLIGHT.ceiling) { f.y = FLIGHT.ceiling; f.vy = Math.min(f.vy, 0); }

  // --- horizontal motion + gusts --------------------------------------
  const { push, active } = gustAt(course, f.x, f.z, time);
  f.gustPush = push;
  if (active && Math.abs(push) > 1.6) {
    if (f.shake < 0.25) events.push({ type: EV.GUST });
    f.shake = Math.min(1, f.shake + dt * 3);
  } else {
    f.shake = Math.max(0, f.shake - dt * 2.2);
  }
  const rightX = Math.cos(f.heading);
  const rightZ = -Math.sin(f.heading);
  f.x += (Math.sin(f.heading) * f.speed + rightX * push) * dt;
  f.z += (Math.cos(f.heading) * f.speed + rightZ * push) * dt;
  f.heading += push * 0.012 * dt * 10;

  // --- trail (visual only, deterministic length) -----------------------
  f.trail.push({ x: f.x, y: f.y, z: f.z });
  if (f.trail.length > 90) f.trail.shift();

  // --- ring gate judging ----------------------------------------------
  if (f.nextRing < course.rings.length) {
    const ring = course.rings[f.nextRing];
    const d = (f.x - ring.x) * ring.nx + (f.z - ring.z) * ring.nz;
    if (f.prevRingDist !== null && f.prevRingDist < 0 && d >= 0) {
      const perp = Math.hypot(
        (f.x - ring.x) - d * ring.nx,
        f.y - ring.y,
        (f.z - ring.z) - d * ring.nz,
      );
      if (perp <= ring.r * 1.15) {
        const frac = perp / ring.r;
        const tier = frac <= 0.3 ? ['BULLSEYE!', SCORE.bullseyeBonus]
          : frac <= 0.7 ? ['CLEAN!', SCORE.cleanBonus]
            : ['EDGE!', SCORE.edgeBonus];
        f.ringScore += SCORE.ring + tier[1];
        f.flash = 1;
        f.message = { text: `${tier[0]} +${SCORE.ring + tier[1]}`, t: 1.6 };
        events.push({ type: EV.RING, index: ring.index, tier: tier[0] });
        f.nextRing++;
        f.prevRingDist = null;
      } else if (perp <= ring.r * 1.5) {
        f.message = { text: 'NEAR MISS — LOOP BACK!', t: 1.8 };
        events.push({ type: EV.NEAR_MISS, index: ring.index });
        f.prevRingDist = d;
      } else {
        f.prevRingDist = d;
      }
    } else {
      f.prevRingDist = d;
    }
  } else {
    // --- finish arch ----------------------------------------------------
    const fin = course.finish;
    const d = (f.x - fin.x) * fin.nx + (f.z - fin.z) * fin.nz;
    if (f.prevRingDist !== null && f.prevRingDist < 0 && d >= 0) {
      const perp = Math.hypot(f.x - fin.x, f.y - fin.y, f.z - fin.z);
      if (perp <= fin.r * 1.6) {
        f.finished = true;
        f.finishTime = time;
        f.flash = 1;
        events.push({ type: EV.FINISH });
      }
    }
    f.prevRingDist = d;
  }

  if (f.flash > 0) f.flash = Math.max(0, f.flash - dt * 1.8);
  if (f.message) {
    f.message.t -= dt;
    if (f.message.t <= 0) f.message = null;
  }

  // --- terrain contact ends the flight ---------------------------------
  const ground = groundHeight(course, f.x, f.z);
  if (f.y <= ground + 1.6) {
    f.y = ground + 1.6;
    f.crashed = true;
    events.push({ type: EV.CRASH, ground });
  }
}

export function nextTarget(f, course) {
  if (f.nextRing < course.rings.length) return course.rings[f.nextRing];
  return course.finish;
}

export function distanceToTarget(f, course) {
  const t = nextTarget(f, course);
  return Math.hypot(f.x - t.x, f.y - t.y, f.z - t.z);
}

export function progressMetres(f, course) {
  // Rough race progress: rings cleared dominate, then distance to next.
  const cleared = f.nextRing * 10000;
  return cleared + Math.max(0, 9000 - distanceToTarget(f, course));
}
