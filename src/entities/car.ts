import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const metal = new THREE.MeshPhysicalMaterial({
  color: "#174b48",
  metalness: 0.72,
  roughness: 0.22,
  clearcoat: 1,
  clearcoatRoughness: 0.17,
  envMapIntensity: 1.8,
});
const glass = new THREE.MeshStandardMaterial({
  color: "#15272d",
  metalness: 0.65,
  roughness: 0.12,
});
const rubber = new THREE.MeshStandardMaterial({
  color: "#101415",
  roughness: 0.93,
});
const alloy = new THREE.MeshStandardMaterial({
  color: "#aeb7b4",
  metalness: 0.9,
  roughness: 0.25,
});
const trim = new THREE.MeshStandardMaterial({
  color: "#192124",
  roughness: 0.5,
  metalness: 0.4,
});
const headlight = new THREE.MeshStandardMaterial({
  color: "#fff5d8",
  emissive: "#fff0c7",
  emissiveIntensity: 3,
});
export const brakeMaterial = new THREE.MeshStandardMaterial({
  color: "#f0231b",
  emissive: "#f0231b",
  emissiveIntensity: 2,
  toneMapped: false,
});
export function box(
  parent: THREE.Object3D,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function shell(
  sections: [number, number, number, number][],
  material: THREE.Material,
) {
  const vertices: number[] = [],
    indices: number[] = [];
  const sides = 10;
  for (const [z, width, bottom, top] of sections) {
    for (const [x, y] of [
      [-width * 0.8, bottom],
      [-width, bottom + 0.08],
      [-width, top - 0.13],
      [-width * 0.96, top - 0.04],
      [-width * 0.72, top],
      [width * 0.72, top],
      [width * 0.96, top - 0.04],
      [width, top - 0.13],
      [width, bottom + 0.08],
      [width * 0.8, bottom],
    ])
      vertices.push(x, y, z);
  }
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  const end = (sections.length - 1) * sides;
  for (let j = 1; j < sides - 1; j++) {
    indices.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setIndex(indices.reverse());
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
export function createCar(
  color?: string,
  kind: "sedan" | "suv" | "truck" | "bus" = "sedan",
) {
  const group = new THREE.Group();
  const body = color ? metal.clone() : metal;
  const tailLamps = brakeMaterial.clone();
  if (color) body.color.set(color);
  const heavy = kind === "truck" || kind === "bus";
  const suv = kind === "suv";
  function panel(
    size: [number, number, number],
    pos: [number, number, number],
    material: THREE.Material,
  ) {
    const part = new THREE.Mesh(
      new RoundedBoxGeometry(...size, 2, 0.095),
      material,
    );
    part.position.set(...pos);
    group.add(part);
    return part;
  }
  if (!heavy) {
    group.add(
      shell(
        [
          [-2.35, 0.72, 0.4, 0.68],
          [-1.9, 0.97, 0.35, 0.9],
          [-0.6, 0.98, 0.34, 1.02],
          [1.15, 1, 0.36, 0.95],
          [2.2, 0.91, 0.4, 0.83],
          [2.35, 0.76, 0.45, 0.7],
        ],
        body,
      ),
    );
    const cabin = shell(
      [
        [-0.9, 0.78, 0.87, 0.92],
        [-0.15, 0.76, 0.94, suv ? 1.73 : 1.48],
        [suv ? 1.75 : 0.85, 0.76, 0.91, suv ? 1.73 : 1.47],
        [suv ? 2.13 : 1.5, 0.78, 0.87, 0.98],
      ],
      glass,
    );
    cabin.name = "cabin";
    group.add(cabin);
    panel(
      [1.51, 0.085, suv ? 2.1 : 1.1],
      [0, suv ? 1.735 : 1.48, suv ? 0.83 : 0.36],
      body,
    );
    if (suv) {
      for (const side of [-1, 1]) {
        box(group, [0.05, 0.085, 1.7], [side * 0.6, 1.8, 0.8], alloy);
        box(
          group,
          [0.08, 0.76, 0.16],
          [side * 0.74, 1.33, 1.94],
          body,
        ).rotation.x = -0.4;
        box(group, [0.13, 0.41, 0.08], [side * 0.81, 0.87, 2.18], tailLamps);
      }
      panel([1.66, 0.3, 0.24], [0, 0.86, 2.14], body);
    }
    for (const side of [-1, 1]) {
      box(
        group,
        [0.09, suv ? 0.79 : 0.54, 0.08],
        [side * 0.75, suv ? 1.33 : 1.22, 0.67],
        body,
      ).rotation.x = -0.1;
      box(group, [0.09, 0.09, 3.5], [side * 0.94, 0.42, 0], trim);
      box(group, [0.22, 0.14, 0.35], [side * 1.05, 1.02, -0.45], body);
      box(group, [0.62, 0.055, 0.06], [side * 0.52, 0.68, -2.34], headlight);
      box(group, [0.67, 0.065, 0.07], [side * 0.48, 0.75, 2.25], tailLamps);
      box(group, [0.16, 0.06, 0.11], [side * 0.7, 0.47, 2.32], alloy);
      box(group, [0.25, 0.04, 0.06], [side * 0.96, 0.96, 0.55], alloy);
    }
    box(group, [1.25, 0.14, 0.08], [0, 0.46, -2.28], trim);
    box(group, [0.5, 0.15, 0.03], [0, 0.54, 2.36], alloy);
    panel([1.72, 0.14, 0.22], [0, 0.41, 2.25], trim);
    if (suv) group.scale.set(1.055, 1.04, 1.055);
  } else {
    const bus = kind === "bus";
    const rear = bus ? 5.3 : 4.6;
    const cargo = new THREE.MeshStandardMaterial({
      color: bus ? color : "#ded9ca",
      roughness: 0.53,
    });
    panel([2.12, 2.17, 2.03], [0, 1.51, -1.33], body);
    panel([2.14, 0.88, 1.78], [0, 1.94, -1.46], glass);
    panel(
      [2.16, bus ? 2.29 : 2.65, rear + 0.37],
      [0, bus ? 1.64 : 1.93, (rear - 0.37) / 2],
      cargo,
    );
    panel([2.13, 0.27, rear + 2.27], [0, 0.55, (rear - 2.27) / 2], trim);
    box(group, [1.42, 0.45, 0.08], [0, 1.01, -2.32], trim);
    box(group, [0.55, 0.15, 0.05], [0, 0.67, rear + 0.03], alloy);
    for (const side of [-1, 1]) {
      box(group, [0.36, 0.15, 0.05], [side * 0.84, 0.83, -2.34], headlight);
      box(group, [0.105, 0.31, 0.14], [side * 1.1, 1.83, -1.88], trim);
      box(
        group,
        [0.2, 0.22, 0.05],
        [side * 0.84, 0.72, rear + 0.03],
        tailLamps,
      );
      box(group, [0.045, 0.89, 0.12], [side * 1.065, 1.98, -2.24], body);
      box(
        group,
        [0.05, 0.16, rear + 0.35],
        [side * 1.075, 1.14, (rear - 0.37) / 2],
        bus ? alloy : body,
      );
      if (bus) {
        for (let i = 0; i < 6; i++)
          box(group, [0.04, 0.87, 0.84], [side * 1.078, 2.07, i + 0.02], glass);
      } else {
        box(group, [0.05, 2.1, 0.05], [side * 0.35, 1.91, rear + 0.024], alloy);
        for (let i = 0; i < 3; i++)
          box(
            group,
            [0.17, 0.09, 0.07],
            [side * 0.93, 1.1 + i * 0.86, rear],
            trim,
          );
      }
    }
    if (bus) {
      panel([1.95, 0.85, 0.06], [0, 2.06, rear], glass);
      panel([1.58, 0.2, 2.3], [0, 2.84, 2.25], alloy);
      for (let i = 0; i < 4; i++)
        box(
          group,
          [1.22, 0.049, 0.04],
          [0, 0.95 + i * 0.12, rear + 0.01],
          trim,
        );
    } else {
      box(group, [0.02, 2.48, 0.03], [0, 1.93, rear + 0.01], trim);
      box(group, [2.14, 0.12, 0.03], [0, 0.89, rear + 0.01], body);
    }
  }
  const wheels: THREE.Group[] = [];
  const radius = heavy ? 0.47 : 0.37;
  for (const x of [-0.96, 0.96])
    for (const z of heavy
      ? [-1.42, kind === "truck" ? 3.19 : 3.85]
      : [-1.45, 1.5]) {
      const wheel = new THREE.Group();
      wheel.position.set(x, radius, z);
      wheel.scale.set(1, radius / 0.37, radius / 0.37);
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.37, 0.37, 0.25, 24),
        rubber,
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheel.add(tire);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.255, 0.255, 0.265, 20),
        alloy,
      );
      rim.rotation.z = Math.PI / 2;
      wheel.add(rim);
      for (let spoke = 0; spoke < 5; spoke++) {
        const spokeMesh = box(wheel, [0.28, 0.04, 0.47], [0, 0, 0], trim);
        spokeMesh.rotation.x = (spoke * Math.PI) / 5;
      }
      group.add(wheel);
      wheels.push(wheel);
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(radius + 0.03, 0.065, 8, 24, Math.PI),
        body,
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(heavy ? x * 1.11 : x, radius, z);
      group.add(arch);
    }
  // Keep a simple underbody visible when a collision flips the vehicle.
  box(
    group,
    [1.83, 0.12, heavy ? 6.2 : 3.96],
    [0, heavy ? 0.39 : 0.32, heavy ? 1.0 : 0],
    rubber,
  );
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  for (const object of [...group.children]) {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material))
      continue;
    const list = batches.get(object.material) ?? [];
    list.push(object);
    batches.set(object.material, list);
  }
  for (const [material, meshes] of batches) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix();
      const geometry = mesh.geometry.index
        ? mesh.geometry.toNonIndexed()
        : mesh.geometry.clone();
      geometry.deleteAttribute("uv");
      geometry.applyMatrix4(mesh.matrix);
      return geometry;
    });
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.forEach((part) => {
      group.remove(part);
      part.geometry.dispose();
    });
    group.add(mesh);
  }
  return { group, wheels, radius, tailLamps };
}
export function disposeObject(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>(),
    materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  object.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
      geometries.add(child.geometry);
      const list = Array.isArray(child.material)
        ? child.material
        : [child.material];
      list.forEach((material) => {
        materials.add(material);
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) textures.add(value);
      });
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}
