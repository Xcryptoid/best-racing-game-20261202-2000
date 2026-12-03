// The driver every car but the player's uses, and the autopilot that drives
// the player's car in the screenshot scenes. It looks down the road, works
// out how fast the bend ahead can be taken, and brakes early when the bend
// is tighter than the speed it carries — the whole point of the game is
// that braking early is what wins a corner.
import { maxCurveAhead, pointOnTrack } from './track.js';

/** Lateral acceleration a car can hold in a corner, in px/s^2. */
const CORNER_G = 620;
/** How far ahead, in metres of road, the driver reads the bend. */
const LOOKAHEAD = 150;
/** How far ahead, in samples, the driver aims its nose. */
const AIM_SAMPLES = 26;

/** The fastest a car with this grip may carry through a bend of `curve`. */
export function cornerSpeed(curve, grip) {
  if (curve < 1e-5) return Infinity;
  return Math.sqrt((CORNER_G * grip) / curve);
}

/**
 * Drive one car for a step. `rival` is the car ahead of it in the standings
 * (or null): the driver eases off when it is a long way clear and pushes
 * when it is falling behind, so the field stays close for a whole race.
 * `lineOffset` is this car's own place across the road, so the field spreads
 * over the road instead of queuing on one line. Returns { throttle, brake, steer }.
 */
export function driveCar(track, car, rival, playerGap, lineOffset = 0) {
  const spec = car.spec;
  const ahead = maxCurveAhead(track, car.sample, LOOKAHEAD);
  let target = cornerSpeed(ahead, spec.grip);
  // Rubber band: a car a long way ahead of the player lifts a little, a car
  // a long way behind pushes a little. The gap is in metres of road.
  if (playerGap !== null) {
    if (playerGap > 260) target *= 0.94;
    else if (playerGap < -260) target *= 1.05;
  }
  if (target > spec.topSpeed) target = spec.topSpeed;

  let throttle = 0;
  let brake = 0;
  if (car.speed < target - 12) throttle = 1;
  else if (car.speed > target + 8) brake = 1;
  else throttle = 0.35;

  // Aim at a point down the road, on the racing line: wide on entry, tight
  // at the apex. The line here is the centreline eased toward the inside of
  // the bend ahead, plus this car's own offset across the road, so the field
  // spreads over the road instead of queuing nose to tail on one line.
  const bend = track.samples[(car.sample + AIM_SAMPLES) % track.samples.length].curve;
  const lineAcross = Math.max(-16, Math.min(16, -bend * 9000)) + lineOffset;
  const aim = pointOnTrack(track, car.sample + AIM_SAMPLES, lineAcross);
  const dx = aim.x - car.x;
  const dy = aim.y - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Don't ram the car ahead: lift when closing fast on a rival in front.
  // The gap is short and the lift is light — a train of cars nose to tail
  // through a corner must not strangle the whole field.
  if (rival) {
    const gapX = rival.x - car.x;
    const gapY = rival.y - car.y;
    const gap = Math.hypot(gapX, gapY);
    const closing = (gapX * Math.cos(car.angle) + gapY * Math.sin(car.angle)) > 0;
    if (gap < 40 && closing && car.speed > rival.speed) {
      throttle = 0;
      brake = 0.4;
    }
  }
  return { throttle, brake, steer };
}
