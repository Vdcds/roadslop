import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { clearInput, input } from "../src/controls/input";
import {
  traffic,
  latestImpact,
  updateSimulation,
  vehicle,
  restartDrive,
  shiftGear,
} from "../src/game/simulation";
import { useGame } from "../src/store/game";
import {
  roadCenterLimit,
  ROAD_BORDER,
  PLAYER_HALF_WIDTH,
  PLAYER_HALF_LENGTH,
  bodiesOverlap,
} from "../src/game/collisions";

function advance(seconds: number) {
  for (let frame = 0; frame < seconds * 60; frame++) updateSimulation(1 / 60);
}
beforeEach(() => {
  restartDrive();
  useGame.setState({
    mode: "Endless Drive",
    transmission: "Automatic",
    difficulty: "Scenic",
    density: 0,
    autoWeather: false,
  });
});
test("driver can accelerate, steer, rev, and stop progressively", () => {
  input.throttle = true;
  advance(5);
  assert.ok(vehicle.speed > 25);
  const start = vehicle.x;
  input.right = true;
  advance(0.5);
  assert.ok(vehicle.x > start);
  input.right = false;
  input.rev = true;
  advance(1);
  assert.ok(vehicle.rpm > 6000);
  clearInput();
  input.brake = true;
  advance(5);
  assert.equal(vehicle.speed, 0);
});
test("stationary steering cannot slide the car and the whole car stays inside barriers", () => {
  input.right = true;
  advance(4);
  assert.equal(vehicle.x, 5.25);
  input.throttle = true;
  advance(10);
  assert.ok(vehicle.x <= roadCenterLimit(vehicle.heading) + 0.001);
  const halfWidth =
    PLAYER_HALF_WIDTH * Math.abs(Math.cos(vehicle.heading)) +
    PLAYER_HALF_LENGTH * Math.abs(Math.sin(vehicle.heading));
  assert.ok(vehicle.x + halfWidth <= ROAD_BORDER + 0.001);
  input.right = false;
  input.left = true;
  advance(12);
  assert.ok(vehicle.x >= -roadCenterLimit(vehicle.heading) - 0.001);
});
test("manual gears limit speed and only shift on demand, with safe downshifts", () => {
  useGame.setState({ transmission: "Manual" });
  input.throttle = true;
  advance(8);
  assert.equal(vehicle.gear, 1);
  assert.equal(vehicle.speed, 14);
  shiftGear(1);
  advance(4);
  assert.equal(vehicle.gear, 2);
  assert.ok(vehicle.speed > 14);
  shiftGear(-1);
  assert.equal(vehicle.gear, 2);
  clearInput();
  input.brake = true;
  advance(2);
  shiftGear(-1);
  assert.equal(vehicle.gear, 1);
  for (let i = 0; i < 10; i++) shiftGear(1);
  assert.equal(vehicle.gear, 6);
  for (let i = 0; i < 10; i++) shiftGear(-1);
  assert.equal(vehicle.gear, 1);
});
test("automatic shifting remains available and manual keys do not change automatic gears", () => {
  shiftGear(1);
  assert.equal(vehicle.gear, 1);
  input.throttle = true;
  advance(10);
  assert.ok(vehicle.gear >= 3);
  assert.ok(vehicle.speed > 25);
});
test("wet tires take longer to stop and build lateral speed more slowly", () => {
  function run(weather: "Golden hour" | "Light rain") {
    restartDrive();
    useGame.setState({ weather });
    advance(8);
    vehicle.speed = 30;
    vehicle.x = 0;
    input.right = true;
    advance(0.3);
    const lateralSpeed = vehicle.lateralSpeed;
    clearInput();
    input.brake = true;
    const start = vehicle.distance;
    advance(5);
    assert.equal(vehicle.speed, 0);
    return { lateralSpeed, stoppingDistance: vehicle.distance - start };
  }
  const dry = run("Golden hour");
  const wet = run("Light rain");
  assert.ok(wet.lateralSpeed < dry.lateralSpeed);
  assert.ok(wet.stoppingDistance > dry.stoppingDistance);
});
test("driving at 30 and 120 frames per second yields the same acceleration and lane change", () => {
  function run(fps: number) {
    restartDrive();
    useGame.setState({ weather: "Golden hour" });
    input.throttle = true;
    for (let frame = 0; frame < 5 * fps; frame++) updateSimulation(1 / fps);
    input.left = true;
    for (let frame = 0; frame < fps; frame++) updateSimulation(1 / fps);
    return { x: vehicle.x, speed: vehicle.speed, distance: vehicle.distance };
  }
  assert.deepEqual(run(30), run(120));
});
test("pause freezes movement and Cruise sustains an endless drive", () => {
  useGame.setState({ mode: "Cruise Mode" });
  advance(15);
  assert.ok(vehicle.speed > 24);
  useGame.setState({ phase: "paused" });
  const stoppedAt = vehicle.s;
  advance(5);
  assert.equal(vehicle.s, stoppedAt);
  useGame.setState({ phase: "driving" });
  advance(600);
  assert.ok(vehicle.distance > 14000);
});
function setUpRearImpact(
  playerSpeed: number,
  trafficSpeed: number,
  offset = 0,
) {
  useGame.setState({ density: 1 });
  vehicle.speed = playerSpeed;
  const car = traffic[0];
  car.s = vehicle.s + 4.5;
  car.lane = vehicle.x + offset;
  car.speed = trafficSpeed;
  car.actualSpeed = trafficSpeed;
  return car;
}

