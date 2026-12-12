import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { breakChain, newTour, overtake, runSector } from "../src/game/tour";
import {
  restartDrive,
  resetVehicle,
  vehicle,
  struckCones,
  traffic,
  updateSimulation,
  latestImpact,
} from "../src/game/simulation";
import { useGame } from "../src/store/game";
import { input } from "../src/controls/state";

function drive(seconds: number) {
  for (let i = 0; i < 60 * seconds; i++) updateSimulation(1 / 60);
}

beforeEach(() => {
  restartDrive();
  useGame.setState({
    mode: "Challenge Mode",
    difficulty: "Balanced",
    density: 0,
    best: 0,
  });
});

test("standing start, split timing and excess metres carry into the next sector", () => {
  const tour = newTour();
  runSector(tour, 0, 8);
  assert.equal(tour.seconds, 0);
  runSector(tour, 999, 26.98);
  const split = runSector(tour, 2, 0.04);
  assert.equal(split?.time, 27);
  assert.equal(split?.medal?.name, "Gold");
  assert.equal(tour.points, 1000);
  assert.equal(tour.seconds, 0.02);
  assert.equal(tour.metres, 1);
  assert.equal(tour.sector, 2);
  assert.equal(runSector(tour, 999, 45)?.medal, undefined);
  assert.equal(tour.sector, 3);
});

test("streaks double close pass rewards, cap at five and expire after ten seconds", () => {
  const tour = newTour();
  assert.equal(overtake(tour, false), 100);
  assert.equal(overtake(tour, true), 400);
  for (let i = 0; i < 10; i++) overtake(tour, false);
  assert.equal(tour.chain, 5);
  runSector(tour, 300, 10);
  assert.equal(tour.chain, 0);
  overtake(tour, false);
  breakChain(tour, 2);
  assert.equal(tour.seconds, 12);
  assert.equal(tour.chain, 0);
});

test("a clean overtake scores once and a launch never earns pass points", () => {
  useGame.setState({ density: 0.1 });
  vehicle.speed = 43;
  vehicle.charge = 0.1;
  Object.assign(traffic[0], { s: 27, lane: 1.75, speed: 12, actualSpeed: 12 });
  Object.assign(traffic[1], { s: 55, lane: 5.25, speed: 10, actualSpeed: 10 });
  drive(0.6);
  assert.equal(useGame.getState().score, 100);
  assert.ok(vehicle.charge > 0.25);
  drive(1);
  assert.ok(traffic[1].motion?.flight);
  assert.equal(useGame.getState().score, 100);
  assert.equal(useGame.getState().tour.chain, 0);
  assert.ok(useGame.getState().tour.seconds > 3.4);
  assert.equal(useGame.getState().phase, "driving");
});

test("cones only move on direct contact and reset with a new drive", () => {
  vehicle.s = 625;
  vehicle.speed = 30;
  vehicle.x = 1.75;
  drive(1);
  assert.equal(struckCones.size, 0);
  restartDrive();
  vehicle.s = 625;
  vehicle.speed = 30;
  drive(1);
  assert.ok(struckCones.size >= 5);
  assert.ok(vehicle.speed > 20);
  assert.ok(useGame.getState().tour.seconds < 2.1);
  restartDrive();
  assert.equal(struckCones.size, 0);
});

test("boost runs out, reset cannot refill it and cooldown prevents stutter", () => {
  input.boost = input.throttle = true;
  drive(5.6);
  assert.ok(vehicle.cooling && vehicle.charge < 0.05);
  const charge = vehicle.charge;
  resetVehicle();
  assert.equal(vehicle.charge, charge);
  drive(7);
  assert.ok(!vehicle.cooling && vehicle.charge > 0.35);
});

test("cruise settles behind slower traffic and slow head-on contacts clear the lane", () => {
  useGame.setState({ mode: "Cruise Mode", density: 0.1 });
  Object.assign(traffic[0], { lane: 5.25, s: 70, actualSpeed: 14, speed: 14 });
  drive(20);
  assert.equal(latestImpact, null);
  assert.ok(traffic[0].s - vehicle.s > 15);
  assert.ok(vehicle.speed < 16);
  restartDrive();
  vehicle.x = -5.25;
  traffic[0].s = 25;
  vehicle.speed = 10;
  input.throttle = true;
  drive(3);
  assert.ok(vehicle.speed > 12 && vehicle.distance > 18);
});

test("a completed sector saves a personal best and restart clears the run only", () => {
  drive(2);
  assert.equal(useGame.getState().tour.seconds, 0);
  input.throttle = true;
  drive(32);
  const { best, tour, score } = useGame.getState();
  assert.ok(best > 20 && best < 32);
  assert.equal(tour.sector, 2);
  assert.ok(score >= 600);
  restartDrive("ready");
  assert.equal(useGame.getState().best, best);
  assert.equal(useGame.getState().score, 0);
  assert.equal(useGame.getState().tour.sector, 1);
});

test("controller dead zone, progressive steering and trigger pressure", async () => {
  const { steerAxis } = await import("../src/controls/gamepad");
  const { analog } = await import("../src/controls/state");
  assert.equal(steerAxis(0.08), 0);
  assert.equal(steerAxis(-1), -1);
  assert.ok(steerAxis(0.5) > 0 && steerAxis(0.5) < 0.5);
  analog.throttle = 0.45;
  drive(2);
  assert.ok(vehicle.speed > 4 && vehicle.speed < 9);
  analog.throttle = 0;
  analog.brake = 0.7;
  drive(2);
  assert.equal(vehicle.speed, 0);
});

test("RS gets off the line quicker than GT with the same controls", () => {
  input.throttle = true;
  drive(1.5);
  const standard = vehicle.speed;
  restartDrive();
  useGame.setState({ trim: "RS" });
  input.throttle = true;
  drive(1.5);
  assert.ok(vehicle.speed > standard * 1.05);
});
