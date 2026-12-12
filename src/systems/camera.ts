import * as THREE from "three";
import {
  latestImpact,
  roadX,
  roadHeading,
  terrainY,
  vehicle,
} from "../game/simulation";
import type { CameraMode } from "../store/game";

export function createCameraRig(camera: THREE.Camera) {
  const desired = new THREE.Vector3();
  const target = new THREE.Vector3();
  const look = new THREE.Vector3(5.25, 1, -12);
  let clock = 0;
  let first = true;
  let speed = 0;
  let bank = 0;
  return {
    update(dt: number, mode: CameraMode, ready: boolean) {
      clock += dt;
      const height = terrainY(vehicle.s);
      speed = THREE.MathUtils.damp(speed, vehicle.speed, 3, dt);
      const pace = THREE.MathUtils.smoothstep(speed, 5, 55);
      const portrait =
        camera instanceof THREE.PerspectiveCamera && camera.aspect < 1;
      const chaseOffset = mode === "Chase" ? (portrait ? 0.58 : 1.18) : 0;
      const heading = roadHeading(vehicle.s) + vehicle.heading;
      if (ready) {
        const aspect =
          camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1.6;
        const yaw = (portrait ? 0.68 : 0.88) + 0.038 * Math.sin(clock * 0.15);
        const distance = portrait
          ? Math.max(8.1, 6.35 / aspect)
          : (9.65 * 1.6) / Math.min(1.85, aspect);
        desired.set(
          vehicle.x - Math.sin(yaw) * distance,
          height + (portrait ? 2.15 : 1.57),
          Math.cos(yaw) * distance,
        );
        const frame = yaw - (portrait ? -0.027 : Math.atan(0.115 * aspect));
        target.set(
          desired.x + Math.sin(frame) * distance,
          height + (portrait ? 0.35 : 1.48),
          desired.z - Math.cos(frame) * distance,
        );
      } else if (mode === "Cinematic") {
        const angle = clock * 0.08;
        desired.set(
          vehicle.x + Math.sin(angle) * 7,
          height + 2.2 + Math.sin(angle * 0.6) * 0.6,
          Math.cos(angle) * 8,
        );
        target.set(vehicle.x, height + 0.8, 0);
      } else {
        if (mode === "Chase") {
          const distance = (portrait ? 10.2 : 7.7) + pace * 1.4;
          const followHeading = roadHeading(vehicle.s) + vehicle.heading * 0.5;
          desired.set(
            vehicle.x - Math.sin(followHeading) * distance - chaseOffset,
            height + (portrait ? 2.36 : 1.92) + pace * 0.22,
            Math.cos(followHeading) * distance,
          );
        }
        if (mode === "Hood")
          desired.set(
            vehicle.x + Math.sin(heading) * 1.15,
            height + 1.2,
            -Math.cos(heading) * 1.15,
          );
        if (mode === "Cockpit")
          desired.set(
            vehicle.x + Math.sin(heading) * 0.19,
            height + 1.16,
            -Math.cos(heading) * 0.19,
          );
        const ahead = mode === "Chase" ? 15 + pace * 10 : 46 + pace * 16;
        target.set(
          roadX(vehicle.s + ahead) -
            roadX(vehicle.s) +
            vehicle.x +
            chaseOffset * 1.8,
          terrainY(vehicle.s + ahead) + (mode === "Chase" ? 0.73 : 1),
          -ahead,
        );
      }
      if (latestImpact && vehicle.time - latestImpact.time < 0.7) {
        const { contact, time, severity } = latestImpact;
        const elapsed = vehicle.time - time;
        const recoil =
          Math.sin(elapsed * 19) * Math.exp(-elapsed * 8.5) * severity;
        desired.x -= recoil * contact.normalX * 0.55;
        desired.y += recoil * 0.28;
        desired.z += recoil * contact.normalS * 0.7;
      }
      camera.position.lerp(
        desired,
        first ? 1 : -Math.expm1(-dt * (ready ? 2 : 8)),
      );
      look.lerp(target, first ? 1 : -Math.expm1(-dt * 7));
      bank = THREE.MathUtils.damp(bank, vehicle.roll * -0.12, 4, dt);
      camera.up.set(bank, 1, 0).normalize();
      camera.lookAt(look);
      if (camera instanceof THREE.PerspectiveCamera) {
        const fov = ready
          ? portrait
            ? 52
            : 38
          : mode === "Cinematic"
            ? 44
            : mode === "Chase"
              ? (portrait ? 62 : 53) + pace * 11 + vehicle.boost * 3.5
              : 64 + pace * 9;
        if (Math.abs(fov - camera.fov) > 0.01) {
          camera.fov = first
            ? fov
            : THREE.MathUtils.damp(camera.fov, fov, 5, dt);
          camera.updateProjectionMatrix();
        }
      }
      first = false;
    },
  };
}