test("a traffic bump pushes the car and leaves driving controls active in every mode", () => {
  for (const mode of [
    "Endless Drive",
    "Cruise Mode",
    "Challenge Mode",
  ] as const) {
    restartDrive();
    useGame.setState({ mode });
    const car = setUpRearImpact(27, 15);
    input.throttle = true;
    updateSimulation(0.01);
    assert.ok(latestImpact);
    assert.equal(useGame.getState().phase, "driving");
    assert.equal(input.throttle, true);
    assert.equal(car.motion?.flight, null);
    assert.ok(car.actualSpeed > 15);
    assert.ok(vehicle.speed > 0 && vehicle.speed < 27);
    const atContact = vehicle.distance;
    advance(0.3);
    assert.ok(vehicle.distance > atContact + 4);
  }
});

test("high road speed alone does not launch a car traveling at nearly the same speed", () => {
  const car = setUpRearImpact(45, 43);
  updateSimulation(0.01);
  assert.equal(car.motion?.flight, null);
});

test("a hard impact launches traffic off the road while the player continues driving", () => {
  const car = setUpRearImpact(48, 12);
  input.throttle = true;
  updateSimulation(0.01);
  assert.ok(car.motion?.flight);
  assert.equal(input.throttle, true);
  const atContact = vehicle.distance;
  advance(0.55);
  assert.ok(car.motion.flight.height > 3);
  assert.ok(car.lane + car.motion.offset > ROAD_BORDER);
  assert.ok(Math.abs(car.motion.yaw) > 0.5);
  assert.ok(vehicle.distance > atContact + 14);
  assert.equal(useGame.getState().phase, "driving");

  useGame.getState().pause();
  const height = car.motion.flight.height;
  advance(0.5);
  assert.equal(car.motion.flight.height, height);
  useGame.getState().pause();
  advance(2);
  assert.equal(car.motion.flight.height, 0);
  vehicle.s = car.s + 65;
  updateSimulation(0.01);
  assert.equal(car.motion, null);
  assert.equal(car.actualSpeed, car.speed);
});

test("an off-center bump turns the struck car without launching it", () => {
  const car = setUpRearImpact(25, 12, -1.3);
  updateSimulation(0.01);
  advance(0.3);
  assert.ok(car.motion);
  assert.equal(car.motion.flight, null);
  assert.ok(Math.abs(car.motion.yaw) > 0.01);
});
test("nearby cars in separate lanes do not collide and rotated corners are detected", () => {
  const body = { x: 0, s: 0, heading: 0, halfWidth: 1.25, halfLength: 2.45 };
  assert.equal(bodiesOverlap(body, { ...body, x: 3.5 }), false);
  assert.equal(bodiesOverlap(body, { ...body, s: 5 }), false);
  assert.equal(bodiesOverlap(body, { ...body, x: 2.3 }), true);
  assert.equal(bodiesOverlap(body, { ...body, x: 2.8, heading: 0.4 }), true);
});

test("weight transfers outward, settles on release and dips when braking", () => {
  vehicle.x = 0;
  input.throttle = true;
  advance(2);
  assert.ok(vehicle.pitch > 0);
  input.right = true;
  advance(0.24);
  assert.ok(vehicle.roll > 0 && vehicle.roll < 0.05);
  assert.ok(vehicle.turnAngle > 0);
  clearInput();
  advance(1);
  assert.ok(Math.abs(vehicle.roll) < 0.005);
  input.brake = true;
  advance(0.35);
  assert.ok(vehicle.pitch < -0.01);
  advance(3);
  assert.ok(Math.abs(vehicle.pitch) < 0.001);
});

test("the inside wheel steers more sharply and steering in place never rolls the tires", async () => {
  const { wheelSteering } = await import("../src/game/vehicleDynamics");
  input.right = true;
  advance(1);
  const outer = wheelSteering(vehicle.wheelCurvature, -1.1);
  const inner = wheelSteering(vehicle.wheelCurvature, 1.1);
  assert.ok(inner < outer && outer < 0);
  assert.equal(vehicle.wheel, 0);
  assert.equal(vehicle.turnAngle, 0);
});
