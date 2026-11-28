import { WaterField } from './water-core.js';
import { WaterRenderer, FallbackRenderer } from './renderer.js';

const $ = (selector) => document.querySelector(selector);
const panel = $('#waterPanel');
const canvas = $('#waterCanvas');
const fxCanvas = $('#fxCanvas');
const fx = fxCanvas.getContext('2d');
const state = {
  running: true,
  mode: 'splash',
  quality: 'balanced',
  preset: 'lagoon',
  reflection: true,
  caustics: true,
  particles: true,
  pointerDown: false,
  lastPointer: null,
  interacted: false,
  pointer: { x: 0, y: 0 },
  droplets: [],
  renderer: null,
  field: null,
  fps: 60,
  lastFrame: 0,
  frameCount: 0,
  fpsElapsed: 0,
  uiElapsed: 0,
  elapsed: 0,
  nextAmbientAt: 2.8,
};

const QUALITY = {
  high: 440,
  balanced: 320,
  performance: 220,
};
const PRESET_NAMES = { lagoon: 'FREE FLOW', ocean: 'DEEP OCEAN', spring: 'CLEAR SPRING' };

function createField({ keepObstacles = false } = {}) {
  state.renderer?.dispose?.();
  const rect = panel.getBoundingClientRect();
  const base = QUALITY[state.quality];
  const width = Math.max(160, Math.round(base * Math.min(1.15, Math.max(.72, rect.width / 1100))));
  const height = Math.max(90, Math.round(width * rect.height / Math.max(1, rect.width)));
  const previous = state.field;
  const next = new WaterField(width, height, {
    waveSpeed: Number($('#waveSlider').value),
    damping: Number($('#dampingSlider').value),
  });
  if (keepObstacles && previous) {
    for (const obstacle of previous.obstacles) {
      next.addObstacle(
        obstacle.x / previous.width * width,
        obstacle.y / previous.rows * height,
        obstacle.radius / previous.width * width,
      );
    }
  } else {
    next.addObstacle(width * .34, height * .53, Math.max(5, width * .018));
    next.addObstacle(width * .70, height * .34, Math.max(4, width * .014));
  }
  state.field = next;
  try {
    state.renderer = new WaterRenderer(canvas, next);
  } catch (error) {
    console.warn('WebGL2 renderer unavailable; switching to the lightweight fallback.', error);
    state.renderer = new FallbackRenderer(canvas, next);
  }
  applyRendererSettings();
  updateObstacleCount();
  $('#gridValue').textContent = `${width} × ${height}`;
}

function applyRendererSettings() {
  state.renderer?.setSettings({
    palette: state.preset,
    reflection: state.reflection ? 1 : 0,
    caustics: state.caustics ? 1 : 0,
    intensity: 1,
  });
}

function resizeFx() {
  const rect = panel.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  fxCanvas.width = Math.max(1, Math.round(rect.width * dpr));
  fxCanvas.height = Math.max(1, Math.round(rect.height * dpr));
  fxCanvas.style.width = `${rect.width}px`;
  fxCanvas.style.height = `${rect.height}px`;
  fx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function coordinatesFromEvent(event) {
  const rect = panel.getBoundingClientRect();
  const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
  return {
    x,
    y,
    gx: x / rect.width * (state.field.width - 1),
    gy: y / rect.height * (state.field.rows - 1),
    rect,
  };
}

function spawnBurst(x, y, strength = 1, count = 15) {
  if (!state.particles) return;
  const amount = Math.round(count * Math.min(1.5, Math.max(.45, strength)));
  for (let i = 0; i < amount; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.7 + Math.random() * 2.6) * (0.5 + strength * .35);
    state.droplets.push({
      x: x + (Math.random() - .5) * 8,
      y: y + (Math.random() - .5) * 4,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (1.1 + Math.random() * 1.4) * strength,
      gravity: .035 + Math.random() * .035,
      life: 0.55 + Math.random() * .65,
      maxLife: 0.55 + Math.random() * .65,
      radius: 1 + Math.random() * (1.3 + strength),
    });
  }
  if (state.droplets.length > 220) state.droplets.splice(0, state.droplets.length - 220);
}

