import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createCameraRig } from "../src/systems/camera";
import {
  vehicle,
  terrainY,
  restartDrive,
  roadHeading,
} from "../src/game/simulation";
import { roadCenterLimit } from "../src/game/collisions";
import { input } from "../src/controls/state";

test("chase camera frames the whole GT on desktop and portrait viewports at either road edge", () => {
  for (const aspect of [16 / 9, 390 / 844])
    for (const x of [-roadCenterLimit(0), roadCenterLimit(0)]) {
      restartDrive();
      vehicle.x = x;
      const camera = new THREE.PerspectiveCamera(55, aspect, 0.08, 2800);
      const rig = createCameraRig(camera);
      for (let frame = 0; frame < 180; frame++)
        rig.update(1 / 60, "Chase", false);
      camera.updateMatrixWorld();
      const transform = new THREE.Matrix4().makeRotationY(
        -roadHeading(vehicle.s),
      );
      for (const width of [-1.35, 1.35])
        for (const height of [0, 1.5])
          for (const length of [-2.45, 2.45]) {
            const point = new THREE.Vector3(width, height, length)
              .applyMatrix4(transform)
              .add(new THREE.Vector3(x, terrainY(vehicle.s), 0))
              .project(camera);
            assert.ok(
              Math.abs(point.x) < 0.95 && Math.abs(point.y) < 0.95,
              "Vehicle should fit inside the viewport",
            );
          }
    }
});

test("the chase camera widens at speed and stays steady at constant throttle", () => {
  restartDrive();
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.08, 2800);
  const rig = createCameraRig(camera);
  for (let frame = 0; frame < 180; frame++) rig.update(1 / 60, "Chase", false);
  const slowFov = camera.fov;
  vehicle.speed = 50;
  input.throttle = true;
  for (let frame = 0; frame < 240; frame++) rig.update(1 / 60, "Chase", false);
  const height = camera.position.y;
  assert.ok(camera.fov > slowFov + 8);
  for (let frame = 0; frame < 60; frame++) {
    rig.update(1 / 60, "Chase", false);
    assert.ok(Math.abs(camera.position.y - height) < 0.0001);
  }
});
