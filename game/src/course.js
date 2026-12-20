// Seeded course generation: the valley terrain, 12 ring gates in order,
// 9 thermal columns, 6 gust fronts, trees, clouds and the finish arch.
// The same seed and course index always build the same course.
import { COURSES, GUST_COUNT, RING_COUNT, THERMAL_COUNT } from './config.js';
import { hash2, makeRng, rngRange, smoothstep } from './random.js';

export function riverX(course, z) {
  return 200 * Math.sin(z * 0.00085 + course.riverPhase) + 90 * Math.sin(z * 0.0021 + course.riverPhase * 2);
}

export function groundHeight(course, x, z) {
  const ax = Math.abs(x);
  const wall = smoothstep(750, 2300, ax) * course.def.wallHeight;
  const ridge = wall * (0.55 + 0.45 * Math.sin(z * 0.0016 + course.ridgePhase + ax * 0.0011));
  const rolling = 7 * Math.sin(x * 0.004 + course.ridgePhase) * Math.cos(z * 0.003) + 4 * Math.sin(z * 0.011 + x * 0.002);
  const valley = 10 + rolling * (1 - smoothstep(500, 1100, ax));
  const riverDip = -4 * (1 - smoothstep(0, 90, Math.abs(x - riverX(course, z))));
  return valley + ridge + riverDip;
}

export function buildCourse(seed, courseIndex) {
  const def = COURSES[courseIndex];
  const rng = makeRng(seed * 7919 + courseIndex * 104729 + 13);
  const course = {
    def,
    index: courseIndex,
    seed,
    riverPhase: rngRange(rng, 0, Math.PI * 2),
    ridgePhase: rngRange(rng, 0, Math.PI * 2),
    mountainPhases: [rngRange(rng, 0, 9), rngRange(rng, 0, 9), rngRange(rng, 0, 9), rngRange(rng, 0, 9)],
    rings: [],
    thermals: [],
    gusts: [],
    trees: [],
    clouds: [],
    start: { x: 0, y: 240, z: 0, heading: 0 },
    finish: null,
  };

  // Rings: a winding slalom line down the valley, alternating swings.
  let prevX = 0;
  for (let i = 0; i < RING_COUNT; i++) {
    const t = (i + 1) / (RING_COUNT + 0.6);
    const z = 520 + t * (def.courseLength - 900);
    const swing = Math.sin(i * 1.35 + course.ridgePhase) * def.ringSwing;
    const x = Math.max(-780, Math.min(780, swing + rngRange(rng, -130, 130)));
    const y = 120 + 150 * (0.5 + 0.5 * Math.sin(i * 0.9 + course.riverPhase)) + rngRange(rng, -25, 40);
    const dx = x - prevX;
    const dz = z - (i === 0 ? 0 : course.rings[i - 1].z);
    const len = Math.hypot(dx, dz) || 1;
    course.rings.push({
      index: i, x, y, z,
      nx: dx / len, nz: dz / len, // course-direction normal (xz)
      r: def.ringRadius,
    });
    prevX = x;
  }
  const last = course.rings[RING_COUNT - 1];
  course.finish = { x: last.x * 0.4, y: 120, z: last.z + 620, nx: 0, nz: 1, r: 34 };

  // Thermals sit near the ring line so the fast line and the lift line argue.
  for (let i = 0; i < THERMAL_COUNT; i++) {
    const near = course.rings[Math.min(RING_COUNT - 1, Math.floor((i / THERMAL_COUNT) * RING_COUNT))];
    course.thermals.push({
      x: near.x + rngRange(rng, -170, 170),
      z: near.z + rngRange(rng, -220, 220),
      r: rngRange(rng, 95, 150),
      strength: rngRange(rng, def.thermalStrength[0], def.thermalStrength[1]),
      top: rngRange(rng, 560, 760),
      phase: rngRange(rng, 0, Math.PI * 2),
    });
  }

  // Gust fronts: seeded crosswind cells that shove the glider off line.
  for (let i = 0; i < GUST_COUNT; i++) {
    const near = course.rings[Math.floor(rng() * RING_COUNT)];
    course.gusts.push({
      x: near.x + rngRange(rng, -160, 160),
      z: near.z + rngRange(rng, -240, 240),
      r: rngRange(rng, 200, 300),
      dir: rng() < 0.5 ? -1 : 1,
      strength: rngRange(rng, 3.2, 5.6) * def.gustStrength,
      phase: rngRange(rng, 0, Math.PI * 2),
    });
  }

  // Trees and clouds: seeded scatter, drawn as billboards.
  for (let i = 0; i < 420; i++) {
    const z = rngRange(rng, -200, def.courseLength + 600);
    const x = rngRange(rng, -1600, 1600);
    if (Math.abs(x - riverX(course, z)) < 60) continue;
    course.trees.push({ x, z, h: rngRange(rng, 9, 20), tone: rng() });
  }
  for (let i = 0; i < 26; i++) {
    course.clouds.push({
      x: rngRange(rng, -2400, 2400),
      y: rngRange(rng, 620, 980),
      z: rngRange(rng, -400, def.courseLength + 1200),
      w: rngRange(rng, 260, 560),
      drift: rngRange(rng, 2, 6),
      puff: rng(),
    });
  }
  return course;
}

export function fieldTone(course, x, z) {
  const cell = hash2(Math.floor(x / 150), Math.floor(z / 150));
  if (Math.abs(x - riverX(course, z)) < 46) return 'river';
  if (cell < 0.42) return 'fieldA';
  if (cell < 0.78) return 'fieldB';
  return 'dry';
}

export function thermalLiftAt(course, x, y, z) {
  let lift = 0;
  let inside = null;
  for (const th of course.thermals) {
    if (y > th.top) continue;
    const d = Math.hypot(x - th.x, z - th.z);
    if (d < th.r) {
      const f = 1 - (d / th.r) * (d / th.r);
      const l = th.strength * f;
      if (l > lift) { lift = l; inside = th; }
    }
  }
  return { lift, inside };
}

export function gustAt(course, x, z, time) {
  let push = 0;
  let active = null;
  for (const g of course.gusts) {
    const d = Math.hypot(x - g.x, z - g.z);
    if (d < g.r) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 1.7 + g.phase);
      const f = (1 - d / g.r) * pulse * g.strength;
      if (Math.abs(f) > Math.abs(push)) { push = f * g.dir; active = g; }
    }
  }
  return { push, active };
}