function addWaterImpulse(x, y, strength, radius, visual = true) {
  state.field.splash(x, y, strength, radius);
  if (visual) {
    const rect = panel.getBoundingClientRect();
    spawnBurst(x / (state.field.width - 1) * rect.width, y / (state.field.rows - 1) * rect.height, Math.abs(strength), 13);
    state.interacted = true;
    $('#centerPrompt').classList.add('hidden');
  }
}

function drawStone(obstacle, rect) {
  const x = obstacle.x / (state.field.width - 1) * rect.width;
  const y = obstacle.y / (state.field.rows - 1) * rect.height;
  const radius = obstacle.radius / (state.field.width - 1) * rect.width;
  const rx = radius * 1.42;
  const ry = radius * .84;

  fx.save();
  fx.translate(x, y);
  fx.scale(1, .70);
  fx.beginPath();
  fx.ellipse(0, 5, rx * 1.38, ry * 1.16, -.10, 0, Math.PI * 2);
  fx.fillStyle = 'rgba(0, 12, 18, .34)';
  fx.fill();
  fx.restore();

  fx.save();
  fx.translate(x, y - radius * .08);
  fx.rotate(-.10);
  const gradient = fx.createRadialGradient(-rx * .34, -ry * .46, 1, 0, 0, rx * 1.3);
  gradient.addColorStop(0, '#a8d5c7');
  gradient.addColorStop(.28, '#719d91');
  gradient.addColorStop(.72, '#416e69');
  gradient.addColorStop(1, '#183f42');
  fx.beginPath();
  fx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  fx.fillStyle = gradient;
  fx.fill();
  fx.lineWidth = 1.2;
  fx.strokeStyle = 'rgba(200, 255, 237, .34)';
  fx.stroke();
  fx.beginPath();
  fx.ellipse(-rx * .18, -ry * .25, rx * .53, ry * .21, -.12, Math.PI * 1.08, Math.PI * 1.84);
  fx.strokeStyle = 'rgba(231, 255, 246, .24)';
  fx.lineWidth = 1.6;
  fx.stroke();
  fx.restore();
}

function drawEffects(dt) {
  const rect = panel.getBoundingClientRect();
  fx.clearRect(0, 0, rect.width, rect.height);
  for (const obstacle of state.field.obstacles) drawStone(obstacle, rect);

  for (let i = state.droplets.length - 1; i >= 0; i -= 1) {
    const particle = state.droplets[i];
    particle.x += particle.vx * dt * 3.2;
    particle.y += particle.vy * dt * 3.2;
    particle.vy += particle.gravity * dt * 3.2;
    particle.vx *= Math.pow(.986, dt);
    particle.vy *= Math.pow(.992, dt);
    particle.life -= .016 * dt;
    if (particle.life <= 0 || particle.y > rect.height + 20) {
      state.droplets.splice(i, 1);
      continue;
    }
    const alpha = Math.min(1, particle.life / particle.maxLife);
    fx.beginPath();
    fx.ellipse(particle.x, particle.y, particle.radius * .72, particle.radius * 1.18, -.25, 0, Math.PI * 2);
    fx.fillStyle = `rgba(209, 255, 246, ${alpha * .74})`;
    fx.shadowColor = 'rgba(135, 255, 230, .75)';
    fx.shadowBlur = 9;
    fx.fill();
    fx.shadowBlur = 0;
  }
}

function updateObstacleCount() {
  $('#obstacleCount').textContent = `OBSTACLES ${String(state.field.obstacles.length).padStart(2, '0')}`;
}

