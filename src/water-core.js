const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * A damped, finite-difference height-field solver.
 * Coordinates and radii are measured in grid cells.
 */
export class WaterField {
  constructor(width, height, options = {}) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 8 || height < 8) {
      throw new RangeError('WaterField dimensions must be integers of at least 8 × 8.');
    }

    this.width = width;
    this.rows = height;
    this.size = width * height;
    this.waveSpeed = clamp(options.waveSpeed ?? 0.18, 0.02, 0.235);
    this.damping = clamp(options.damping ?? 0.992, 0.9, 0.9998);
    this.height = new Float32Array(this.size);
    this.velocity = new Float32Array(this.size);
    this.nextHeight = new Float32Array(this.size);
    this.nextVelocity = new Float32Array(this.size);
    this.solid = new Uint8Array(this.size);
    this.obstacles = [];
    this.nextObstacleId = 1;
    this.maxAmplitude = 0;
  }

  setParameters({ waveSpeed = this.waveSpeed, damping = this.damping } = {}) {
    this.waveSpeed = clamp(Number(waveSpeed), 0.02, 0.235);
    this.damping = clamp(Number(damping), 0.9, 0.9998);
  }

  splash(x, y, strength = 0.8, radius = 3) {
    const cx = Number(x);
    const cy = Number(y);
    const force = clamp(Number(strength), -4, 4);
    const r = clamp(Number(radius), 0.75, 24);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(force) || !Number.isFinite(r)) return;

    const minX = Math.max(1, Math.floor(cx - r * 2.2));
    const maxX = Math.min(this.width - 2, Math.ceil(cx + r * 2.2));
    const minY = Math.max(1, Math.floor(cy - r * 2.2));
    const maxY = Math.min(this.rows - 2, Math.ceil(cy + r * 2.2));
    const invRadius = 1 / (r * r * 0.72);

    for (let py = minY; py <= maxY; py += 1) {
      const dy = py - cy;
      for (let px = minX; px <= maxX; px += 1) {
        const index = py * this.width + px;
        if (this.solid[index]) continue;
        const dx = px - cx;
        const distanceSquared = dx * dx + dy * dy;
        const falloff = Math.exp(-distanceSquared * invRadius);
        this.velocity[index] += force * falloff;
      }
    }
  }

  addObstacle(x, y, radius = 5) {
    const obstacle = {
      id: this.nextObstacleId++,
      x: clamp(Math.round(Number(x)), 2, this.width - 3),
      y: clamp(Math.round(Number(y)), 2, this.rows - 3),
      radius: clamp(Number(radius), 2, Math.min(this.width, this.rows) * 0.12),
    };
    if (!Number.isFinite(obstacle.x) || !Number.isFinite(obstacle.y) || !Number.isFinite(obstacle.radius)) {
      throw new TypeError('Obstacle coordinates and radius must be finite numbers.');
    }
    this.obstacles.push(obstacle);
    this.#rebuildSolidMask();
    return { ...obstacle };
  }

  removeObstacle(id) {
    const oldLength = this.obstacles.length;
    this.obstacles = this.obstacles.filter((obstacle) => obstacle.id !== id);
    if (this.obstacles.length === oldLength) return false;
    this.#rebuildSolidMask();
    return true;
  }

  obstacleAt(x, y, padding = 0) {
    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const obstacle = this.obstacles[i];
      const dx = x - obstacle.x;
      const dy = y - obstacle.y;
      if (dx * dx + dy * dy <= (obstacle.radius + padding) ** 2) return obstacle;
    }
    return null;
  }

  step(delta = 1) {
    const dt = clamp(Number(delta), 0.1, 1.5);
    const width = this.width;
    const height = this.rows;
    const currentHeight = this.height;
    const currentVelocity = this.velocity;
    const nextHeight = this.nextHeight;
    const nextVelocity = this.nextVelocity;
    const solid = this.solid;
    const damping = this.damping ** dt;
    const wave = this.waveSpeed * dt;
    let maxAmplitude = 0;

    for (let y = 0; y < height; y += 1) {
      const row = y * width;
      const rowAbove = Math.max(0, y - 1) * width;
      const rowBelow = Math.min(height - 1, y + 1) * width;
      for (let x = 0; x < width; x += 1) {
        const index = row + x;
        if (solid[index]) {
          nextHeight[index] = 0;
          nextVelocity[index] = 0;
          continue;
        }

        const h = currentHeight[index];
        const leftIndex = x > 0 ? index - 1 : index;
        const rightIndex = x + 1 < width ? index + 1 : index;
        const upIndex = y > 0 ? rowAbove + x : index;
        const downIndex = y + 1 < height ? rowBelow + x : index;

        // Mirror the height at solid boundaries to create a reflective, no-flow edge.
        const left = solid[leftIndex] ? h : currentHeight[leftIndex];
        const right = solid[rightIndex] ? h : currentHeight[rightIndex];
        const up = solid[upIndex] ? h : currentHeight[upIndex];
        const down = solid[downIndex] ? h : currentHeight[downIndex];
        const laplacian = left + right + up + down - 4 * h;
        const velocity = (currentVelocity[index] + laplacian * wave) * damping;
        const next = h + velocity * dt;

        nextVelocity[index] = Math.abs(velocity) < 0.00001 ? 0 : velocity;
        nextHeight[index] = Math.abs(next) < 0.00001 ? 0 : next;
        maxAmplitude = Math.max(maxAmplitude, Math.abs(next));
      }
    }

    this.height = nextHeight;
    this.velocity = nextVelocity;
    this.nextHeight = currentHeight;
    this.nextVelocity = currentVelocity;
    this.maxAmplitude = maxAmplitude;
  }

  clear({ keepObstacles = false } = {}) {
    this.height.fill(0);
    this.velocity.fill(0);
    this.nextHeight.fill(0);
    this.nextVelocity.fill(0);
    this.maxAmplitude = 0;
    if (!keepObstacles) {
      this.obstacles = [];
      this.solid.fill(0);
    }
  }

  heightAt(x, y) {
    return this.height[this.#index(x, y)];
  }

  velocityAt(x, y) {
    return this.velocity[this.#index(x, y)];
  }

  #index(x, y) {
    const ix = clamp(Math.round(Number(x)), 0, this.width - 1);
    const iy = clamp(Math.round(Number(y)), 0, this.rows - 1);
    return iy * this.width + ix;
  }

  #rebuildSolidMask() {
    this.solid.fill(0);
    for (const obstacle of this.obstacles) {
      const minX = Math.max(0, Math.floor(obstacle.x - obstacle.radius));
      const maxX = Math.min(this.width - 1, Math.ceil(obstacle.x + obstacle.radius));
      const minY = Math.max(0, Math.floor(obstacle.y - obstacle.radius));
      const maxY = Math.min(this.rows - 1, Math.ceil(obstacle.y + obstacle.radius));
      const radiusSquared = obstacle.radius * obstacle.radius;
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          const dx = x - obstacle.x;
          const dy = y - obstacle.y;
          if (dx * dx + dy * dy <= radiusSquared) {
            const index = y * this.width + x;
            this.solid[index] = 1;
            this.height[index] = 0;
            this.velocity[index] = 0;
            this.nextHeight[index] = 0;
            this.nextVelocity[index] = 0;
          }
        }
      }
    }
  }
}
