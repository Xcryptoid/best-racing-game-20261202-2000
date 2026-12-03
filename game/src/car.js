// One car's physics: a heading, a speed along it, and a little sideways slip
// when it is steered hard at speed. No tyre model, no vectors the rest of
// the game has to know about: the world hands a car throttle, brake and
// steer each step and reads back where it ended up.
import { OFF_TRACK_MARGIN, ROAD_HALF, STEP } from './config.js';
import { nearestSample } from './track.js';

/** Lateral grip: how much of the sideways slide survives each step. */
const SLIP_KEEP = 0.86;
/** How much speed a drift scrubs off, per second of sliding. */
const DRIFT_DRAG = 0.55;
/** Speed lost per second on the grass. */
const GRASS_DRAG = 0.9;

export function createCar(spec, track) {
  return {
    spec,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    slip: 0,
    sample: 0,
    offTrack: false,
    drifting: false,
    distance: 0,
    finished: false,
    finishTime: 0,
  };
}

/** Put a car on the grid: `along` samples behind the line, `across` pixels left of centre. */
export function placeCar(car, track, along, across) {
  const s = track.samples[((along % track.samples.length) + track.samples.length) % track.samples.length];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  car.x = s.x + nx * across;
  car.y = s.y + ny * across;
  car.angle = s.angle;
  car.speed = 0;
  car.slip = 0;
  car.sample = ((along % track.samples.length) + track.samples.length) % track.samples.length;
  car.offTrack = false;
  car.drifting = false;
  car.distance = 0;
}

/**
 * One fixed step. `throttle` 0..1, `brake` 0..1, `steer` -1..1.
 * Returns nothing; the car's fields are the result.
 */
export function stepCar(car, track, throttle, brake, steer) {
  const spec = car.spec;
  const wasDrifting = car.drifting;

  if (throttle > 0) car.speed += spec.accel * throttle * STEP;
  if (brake > 0) car.speed -= spec.brake * brake * STEP;
  // Rolling drag, and a hard cap at the car's top speed.
  car.speed -= car.speed * 0.12 * STEP;
  if (car.speed > spec.topSpeed) car.speed = spec.topSpeed;
  if (car.speed < 0) car.speed = 0;

  // Steering bites harder the faster the car goes, then fades near the top
  // so a straight stays a straight. Steering hard at speed slides the tail:
  // the car turns a touch more and scrubs speed, which is the drift.
  const speedFactor = Math.min(1, car.speed / 220);
  const steerHard = Math.abs(steer) > 0.75 && car.speed > 240;
  car.drifting = steerHard;
  const turnRate = spec.turn * speedFactor * (steerHard ? 1.25 : 1);
  car.angle += steer * turnRate * STEP;
  if (steerHard) {
    car.slip += steer * 26 * STEP;
    car.speed -= car.speed * DRIFT_DRAG * STEP;
  }
  car.slip *= SLIP_KEEP;

  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const sideX = -forwardY;
  const sideY = forwardX;
  const moveX = forwardX * car.speed + sideX * car.slip;
  const moveY = forwardY * car.speed + sideY * car.slip;
  car.x += moveX * STEP;
  car.y += moveY * STEP;
  car.distance += Math.hypot(moveX, moveY) * STEP;

  // Off the road: grass drags the car down and the wheel shakes.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.off > ROAD_HALF + OFF_TRACK_MARGIN;
  if (car.offTrack) {
    car.speed -= car.speed * GRASS_DRAG * STEP;
    if (car.speed < 60) car.speed = 60;
  }
  return wasDrifting !== car.drifting;
}