function updateTelemetry(dt) {
  state.frameCount += 1;
  state.fpsElapsed += dt / 60;
  state.uiElapsed += dt / 60;
  if (state.fpsElapsed >= .5) {
    state.fps = Math.round(state.frameCount / state.fpsElapsed);
    state.frameCount = 0;
    state.fpsElapsed = 0;
  }
  if (state.uiElapsed < .12) return;
  state.uiElapsed = 0;
  const amplitude = state.field.maxAmplitude;
  const energy = Math.min(9.99, amplitude * amplitude * 4.2);
  $('#energyValue').textContent = energy.toFixed(2);
  $('#energyBar').style.width = `${Math.min(100, energy / 4.2 * 100)}%`;
  $('#fpsValue').innerHTML = `${state.fps} <small>FPS</small>`;
  $('#peakValue').textContent = amplitude.toFixed(3);
  $('#particleValue').textContent = String(state.droplets.length).padStart(3, '0');
}

function setMode(mode) {
  state.mode = mode;
  const splash = mode === 'splash';
  $('#splashModeButton').classList.toggle('selected', splash);
  $('#obstacleModeButton').classList.toggle('selected', !splash);
  $('#splashModeButton').setAttribute('aria-pressed', String(splash));
  $('#obstacleModeButton').setAttribute('aria-pressed', String(!splash));
  $('#surfaceMode').textContent = splash ? PRESET_NAMES[state.preset] : 'OBSTACLE EDIT';
  panel.classList.toggle('obstacle-mode', !splash);
  $('#centerPrompt span:last-child').textContent = splash ? '표면을 클릭하거나 드래그하세요' : '표면을 클릭해 장애물을 배치하세요';
  if (state.interacted) $('#centerPrompt').classList.add('hidden');
}

function setPaused(paused) {
  state.running = !paused;
  $('#pauseText').textContent = paused ? '다시 시작' : '일시정지';
  $('#pauseIcon').textContent = paused ? '▶' : 'Ⅱ';
  $('#pauseButton').classList.toggle('is-paused', paused);
}

function setToggle(button, value) {
  button.classList.toggle('is-on', value);
  button.setAttribute('aria-checked', String(value));
}

panel.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  panel.setPointerCapture?.(event.pointerId);
  const point = coordinatesFromEvent(event);
  state.pointerDown = true;
  state.lastPointer = point;
  state.pointer = point;
  if (state.mode === 'obstacle') {
    const existing = state.field.obstacleAt(point.gx, point.gy, 2.5);
    if (existing) {
      state.field.removeObstacle(existing.id);
    } else {
      const obstacle = state.field.addObstacle(point.gx, point.gy, Math.max(4, state.field.width * .018));
      addWaterImpulse(obstacle.x + obstacle.radius * 1.3, obstacle.y, .55, 5, true);
    }
    updateObstacleCount();
    state.interacted = true;
    $('#centerPrompt').classList.add('hidden');
    return;
  }
  addWaterImpulse(point.gx, point.gy, 1.35, Math.max(3.2, state.field.width * .012), true);
  $('#surfaceCoords').textContent = `X ${point.gx.toFixed(1).padStart(5, '0')}  Y ${point.gy.toFixed(1).padStart(5, '0')}`;
});

panel.addEventListener('pointermove', (event) => {
  const point = coordinatesFromEvent(event);
  state.pointer = point;
  $('#surfaceCoords').textContent = `X ${point.gx.toFixed(1).padStart(5, '0')}  Y ${point.gy.toFixed(1).padStart(5, '0')}`;
  if (!state.pointerDown || state.mode !== 'splash' || !state.lastPointer) return;
  const dx = point.x - state.lastPointer.x;
  const dy = point.y - state.lastPointer.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 1.5) {
    const steps = Math.min(9, Math.max(1, Math.ceil(distance / 13)));
    for (let step = 1; step <= steps; step += 1) {
      const ratio = step / steps;
      const gx = (state.lastPointer.x + dx * ratio) / point.rect.width * (state.field.width - 1);
      const gy = (state.lastPointer.y + dy * ratio) / point.rect.height * (state.field.rows - 1);
      const force = Math.min(1.2, .18 + distance * .012);
      addWaterImpulse(gx, gy, force, Math.max(2.4, state.field.width * .008), false);
    }
    if (distance > 15 && state.particles && Math.random() > .65) spawnBurst(point.x, point.y, .5, 3);
  }
  state.lastPointer = point;
  state.interacted = true;
  $('#centerPrompt').classList.add('hidden');
});

