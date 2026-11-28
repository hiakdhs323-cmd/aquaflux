import test from 'node:test';
import assert from 'node:assert/strict';
import { WaterField } from '../src/water-core.js';

test('a ripple impulse creates a measurable wave', () => {
  const water = new WaterField(48, 32);
  water.splash(24, 16, 0.8, 3);
  water.step(1);
  assert.ok(water.heightAt(24, 16) > 0);
});

test('a ripple propagates to neighboring cells', () => {
  const water = new WaterField(48, 32, { waveSpeed: 0.18, damping: 0.995 });
  water.splash(24, 16, 1, 2);
  for (let i = 0; i < 8; i += 1) water.step(1);
  assert.ok(Math.abs(water.heightAt(25, 16)) > 0.001);
});

test('solid obstacles remain dry and block the wave field', () => {
  const water = new WaterField(64, 40);
  const stone = water.addObstacle(32, 20, 5);
  water.splash(32, 20, 1, 4);
  for (let i = 0; i < 4; i += 1) water.step(1);
  assert.ok(stone.id);
  assert.equal(water.heightAt(32, 20), 0);
  assert.equal(water.velocityAt(32, 20), 0);
});

test('removing an obstacle restores the water surface', () => {
  const water = new WaterField(40, 30);
  const obstacle = water.addObstacle(20, 15, 4);
  assert.equal(water.removeObstacle(obstacle.id), true);
  water.splash(20, 15, 0.7, 2);
  water.step(1);
  assert.ok(water.heightAt(20, 15) > 0);
});

test('simulation values stay finite during repeated updates', () => {
  const water = new WaterField(80, 48, { waveSpeed: 0.2, damping: 0.992 });
  for (let i = 0; i < 10; i += 1) water.splash(8 + i * 6, 22, 0.65, 4);
  for (let i = 0; i < 180; i += 1) water.step(1);
  for (const value of water.height) assert.ok(Number.isFinite(value));
  for (const value of water.velocity) assert.ok(Number.isFinite(value));
});
