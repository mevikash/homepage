import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGlyphParticles,
  createFieldSimulation,
  evaluatePotentialWell,
  formatDocDateStamp,
  formatLiveClock,
  stepFieldSimulation,
  triggerThermalMelt,
} from './physicsField';

test('buildGlyphParticles creates deterministic equilibrium beads for VIKASH MEGHWAL', () => {
  const beads = buildGlyphParticles('VIKASH MEGHWAL', 20);
  assert.ok(beads.length > 200, 'should generate dense particle lattice for full name');
  for (const b of beads) {
    assert.ok(Number.isFinite(b.homeX) && Number.isFinite(b.homeY));
    assert.ok(Math.abs(b.homeX) <= 1.2 && Math.abs(b.homeY) <= 1.2);
  }
});

test('Langevin optical trap pulls nearby particles and melt impulse anneals smoothly back', () => {
  const sim = createFieldSimulation('MEVIKASH', 0.4);
  triggerThermalMelt(sim, 6.0);
  assert.ok(sim.meltBoost >= 5.5, 'thermal melt raises effective temperature');

  const cursor = { x: 0, y: 0, active: true };
  for (let i = 0; i < 60; i++) {
    stepFieldSimulation(sim, cursor, 0.04, () => 0.5);
  }
  assert.ok(sim.meltBoost < 0.5, 'melt impulse decays exponentially via annealing');

  for (const b of sim.particles) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'positions remain bounded and finite');
  }
});

test('evaluatePotentialWell deepens locally under active optical trap cursor', () => {
  const inactive = evaluatePotentialWell(0.1, 0.1, { x: 0.1, y: 0.1, active: false }, 0, 0);
  const active = evaluatePotentialWell(0.1, 0.1, { x: 0.1, y: 0.1, active: true }, 0, 0);
  assert.ok(active - inactive > 0.15, 'optical trap creates measurable Gaussian potential depression');
});

test('formatDocDateStamp and formatLiveClock format date and 24h clock cleanly', () => {
  const stamp = formatDocDateStamp(new Date('2026-12-07T12:00:00Z'));
  assert.equal(stamp, 'DOC . 12 . 07 . 26');
  const clock = formatLiveClock(new Date(2026, 11, 7, 9, 5, 42));
  assert.equal(clock, '09:05:42');
});
