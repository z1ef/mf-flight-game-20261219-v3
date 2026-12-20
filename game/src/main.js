// THERMAL SLALOM II — 12 rings, 3 courses, 1 rival glider.
// A glider has no engine: thermals are the only way up. Dive to buy speed,
// climb to spend it, ride the golden columns of rising air to refill boost,
// thread the 12 glowing rings in order, and beat Vera, the rival glider
// flying the same line. Three courses — Golden Vale, Canyon Dusk, Alpine
// Dawn — each seeded, each with its own par and medal table. Fixed-step
// simulation, procedural audio, keyboard + mouse.
import { COURSES, RING_COUNT, SCORE, STEP, medalFor } from './config.js';
import { buildCourse } from './course.js';
import { EV, newFlight, progressMetres, stepFlight } from './flight.js';
import { newRival, stepRival } from './rival.js';
import { createInput } from './input.js';
import { drawNextRingArrow, drawScene } from './render.js';
import { drawHud } from './hud.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { formatClock } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');

const game = {
  screen: 'title', // title | play | pause | results
  courseIndex: 0,
  course: null,
  flight: null,
  rival: null,
  time: 0,
  result: null,
  best: loadBest(),
  shotFrozen: false,
};

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem('thermal-slalom-ii-best') || '{}');
  } catch {
    return {};
  }
}

function saveBest() {
  try {
    localStorage.setItem('thermal-slalom-ii-best', JSON.stringify(game.best));
  } catch {
    // storage unavailable: best scores simply do not persist
  }
}

function resetGame(courseIndex) {
  game.courseIndex = courseIndex;
  game.course = buildCourse(seed, courseIndex);
  game.flight = newFlight(game.course);
  game.rival = newRival(game.course);
  game.time = 0;
  game.result = null;
}

function finishFlight(outcome) {
  const f = game.flight;
  const course = game.course;
  const rival = game.rival;
  const won = outcome === 'finish' && (!rival.finished || game.time < rival.finishTime);
  const lines = [];
  lines.push([`Rings ${f.nextRing}/${RING_COUNT}`, Math.round(f.ringScore)]);
  lines.push(['Thermal climb', Math.round(f.climbScore)]);
  if (f.finished) lines.push(['Finish gate', SCORE.finishBonus]);
  if (won) lines.push(['Beat the rival', SCORE.beatRivalBonus]);
  let timeBonus = 0;
  if (f.finished) {
    timeBonus = Math.max(0, Math.round((course.def.parSilver - game.time) * SCORE.timeBonusPerSecond));
    if (timeBonus > 0) lines.push(['Time bonus', timeBonus]);
  }
  const total = lines.reduce((s, [, v]) => s + v, 0);
  const medal = medalFor(course.def, f.finished, won, game.time, f.nextRing);
  game.result = {
    outcome: f.crashed ? 'crash' : won ? 'win' : 'finish',
    headline: f.crashed ? 'OUTLANDED' : won ? 'YOU BEAT VERA!' : f.finished ? 'VERA TAKES IT' : 'FLIGHT OVER',
    medal,
    time: game.time,
    rivalTime: rival.finished ? rival.finishTime : null,
    lines,
    total,
  };
  const prev = game.best[course.def.id];
  if (!prev || total > prev.total) {
    game.best[course.def.id] = { total, medal, time: game.time };
    saveBest();
  }
  game.screen = 'results';
  if (f.crashed) audio.crash();
  else audio.finish();
  statusEl.textContent = `${game.result.headline}. Score ${total}. Medal ${medal}.`;
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === EV.RING) {
      audio.ring();
      statusEl.textContent = `Ring ${e.index + 1} of ${RING_COUNT} cleared.`;
    } else if (e.type === EV.NEAR_MISS) {
      audio.nearMiss();
      statusEl.textContent = 'Near miss. Loop back through the ring.';
    } else if (e.type === EV.FINISH) {
      finishFlight('finish');
    } else if (e.type === EV.CRASH) {
      finishFlight('crash');
    } else if (e.type === EV.STALL) {
      statusEl.textContent = 'Stall. Push the nose down to regain speed.';
    }
  }
}

function stepGame(dt) {
  const ctl = input.read(canvas.width, canvas.height);
  const events = [];
  stepFlight(game.flight, game.course, ctl, game.time, dt, events);
  stepRival(game.rival, game.course, progressMetres(game.flight, game.course), game.time, dt);
  game.time += dt;
  handleEvents(events);
  audio.update(game.flight.speed, game.flight.vy, game.time, game.screen === 'play');
}

// --- screens ---------------------------------------------------------------

