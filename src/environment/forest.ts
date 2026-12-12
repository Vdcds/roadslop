import * as THREE from "three";
import { random, roadX } from "../game/simulation";
import { landscapeHeight, zoneAt } from "./zones";

// Crossed, alpha-cut silhouettes for the more distant stands. The branches are
// drawn once, so extra layers of hillside forest need only four triangles per tree.
function treeMask() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(124, 512);
  ctx.lineTo(128, 2);
  ctx.lineTo(132, 512);
  ctx.fill();
  ctx.lineCap = "round";
  for (let i = 0; i < 130; i++) {
    const side = i % 2 ? -1 : 1;
    const y = 14 + i * 3.14;
    const spread =
      side *
      (6 + Math.pow(y / 440, 0.87) * 111) *
      (0.45 + 0.55 * random(i + 4));
    const slope = (random(i + 99) * 0.35 + 0.15) * Math.abs(spread) - 8;
    const shade = Math.round(115 + random(i + 27) * 95 + (1 - y / 500) * 40);
    ctx.strokeStyle = "rgb(" + [shade, shade, shade] + ")";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.quadraticCurveTo(
      128 + spread * 0.62,
      y + slope,
      128 + spread,
      y + slope * 0.76,
    );
    ctx.stroke();
    for (let j = 0; j < 24; j++) {
      const t = j / 24;
      const bx = 128 + spread * t,
        by = y + slope * t * (2 - 1.24 * t);
      const length =
        (3 + random(i * 101 + j) * 19) * (1 - t * 0.66) * Math.min(1, y / 110);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + side * length * 0.62, by + length * (j % 3 ? 1 : -0.72));
      ctx.lineWidth = 1.4 + length * 0.2;
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const distantGeometry = new THREE.BufferGeometry();
distantGeometry.setAttribute(
  "position",
  new THREE.Float32BufferAttribute(
    [
      -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0, 0, 0, -1, 0, 0, 1, 0, 1, -1, 0, 1,
      1,
    ],
    3,
  ),
);
distantGeometry.setAttribute(
  "uv",
  new THREE.Float32BufferAttribute(
    [0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1],
    2,
  ),
);
distantGeometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
distantGeometry.computeVertexNormals();
distantGeometry.userData.shared = true;
const distantMaterial = new THREE.MeshLambertMaterial({
  map: treeMask(),
  side: THREE.DoubleSide,
  alphaTest: 0.28,
  alphaToCoverage: true,
});
const transform = new THREE.Object3D();

export function forestStand(index: number, density: number) {
  const start = index * 80;
  const zone = zoneAt(start + 40);
  const count = Math.ceil(zone.trees * (114 + density * 2));
  const stand = new THREE.InstancedMesh(
    distantGeometry,
    distantMaterial,
    count,
  );
  const color = new THREE.Color();
  stand.name = "Hillside forest";
  stand.userData.noShadow = true;
  for (let i = 0; i < count; i++) {
    const key = index * 317 + i;
    const s = start + random(key) * 80;
    const side = zone.lake > 0.4 || i % 2 ? 1 : -1;
    const offset = side * (79 + random(key + 126) ** 1.25 * 135);
    const height = 6 + random(key + 34) * 12;
    const width = height * (0.21 + random(key + 76) * 0.14);
    transform.position.set(
      roadX(s) + offset,
      landscapeHeight(s, offset) - height * 0.1,
      -s,
    );
    transform.rotation.y = random(key + 57) * Math.PI;
    transform.scale.set(width, height, width);
    transform.updateMatrix();
    stand.setMatrixAt(i, transform.matrix);
    color.setHSL(
      0.37 + random(key + 12) * 0.08,
      0.19,
      0.2 + random(key + 69) * 0.09,
    );
    stand.setColorAt(i, color);
  }
  return stand;
}
