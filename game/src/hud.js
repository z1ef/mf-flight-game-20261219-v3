// The HUD: lit instrument panels (altitude, airspeed, heading compass,
// variometer), ring counter, race timer, boost meter, the rival gap bar,
// centre messages and warnings. Everything a screenshot needs to read as a
// complete flight game at a glance.
import { RING_COUNT, RIVAL_NAME } from './config.js';
import { distanceToTarget, progressMetres } from './flight.js';
import { rivalProgress } from './rival.js';
import { clamp, formatClock } from './random.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,14,28,0.72)';
  ctx.strokeStyle = 'rgba(255,211,77,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function gauge(ctx, x, y, label, value, unit, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(200,215,240,0.75)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = colour;
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText(value, x, y + 22);
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(200,215,240,0.7)';
  ctx.fillText(unit, x + ctx.measureText(value).width + 4, y + 22);
}

export function drawHud(ctx, w, h, game, time) {
  const { course, flight, rival } = game;
  const score = Math.round(flight.ringScore + flight.climbScore);

  // Top-left: course + timer.
  panel(ctx, 14, 12, 196, 58);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(course.def.name.toUpperCase(), 26, 34);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`TIME ${formatClock(game.time)}`, 26, 56);

  // Top-centre: ring counter + next-ring distance.
  panel(ctx, w / 2 - 108, 12, 216, 58);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '800 20px system-ui, sans-serif';
  const ringLabel = flight.nextRing >= RING_COUNT ? 'FINISH!' : `RING ${flight.nextRing + 1} / ${RING_COUNT}`;
  ctx.fillText(ringLabel, w / 2, 38);
  ctx.fillStyle = '#cfe4ff';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(`cleared ${flight.nextRing} · next ${Math.round(distanceToTarget(flight, course))} m`, w / 2, 58);

  // Top-right: score.
  panel(ctx, w - 196, 12, 182, 58);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(200,215,240,0.75)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText('SCORE', w - 26, 30);
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(String(score), w - 26, 56);

  // Bottom-left: lit instruments — ALT / SPD / HDG + variometer.
  panel(ctx, 14, h - 112, 300, 98);
  const altFt = Math.round(flight.y * 3.281);
  const spdKt = Math.round(flight.speed * 1.944);
  let hdg = Math.round(((flight.heading * 180) / Math.PI) % 360);
  if (hdg < 0) hdg += 360;
  gauge(ctx, 26, h - 92, 'ALT', String(altFt), 'ft', '#8fe3ff');
  gauge(ctx, 122, h - 92, 'SPD', String(spdKt), 'kt', flight.stalled ? '#ff7a6b' : '#a7f3b8');
  gauge(ctx, 214, h - 92, 'HDG', `${String(hdg).padStart(3, '0')}°`, '', '#ffd34d');
  // Variometer readout under the gauges.
  ctx.textAlign = 'left';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = flight.vy > 0.5 ? '#a7f3b8' : flight.vy < -2 ? '#ffb59d' : '#cfe4ff';
  ctx.fillText(`VARIO ${flight.vy >= 0 ? '+' : ''}${flight.vy.toFixed(1)} m/s${flight.inThermal ? ' · THERMAL!' : ''}`, 26, h - 52);
  // Compass strip.
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(26, h - 42, 276, 16);
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = -4; i <= 4; i++) {
    const deg = hdg + i * 15;
    const label = deg % 45 === 0 ? cardinals[((Math.round(deg / 45) % 8) + 8) % 8] : '|';
    ctx.fillStyle = i === 0 ? '#ffd34d' : 'rgba(220,235,255,0.6)';
    ctx.fillText(label, 164 + i * 30, h - 30);
  }
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(164, h - 45);
  ctx.lineTo(159, h - 52);
  ctx.lineTo(169, h - 52);
  ctx.closePath();
  ctx.fill();

  // Bottom-right: boost meter + rival gap.
  panel(ctx, w - 314, h - 104, 300, 90);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(200,215,240,0.75)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText('BOOST (SPACE) — RECHARGES IN THERMALS', w - 300, h - 84);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(w - 300, h - 78, 272, 12);
  const boostGrad = ctx.createLinearGradient(w - 300, 0, w - 28, 0);
  boostGrad.addColorStop(0, '#4db8ff');
  boostGrad.addColorStop(1, '#8fe3ff');
  ctx.fillStyle = boostGrad;
  ctx.fillRect(w - 300, h - 78, 272 * (flight.boost / 100), 12);
  if (flight.boosting) {
    ctx.fillStyle = '#dff6ff';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText('BOOSTING', w - 300, h - 58);
  }
  // Rival gap bar: centre = level, right = you lead.
  const gap = clamp((progressMetres(flight, course) - rivalProgress(rival, course)) / 4000, -1, 1);
  ctx.fillStyle = 'rgba(200,215,240,0.75)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText(`RACE vs ${RIVAL_NAME} · ring ${Math.min(rival.nextRing + 1, RING_COUNT)}/${RING_COUNT}`, w - 300, h - 44);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(w - 300, h - 38, 272, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(w - 164, h - 38, 2, 10);
  const markerX = w - 164 + gap * 132;
  ctx.fillStyle = gap >= 0 ? '#a7f3b8' : '#ff9d8a';
  ctx.beginPath();
  ctx.arc(markerX, h - 33, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(gap >= 0 ? 'YOU LEAD' : `${RIVAL_NAME} LEADS`, w - 28, h - 44);

  // Centre messages and warnings.
  if (flight.message) {
    ctx.textAlign = 'center';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(20,16,30,0.45)';
    const tw = ctx.measureText(flight.message.text).width + 36;
    ctx.fillRect(w / 2 - tw / 2, h * 0.3 - 30, tw, 46);
    ctx.fillStyle = '#ffd34d';
    ctx.fillText(flight.message.text, w / 2, h * 0.3 + 4);
  }
  const warnings = [];
  if (flight.stalled) warnings.push(['STALL — NOSE DOWN!', '#ff7a6b']);
  if (flight.shake > 0.3) warnings.push(['GUST!', '#ffd34d']);
  if (flight.inThermal) warnings.push(['THERMAL LIFT', '#a7f3b8']);
  warnings.forEach(([text, colour], i) => {
    ctx.textAlign = 'center';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillStyle = colour;
    ctx.fillText(text, w / 2, h * 0.2 + i * 24 + Math.sin(time * 6) * 1.5);
  });

  // Controls reminder, small, bottom-centre.
  ctx.textAlign = 'center';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230,240,255,0.55)';
  ctx.fillText('Arrows / WASD fly · Space boost · hold mouse to steer · P pause', w / 2, h - 12);
}
