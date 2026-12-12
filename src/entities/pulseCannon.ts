import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { roadHeading, roadX, terrainY, vehicle } from "../game/simulation";
import { pulseRun } from "../game/pulses";
import { disposeObject } from "./car";

function glowTexture() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const radius =
      Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 31.5;
    pixels.set([255, 255, 255, 255 * Math.max(0, 1 - radius) ** 2.4], i * 4);
  }
  const texture = new THREE.DataTexture(pixels, 64, 64);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createPulseCannon(roof: THREE.Group) {
  const group = new THREE.Group();
  const mount = new THREE.Group();
  mount.name = "Pulse cannon";
  mount.position.set(0, 1.27, 0.38);
  roof.add(mount);
  const graphite = new THREE.MeshStandardMaterial({
    color: "#232a37",
    metalness: 0.76,
    roughness: 0.32,
  });
  const titanium = new THREE.MeshStandardMaterial({
    color: "#92959d",
    metalness: 0.82,
    roughness: 0.23,
  });
  const cyan = new THREE.MeshBasicMaterial({
    color: "#74faff",
    toneMapped: false,
  });
  const gold = new THREE.MeshBasicMaterial({
    color: "#ffb65c",
    toneMapped: false,
  });
  const core = new THREE.MeshBasicMaterial({
    color: "#f1ffff",
    toneMapped: false,
  });
  const glow = glowTexture();
  const light = new THREE.SpriteMaterial({
    map: glow,
    color: "#42edff",
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flash = new THREE.Sprite(light);
  const emitter = new THREE.Group();
  mount.add(emitter);
  const pod = (
    parent: THREE.Group,
    dims: [number, number, number],
    pos: [number, number, number],
    material: THREE.Material,
  ) => {
    const part = new THREE.Mesh(
      new RoundedBoxGeometry(...dims, 2, 0.045),
      material,
    );
    part.position.set(...pos);
    part.castShadow = material === graphite || material === titanium;
    parent.add(part);
  };
  pod(mount, [0.8, 0.094, 0.61], [0, 0.037, 0.04], graphite);
  const pivot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.257, 0.32, 0.12, 24),
    titanium,
  );
  pivot.position.y = 0.12;
  mount.add(pivot);
  pod(emitter, [0.53, 0.295, 0.69], [0, 0.27, -0.15], graphite);
  pod(emitter, [0.37, 0.052, 0.445], [0, 0.425, -0.17], titanium);
  for (const side of [-1, 1]) {
    pod(emitter, [0.09, 0.17, 0.55], [side * 0.255, 0.27, -0.115], titanium);
    pod(emitter, [0.107, 0.142, 1.04], [side * 0.118, 0.28, -0.95], graphite);
    pod(emitter, [0.018, 0.042, 0.76], [side * 0.173, 0.29, -0.96], cyan);
    pod(emitter, [0.115, 0.046, 0.24], [side * 0.265, 0.27, -0.07], gold);
  }
  for (let i = 0; i < 5; i++)
    pod(emitter, [0.043, 0.081, 0.022], [(i - 2) * 0.07, 0.284, 0.202], cyan);
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.061, 0.061, 0.95, 12),
    cyan,
  );
  spine.rotation.x = Math.PI / 2;
  spine.position.set(0, 0.28, -0.978);
  emitter.add(spine);
  for (const z of [-0.61, -1.22, -1.44]) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.026, 6, 20),
      z === -1.44 ? cyan : titanium,
    );
    collar.position.set(0, 0.28, z);
    emitter.add(collar);
  }
  flash.position.set(0, 0.28, -1.54);
  emitter.add(flash);

  const ringGeometry = new THREE.TorusGeometry(1.11, 0.054, 8, 56);
  const halo = new THREE.MeshBasicMaterial({
    color: "#59faff",
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const ringGlow = new THREE.TorusGeometry(1.11, 0.14, 8, 48);
  const design = new THREE.Group();
  design.add(
    new THREE.Mesh(ringGeometry, cyan),
    new THREE.Mesh(ringGlow, halo),
  );
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(1.29, 0.038, 6, 16, Math.PI * 0.29),
      gold,
    );
    arc.rotation.z = (i * Math.PI) / 2;
    design.add(arc);
  }
  design.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.315), core));
  const rings = Array.from({ length: 3 }, () => {
    const ring = design.clone();
    ring.name = "Pulse ring";
    group.add(ring);
    return ring;
  });

  const trail = new THREE.MeshBasicMaterial({
    color: "#34eafa",
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const bolt = new THREE.Group();
  const ray = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), core);
  ray.scale.set(0.104, 0.104, 1.34);
  const sheath = new THREE.Mesh(ray.geometry, trail);
  sheath.scale.set(0.225, 0.225, 1.55);
  const aura = new THREE.Sprite(light);
  aura.scale.setScalar(1.48);
  bolt.add(ray, sheath, aura);
  const shots = Array.from({ length: 6 }, () => {
    const mesh = bolt.clone();
    mesh.name = "Pulse";
    group.add(mesh);
    return mesh;
  });

  const burst = new THREE.Group();
  const fragments = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.097),
    cyan,
    34,
  );
  fragments.frustumCulled = false;
  const shard = new THREE.Object3D();
  const wave = new THREE.Mesh(ringGeometry, halo.clone());
  burst.add(fragments, wave);
  group.add(burst);
  const place = (mesh: THREE.Object3D, x: number, s: number, y: number) => {
    mesh.position.set(
      roadX(s) - roadX(vehicle.s) + x,
      terrainY(s) + y,
      vehicle.s - s,
    );
    mesh.rotation.y = -roadHeading(s);
  };
  return {
    group,
    update(enabled: boolean, driving: boolean, cockpit: boolean) {
      // Keep the overhead flash and close-up glow outside the windshield.
      mount.visible = enabled && !(driving && cockpit);
      group.visible = enabled && driving;
      if (!enabled) return;
      const age = vehicle.time - pulseRun.lastShot;
      emitter.position.z =
        age < 0.2 ? Math.sin(age * 19) * Math.exp(-age * 14) * 0.165 : 0;
      flash.visible = age < 0.125;
      if (flash.visible) flash.scale.setScalar(1.63 * (1 - age / 0.125));
      if (!driving) return;
      rings.forEach((mesh, i) => {
        const ring = pulseRun.rings[i];
        mesh.visible =
          !!ring &&
          !ring.popped &&
          ring.s > vehicle.s + 1 &&
          ring.s < vehicle.s + 155;
        if (!mesh.visible) return;
        place(mesh, ring.x, ring.s, 2.55);
        mesh.rotation.order = "YXZ";
        mesh.rotation.z = vehicle.time * 0.72;
        mesh.scale.setScalar(
          Math.min(
            1,
            (ring.s - vehicle.s - 1) * 0.2,
            (vehicle.s + 155 - ring.s) / 22,
          ),
        );
      });
      shots.forEach((mesh, i) => {
        const shot = pulseRun.shots[i];
        mesh.visible = !!shot && (!cockpit || shot.s > vehicle.s + 4);
        if (!shot) return;
        place(
          mesh,
          shot.x,
          shot.s,
          1.59 + 0.96 * Math.min(1, (shot.s - shot.start) / 16),
        );
      });
      const event = pulseRun.burst;
      burst.visible = !!event && vehicle.time - event.time < 0.55;
      if (!event || !burst.visible) return;
      place(burst, event.x, event.s, 2.55);
      const t = (vehicle.time - event.time) / 0.55;
      wave.scale.setScalar(1 + t * 2);
      wave.material.opacity = 0.85 * (1 - t) ** 2;
      for (let i = 0; i < fragments.count; i++) {
        const a = i * 2.4,
          r = 0.5 + t * (2.6 + Math.cos(i * 53));
        shard.position.set(
          Math.cos(a) * r,
          Math.sin(a) * r - t * t,
          Math.sin(i * 7) * t * 2,
        );
        shard.scale.setScalar(1 - t);
        shard.updateMatrix();
        fragments.setMatrixAt(i, shard.matrix);
      }
      fragments.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      fragments.dispose();
      light.dispose();
      glow.dispose();
      disposeObject(group);
    },
  };
}
