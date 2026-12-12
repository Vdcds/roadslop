import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box } from "../entities/car";
import { zoneAt, landscapeHeight, pineGeometryData } from "./zones";
import { forestStand } from "./forest";
import { createRoadside, animateRoadside } from "./roadside";
import {
  random,
  roadX,
  terrainY,
  vehicle,
  struckCones,
} from "../game/simulation";

const asphalt = new THREE.MeshStandardMaterial({
  color: "#353a38",
  roughness: 0.92,
  metalness: 0.08,
});
const grass = new THREE.MeshStandardMaterial({
  color: "#63714e",
  roughness: 1,
  vertexColors: true,
});
const paint = new THREE.MeshStandardMaterial({
  color: "#d8d3b9",
  roughness: 0.8,
});
const yellow = new THREE.MeshStandardMaterial({
  color: "#d3aa57",
  roughness: 0.8,
});
const bark = new THREE.MeshStandardMaterial({ color: "#4b4635", roughness: 1 });
const foliage = new THREE.MeshStandardMaterial({
  color: "#394c38",
  roughness: 1,
});
const rail = new THREE.MeshStandardMaterial({
  color: "#939385",
  metalness: 0.5,
  roughness: 0.5,
});
const orange = new THREE.MeshStandardMaterial({
  color: "#de8147",
  roughness: 0.9,
});
const lampMaterial = new THREE.MeshStandardMaterial({
  color: "#fff0bc",
  emissive: "#ffda8f",
  emissiveIntensity: 2,
});
const rock = new THREE.MeshStandardMaterial({ color: "#646a60", roughness: 1 });
// Ambient contact under the trees is visible even with dynamic shadows off.
const shadePixels = new Uint8Array(32 * 32 * 4);
for (let i = 0; i < 1024; i++) {
  const d = Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5) / 15.5;
  shadePixels.set([18, 15, 26, Math.max(0, 1 - d) ** 1.5 * 205], 4 * i);
}
const shadeMap = new THREE.DataTexture(shadePixels, 32, 32);
shadeMap.magFilter = THREE.LinearFilter;
shadeMap.needsUpdate = true;
const shadeMaterial = new THREE.MeshBasicMaterial({
  map: shadeMap,
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});
const shadeGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
shadeGeometry.userData.shared = true;
const trunkGeometry = new THREE.CylinderGeometry(0.014, 0.22, 11.6, 8);
function crown(seed: number) {
  const crownGeometry = new THREE.BufferGeometry();
  const pine = pineGeometryData(seed);
  crownGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(pine.vertices, 3),
  );
  crownGeometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(pine.colors, 3),
  );
  crownGeometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(pine.uvs, 2),
  );
  crownGeometry.setIndex(pine.indices);
  crownGeometry.computeVertexNormals();
  crownGeometry.userData.shared = true;
  return crownGeometry;
}
const crownsBySeed = [crown(12), crown(46), crown(97)];
foliage.vertexColors = true;
const wind = { value: 0 };
foliage.onBeforeCompile = (shader) => {
  shader.uniforms.breeze = wind;
  shader.vertexShader =
    "uniform float breeze;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
    #include <begin_vertex>
    float sway = sin(breeze*1.14 + instanceMatrix[3].x*.28 + instanceMatrix[3].z*.08);
    transformed.x += sway*position.y*position.y*.00082;
    transformed.y += sin(breeze*2.2+position.y*1.2+instanceMatrix[3].z)*length(position.xz)*.017;
  `,
    );
};
const studs = new THREE.MeshBasicMaterial({
  color: "#ffab51",
  toneMapped: false,
});
const textureLoader = new THREE.TextureLoader();
function surfaceTexture(
  file: string,
  repeatX: number,
  repeatY: number,
  color = false,
) {
  const texture = textureLoader.load(file);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
asphalt.map = surfaceTexture("/assets/asphalt-color.jpg", 3, 16, true);
asphalt.normalMap = surfaceTexture("/assets/asphalt-normal.jpg", 3, 16);
asphalt.normalScale.set(0.35, 0.35);
grass.map = surfaceTexture("/assets/ground-color.jpg", 1, 1, true);
grass.normalMap = surfaceTexture("/assets/ground-normal.jpg", 1, 1);
grass.normalScale.set(0.35, 0.35);
grass.color.set("#d4d9bf");
foliage.map = surfaceTexture("/assets/pine-color.png", 1, 1, true);
foliage.alphaMap = surfaceTexture("/assets/pine-alpha.png", 1, 1);
foliage.alphaTest = 0.21;
foliage.alphaToCoverage = true;
foliage.side = THREE.DoubleSide;
foliage.color.set("#afd0a7");
bark.map = surfaceTexture("/assets/pine-bark.png", 1, 5, true);
bark.color.set("#a69784");
const dummy = new THREE.Object3D();
const shoulder = new THREE.MeshStandardMaterial({
  color: "#726a55",
  roughness: 1,
});
const landscapeOffsets = [
  -460, -380, -300, -240, -190, -150, -115, -85, -60, -40, -26, -17, -11, -9, 0,
  9, 11, 17, 26, 40, 60, 85, 115, 150, 190, 240, 300, 380, 460,
];
function landscape(start: number, end: number) {
  const positions: number[] = [],
    colors: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const rows = 16,
    columns = landscapeOffsets.length;
  const tint = new THREE.Color();
  for (let row = 0; row <= rows; row++) {
    const s = start + ((end - start) * row) / rows;
    landscapeOffsets.forEach((offset, column) => {
      const y = landscapeHeight(s, offset);
      positions.push(roadX(s) + offset, y, -s);
      const stone = THREE.MathUtils.smoothstep(y - terrainY(s), 24, 85);
      tint.set("#778958").lerp(new THREE.Color("#9b9e93"), stone);
      tint.multiplyScalar(0.7 + random(Math.round(s) + offset * 73) * 0.28);
      colors.push(tint.r, tint.g, tint.b);
      uvs.push(offset / 25, s / 25);
      if (row < rows && column < columns - 1) {
        const a = row * columns + column;
        indices.push(
          a,
          a + 1,
          a + columns,
          a + 1,
          a + columns + 1,
          a + columns,
        );
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, grass);
  mesh.receiveShadow = true;
  return mesh;
}
function batchStatic(root: THREE.Group) {
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of [...root.children]) {
    if (
      !(child instanceof THREE.Mesh) ||
      child instanceof THREE.InstancedMesh ||
      Array.isArray(child.material)
    )
      continue;
    if (
      child.geometry.type !== "BoxGeometry" &&
      child.geometry.name !== "ribbon"
    )
      continue;
    const batch = batches.get(child.material) ?? [];
    batch.push(child);
    batches.set(child.material, batch);
  }
  for (const [material, meshes] of batches) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix();
      const geometry = mesh.geometry.index
        ? mesh.geometry.toNonIndexed()
        : mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrix);
      geometry.deleteAttribute("color");
      return geometry;
    });
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    if (!geometry) continue;
    const merged = new THREE.Mesh(geometry, material);
    merged.castShadow = meshes.some((mesh) => mesh.castShadow);
    merged.receiveShadow = true;
    meshes.forEach((mesh) => {
      root.remove(mesh);
      mesh.geometry.dispose();
    });
    root.add(merged);
  }
}
function ribbon(
  start: number,
  end: number,
  left: number,
  right: number,
  height: number,
  material: THREE.Material,
) {
  const positions: number[] = [],
    indices: number[] = [],
    uvs: number[] = [],
    colors: number[] = [];
  const steps = Math.ceil((end - start) / 5);
  for (let i = 0; i <= steps; i++) {
    const s = THREE.MathUtils.lerp(start, end, i / steps);
    for (const offset of [left, right]) {
      const landHeight =
        material === grass && Math.abs(offset) > 10
          ? Math.sin(s / 43 + offset / 19) * 2.5
          : 0;
      positions.push(roadX(s) + offset, terrainY(s) + height + landHeight, -s);
      const shade = 0.7 + random(Math.floor(s / 5) + offset) * 0.3;
      colors.push(shade, shade, shade);
      uvs.push(offset === left ? 0 : 1, i / steps);
    }
    if (i < steps) {
      const j = i * 2;
      indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.name = "ribbon";
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
// The portal follows the same elliptical cross-section as the bore.
function portal(s: number) {
  const outline = new THREE.Shape();
  outline.moveTo(-10, 0);
  outline.lineTo(-10, 8.8);
  outline.lineTo(10, 8.8);
  outline.lineTo(10, 0);
  outline.lineTo(8.6, 0);
  outline.lineTo(8.6, 2.5);
  outline.absellipse(0, 2.5, 8.6, 5, 0, Math.PI, false, 0);
  outline.lineTo(-8.6, 0);
  outline.closePath();
  const frame = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline, {
      bevelEnabled: false,
      depth: 0.85,
    }),
    tunnelCeiling,
  );
  frame.position.set(roadX(s), terrainY(s), -s);
  return frame;
}
function tunnelVault(start: number, end: number) {
  const positions: number[] = [],
    indices: number[] = [];
  const arc = 18,
    length = 16;
  for (let row = 0; row <= length; row++) {
    const s = start + ((end - start) * row) / length;
    for (let i = 0; i <= arc; i++) {
      const angle = (i / arc) * Math.PI;
      positions.push(
        roadX(s) + Math.cos(angle) * 8.6,
        terrainY(s) + 2.5 + Math.sin(angle) * 5,
        -s,
      );
      if (row < length && i < arc) {
        const a = row * (arc + 1) + i;
        indices.push(a, a + 1, a + arc + 1, a + 1, a + arc + 2, a + arc + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const vault = new THREE.Mesh(geometry, tunnelCeiling);
  vault.receiveShadow = true;
  vault.castShadow = true;
  return vault;
}
function tunnelWall(start: number, end: number, offset: number) {
  const positions: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= 16; i++) {
    const s = start + (i * (end - start)) / 16,
      x = roadX(s) + offset,
      y = terrainY(s);
    positions.push(x, y, -s, x, y + 2.5, -s);
    if (i < 16) {
      const j = i * 2;
      indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(offset > 0 ? indices : indices.reverse());
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, rock);
}
const water = new THREE.MeshStandardMaterial({
  color: "#58787a",
  metalness: 0.55,
  roughness: 0.24,
});
function segment(index: number, trees: number, root = new THREE.Group()) {
  const start = index * 80,
    end = start + 80;
  const zone = zoneAt(start + 40);
  root.add(createRoadside(index, trees * 16));
  root.add(landscape(start, end));
  if (zone.lake > 0.05) root.add(ribbon(start, end, -400, -28, -4.5, water));
  root.add(ribbon(start, end, -8.7, 8.7, -0.055, shoulder));
  root.add(ribbon(start, end, -7.8, 7.8, 0, asphalt));
  for (const side of [-1, 1]) {
    root.add(ribbon(start, end, side * 7.25, side * 7.25 + 0.12, 0.018, paint));
    root.add(ribbon(start, end, side * 0.12, side * 0.12 + 0.1, 0.022, yellow));
    for (let s = Math.ceil(start / 12) * 12; s < end; s += 12)
      root.add(ribbon(s, s + 4.7, side * 3.5, side * 3.5 + 0.12, 0.025, paint));
    root.add(ribbon(start, end, side * 8.2, side * 8.2 + 0.13, 0.65, rail));
    for (let s = start; s < end; s += 10) {
      const mid = s + 5;
      const barrier = box(
        root,
        [0.12, 0.23, Math.hypot(10, roadX(s + 10) - roadX(s)) + 0.01],
        [roadX(mid) + side * 8.25, terrainY(mid) + 0.51, -mid],
        rail,
      );
      barrier.rotation.y = -Math.atan((roadX(s + 10) - roadX(s)) / 10);
      barrier.rotation.x = Math.atan((terrainY(s + 10) - terrainY(s)) / 10);
      box(
        root,
        [0.14, 0.085, 0.08],
        [roadX(s) + side * 8.14, terrainY(s) + 0.64, -s],
        studs,
      );
      box(
        root,
        [0.09, 0.022, 0.16],
        [roadX(s) + side * 0.28, terrainY(s) + 0.025, -s],
        studs,
      );
      box(
        root,
        [0.12, 0.8, 0.12],
        [roadX(s) + side * 8.25, terrainY(s) + 0.25, -s],
        rail,
      );
    }
  }
  root.add(forestStand(index, trees));
  const treeCount = Math.ceil(trees * zone.trees * 3.9);
  const geometry = crownsBySeed[Math.abs(index) % crownsBySeed.length];
  const crowns = new THREE.InstancedMesh(geometry, foliage, treeCount);
  const shades = new THREE.InstancedMesh(
    shadeGeometry,
    shadeMaterial,
    treeCount,
  );
  const trunks = new THREE.InstancedMesh(trunkGeometry, bark, treeCount);
  for (let i = 0; i < treeCount; i++) {
    const s = start + random(index * 533 + i * 7) * 80;
    const sapling = i % 5 === 4 && zone.homes < 0.2;
    const side = zone.lake > 0.6 || i % 2 ? 1 : -1;
    const growth = random(i + index * 131);
    const size = sapling ? 0.13 + growth * 0.29 : 0.58 + growth * 1.18;
    const width =
      size * ((sapling ? 0.97 : 0.68) + random(i + index * 173) * 0.62);
    let x =
      roadX(s) +
      side *
        (15 +
          random(index * 97 + i * 11) ** 1.35 * (sapling ? 34 : 74) +
          (index === 0 ? 13 : 0));
    // Leave a sightline through the first stand of pines at the overlook.
    if (index === 0 && side > 0 && Math.abs(x - 3 - 1.13 * (s - 14)) < 10)
      x += 21;
    const y = landscapeHeight(s, x - roadX(s));
    dummy.position.set(x, y, -s);
    dummy.scale.set(width, size, width);
    dummy.rotation.set(
      0,
      random(i + index * 9) * 6,
      0.055 * (random(i + index * 657) - 0.5),
    );
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
    const tint = new THREE.Color().setHSL(
      0.28 + random(i + index) * 0.13,
      0.22,
      0.64 + random(i + index * 27) * 0.28,
    );
    crowns.setColorAt(i, tint);
    dummy.position.y = y + 5.39 * size;
    dummy.position.x -= Math.sin(dummy.rotation.z) * 5.39 * size;
    dummy.scale.set(width, size, width);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.x = x;
    const offset = x - roadX(s);
    dummy.position.y = landscapeHeight(s, offset) + 0.06;
    dummy.rotation.set(
      Math.atan(
        (landscapeHeight(s + 2, offset) - landscapeHeight(s - 2, offset)) *
          0.25,
      ),
      0,
      Math.atan(
        (landscapeHeight(s, offset + 2) - landscapeHeight(s, offset - 2)) *
          0.25,
      ),
    );
    dummy.position.x -= size * 0.9;
    dummy.position.z += size * 0.8;
    dummy.scale.set(11 * width, 1, 9 * width);
    dummy.updateMatrix();
    shades.setMatrixAt(i, dummy.matrix);
  }
  crowns.castShadow = true;
  root.add(crowns, trunks, shades);
  for (let i = 0; i < 7; i++) {
    const s = start + i * 19,
      side = i % 2 ? 1 : -1;
    const hill = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), rock);
    const offset = side * (35 + random(index + i) * 110);
    hill.position.set(roadX(s) + offset, landscapeHeight(s, offset) - 2, -s);
    hill.scale.set(
      3 + random(i * 31 + index) * 8,
      2 + random(i * 7 + index) * 5,
      4 + random(i + index) * 8,
    );
    root.add(hill);
  }
  if (index % 2 === 1 && index % 14 !== 9) {
    const s = start + 30;
    box(root, [0.13, 7, 0.13], [roadX(s) + 9, terrainY(s) + 3.5, -s], rail);
    box(root, [2, 0.12, 0.2], [roadX(s) + 8.1, terrainY(s) + 7, -s], rail);
    box(
      root,
      [0.7, 0.04, 0.25],
      [roadX(s) + 7.4, terrainY(s) + 6.9, -s],
      lampMaterial,
    );
  }
  if (index % 14 === 9 || index % 14 === 10) {
    root.add(tunnelVault(start, end));
    const entrance = index % 14 === 9 ? start : end;
    root.add(portal(entrance));
    for (const side of [-1, 1]) {
      box(
        root,
        [3, 0.12, 0.18],
        [
          roadX(entrance) + side * 6.2,
          terrainY(entrance) + 7.6,
          -entrance + 0.9,
        ],
        lampMaterial,
      );
    }
    for (const side of [-1, 1]) root.add(tunnelWall(start, end, side * 8.5));
    for (let s = start + 5; s < end; s += 10)
      for (const side of [-1, 1]) {
        box(
          root,
          [0.32, 0.14, 3.8],
          [roadX(s) + side * 5.3, terrainY(s) + 6.25, -s],
          lampMaterial,
        );
        box(
          root,
          [0.42, 4.1, 0.48],
          [roadX(s) + side * 8.36, terrainY(s) + 2, -s],
          rock,
        );
      }
  }
  if (index % 13 === 6) {
    root.add(ribbon(start, end, -8.5, 8.5, -0.3, rock));
    for (const side of [-1, 1]) {
      const s = start + 40;
      box(
        root,
        [1.4, 11, 2.2],
        [roadX(s) + side * 7, terrainY(s) - 5.5, -s],
        rock,
      );
    }
    for (let s = start; s < end; s += 8)
      for (const side of [-1, 1])
        box(
          root,
          [0.3, 3, 0.3],
          [roadX(s) + side * 8.6, terrainY(s) + 1.5, -s],
          rail,
        );
  }
  const hazardS = Math.round((start - 80) / 550) * 550 + 80;
  if (
    hazardS >= start &&
    hazardS < end &&
    Math.round((hazardS - 80) / 550) % 3 !== 0
  ) {
    const hazards = new THREE.Group();
    hazards.name = "hazards";
    for (let i = 0; i < 6; i++) {
      const s = hazardS + i * 3;
      const marker = new THREE.Group();
      marker.userData.s = s;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.25, 0.8, 12),
        orange,
      );
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, 0.12, 12),
        paint,
      );
      stripe.position.y = 0.44;
      cone.position.y = 0.4;
      marker.add(cone, stripe);
      box(marker, [0.5, 0.08, 0.5], [0, 0.04, 0], rubberMaterial);
      hazards.add(marker);
    }
    root.add(hazards);
  }
  batchStatic(root);
  return root;
}
const tunnelCeiling = new THREE.MeshStandardMaterial({
  color: "#646a60",
  side: THREE.DoubleSide,
  roughness: 1,
});
const rubberMaterial = new THREE.MeshStandardMaterial({ color: "#252825" });
export function createWorld(quality: "Low" | "Medium" | "High") {
  const group = new THREE.Group();
  const lamps = Array.from({ length: 3 }, () => {
    const lamp = new THREE.SpotLight("#ffd4a0", 0, 32, 0.9, 0.8, 1.5);
    group.add(lamp, lamp.target);
    return lamp;
  });
  const chunks = new Map<number, THREE.Group>();
  const pool: THREE.Group[] = [];
  const trees = { Low: 10, Medium: 16, High: 24 }[quality];
  const ahead = quality === "Low" ? 8 : quality === "Medium" ? 10 : 13;
  function update(showHazards: boolean, night: number = 0, time: number = 0) {
    animateRoadside(time);
    wind.value = time;
    lamps.forEach((lamp, i) => {
      lamp.visible = night > 0;
      if (!lamp.visible) return;
      const s = (Math.floor((vehicle.s - 110) / 160) + i) * 160 + 110;
      lamp.position.set(roadX(s) + 7.4, terrainY(s) + 6.8, -s);
      lamp.target.position.set(roadX(s) + 4, terrainY(s), -s);
      lamp.intensity = Math.floor(s / 80) % 14 === 9 ? 0 : night * 285;
    });
    const current = Math.floor(vehicle.s / 80);
    for (const [id, chunk] of chunks)
      if (id < current - 2 || id > current + ahead) {
        group.remove(chunk);
        chunk.traverse((object) => {
          if (
            object instanceof THREE.Mesh &&
            !object.geometry.userData.shared &&
            object.geometry !== trunkGeometry
          )
            object.geometry.dispose();
          if (object instanceof THREE.InstancedMesh) object.dispose();
        });
        chunk.clear();
        pool.push(chunk);
        chunks.delete(id);
      }
    for (let id = current - 2; id <= current + ahead; id++)
      if (!chunks.has(id)) {
        const chunk = segment(id, trees, pool.pop());
        chunks.set(id, chunk);
        group.add(chunk);
      }
    group.position.set(-roadX(vehicle.s), 0, vehicle.s);
    for (const [id, chunk] of chunks) {
      const distance = Math.abs(id * 80 + 40 - vehicle.s);
      const density = THREE.MathUtils.lerp(
        1,
        0.25,
        THREE.MathUtils.smoothstep(distance, 300, 850),
      );
      chunk.traverse((object) => {
        if (!(object instanceof THREE.InstancedMesh)) return;
        if (typeof object.userData.originalCount !== "number")
          object.userData.originalCount = object.count;
        object.count = Math.ceil(object.userData.originalCount * density);
        object.castShadow =
          distance < 160 &&
          !object.userData.noShadow &&
          object.geometry !== trunkGeometry &&
          object.geometry !== shadeGeometry;
      });
      const hazard = chunk.getObjectByName("hazards");
      if (hazard) {
        hazard.visible = showHazards;
        hazard.children.forEach((marker, i) => {
          const s = marker.userData.s;
          const hit = struckCones.get(s);
          const age = hit ? Math.min(1.5, time - hit.time) : 0;
          const slide = 1 - Math.exp(-age * 3);
          marker.position.set(
            roadX(s) + 4 + i * 0.28 + (hit?.side ?? 0) * slide * 3,
            terrainY(s) + Math.max(0, age * (6 - 7 * age)) + slide * 0.23,
            -s - slide * 9,
          );
          marker.rotation.set(-slide * Math.PI * 2.5, 0, slide * 3);
        });
      }
    }
  }
  return {
    group,
    update,
    asphalt,
    dispose() {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        if (
          !object.geometry.userData.shared &&
          object.geometry !== trunkGeometry
        )
          object.geometry.dispose();
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      lamps.forEach((lamp) => lamp.dispose());
      chunks.clear();
      pool.length = 0;
      group.clear();
    },
  };
}
