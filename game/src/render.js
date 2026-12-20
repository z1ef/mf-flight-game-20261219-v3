// Chase-view renderer: a perspective projection of the golden-hour valley
// from behind the glider. Layered parallax mountains, a shaded terrain grid
// with river and fields, translucent thermal columns with spiralling motes
// and circling birds, glowing ring gates, the rival glider with her name
// tag, drifting clouds, and the player's own glider large in frame with a
// particle trail and ground shadow.
import { RIVAL_NAME } from './config.js';
import { fieldTone, groundHeight } from './course.js';
import { clamp, hash2 } from './random.js';

export function makeCamera(flight, w, h, time) {
  const sinH = Math.sin(flight.heading);
  const cosH = Math.cos(flight.heading);
  const shakeAmp = flight.shake * 7;
  const shakeX = shakeAmp * Math.sin(time * 47.3);
  const shakeY = shakeAmp * Math.cos(time * 39.7);
  return {
    x: flight.x - sinH * 16,
    y: flight.y + 4.4,
    z: flight.z - cosH * 16,
    sinH, cosH,
    cx: w / 2 + shakeX,
    horizon: h * 0.47 + flight.pitch * h * 0.3 + clamp(flight.vy, -8, 8) * h * 0.005 + shakeY,
    focal: h * 0.95,
    roll: -flight.roll * 0.3,
  };
}

export function project(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const right = dx * cam.cosH - dz * cam.sinH;
  const fwd = dx * cam.sinH + dz * cam.cosH;
  if (fwd < 2.5) return null;
  let sx = cam.cx + (right / fwd) * cam.focal;
  let sy = cam.horizon - (dy / fwd) * cam.focal;
  if (cam.roll !== 0) {
    const rx = sx - cam.cx;
    const ry = sy - cam.horizon;
    const c = Math.cos(cam.roll);
    const s = Math.sin(cam.roll);
    sx = cam.cx + rx * c - ry * s;
    sy = cam.horizon + rx * s + ry * c;
  }
  return { x: sx, y: sy, depth: fwd, scale: cam.focal / fwd };
}

function poly(ctx, points, fill) {
  if (points.length < 3 || points.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, w, h, cam, flight, palette) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, palette.skyTop);
  g.addColorStop(0.38, palette.skyMid);
  g.addColorStop(0.6, palette.skyLow);
  g.addColorStop(0.74, palette.horizon);
  g.addColorStop(1, palette.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Low golden-hour sun ahead-right: glow, disc and a horizontal streak.
  const sun = project(cam, flight.x + 2400, 1050, flight.z + 5200);
  if (sun && sun.y > -200 && sun.y < h) {
    const r = 52;
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, r * 4.2);
    glow.addColorStop(0, 'rgba(255,246,200,0.95)');
    glow.addColorStop(0.3, 'rgba(255,226,150,0.42)');
    glow.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - r * 4.2, sun.y - r * 4.2, r * 8.4, r * 8.4);
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = 'rgba(255,240,190,0.55)';
    ctx.fillRect(sun.x - r * 3.4, sun.y - 2, r * 6.8, 4);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, r * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = palette.sun;
    ctx.fill();
  }
  // Early stars in the upper sky.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 42; i++) {
    const sx = hash2(i, 77) * w;
    const sy = hash2(i, 78) * h * 0.22;
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
}

