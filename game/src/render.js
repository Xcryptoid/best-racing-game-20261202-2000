// Drawing only: the race's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. The camera follows the player's car, so
// the road fills the frame and the speed reads in the scenery sliding past.
import { FIELD, FONT, LAPS, PALETTE, ROAD_HALF } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines. */
const PANEL = { width: 620, top: 150, line: 36, bottom: 76 };
const MINIMAP = { width: 190, height: 112, x: 1066, y: 592 };

function cachedText(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, camX: 0, camY: 0 };
  const lapLabel = cachedText('LAP ');
  const speedLabel = cachedText('');
  const posLabel = cachedText('P');
  const timeLabel = cachedText('');
  const bestLabel = cachedText('BEST ');
  const lastLabel = cachedText('LAST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }

  /** The camera: centred on the player, eased, clamped to the field. */
  function camera(state) {
    const player = state.cars[state.player];
    const targetX = player.x - FIELD.width / 2;
    const targetY = player.y - FIELD.height / 2;
    view.camX += (targetX - view.camX) * 0.12;
    view.camY += (targetY - view.camY) * 0.12;
    view.camX = Math.max(-140, Math.min(FIELD.width - 1280 + 140, view.camX));
    view.camY = Math.max(-120, Math.min(FIELD.height - 720 + 120, view.camY));
  }

  function drawGrass(state) {
    const track = state.track;
    context.fillStyle = PALETTE.grass;
    context.fillRect(-160, -140, FIELD.width + 320, FIELD.height + 280);
    // Mown stripes across the grass, so speed reads even off the road.
    context.fillStyle = PALETTE.grassDark;
    for (let y = -140; y < FIELD.height + 140; y += 96) {
      context.fillRect(-160, y, FIELD.width + 320, 48);
    }
    // A pale runoff ring hugging the road's outside, so the circuit's shape
    // reads from one screenshot.
    context.strokeStyle = '#c9b458';
    context.lineWidth = 8;
    context.beginPath();
    track.samples.forEach((s, i) => {
      if (i === 0) context.moveTo(s.x, s.y);
      else context.lineTo(s.x, s.y);
    });
    context.closePath();
    context.stroke();
  }

  function drawRoad(state) {
    const track = state.track;
    const samples = track.samples;
    // Asphalt band.
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = ROAD_HALF * 2;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    samples.forEach((s, i) => {
      if (i === 0) context.moveTo(s.x, s.y);
      else context.lineTo(s.x, s.y);
    });
    context.closePath();
    context.stroke();
    // White edge lines.
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 3;
    for (const side of [-1, 1]) {
      context.beginPath();
      samples.forEach((s, i) => {
        const nx = -Math.sin(s.angle) * side * (ROAD_HALF - 4);
        const ny = Math.cos(s.angle) * side * (ROAD_HALF - 4);
        if (i === 0) context.moveTo(s.x + nx, s.y + ny);
        else context.lineTo(s.x + nx, s.y + ny);
      });
      context.closePath();
      context.stroke();
    }
    // Centre dashes.
    context.strokeStyle = 'rgba(232,232,232,0.55)';
    context.lineWidth = 3;
    context.setLineDash([26, 34]);
    context.beginPath();
    samples.forEach((s, i) => {
      if (i === 0) context.moveTo(s.x, s.y);
      else context.lineTo(s.x, s.y);
    });
    context.closePath();
    context.stroke();
    context.setLineDash([]);
    // Red-white curbs on the tight bends, outside edge only.
    for (let i = 0; i < samples.length; i += 6) {
      const s = samples[i];
      if (Math.abs(s.curve) < 0.0011) continue;
      const side = s.curve > 0 ? -1 : 1;
      const nx = -Math.sin(s.angle) * side;
      const ny = Math.cos(s.angle) * side;
      context.fillStyle = Math.floor(i / 6) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
      context.fillRect(s.x + nx * (ROAD_HALF + 2) - 5, s.y + ny * (ROAD_HALF + 2) - 5, 10, 10);
    }
    // The start/finish line: a chequered band across the road at sample 0.
    const s0 = samples[0];
    const nx = -Math.sin(s0.angle);
    const ny = Math.cos(s0.angle);
    for (let row = -2; row < 2; row += 1) {
      for (let col = -4; col < 4; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? PALETTE.startWhite : PALETTE.startBlack;
        const px = s0.x + nx * (col * 9 + 4.5) + Math.cos(s0.angle) * (row * 9 + 4.5);
        const py = s0.y + ny * (col * 9 + 4.5) + Math.sin(s0.angle) * (row * 9 + 4.5);
        context.fillRect(px - 4.5, py - 4.5, 9, 9);
      }
    }
  }

  function drawSkids(state) {
    for (const mark of state.skids) {
      context.strokeStyle = PALETTE.skid;
      context.globalAlpha = Math.max(0, mark.life) * 0.8;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(mark.x - Math.cos(mark.angle) * 8, mark.y - Math.sin(mark.angle) * 8);
      context.lineTo(mark.x + Math.cos(mark.angle) * 8, mark.y + Math.sin(mark.angle) * 8);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawSmoke(state) {
    for (const puff of state.smoke) {
      context.fillStyle = PALETTE.smoke;
      context.globalAlpha = Math.max(0, puff.life) * 0.6;
      context.beginPath();
      context.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  /** One car, drawn from above, its silhouette telling it apart from the rest. */
  function drawCar(car) {
    const spec = car.spec;
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    context.fillStyle = spec.dark;
    context.fillRect(-19, -11, 38, 22);
    context.fillStyle = spec.color;
    if (spec.shape === 'wedge') {
      context.beginPath();
      context.moveTo(20, 0);
      context.lineTo(-14, -10);
      context.lineTo(-18, -6);
      context.lineTo(-18, 6);
      context.lineTo(-14, 10);
      context.closePath();
      context.fill();
    } else if (spec.shape === 'longnose') {
      context.fillRect(-16, -9, 34, 18);
      context.beginPath();
      context.moveTo(18, 0);
      context.lineTo(8, -9);
      context.lineTo(8, 9);
      context.closePath();
      context.fill();
    } else if (spec.shape === 'hatch') {
      context.beginPath();
      context.moveTo(16, -8);
      context.lineTo(10, -10);
      context.lineTo(-16, -10);
      context.lineTo(-18, 0);
      context.lineTo(-16, 10);
      context.lineTo(10, 10);
      context.lineTo(16, 8);
      context.closePath();
      context.fill();
    } else {
      context.fillRect(-20, -10, 40, 20);
      context.fillRect(-8, -12, 16, 24);
    }
    // Cabin and windscreen.
    context.fillStyle = '#1d2733';
    context.fillRect(-4, -7, 12, 14);
    // Headlights, so the nose reads at a glance.
    context.fillStyle = '#fff6c9';
    context.fillRect(17, -8, 3, 4);
    context.fillRect(17, 4, 3, 4);
    // Race number on the roof.
    context.fillStyle = '#ffffff';
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(spec.number), 2, 4);
    context.restore();
  }

  function drawHud(state, best) {
    const player = state.cars[state.player];
    context.textBaseline = 'top';
    // Lap counter, top left, off the road.
    text(lapLabel(`${Math.min(state.lap, LAPS)}/${LAPS}`), 24, 18, 30, PALETTE.text, 'left', '700');
    text(`POS ${posLabel(`${state.position}/4`)}`, 24, 56, 22, PALETTE.gold, 'left', '700');
    // Speed readout, top right, big.
    const kmh = Math.round(player.speed * 0.62);
    text(speedLabel(String(kmh)), FIELD.width - 24, 12, 52, PALETTE.speed, 'right', '800');
    text('km/h', FIELD.width - 24, 68, 18, PALETTE.muted, 'right');
    // Race time and laps, under the speed.
    text(timeLabel(formatTime(state.raceTime)), FIELD.width - 24, 96, 20, PALETTE.text, 'right');
    if (state.bestLap > 0) text(bestLabel(formatTime(state.bestLap)), FIELD.width - 24, 122, 18, PALETTE.muted, 'right');
    if (state.lastLap > 0) text(lastLabel(formatTime(state.lastLap)), FIELD.width - 24, 146, 18, PALETTE.muted, 'right');
    if (player.offTrack) text('OFF TRACK', FIELD.width / 2, 18, 24, PALETTE.curbRed, 'center', '800');
    if (player.drifting) text('DRIFT!', FIELD.width / 2, 52, 22, PALETTE.speed, 'center', '800');
    drawMinimap(state);
  }

  function drawMinimap(state) {
    const track = state.track;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of track.samples) {
      if (s.x < minX) minX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.x > maxX) maxX = s.x;
      if (s.y > maxY) maxY = s.y;
    }
    const scale = Math.min(MINIMAP.width / (maxX - minX), MINIMAP.height / (maxY - minY));
    const ox = MINIMAP.x + (MINIMAP.width - (maxX - minX) * scale) / 2;
    const oy = MINIMAP.y + (MINIMAP.height - (maxY - minY) * scale) / 2;
    context.fillStyle = 'rgba(16, 19, 15, 0.72)';
    context.fillRect(MINIMAP.x - 8, MINIMAP.y - 8, MINIMAP.width + 16, MINIMAP.height + 16);
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 3;
    context.beginPath();
    track.samples.forEach((s, i) => {
      const px = ox + (s.x - minX) * scale;
      const py = oy + (s.y - minY) * scale;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.spec.color;
      context.beginPath();
      context.arc(ox + (car.x - minX) * scale, oy + (car.y - minY) * scale, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCountdown(state) {
    if (state.go) return;
    const lit = Math.ceil(state.countdown);
    const x0 = FIELD.width / 2 - 90;
    for (let i = 0; i < 3; i += 1) {
      const on = i < 3 - lit + 1 && lit >= 1;
      context.fillStyle = on ? PALETTE.lightRed : '#3a2023';
      context.beginPath();
      context.arc(x0 + i * 90, 120, 26, 0, Math.PI * 2);
      context.fill();
    }
    text(lit > 0 ? String(lit) : 'GO!', FIELD.width / 2, 170, 64, PALETTE.text, 'center', '800');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gold, 'center');
  }

  /** Paint one frame: the world through the camera, then the HUD or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    camera(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - view.camX * view.scale, view.y - view.camY * view.scale);
    drawGrass(state);
    drawRoad(state);
    drawSkids(state);
    for (const car of state.cars) drawCar(car);
    drawSmoke(state);
    // HUD and panels sit in screen space, unmoved by the camera.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawPanel('Ember Circuit', [
        'Three laps. Four cars. One chequered flag.',
        'Steer with ← → or A D. Brake with ↓ or S. Full throttle with ↑ or W.',
        'Brake early for the hairpin — the corner pays you back.',
        best > 0 ? `Best lap ${formatTime(best)}` : '',
      ], 'Press Space or click to start');
      return;
    }
    drawHud(state, best);
    if (!state.go) drawCountdown(state);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The field will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const lines = state.results.map((r, i) => `${i + 1}. ${r.car.spec.name}  ${formatTime(r.time)}`);
      while (lines.length < 4) lines.push(`${lines.length + 1}. —`);
      drawPanel('Race over', lines, 'Press Space or click to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatTime };
}
