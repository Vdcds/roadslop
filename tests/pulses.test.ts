import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { analog, input, tapFire } from "../src/controls/state";
import { pulseRun } from "../src/game/pulses";
import {
  resetVehicle,
  restartDrive,
  updateSimulation,
  vehicle,
} from "../src/game/simulation";
import { useGame } from "../src/store/game";

function drive(frames: number) {
  for (let i = 0; i < frames; i++) updateSimulation(1 / 60);
}
beforeEach(() => {
  restartDrive();
  useGame.setState({ mode: "Challenge Mode", density: 0, cannon: true });
});

test("short tap hits the first ring once, restores energy and scores in Challenge", () => {
  vehicle.charge = 0.25;
  tapFire();
  drive(1);
  assert.equal(pulseRun.shots.length, 1);
  drive(28);
  assert.equal(pulseRun.hits, 1);
  assert.ok(pulseRun.burst);
  assert.ok(vehicle.charge > 0.47);
  assert.equal(useGame.getState().score, 150);
  input.fire = true;
  drive(600);
  assert.equal(pulseRun.hits, 1);
  assert.equal(useGame.getState().score, 150);
  assert.ok(pulseRun.shots.length <= 6);
});

test("misses, pauses and resetting do not award hits", () => {
  vehicle.x = -5.25;
  analog.fire = true;
  drive(40);
  assert.equal(pulseRun.hits, 0);
  assert.ok(pulseRun.shots.length > 0);
  useGame.getState().pause();
  const before = structuredClone(pulseRun);
  drive(120);
  assert.deepEqual(pulseRun, before);
  resetVehicle();
  assert.equal(pulseRun.shots.length, 0);
  assert.equal(analog.fire, false);
});

test("switching off the cannon clears pulses and cannot farm the same ring", () => {
  input.fire = true;
  drive(30);
  useGame.setState({ cannon: false });
  drive(60);
  assert.equal(pulseRun.shots.length, 0);
  useGame.setState({ cannon: true });
  drive(60);
  assert.equal(pulseRun.hits, 1);
  restartDrive();
  assert.equal(pulseRun.hits, 0);
  assert.equal(useGame.getState().rings, 0);
  assert.equal(pulseRun.rings.length, 0);
});

test("sustained driving recycles rings and keeps the projectile pool bounded", () => {
  input.fire = input.throttle = true;
  useGame.setState({ difficulty: "Scenic" });
  for (let i = 0; i < 1600; i++) {
    updateSimulation(0.08);
    assert.equal(pulseRun.rings.length, 3);
    assert.ok(pulseRun.shots.length <= 6);
    assert.ok(pulseRun.rings[0].s >= vehicle.s - 5);
  }
  assert.ok(pulseRun.hits > 20);
});
