// Every tuning number, colour and car in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** Half the road's width, in pixels. */
export const ROAD_HALF = 36;

/** How far a car may stray past the road edge before it counts as off track. */
export const OFF_TRACK_MARGIN = 14;

/** Top speed shown on the HUD for a car at full tilt, in km/h (display scale). */
export const SPEED_DISPLAY = 0.62;

/**
 * The circuit, as control points the track spline runs through, clockwise from
 * the start line on the bottom straight. The shape is the point of the game:
 * a long bottom straight into a fast right-hander, a tight hairpin at the top
 * right, an S-curve through the middle, and a kinked left-hander back home.
 * Nothing here copies a real circuit.
 */
export const TRACK_POINTS = [
  [200, 580],
  [520, 612],
  [880, 600],
  [1100, 520],
  [1140, 330],
  [1020, 170],
  [780, 128],
  [560, 180],
  [420, 320],
  [300, 460],
  [150, 470],
];

/** How many samples the spline is cut into: enough that a car never jumps a sample. */
export const TRACK_SAMPLES = 720;

/** Seconds of countdown before the lights go out. */
export const COUNTDOWN = 3;

/** The four cars on the grid. Each plays differently: top speed, how hard it
 * pulls away, how much lateral grip it has in a corner, and how sharply it
 * turns. The player drives the first; the other three are the field. */
export const CARS = [
  {
    name: 'Comet',
    color: '#ffcf3d',
    dark: '#c79a12',
    number: 7,
    topSpeed: 470,
    accel: 300,
    brake: 620,
    grip: 1.0,
    turn: 2.9,
    shape: 'wedge',
  },
  {
    name: 'Vortex',
    color: '#e5534b',
    dark: '#a8322b',
    number: 12,
    topSpeed: 505,
    accel: 250,
    brake: 560,
    grip: 0.92,
    turn: 2.6,
    shape: 'longnose',
  },
  {
    name: 'Dart',
    color: '#4fc3f7',
    dark: '#2b7fb0',
    number: 23,
    topSpeed: 440,
    accel: 360,
    brake: 680,
    grip: 1.08,
    turn: 3.3,
    shape: 'hatch',
  },
  {
    name: 'Mule',
    color: '#7ee081',
    dark: '#4a9a4e',
    number: 44,
    topSpeed: 455,
    accel: 275,
    brake: 600,
    grip: 1.18,
    turn: 2.7,
    shape: 'boxy',
  },
];

/** Grid slots behind the start line: across the road, two rows back. */
export const GRID = [
  { along: -26, across: -17 },
  { along: -26, across: 17 },
  { along: -58, across: -17 },
  { along: -58, across: 17 },
];

export const PALETTE = {
  backdrop: '#10130f',
  grass: '#2e6b34',
  grassDark: '#285e2e',
  asphalt: '#3a3d42',
  asphaltEdge: '#e8e8e8',
  curbRed: '#d43d2f',
  curbWhite: '#f2f2f2',
  startWhite: '#f5f5f5',
  startBlack: '#151515',
  panel: '#171b22',
  panelEdge: '#2e3442',
  text: '#eef1f5',
  muted: '#9aa3b2',
  gold: '#f2c94c',
  speed: '#ffcf3d',
  skid: 'rgba(20, 20, 20, 0.35)',
  smoke: 'rgba(220, 220, 220, 0.35)',
  lightRed: '#e5484d',
  lightGreen: '#46c26a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best-lap';
