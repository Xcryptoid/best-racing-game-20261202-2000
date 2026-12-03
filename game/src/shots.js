// The screenshot scenes behind ?shot=race|start|finish. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by the same AI that drives the rival cars, so the frame is what a real
// race looks like and the same seed always gives the same frame.
import { LAPS, STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Seconds of racing before the cover frame: mid lap two, the field spread through the corners. */
const RACE_SECONDS = 17;
/** Seconds of countdown elapsed when the start frame is taken. */
const START_COUNTDOWN = 1.4;
/** The longest a finish scene may run before it gives up. */
const FINISH_LIMIT_SECONDS = 600;

/**
 * Set `world` to the named scene (race, start or finish; any other name is
 * the title) and return the screen to draw over it and the best lap to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'start') {
    for (let index = 0; index < START_COUNTDOWN / STEP; index += 1) {
      world.step(STEP, { throttle: 0, brake: 0, steer: 0 }, true);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'finish') {
    let finished = false;
    let afterFinish = 0;
    for (let index = 0; index < FINISH_LIMIT_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, { throttle: 0, brake: 0, steer: 0 }, true);
      if (events & EVENT_FINISH) finished = true;
      // The player is home: give the rest of the field a few seconds to
      // cross too, so the results board shows all four places.
      if (finished) {
        afterFinish += STEP;
        if (world.state.results.length >= 4 || afterFinish > 20) break;
      }
    }
    return { screen: SCREEN_OVER, best: world.state.bestLap };
  }
  if (name === 'race') {
    for (let index = 0; index < RACE_SECONDS / STEP; index += 1) {
      world.step(STEP, { throttle: 0, brake: 0, steer: 0 }, true);
    }
    return { screen: SCREEN_PLAY, best: world.state.bestLap };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
