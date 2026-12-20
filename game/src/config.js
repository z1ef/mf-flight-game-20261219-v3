// THERMAL SLALOM II — 12 rings, 3 courses, 1 rival glider.
// Course definitions, flight-model constants and scoring. A glider has no
// engine: altitude is currency, thermals are income, rings are the exam and
// Vera, the rival glider, is the clock you can see.

export const STEP = 1 / 60;
export const RING_COUNT = 12;
export const THERMAL_COUNT = 9;
export const GUST_COUNT = 6;

export const FLIGHT = {
  startAltitude: 240,
  startSpeed: 26, // m/s
  minSpeed: 11,
  maxSpeed: 58,
  stallSpeed: 13.5,
  bestGlideSpeed: 24,
  baseSink: 1.15, // m/s at best glide
  turnRate: 1.05, // rad/s at full bank
  pitchRate: 0.55, // rad/s pitch input response
  maxPitch: 0.5,
  boostAccel: 9, // m/s^2 while boosting
  boostDrain: 26, // meter per second
  boostRechargeThermal: 30, // meter per second inside a thermal
  boostRechargeSlow: 2.2,
  ceiling: 950,
};

export const SCORE = {
  ring: 1000,
  bullseyeBonus: 500,
  cleanBonus: 250,
  edgeBonus: 100,
  nearMiss: 0,
  thermalMetre: 2,
  finishBonus: 1500,
  beatRivalBonus: 2000,
  timeBonusPerSecond: 20,
};

export const COURSES = [
  {
    id: 'golden-vale',
    name: 'Golden Vale',
    tagline: 'Wide rings, fat thermals, a gentle first exam.',
    ringRadius: 27,
    ringSwing: 620,
    courseLength: 6400,
    thermalStrength: [4.2, 6.4],
    gustStrength: 0.55,
    rivalSpeed: 27,
    wallHeight: 240,
    parGold: 285,
    parSilver: 365,
    palette: {
      skyTop: '#2b3a7d', skyMid: '#7a5aa8', skyLow: '#e8875a', horizon: '#ffd9a0',
      farMountain: 'rgba(88,72,140,0.85)', midMountain: 'rgba(70,74,120,0.92)',
      nearHill: '#4d6b4a', fieldA: '#7fa653', fieldB: '#a8b45e', dry: '#c9a45c',
      river: '#5db6d6', sun: '#fff3c4',
    },
  },
  {
    id: 'canyon-dusk',
    name: 'Canyon Dusk',
    tagline: 'Tight rings between red walls. Gusts bite here.',
    ringRadius: 21,
    ringSwing: 520,
    courseLength: 6800,
    thermalStrength: [3.8, 5.8],
    gustStrength: 1.0,
    rivalSpeed: 28.5,
    wallHeight: 420,
    parGold: 300,
    parSilver: 390,
    palette: {
      skyTop: '#33255e', skyMid: '#8a4a7d', skyLow: '#e0653a', horizon: '#ffc98a',
      farMountain: 'rgba(96,58,96,0.88)', midMountain: 'rgba(110,62,70,0.94)',
      nearHill: '#7a4a38', fieldA: '#b0763f', fieldB: '#c98f4e', dry: '#d9a45e',
      river: '#4fa8c8', sun: '#ffe9b0',
    },
  },
  {
    id: 'alpine-dawn',
    name: 'Alpine Dawn',
    tagline: 'High rings, thin air, weak thermals. Vera is quick.',
    ringRadius: 23,
    ringSwing: 700,
    courseLength: 7200,
    thermalStrength: [3.0, 4.8],
    gustStrength: 0.8,
    rivalSpeed: 30,
    wallHeight: 560,
    parGold: 320,
    parSilver: 420,
    palette: {
      skyTop: '#274a8f', skyMid: '#5f8fd0', skyLow: '#f2b879', horizon: '#ffeec9',
      farMountain: 'rgba(120,150,200,0.85)', midMountain: 'rgba(84,110,160,0.92)',
      nearHill: '#5d7d5a', fieldA: '#86b06a', fieldB: '#b5c46e', dry: '#cfb06a',
      river: '#63c2e0', sun: '#fff8dc',
    },
  },
];

export const RIVAL_NAME = 'VERA';

export function medalFor(course, finished, won, time, rings) {
  if (finished && won && time <= course.parGold) return 'GOLD';
  if (finished && time <= course.parSilver) return 'SILVER';
  if (finished || rings >= 8) return 'BRONZE';
  return 'NONE';
}
