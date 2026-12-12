import * as THREE from "three";
import { box } from "../entities/car";
import { roadX, terrainY, random } from "../game/simulation";
import { landscapeHeight, zoneAt } from "./zones";

const concrete = new THREE.MeshStandardMaterial({
  color: "#a49e8e",
  roughness: 0.92,
});
const walls = new THREE.MeshStandardMaterial({
  color: "#b8aa91",
  roughness: 0.9,
});
const roofMaterial = new THREE.MeshStandardMaterial({
  color: "#51483e",
  roughness: 0.85,
});
const metal = new THREE.MeshStandardMaterial({
  color: "#727e7d",
  metalness: 0.65,
  roughness: 0.4,
});
const warmWindow = new THREE.MeshStandardMaterial({
  color: "#e0bc7c",
  emissive: "#e9b666",
  emissiveIntensity: 0.55,
});
const pumpMaterial = new THREE.MeshStandardMaterial({
  color: "#8e4b3d",
  roughness: 0.6,
});
const roadSignMaterials = new Map<string, THREE.MeshStandardMaterial>();
const bladePositions: number[] = [];
for (let blade = 0; blade < 7; blade++) {
  const angle = blade * 2.4,
    x = Math.cos(angle) * 0.2,
    z = Math.sin(angle) * 0.2,
    height = 0.23 + random(blade) * 0.34;
  bladePositions.push(
    x - 0.023,
    0,
    z,
    x + 0.023,
    0,
    z,
    x + Math.sin(angle) * 0.12,
    height,
    z + 0.08,
  );
}
const blades = new THREE.BufferGeometry();
blades.setAttribute(
  "position",
  new THREE.Float32BufferAttribute(bladePositions, 3),
);
blades.computeVertexNormals();
blades.userData.shared = true;
const wind = { value: 0 };
const grassMaterial = new THREE.MeshStandardMaterial({
  color: "#766642",
  roughness: 1,
  side: THREE.DoubleSide,
});
grassMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.windTime = wind;
  shader.vertexShader = "uniform float windTime;\n" + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    "#include <begin_vertex>\ntransformed.x += sin(windTime*1.4 + instanceMatrix[3].x*.3 + instanceMatrix[3].z*.12)*position.y*position.y*.18;",
  );
};
const dummy = new THREE.Object3D();
export function animateRoadside(time: number) {
  wind.value = time;
}

function signMaterial(label: string) {
  const existing = roadSignMaterials.get(label);
  if (existing) return existing;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#244640";
    context.fillRect(0, 0, 512, 256);
    context.strokeStyle = "#dde3c9";
    context.lineWidth = 7;
    context.strokeRect(15, 15, 482, 226);
    context.fillStyle = "#edf0db";
    context.font = "bold 26px sans-serif";
    context.fillText("AFTERGLOW SCENIC ROUTE", 38, 64);
    context.font = "36px sans-serif";
    context.fillText(label, 38, 133);
    context.font = "26px sans-serif";
    context.fillText("Keep right    •    Enjoy the view", 38, 203);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.38,
    metalness: 0.12,
    emissive: "#91a091",
    emissiveMap: texture,
    emissiveIntensity: 0.12,
  });
  roadSignMaterials.set(label, material);
  return material;
}
function house(root: THREE.Group, s: number, offset: number, seed: number) {
  const x = roadX(s) + offset,
    y = landscapeHeight(s, offset);
  box(root, [7, 4, 6], [x, y + 2, -s], walls);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.7, 2.6, 4),
    roofMaterial,
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(x, y + 5.2, -s);
  root.add(roof);
  for (const windowX of [-2, 1.5]) {
    box(
      root,
      [1.2, 1.4, 0.05],
      [x + windowX, y + 2.2, -s + 3.03],
      random(seed + windowX) > 0.3 ? warmWindow : metal,
    );
  }
  box(root, [0.8, 3.7, 0.8], [x + 1.5, y + 5, -s - 0.7], concrete);
}
export function createRoadside(index: number, grassCount: number) {
  const root = new THREE.Group(),
    start = index * 80;
  const zone = zoneAt(start + 40);
  const grass = new THREE.InstancedMesh(blades, grassMaterial, grassCount);
  for (let i = 0; i < grassCount; i++) {
    const s = start + random(i * 13 + index * 757) * 80;
    const offset =
      (i % 2 ? -1 : 1) * (9.1 + Math.pow(random(i * 53 + index), 2) * 22);
    dummy.position.set(roadX(s) + offset, landscapeHeight(s, offset), -s);
    dummy.rotation.set(0, random(i + index) * 6, 0);
    dummy.scale.setScalar(0.6 + random(i * 2) * 0.8);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
  }
  root.add(grass);
  if (index % 7 === 1) {
    const s = start + 40,
      x = roadX(s) + 10.5,
      y = terrainY(s);
    for (const offset of [-1.3, 1.3])
      box(root, [0.12, 3.3, 0.12], [x + offset, y + 1.65, -s], metal);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 2),
      signMaterial(zone.name),
    );
    sign.position.set(x, y + 3.7, -s);
    sign.rotation.y = -0.12;
    root.add(sign);
  }
  if (zone.homes > 0.3 && index % 2 === 0)
    house(root, start + 35, 30 + random(index) * 25, index);
  if (index % 19 === 4) {
    const s = start + 40,
      x = roadX(s) + 29,
      y = landscapeHeight(s, 29);
    box(root, [25, 0.15, 24], [x, y + 0.05, -s], concrete);
    box(root, [12, 3.5, 7], [x, y + 1.8, -s - 6], walls);
    for (const offset of [-4, 0, 4])
      box(root, [2.4, 1.8, 0.06], [x + offset, y + 1.9, -s - 2.46], warmWindow);
    box(root, [19, 0.35, 10], [x, y + 5, -s + 3], roofMaterial);
    box(root, [19, 0.12, 0.12], [x, y + 4.8, -s + 8], warmWindow);
    for (const offset of [-7, 7]) {
      box(root, [0.25, 5, 0.25], [x + offset, y + 2.5, -s + 3], metal);
      box(
        root,
        [1, 1.8, 0.7],
        [x + offset * 0.7, y + 0.9, -s + 3],
        pumpMaterial,
      );
      box(
        root,
        [0.7, 0.4, 0.05],
        [x + offset * 0.7, y + 1.4, -s + 3.37],
        warmWindow,
      );
    }
  }
  if (zone.lake > 0.5 && index % 4 === 0) {
    const s = start + 25,
      x = roadX(s) - 13;
    box(root, [7, 0.15, 16], [x, terrainY(s) - 0.05, -s], concrete);
    for (let i = 0; i < 4; i++)
      box(
        root,
        [0.12, 1, 0.12],
        [x - 3, terrainY(s) + 0.5, -s + i * 4 - 6],
        metal,
      );
    box(root, [4, 0.12, 0.4], [x, terrainY(s) + 0.55, -s], roofMaterial);
  }
  return root;
}
export function disposeRoadsideAssets() {
  blades.dispose();
  grassMaterial.dispose();
  for (const material of roadSignMaterials.values()) {
    material.map?.dispose();
    material.dispose();
  }
  roadSignMaterials.clear();
  [concrete, walls, roofMaterial, metal, warmWindow, pumpMaterial].forEach(
    (material) => material.dispose(),
  );
}
