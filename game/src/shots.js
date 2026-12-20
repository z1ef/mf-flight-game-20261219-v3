// Screenshot staging: ?shot=<name> places the real game state at a genuine
// mid-flight moment (positions the flight model itself can reach), then the
// normal renderer and HUD draw it. Used to capture the dossier screenshots:
// the cover frame shows the glider threading a glowing ring inside a
// thermal column with the rival in frame.
import { SCORE } from './config.js';

function placeAtRingApproach(game, ringIndex, back, yOffset) {
  const { course, flight } = game;
  const ring = course.rings[ringIndex];
  flight.x = ring.x - ring.nx * back;
  flight.z = ring.z - ring.nz * back;
  flight.y = ring.y + yOffset;
  flight.heading = Math.atan2(ring.nx, ring.nz);
  flight.pitch = 0.04;
  flight.roll = 0.18;
  flight.speed = 27;
  flight.vy = 2.4;
  flight.nextRing = ringIndex;
  flight.prevRingDist = -back;
  return ring;
}

function placeRival(game, x, y, z, heading, nextRing) {
  const { rival } = game;
  rival.x = x;
  rival.y = y;
  rival.z = z;
  rival.heading = heading;
  rival.roll = -0.3;
  rival.pitch = 0.02;
  rival.speed = 26;
  rival.nextRing = nextRing;
  rival.trail = [];
  for (let i = 6; i >= 1; i--) {
    rival.trail.push({ x: x - Math.sin(heading) * i * 9, y: y + i * 0.4, z: z - Math.cos(heading) * i * 9 });
  }
}

export function stageShot(game, name) {
  const { course, flight } = game;
  game.shotFrozen = true;
  if (name === 'thermal') {
    // The cover: threading ring 4 inside a thermal column, Vera in frame.
    const ring = placeAtRingApproach(game, 3, 118, -2);
    const th = course.thermals[1];
    th.x = ring.x;
    th.z = ring.z;
    th.r = 130;
    th.strength = 5.6;
    flight.inThermal = true;
    flight.vy = 4.6;
    flight.boost = 68;
    flight.ringScore = 3 * SCORE.ring + SCORE.cleanBonus + SCORE.bullseyeBonus;
    flight.climbScore = 412;
    flight.flash = 0.55;
    flight.message = { text: 'CLEAN! +1250', t: 1.6 };
    flight.trail = [];
    for (let i = 8; i >= 1; i--) {
      flight.trail.push({ x: flight.x - ring.nx * i * 7, y: flight.y - i * 0.7, z: flight.z - ring.nz * i * 7 });
    }
    placeRival(game, ring.x + ring.nz * -72 + ring.nx * 96, ring.y + 14, ring.z - ring.nx * -72 + ring.nz * 96, Math.atan2(ring.nx, ring.nz), 3);
    game.time = 47.2;
    game.screen = 'play';
  } else if (name === 'gust') {
    // A gust shoves the glider sideways as Vera overtakes on the right.
    const ring = placeAtRingApproach(game, 6, 210, 10);
    flight.shake = 0.95;
    flight.gustPush = -4.4;
    flight.roll = -0.55;
    flight.boost = 34;
    flight.boosting = true;
    flight.ringScore = 6 * SCORE.ring + 900;
    flight.climbScore = 640;
    flight.vy = -1.8;
    flight.trail = [];
    for (let i = 8; i >= 1; i--) {
      flight.trail.push({ x: flight.x - ring.nx * i * 7, y: flight.y - i * 0.5, z: flight.z - ring.nz * i * 7 });
    }
    placeRival(game, flight.x + ring.nz * 62 + ring.nx * 78, flight.y + 9, flight.z - ring.nx * 62 + ring.nz * 78, Math.atan2(ring.nx, ring.nz), 6);
    game.time = 96.5;
    game.screen = 'play';
  } else if (name === 'finish') {
    game.screen = 'results';
    game.time = 132.4;
    flight.nextRing = course.rings.length;
    flight.finished = true;
    flight.finishTime = 132.4;
    game.result = {
      outcome: 'win',
      headline: 'YOU BEAT VERA!',
      medal: 'GOLD',
      time: 132.4,
      rivalTime: 141.8,
      lines: [
        ['Rings 12/12', 12850],
        ['Thermal climb', 1180],
        ['Finish gate', SCORE.finishBonus],
        ['Beat the rival', SCORE.beatRivalBonus],
        ['Time bonus', 352],
      ],
      total: 17832,
    };
  } else {
    // title: course-select screen over the valley.
    game.screen = 'title';
    game.time = 12;
    const ring = course.rings[2];
    flight.x = ring.x - ring.nx * 300;
    flight.z = ring.z - ring.nz * 300;
    flight.y = ring.y + 60;
    flight.heading = Math.atan2(ring.nx, ring.nz);
    flight.nextRing = 2;
    placeRival(game, ring.x + ring.nz * -120 + ring.nx * 60, ring.y + 22, ring.z - ring.nx * -120 + ring.nz * 60, Math.atan2(ring.nx, ring.nz), 2);
  }
}
