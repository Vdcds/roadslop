import * as THREE from "three";
import { disposeObject, box } from "../entities/car";
import { roadX, terrainY, vehicle } from "../game/simulation";

// A single pair of illuminated timing posts, recycled once the camera clears them.
export function createCheckpoint() {
  const group = new THREE.Group();
  const casing = new THREE.MeshStandardMaterial({
    color: "#24232c",
    roughness: 0.48,
  });
  const light = new THREE.MeshBasicMaterial({
    color: "#ffae65",
    toneMapped: false,
  });
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 768;
  const ink = canvas.getContext("2d")!;
  ink.fillStyle = "#201f2a";
  ink.fillRect(0, 0, 128, 768);
  ink.fillStyle = "#ffba79";
  for (let i = 0; i < 16; i++)
    ink.fillRect(
      (i % 4) * 32,
      Math.floor(i / 4) * 32,
      ((i + Math.floor(i / 4)) % 2) * 32,
      32,
    );
  ink.translate(88, 720);
  ink.rotate(-Math.PI / 2);
  ink.font = "bold 70px sans-serif";
  ink.fillText("S P L I T", 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  for (const side of [-1, 1]) {
    const x = side * 7.82;
    box(group, [0.59, 4, 0.24], [x, 2, 0], casing);
    box(group, [0.07, 4, 0.28], [x - side * 0.29, 2, 0], light);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.3), sign);
    face.position.set(x, 2.32, 0.125);
    group.add(face);
  }
  // Follow road coordinates across the highway, including through tight bends.
  for (const offset of [-0.42, 0.42])
    box(group, [14.75, 0.012, 0.105], [0, 0.034, offset], light);
  let post = -Infinity;
  return {
    group,
    update(remaining: number | null) {
      if (remaining === null) {
        group.visible = false;
        post = -Infinity;
        return;
      }
      if (vehicle.s > post + 16 || remaining < 100)
        post = vehicle.s + remaining;
      group.visible = post - vehicle.s < 360;
      group.position.set(
        roadX(post) - roadX(vehicle.s),
        terrainY(post),
        vehicle.s - post,
      );
    },
    dispose() {
      disposeObject(group);
    },
  };
}
