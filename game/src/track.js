// The circuit: a closed Catmull-Rom spline through the control points, cut
// into even samples. Each sample knows where it is, which way the road runs
// and how sharply it bends, so the cars, the AI and the renderer all ask the
// same track instead of keeping their own copy of it.
import { ROAD_HALF, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled circuit once. Samples are evenly spaced along the road. */
export function buildTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  const raw = [];
  const stepsPerSpan = Math.ceil(TRACK_SAMPLES / count);
  for (let span = 0; span < count; span += 1) {
    const p0 = points[(span - 1 + count) % count];
    const p1 = points[span];
    const p2 = points[(span + 1) % count];
    const p3 = points[(span + 2) % count];
    for (let step = 0; step < stepsPerSpan; step += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, step / stepsPerSpan));
    }
  }
  // Re-sample by arc length so every sample is the same road distance apart.
  const cumulative = [0];
  for (let i = 1; i < raw.length; i += 1) {
    const dx = raw[i][0] - raw[i - 1][0];
    const dy = raw[i][1] - raw[i - 1][1];
    cumulative.push(cumulative[i - 1] + Math.hypot(dx, dy));
  }
  const dx = raw[0][0] - raw[raw.length - 1][0];
  const dy = raw[0][1] - raw[raw.length - 1][1];
  const total = cumulative[cumulative.length - 1] + Math.hypot(dx, dy);
  const stepLen = total / TRACK_SAMPLES;
  const samples = [];
  let cursor = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const target = i * stepLen;
    while (cursor < cumulative.length - 2 && cumulative[cursor + 1] < target) cursor += 1;
    const a = raw[cursor];
    const b = raw[(cursor + 1) % raw.length];
    const spanLen = Math.max(1e-6, (cumulative[cursor + 1] ?? total) - cumulative[cursor]);
    const f = Math.min(1, Math.max(0, (target - cumulative[cursor]) / spanLen));
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, angle: 0, curve: 0 });
  }
  // Two passes: every angle first, then every bend. The bend at a sample
  // reads its neighbours' angles, so a single pass would read the next
  // sample's angle before it was written and wrap the difference to pi.
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const prev = samples[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = samples[(i + 1) % TRACK_SAMPLES];
    const s = samples[i];
    s.angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const prev = samples[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = samples[(i + 1) % TRACK_SAMPLES];
    const s = samples[i];
    // Bend per metre of road: positive bends left, negative bends right.
    const dAngle = Math.atan2(Math.sin(next.angle - prev.angle), Math.cos(next.angle - prev.angle));
    s.curve = dAngle / (2 * stepLen);
  }
  return { samples, length: total, step: stepLen };
}

/**
 * The nearest sample to a point, and how far off the centreline it is.
 * The search starts from a hinted sample (where the car was last frame) and
 * walks outward, so it costs almost nothing per car per frame.
 */
export function nearestSample(track, x, y, hint) {
  const n = track.samples.length;
  let best = hint;
  let bestDist = Infinity;
  // First scan a window around the hint; the car never teleports, so the
  // nearest sample is always inside it.
  for (let offset = -24; offset <= 24; offset += 1) {
    const i = (hint + offset + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  if (bestDist < (ROAD_HALF * 4) ** 2) {
    const s = track.samples[best];
    return { index: best, dist: Math.sqrt(bestDist), off: Math.hypot(s.x - x, s.y - y) };
  }
  // Fell off the window (a reset, or a wild slide): scan the whole loop.
  for (let i = 0; i < n; i += 1) {
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestDist), off: Math.sqrt(bestDist) };
}

/** The sharpest bend in the road a given distance ahead of a sample. */
export function maxCurveAhead(track, index, metres) {
  const ahead = Math.ceil(metres / track.step);
  let worst = 0;
  for (let i = 0; i <= ahead; i += 1) {
    const c = Math.abs(track.samples[(index + i) % track.samples.length].curve);
    if (c > worst) worst = c;
  }
  return worst;
}

/** A point on the road: `along` samples forward from the start, `across` pixels to the left of the centreline. */
export function pointOnTrack(track, along, across) {
  const s = track.samples[((along % track.samples.length) + track.samples.length) % track.samples.length];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return { x: s.x + nx * across, y: s.y + ny * across, angle: s.angle };
}
