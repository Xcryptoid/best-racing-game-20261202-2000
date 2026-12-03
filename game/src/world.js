// The race itself, with no drawing and no browser in it: four cars, three
// laps, positions, lap times, the countdown and the finish. step() advances
// one fixed step and returns what happened as bit flags, so the caller can
// react without the world knowing about screens or sound.
import { CARS, COUNTDOWN, GRID, LAPS, STEP } from './config.js';
import { buildTrack } from './track.js';
import { createCar, placeCar, stepCar } from './car.js';
import { driveCar } from './ai.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_DRIFT = 4;
export const EVENT_OFFTRACK = 8;
export const EVENT_COUNT = 16;

const COLLIDE_DIST = 30;

export function createWorld(random) {
  const track = buildTrack();
  const cars = CARS.map((spec) => createCar(spec, track));
  const state = {
    track,
    cars,
    player: 0,
    lap: 1,
    position: 4,
    raceTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    countdown: COUNTDOWN,
    go: false,
    over: false,
    results: [],
    skids: [],
    smoke: [],
  };

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      placeCar(cars[i], track, GRID[i].along, GRID[i].across);
      cars[i].finished = false;
      cars[i].finishTime = 0;
      cars[i].distance = 0;
      cars[i].lapsDone = 0;
      cars[i].sector = 3;
      cars[i].checkpoints = 0;
      cars[i].prevSample = cars[i].sample;
    }
    state.lap = 1;
    state.position = rankCars().indexOf(cars[state.player]) + 1;
    state.raceTime = 0;
    state.lapStart = 0;
    state.lastLap = 0;
    state.bestLap = 0;
    state.countdown = COUNTDOWN;
    state.go = false;
    state.over = false;
    state.results = [];
    state.skids = [];
    state.smoke = [];
  }

  /** Where a car stands in the race: laps done, then road covered. */
  function progress(car) {
    const lapsDone = car.lapsDone ?? 0;
    return lapsDone * track.length + car.sample * track.step;
  }

  function rankCars() {
    const order = [...cars].sort((a, b) => progress(b) - progress(a));
    return order;
  }

  /** Push two overlapping cars apart and trade a little speed between them. */
  function collide() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d === 0 || d >= COLLIDE_DIST) continue;
        const push = (COLLIDE_DIST - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Trade speed, not lose it: the two cars leave the touch at their
        // average speed. A penalty per step would strangle a train of cars
        // that touch for more than a moment.
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg;
        b.speed = avg;
      }
    }
  }

  /**
   * One fixed step. `drive` is the player's { throttle, brake, steer }.
   * Before the lights go out the cars sit on the grid; after the finish the
   * field keeps rolling so the end screen has a race behind it.
   */
  function step(dt, drive, autopilot) {
    let events = 0;
    if (!state.go) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.go = true;
        state.raceTime = 0;
        state.lapStart = 0;
        events |= EVENT_COUNT;
      }
      return events;
    }
    state.raceTime += dt;
    const order = rankCars();
    const playerCar = cars[state.player];
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      let input;
      if (i === state.player && !autopilot) {
        input = drive;
      } else {
        // The AI ahead of this car, for the lift-off rule; the player's gap
        // to it, for the rubber band; and this car's own offset across the
        // road, so the field spreads out instead of queuing on one line.
        const aheadOf = order[order.indexOf(car) - 1] ?? null;
        const gap = aheadOf === null ? null : progress(car) - progress(playerCar);
        const lineOffset = (i % 3 - 1) * 12;
        input = driveCar(track, car, aheadOf, i === state.player ? null : gap, lineOffset);
      }
      const wasDrifting = stepCar(car, track, input.throttle, input.brake, input.steer);
      if (i === state.player) {
        if (wasDrifting && car.drifting) events |= EVENT_DRIFT;
        if (car.offTrack) events |= EVENT_OFFTRACK;
      }
      if (car.drifting && state.skids.length < 240) {
        state.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
      }
    }
    collide();

    // Skid marks fade; smoke puffs rise and fade.
    for (let i = state.skids.length - 1; i >= 0; i -= 1) {
      state.skids[i].life -= dt * 0.25;
      if (state.skids[i].life <= 0) state.skids.splice(i, 1);
    }
    for (let i = state.smoke.length - 1; i >= 0; i -= 1) {
      const puff = state.smoke[i];
      puff.life -= dt * 0.8;
      puff.r += dt * 22;
      if (puff.life <= 0) state.smoke.splice(i, 1);
    }
    const player = cars[state.player];
    if (player.drifting && random() < 0.5 && state.smoke.length < 60) {
      state.smoke.push({ x: player.x - Math.cos(player.angle) * 16, y: player.y - Math.sin(player.angle) * 16, r: 5, life: 0.7 });
    }

    // Lap counting, the same for every car: a car must sweep the four sector
    // gates in order before the start line counts, so cutting the loop never
    // banks a lap — and the crossing at the race start, before any gate, is
    // not a lap either.
    const quarter = Math.floor(track.samples.length / 4);
    for (const car of cars) {
      const sector = Math.floor(car.sample / quarter) % 4;
      if (sector !== car.sector) {
        if (sector === (car.sector + 1) % 4) {
          car.sector = sector;
          car.checkpoints += 1;
        } else {
          car.sector = sector;
        }
      }
      const prev = car.prevSample ?? car.sample;
      car.prevSample = car.sample;
      if (prev > track.samples.length * 0.9 && car.sample < track.samples.length * 0.1 && car.checkpoints >= 4) {
        car.checkpoints = 0;
        car.lapsDone = (car.lapsDone ?? 0) + 1;
        if (car === player) {
          const lapTime = state.raceTime - state.lapStart;
          state.lastLap = lapTime;
          if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
          state.lapStart = state.raceTime;
          events |= EVENT_LAP;
        }
        if (car.lapsDone >= LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = state.raceTime;
          state.results.push({ car, time: state.raceTime });
          if (car === player) events |= EVENT_FINISH;
        }
      }
    }
    const ranked = rankCars();
    state.position = ranked.indexOf(player) + 1;
    state.lap = Math.min(LAPS, (player.lapsDone ?? 0) + 1);
    if (player.finished && state.results.length === cars.length) {
      state.over = true;
    }
    return events;
  }

  reset();
  return { state, reset, step, rankCars };
}