function endPointer(event) {
  state.pointerDown = false;
  state.lastPointer = null;
  if (event && panel.hasPointerCapture?.(event.pointerId)) panel.releasePointerCapture(event.pointerId);
}
panel.addEventListener('pointerup', endPointer);
panel.addEventListener('pointercancel', endPointer);
panel.addEventListener('lostpointercapture', () => { state.pointerDown = false; state.lastPointer = null; });

$('#splashModeButton').addEventListener('click', () => setMode('splash'));
$('#obstacleModeButton').addEventListener('click', () => setMode('obstacle'));
$('#dropButton').addEventListener('click', () => {
  const x = state.field.width * (.14 + Math.random() * .72);
  const y = state.field.rows * (.14 + Math.random() * .72);
  addWaterImpulse(x, y, 1.8, Math.max(3.5, state.field.width * .016), true);
});
$('#pauseButton').addEventListener('click', () => setPaused(state.running));
$('#clearButton').addEventListener('click', () => {
  state.field.clear({ keepObstacles: true });
  state.droplets = [];
  state.interacted = true;
  $('#centerPrompt').classList.add('hidden');
});

$('#waveSlider').addEventListener('input', (event) => {
  const value = Number(event.target.value);
  $('#waveOutput').textContent = value.toFixed(3);
  state.field.setParameters({ waveSpeed: value });
});
$('#dampingSlider').addEventListener('input', (event) => {
  const value = Number(event.target.value);
  $('#dampingOutput').textContent = value.toFixed(3);
  state.field.setParameters({ damping: value });
});

for (const [id, key] of [['reflectionToggle', 'reflection'], ['causticsToggle', 'caustics'], ['particlesToggle', 'particles']]) {
  $(`#${id}`).addEventListener('click', (event) => {
    state[key] = !state[key];
    setToggle(event.currentTarget, state[key]);
    applyRendererSettings();
  });
}

for (const button of document.querySelectorAll('.scene-option')) {
  button.addEventListener('click', () => {
    state.preset = button.dataset.preset;
    document.querySelectorAll('.scene-option').forEach((item) => item.classList.toggle('active', item === button));
    $('#surfaceMode').textContent = state.mode === 'splash' ? PRESET_NAMES[state.preset] : 'OBSTACLE EDIT';
    applyRendererSettings();
  });
}

$('#qualitySelect').addEventListener('change', (event) => {
  state.quality = event.target.value;
  createField({ keepObstacles: true });
});
$('#fullscreenButton').addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) await panel.requestFullscreen();
    else await document.exitFullscreen();
  } catch (error) {
    console.warn('Fullscreen is unavailable.', error);
  }
});
document.addEventListener('fullscreenchange', () => {
  window.setTimeout(() => { resizeFx(); state.renderer?.resize(); }, 80);
});
document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  event.preventDefault();
  setPaused(state.running);
});

const resizeObserver = new ResizeObserver(() => {
  resizeFx();
  state.renderer?.resize();
});
resizeObserver.observe(panel);

function animate(timestamp) {
  if (!state.lastFrame) state.lastFrame = timestamp;
  const rawDelta = (timestamp - state.lastFrame) / (1000 / 60);
  const delta = Math.min(1.5, Math.max(.1, rawDelta || 1));
  state.lastFrame = timestamp;
  state.elapsed += delta / 60;

  if (state.running) {
    state.field.step(delta);
    if (state.elapsed > state.nextAmbientAt && state.field.maxAmplitude < .03) {
      const x = state.field.width * (.15 + Math.random() * .70);
      const y = state.field.rows * (.18 + Math.random() * .64);
      addWaterImpulse(x, y, .10 + Math.random() * .10, 1.5 + Math.random() * 1.2, false);
      state.nextAmbientAt = state.elapsed + 2.4 + Math.random() * 3.5;
    }
  }
  state.renderer.render(state.elapsed);
  drawEffects(delta);
  updateTelemetry(delta);
  requestAnimationFrame(animate);
}

createField();
resizeFx();
requestAnimationFrame(animate);