function drawTitle(w, h, time) {
  const cam = drawScene(ctx, w, h, game, time);
  void cam;
  ctx.fillStyle = 'rgba(14,10,30,0.42)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = `900 ${Math.round(h * 0.085)}px system-ui, sans-serif`;
  ctx.fillText('THERMAL SLALOM II', w / 2, h * 0.17);
  ctx.fillStyle = '#ffeec9';
  ctx.font = `700 ${Math.round(h * 0.026)}px system-ui, sans-serif`;
  ctx.fillText('12 rings · 3 courses · 1 rival glider', w / 2, h * 0.215);
  ctx.fillStyle = '#dfeaff';
  ctx.font = `600 ${Math.round(h * 0.021)}px system-ui, sans-serif`;
  ctx.fillText('No engine. Ride the thermals, thread the rings, beat Vera.', w / 2, h * 0.252);

  // Course cards.
  const cardW = Math.min(300, w * 0.27);
  const cardH = h * 0.3;
  const gap = 18;
  const totalW = cardW * 3 + gap * 2;
  const x0 = w / 2 - totalW / 2;
  const y0 = h * 0.32;
  game.cardRects = [];
  COURSES.forEach((course, i) => {
    const x = x0 + i * (cardW + gap);
    const selected = i === game.courseIndex;
    game.cardRects.push({ x, y: y0, w: cardW, h: cardH, index: i });
    ctx.fillStyle = selected ? 'rgba(255,211,77,0.2)' : 'rgba(12,14,28,0.72)';
    ctx.strokeStyle = selected ? '#ffd34d' : 'rgba(200,215,240,0.35)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y0, cardW, cardH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd34d';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(course.name, x + 16, y0 + 32);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = '600 13px system-ui, sans-serif';
    wrapText(course.tagline, x + 16, y0 + 56, cardW - 32, 17);
    ctx.fillStyle = '#cfe4ff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(`12 rings · gold ≤ ${formatClock(course.parGold)}`, x + 16, y0 + cardH - 44);
    const best = game.best[course.id];
    ctx.fillStyle = best ? '#a7f3b8' : 'rgba(200,215,240,0.5)';
    ctx.fillText(best ? `Best ${best.total} · ${best.medal}` : 'Not flown yet', x + 16, y0 + cardH - 22);
    ctx.fillStyle = 'rgba(255,238,201,0.8)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(`Press ${i + 1}`, x + 16, y0 + 78 + 34);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(h * 0.024)}px system-ui, sans-serif`;
  ctx.fillText('ENTER — TAKE OFF', w / 2, h * 0.72);
  ctx.fillStyle = '#dfeaff';
  ctx.font = `600 ${Math.round(h * 0.019)}px system-ui, sans-serif`;
  ctx.fillText('Arrows / WASD bank & pitch · Space boost (recharges in thermals) · hold mouse to steer · P pause', w / 2, h * 0.765);
  ctx.fillText('Dive for speed, climb to spend it. Gold rings are next; the arrow points the way.', w / 2, h * 0.8);
}

function wrapText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      yy += lineHeight;
      line = word;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawResults(w, h, time) {
  drawScene(ctx, w, h, game, time);
  ctx.fillStyle = 'rgba(14,10,30,0.55)';
  ctx.fillRect(0, 0, w, h);
  const r = game.result;
  const panelW = Math.min(520, w * 0.6);
  const panelH = h * 0.62;
  const x = w / 2 - panelW / 2;
  const y = h * 0.16;
  ctx.fillStyle = 'rgba(12,14,28,0.88)';
  ctx.strokeStyle = 'rgba(255,211,77,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 16);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = `900 ${Math.round(h * 0.045)}px system-ui, sans-serif`;
  ctx.fillText(r.headline, w / 2, y + 52);
  // Medal disc.
  const medalColours = { GOLD: '#ffd34d', SILVER: '#d7dee8', BRONZE: '#d99a5b', NONE: '#5a6274' };
  const my = y + 104;
  ctx.beginPath();
  ctx.arc(w / 2, my, 30, 0, Math.PI * 2);
  ctx.fillStyle = medalColours[r.medal];
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#241a08';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.fillText(r.medal, w / 2, my + 5);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`${game.course.def.name} · your time ${formatClock(r.time)}${r.rivalTime ? ` · Vera ${formatClock(r.rivalTime)}` : ''}`, w / 2, my + 56);
  // Score breakdown.
  let ly = my + 92;
  ctx.font = '600 15px system-ui, sans-serif';
  for (const [label, value] of r.lines) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cfe4ff';
    ctx.fillText(label, x + 44, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(value), x + panelW - 44, ly);
    ly += 24;
  }
  ctx.strokeStyle = 'rgba(255,211,77,0.4)';
  ctx.beginPath();
  ctx.moveTo(x + 44, ly - 14);
  ctx.lineTo(x + panelW - 44, ly - 14);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('TOTAL', x + 44, ly + 10);
  ctx.textAlign = 'right';
  ctx.fillText(String(r.total), x + panelW - 44, ly + 10);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('ENTER — FLY AGAIN · ESC — COURSES', w / 2, y + panelH - 22);
}

function drawPause(w, h) {
  ctx.fillStyle = 'rgba(14,10,30,0.5)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', w / 2, h * 0.45);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('P — resume · Esc — courses', w / 2, h * 0.52);
}