function drawMountainLayer(ctx, w, h, cam, course, layer) {
  const palette = course.def.palette;
  const baseY = cam.horizon + h * [0.005, 0.035, 0.07][layer];
  const amp = h * [0.2, 0.14, 0.09][layer];
  const heading = Math.atan2(cam.sinH, cam.cosH);
  const drift = heading * [110, 210, 340][layer];
  const ph = course.mountainPhases;
  const peak = (sx) => {
    const n =
      Math.sin((sx + drift) * 0.006 + ph[layer]) * 0.55 +
      Math.sin((sx + drift) * 0.017 + ph[(layer + 1) % 4]) * 0.3 +
      Math.sin((sx + drift) * 0.045 + ph[(layer + 2) % 4]) * 0.15;
    return baseY - amp * (0.4 + 0.6 * Math.abs(n));
  };
  ctx.beginPath();
  ctx.moveTo(-24, baseY + h * 0.16);
  for (let sx = -24; sx <= w + 24; sx += 12) ctx.lineTo(sx, peak(sx));
  ctx.lineTo(w + 24, baseY + h * 0.16);
  ctx.closePath();
  ctx.fillStyle = [palette.farMountain, palette.midMountain, palette.nearHill][layer];
  ctx.globalAlpha = layer === 2 ? 0.55 : 1;
  ctx.fill();
  ctx.globalAlpha = 1;
  if (layer === 0) {
    ctx.fillStyle = 'rgba(255,244,230,0.85)';
    for (let sx = 20; sx < w; sx += 150) {
      const top = peak(sx);
      ctx.beginPath();
      ctx.moveTo(sx - 18, top + 15);
      ctx.lineTo(sx, top);
      ctx.lineTo(sx + 18, top + 15);
      ctx.lineTo(sx + 6, top + 10);
      ctx.lineTo(sx, top + 16);
      ctx.lineTo(sx - 7, top + 10);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawTerrain(ctx, w, h, cam, course) {
  const palette = course.def.palette;
  const depths = [];
  for (let d = 2800; d > 60; d -= d > 900 ? 260 : d > 380 ? 130 : 70) depths.push(d);
  const lats = [];
  for (let l = -1500; l <= 1500; l += 150) lats.push(l);
  const grid = depths.map((d) => lats.map((lat) => {
    const x = cam.x + cam.sinH * d + cam.cosH * lat;
    const z = cam.z + cam.cosH * d - cam.sinH * lat;
    const y = groundHeight(course, x, z);
    return { p: project(cam, x, y, z), x, z, y };
  }));
  for (let i = 0; i < grid.length - 1; i++) {
    for (let j = 0; j < lats.length - 1; j++) {
      const a = grid[i][j];
      const b = grid[i][j + 1];
      const c = grid[i + 1][j + 1];
      const d = grid[i + 1][j];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const tone = fieldTone(course, (a.x + c.x) / 2, (a.z + c.z) / 2);
      const heightF = clamp(0.72 + a.y / 700, 0.62, 1.15);
      const fogF = clamp(1 - a.p.depth / 3400, 0.35, 1);
      const base = palette[tone];
      poly(ctx, [a.p, b.p, c.p, d.p], shade(base, heightF * (0.55 + 0.45 * fogF)));
    }
  }
  // Runway strips at the start and under the finish arch.
  drawRunway(ctx, cam, course, 0, -60);
  drawRunway(ctx, cam, course, course.finish.x, course.finish.z - 120);
}

function drawRunway(ctx, cam, course, cx, cz) {
  const pts = [];
  const corners = [[-16, 0], [16, 0], [16, 260], [-16, 260]];
  for (const [ox, oz] of corners) {
    const x = cx + ox;
    const z = cz + oz;
    pts.push(project(cam, x, groundHeight(course, x, z) + 0.6, z));
  }
  poly(ctx, pts, '#3d3a44');
  const p0 = project(cam, cx, groundHeight(course, cx, cz + 6) + 0.8, cz + 6);
  const p1 = project(cam, cx, groundHeight(course, cx, cz + 250) + 0.8, cz + 250);
  if (p0 && p1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1, p1.scale * 1.6);
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawTrees(ctx, cam, course) {
  const near = [];
  for (const t of course.trees) {
    const p = project(cam, t.x, groundHeight(course, t.x, t.z), t.z);
    if (!p || p.depth > 1500) continue;
    near.push({ t, p });
  }
  near.sort((a, b) => b.p.depth - a.p.depth);
  for (const { t, p } of near.slice(0, 160)) {
    const th = t.h * p.scale;
    if (th < 2) continue;
    ctx.fillStyle = t.tone < 0.5 ? '#2e5638' : '#3c6b42';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - th);
    ctx.lineTo(p.x - th * 0.32, p.y);
    ctx.lineTo(p.x + th * 0.32, p.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawThermal(ctx, cam, th, time, course) {
  const ground = groundHeight(course, th.x, th.z);
  const centre = project(cam, th.x, ground + th.top * 0.5, th.z);
  if (!centre || centre.depth > 2400) return;
  const fade = clamp(1 - centre.depth / 2400, 0.15, 1);
  // Translucent stacked rings make the column read as rising air (near
  // columns only — far ones would streak ellipses across the whole sky).
  for (let y = ground + 24; centre.depth < 1800 && y < ground + th.top; y += 64) {
    const pts = [];
    for (let k = 0; k <= 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      pts.push(project(cam, th.x + Math.cos(a) * th.r, y, th.z + Math.sin(a) * th.r));
    }
    if (pts.some((p) => !p)) continue;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.strokeStyle = `rgba(255,214,130,${(0.2 + 0.26 * (y / th.top)) * fade})`;
    ctx.lineWidth = Math.max(1.2, centre.scale * 2.4);
    ctx.stroke();
  }
  // A soft vertical glow band so the column reads even edge-on.
  const colTop = project(cam, th.x, ground + th.top, th.z);
  const colBase = project(cam, th.x, ground + 10, th.z);
  if (colTop && colBase) {
    const halfW = Math.max(6, th.r * centre.scale * 0.55);
    const grad = ctx.createLinearGradient(colBase.x - halfW, 0, colBase.x + halfW, 0);
    grad.addColorStop(0, 'rgba(255,214,130,0)');
    grad.addColorStop(0.5, `rgba(255,224,150,${0.16 * fade})`);
    grad.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(colBase.x - halfW, colTop.y, halfW * 2, colBase.y - colTop.y);
  }
  // Spiralling motes rising through the column.
  for (let i = 0; i < 26; i++) {
    const frac = ((time * 0.16 + i / 26) % 1);
    const a = th.phase + time * 1.6 + i * 2.4;
    const rr = th.r * (0.25 + 0.5 * frac);
    const p = project(cam, th.x + Math.cos(a) * rr, ground + 20 + frac * (th.top - 30), th.z + Math.sin(a) * rr);
    if (!p) continue;
    ctx.fillStyle = `rgba(255,230,160,${0.75 * fade * (1 - frac * 0.5)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, p.scale * 1.5), 0, Math.PI * 2);
    ctx.fill();
  }
  // Two birds circling the top — the classic thermal marker.
  for (let b = 0; b < 2; b++) {
    const a = time * 0.7 + th.phase + b * 2.6;
    const p = project(cam, th.x + Math.cos(a) * th.r * 0.6, ground + th.top - 18 - b * 12, th.z + Math.sin(a) * th.r * 0.6);
    if (!p) continue;
    const s = Math.max(2, p.scale * 4);
    ctx.strokeStyle = 'rgba(30,26,40,0.85)';
    ctx.lineWidth = Math.max(1, s * 0.14);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y + Math.sin(time * 6 + b) * s * 0.2);
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(p.x + s, p.y + Math.sin(time * 6 + b + 1) * s * 0.2);
    ctx.stroke();
  }
}

function ringPoints(cam, ring) {
  // Circle in the plane spanned by the ring's right vector and world up.
  const rx = ring.nz;
  const rz = -ring.nx;
  const pts = [];
  for (let k = 0; k <= 26; k++) {
    const a = (k / 26) * Math.PI * 2;
    pts.push(project(cam,
      ring.x + Math.cos(a) * ring.r * rx,
      ring.y + Math.sin(a) * ring.r,
      ring.z + Math.cos(a) * ring.r * rz));
  }
  return pts;
}

function drawRing(ctx, cam, ring, state, time) {
  const centre = project(cam, ring.x, ring.y, ring.z);
  if (!centre || centre.depth > 3600) return;
  const pts = ringPoints(cam, ring);
  if (pts.some((p) => !p)) return;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
  };
  if (state === 'next') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    ctx.save();
    ctx.shadowColor = 'rgba(255,196,64,0.95)';
    ctx.shadowBlur = 18 + pulse * 14;
    path();
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = Math.max(2, centre.scale * 2.4);
    ctx.stroke();
    ctx.restore();
    path();
    ctx.fillStyle = 'rgba(255,211,77,0.13)';
    ctx.fill();
    path();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = Math.max(1, centre.scale * 0.9);
    ctx.stroke();
  } else if (state === 'done') {
    path();
    ctx.strokeStyle = 'rgba(110,231,160,0.4)';
    ctx.lineWidth = Math.max(1, centre.scale * 1.2);
    ctx.stroke();
  } else {
    path();
    ctx.strokeStyle = 'rgba(150,210,255,0.55)';
    ctx.lineWidth = Math.max(1, centre.scale * 1.3);
    ctx.stroke();
  }
  // Ring number tab.
  const label = String(ring.index + 1);
  const fs = clamp(centre.scale * 7, 8, 22);
  ctx.font = `700 ${fs}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = state === 'next' ? '#ffe9a8' : 'rgba(220,235,255,0.7)';
  ctx.fillText(label, centre.x, centre.y - centre.scale * ring.r - 6);
}

function drawFinishArch(ctx, cam, course, active, time) {
  const fin = course.finish;
  const left = project(cam, fin.x - fin.r, 0, fin.z);
  const right = project(cam, fin.x + fin.r, 0, fin.z);
  const topL = project(cam, fin.x - fin.r, fin.y + 46, fin.z);
  const topR = project(cam, fin.x + fin.r, fin.y + 46, fin.z);
  if (!left || !right || !topL || !topR) return;
  const gy = (x) => groundHeight(course, x, fin.z);
  const l2 = project(cam, fin.x - fin.r, gy(fin.x - fin.r), fin.z);
  const r2 = project(cam, fin.x + fin.r, gy(fin.x + fin.r), fin.z);
  ctx.strokeStyle = active ? '#ffd34d' : 'rgba(255,255,255,0.65)';
  ctx.lineWidth = Math.max(2, topL.scale * 2.2);
  ctx.beginPath();
  ctx.moveTo(l2.x, l2.y);
  ctx.lineTo(topL.x, topL.y);
  ctx.lineTo(topR.x, topR.y);
  ctx.lineTo(r2.x, r2.y);
  ctx.stroke();
  // Chequered banner.
  const cells = 10;
  for (let i = 0; i < cells; i++) {
    const t0 = i / cells;
    const t1 = (i + 1) / cells;
    const x0 = topL.x + (topR.x - topL.x) * t0;
    const x1 = topL.x + (topR.x - topL.x) * t1;
    const y0 = topL.y + (topR.y - topL.y) * t0;
    const y1 = topL.y + (topR.y - topL.y) * t1;
    const drop = Math.max(4, topL.scale * 5);
    ctx.fillStyle = i % 2 ? '#f5f5f5' : '#22242c';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1, y1 + drop);
    ctx.lineTo(x0, y0 + drop);
    ctx.closePath();
    ctx.fill();
  }
  if (active) {
    ctx.font = `800 ${clamp(topL.scale * 8, 10, 26)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('FINISH', (topL.x + topR.x) / 2, topL.y - 10 - Math.sin(time * 3) * 2);
  }
}

function drawGliderShape(ctx, x, y, size, roll, bodyColour, wingColour, accent) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(roll);
  const s = size;
  // Wings (long glider span, slight dihedral).
  ctx.fillStyle = wingColour;
  ctx.beginPath();
  ctx.moveTo(-s * 1.5, s * 0.1);
  ctx.lineTo(-s * 0.18, -s * 0.06);
  ctx.lineTo(s * 0.18, -s * 0.06);
  ctx.lineTo(s * 1.5, s * 0.1);
  ctx.lineTo(s * 1.42, s * 0.22);
  ctx.lineTo(-s * 1.42, s * 0.22);
  ctx.closePath();
  ctx.fill();
  // Winglets.
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-s * 1.5, s * 0.1);
  ctx.lineTo(-s * 1.42, -s * 0.12);
  ctx.lineTo(-s * 1.36, s * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 1.5, s * 0.1);
  ctx.lineTo(s * 1.42, -s * 0.12);
  ctx.lineTo(s * 1.36, s * 0.18);
  ctx.closePath();
  ctx.fill();
  // Fuselage.
  ctx.fillStyle = bodyColour;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.62);
  ctx.quadraticCurveTo(s * 0.13, -s * 0.2, s * 0.11, s * 0.3);
  ctx.lineTo(s * 0.05, s * 0.66);
  ctx.lineTo(-s * 0.05, s * 0.66);
  ctx.lineTo(-s * 0.11, s * 0.3);
  ctx.quadraticCurveTo(-s * 0.13, -s * 0.2, 0, -s * 0.62);
  ctx.closePath();
  ctx.fill();
  // Canopy.
  ctx.fillStyle = 'rgba(140,220,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.18, s * 0.07, s * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.fillStyle = wingColour;
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, s * 0.6);
  ctx.lineTo(0, s * 0.48);
  ctx.lineTo(s * 0.34, s * 0.6);
  ctx.lineTo(s * 0.3, s * 0.72);
  ctx.lineTo(-s * 0.3, s * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRival(ctx, cam, rival) {
  const p = project(cam, rival.x, rival.y, rival.z);
  if (!p || p.depth > 2600) return;
  const size = clamp(p.scale * 9, 4, 90);
  drawGliderShape(ctx, p.x, p.y, size, -rival.roll * 0.7, '#e8e4da', '#c33d2e', '#ffd34d');
  if (p.depth < 1400) {
    ctx.font = `700 ${clamp(size * 0.34, 9, 15)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,16,30,0.55)';
    const label = RIVAL_NAME;
    const tw = ctx.measureText(label).width + 12;
    ctx.fillRect(p.x - tw / 2, p.y - size * 0.95 - 14, tw, 16);
    ctx.fillStyle = '#ffd9d2';
    ctx.fillText(label, p.x, p.y - size * 0.95 - 2);
  }
}

function drawTrail(ctx, cam, trail, colour) {
  for (let i = 1; i < trail.length; i++) {
    const p = project(cam, trail[i].x, trail[i].y, trail[i].z);
    if (!p) continue;
    const a = (i / trail.length) * 0.5;
    ctx.fillStyle = colour.replace('A', String(a.toFixed(2)));
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, p.scale * (0.5 + i / trail.length)), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClouds(ctx, cam, course, time) {
  const list = [];
  for (const c of course.clouds) {
    const cx = c.x + ((time * c.drift) % 300);
    const p = project(cam, cx, c.y, c.z);
    if (!p || p.depth > 4200) continue;
    list.push({ c, p });
  }
  list.sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of list) {
    const wdt = c.w * p.scale * 0.5;
    const hgt = wdt * 0.22;
    ctx.fillStyle = 'rgba(255,238,220,0.82)';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(p.x + (k - 1.5) * wdt * 0.3, p.y + Math.sin(k * 2 + c.puff * 9) * hgt * 0.3, wdt * (0.34 - Math.abs(k - 1.5) * 0.05), hgt, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(230,170,150,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + hgt * 0.7, wdt * 0.55, hgt * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, w, h, cam, flight, course, time) {
  // Ground shadow.
  const gy = groundHeight(course, flight.x, flight.z);
  const shadow = project(cam, flight.x, gy + 1, flight.z);
  if (shadow) {
    const altF = clamp(1 - (flight.y - gy) / 500, 0.15, 0.8);
    ctx.fillStyle = `rgba(20,20,30,${0.35 * altF})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, shadow.scale * 14, shadow.scale * 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawTrail(ctx, cam, flight.trail, 'rgba(255,255,255,A)');
  const px = w / 2;
  const py = h * 0.74 + Math.sin(time * 2.1) * 2;
  const size = h * 0.115;
  if (flight.boosting) {
    const g = ctx.createRadialGradient(px, py + size * 0.7, 2, px, py + size * 0.7, size * 1.1);
    g.addColorStop(0, 'rgba(140,220,255,0.55)');
    g.addColorStop(1, 'rgba(140,220,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - size * 1.1, py - size * 0.4, size * 2.2, size * 2.2);
  }
  drawGliderShape(ctx, px, py, size, -flight.roll * 0.85, '#f4f1e8', '#2e6fd8', '#ffd34d');
  // Ring-pass flash ring around the glider.
  if (flight.flash > 0) {
    ctx.strokeStyle = `rgba(255,211,77,${flight.flash * 0.8})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(px, py, size * (1.6 + (1 - flight.flash) * 1.2), size * (0.7 + (1 - flight.flash) * 0.5), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawGustStreaks(ctx, w, h, flight, time) {
  if (flight.shake < 0.15) return;
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * flight.shake})`;
  ctx.lineWidth = 2;
  const dir = flight.gustPush > 0 ? 1 : -1;
  for (let i = 0; i < 14; i++) {
    const y = hash2(i, 31) * h;
    const speed = 900;
    const x = ((hash2(i, 32) * w + time * speed * dir) % (w + 160) + w + 160) % (w + 160) - 80;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dir * 60, y + 4);
    ctx.stroke();
  }
}

export function drawScene(ctx, w, h, game, time) {
  const { course, flight, rival } = game;
  const cam = makeCamera(flight, w, h, time);
  drawSky(ctx, w, h, cam, flight, course.def.palette);
  drawMountainLayer(ctx, w, h, cam, course, 0);
  drawMountainLayer(ctx, w, h, cam, course, 1);
  drawMountainLayer(ctx, w, h, cam, course, 2);
  drawTerrain(ctx, w, h, cam, course);
  drawTrees(ctx, cam, course);
  const thermals = [...course.thermals].sort((a, b) => {
    const pa = project(cam, a.x, 300, a.z);
    const pb = project(cam, b.x, 300, b.z);
    return (pb ? pb.depth : 0) - (pa ? pa.depth : 0);
  });
  for (const th of thermals) drawThermal(ctx, cam, th, time, course);
  drawFinishArch(ctx, cam, course, flight.nextRing >= course.rings.length, time);
  const ringsSorted = [...course.rings].sort((a, b) => {
    const pa = project(cam, a.x, a.y, a.z);
    const pb = project(cam, b.x, b.y, b.z);
    return (pb ? pb.depth : 0) - (pa ? pa.depth : 0);
  });
  for (const ring of ringsSorted) {
    const state = ring.index < flight.nextRing ? 'done' : ring.index === flight.nextRing ? 'next' : 'todo';
    drawRing(ctx, cam, ring, state, time);
  }
  drawTrail(ctx, cam, rival.trail, 'rgba(255,170,150,A)');
  drawRival(ctx, cam, rival);
  drawClouds(ctx, cam, course, time);
  drawPlayer(ctx, w, h, cam, flight, course, time);
  drawGustStreaks(ctx, w, h, flight, time);
  // Warm vignette.
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  v.addColorStop(0, 'rgba(40,16,40,0)');
  v.addColorStop(1, 'rgba(40,16,40,0.28)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  return cam;
}

export function drawNextRingArrow(ctx, w, h, cam, flight, course, time) {
  const target = flight.nextRing < course.rings.length ? course.rings[flight.nextRing] : course.finish;
  const p = project(cam, target.x, target.y, target.z);
  const margin = 54;
  if (p && p.x > margin && p.x < w - margin && p.y > margin && p.y < h - margin) return;
  const dx = target.x - flight.x;
  const dz = target.z - flight.z;
  const rel = Math.atan2(dx, dz) - flight.heading;
  const ax = w / 2 + Math.sin(rel) * (w * 0.36);
  const ay = h * 0.42 - Math.cos(rel) * (h * 0.18) + Math.sin(time * 4) * 3;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(rel);
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(11, 10);
  ctx.lineTo(0, 4);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const dist = Math.round(Math.hypot(dx, dz));
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`${dist} m`, ax, ay + 30);
}