// Course progress ribbon: a thin strip under the top panels showing all 12
// rings as beads, the finish arch, and both gliders' positions, so the race
// state reads at a glance without opening a map.
function drawProgressRibbon(w, h) {
  const { course, flight, rival } = game;
  const x0 = w * 0.3;
  const x1 = w * 0.7;
  const y = 98;
  ctx.fillStyle = 'rgba(12,14,28,0.55)';
  ctx.beginPath();
  ctx.roundRect(x0 - 12, y - 13, x1 - x0 + 24, 26, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  course.rings.forEach((ring, i) => {
    const x = x0 + ((i + 1) / (RING_COUNT + 1)) * (x1 - x0);
    ctx.beginPath();
    ctx.arc(x, y, i === flight.nextRing ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i < flight.nextRing ? '#6ee7a0' : i === flight.nextRing ? '#ffd34d' : 'rgba(180,210,255,0.6)';
    ctx.fill();
  });
  const frac = (f) => {
    const done = f.nextRing / (RING_COUNT + 1);
    return Math.min(1, done + 0.04);
  };
  const px = x0 + frac(flight) * (x1 - x0);
  const rx = x0 + frac(rival) * (x1 - x0);
  ctx.fillStyle = '#ff8a75';
  ctx.beginPath();
  ctx.moveTo(rx, y - 11);
  ctx.lineTo(rx - 4, y - 18);
  ctx.lineTo(rx + 4, y - 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8fe3ff';
  ctx.beginPath();
  ctx.moveTo(px, y + 11);
  ctx.lineTo(px - 4, y + 18);
  ctx.lineTo(px + 4, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(230,240,255,0.7)';
  ctx.fillText('VERA', rx, y - 21);
  ctx.fillText('YOU', px, y + 28);
  void h;
}

// --- main loop ---------------------------------------------------------------

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

resetGame(0);
if (shotName) stageShot(game, shotName);

window.__game = {
  state: () => ({
    screen: game.screen,
    course: game.course.def.id,
    nextRing: game.flight.nextRing,
    time: Math.round(game.time * 10) / 10,
    score: Math.round(game.flight.ringScore + game.flight.climbScore),
    rivalRing: game.rival.nextRing,
    medal: game.result ? game.result.medal : null,
  }),
};

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const w = canvas.width;
  const h = canvas.height;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;

  if (game.screen === 'title') {
    if (input.wasPressed('1')) resetGame(0);
    if (input.wasPressed('2')) resetGame(1);
    if (input.wasPressed('3')) resetGame(2);
    if (input.wasPressed('arrowleft') || input.wasPressed('a')) resetGame((game.courseIndex + 2) % 3);
    if (input.wasPressed('arrowright') || input.wasPressed('d')) resetGame((game.courseIndex + 1) % 3);
    if (input.mouseClicked() && game.cardRects) {
      const m = input.mousePos();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const hit = game.cardRects.find((c) => m.x * dpr >= c.x && m.x * dpr <= c.x + c.w && m.y * dpr >= c.y && m.y * dpr <= c.y + c.h);
      if (hit) resetGame(hit.index);
    }
    if (input.wasPressed('enter') || input.wasPressed(' ')) {
      audio.unlock();
      resetGame(game.courseIndex);
      game.screen = 'play';
      statusEl.textContent = `${game.course.def.name}. Thread 12 rings and beat Vera.`;
    }
    game.time += dt * 0.4; // gentle idle drift behind the title
    drawTitle(w, h, game.time);
  } else if (game.screen === 'play') {
    if (input.wasPressed('p') || input.wasPressed('escape')) {
      game.screen = 'pause';
    } else if (!game.shotFrozen) {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && guard < 8) {
        stepGame(STEP);
        accumulator -= STEP;
        guard++;
        if (game.screen !== 'play') break;
      }
    }
    if (input.wasPressed('r')) {
      resetGame(game.courseIndex);
      statusEl.textContent = 'Flight restarted.';
    }
    const cam = drawScene(ctx, w, h, game, game.time);
    drawNextRingArrow(ctx, w, h, cam, game.flight, game.course, game.time);
    drawHud(ctx, w, h, game, game.time);
    drawProgressRibbon(w, h);
  } else if (game.screen === 'pause') {
    const cam = drawScene(ctx, w, h, game, game.time);
    void cam;
    drawHud(ctx, w, h, game, game.time);
    drawPause(w, h);
    if (input.wasPressed('p') || input.wasPressed('enter')) game.screen = 'play';
    if (input.wasPressed('escape')) {
      resetGame(game.courseIndex);
      game.screen = 'title';
    }
  } else if (game.screen === 'results') {
    drawResults(w, h, game.time);
    if (input.wasPressed('enter') || input.wasPressed(' ')) {
      resetGame(game.courseIndex);
      game.screen = 'play';
    }
    if (input.wasPressed('escape')) {
      resetGame(game.courseIndex);
      game.screen = 'title';
    }
  }
  input.endFrame();
}
requestAnimationFrame(frame);
