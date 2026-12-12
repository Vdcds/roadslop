import * as THREE from "three";
import {
  latestImpact,
  random,
  roadX,
  terrainY,
  vehicle,
} from "../game/simulation";

export function createImpactSparks() {
  const count = 68;
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(
    new Float32Array(count * 3),
    3,
  ).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  const glow = new Uint8Array(16 * 16 * 4);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const radius = Math.hypot(x - 7.5, y - 7.5) / 7.5;
      glow.set(
        [255, 255, 255, Math.round(255 * Math.max(0, 1 - radius) ** 1.5)],
        (y * 16 + x) * 4,
      );
    }
  }
  const texture = new THREE.DataTexture(glow, 16, 16);
  texture.needsUpdate = true;
  const material = new THREE.PointsMaterial({
    color: "#ffcf87",
    map: texture,
    size: 0.12,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const streakGeometry = new THREE.BufferGeometry();
  const streakPosition = new THREE.BufferAttribute(
    new Float32Array(count * 2 * 3),
    3,
  ).setUsage(THREE.DynamicDrawUsage);
  streakGeometry.setAttribute("position", streakPosition);
  const streakMaterial = new THREE.LineBasicMaterial({
    color: "#ffbf66",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const streaks = new THREE.LineSegments(streakGeometry, streakMaterial);
  streaks.frustumCulled = false;
  const chips = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.115, 0.035, 0.072),
    new THREE.MeshStandardMaterial({
      color: "#767781",
      metalness: 0.78,
      roughness: 0.27,
    }),
    18,
  );
  chips.frustumCulled = false;
  const transform = new THREE.Object3D();
  group.add(points, streaks, chips);
  group.visible = false;
  const sparks = Array.from({ length: count }, (_, i) => ({
    direction: random(i + 11) * Math.PI * 2,
    spread: 1.8 + random(i + 73) * 7,
    lift: 2 + random(i + 147) * 8,
    delay: random(i + 229) * 0.09,
  }));
  return {
    group,
    update() {
      group.visible = Boolean(
        latestImpact && vehicle.time - latestImpact.time < 0.66,
      );
      if (!latestImpact || !group.visible) return;
      const { contact, time, severity, speed } = latestImpact;
      const elapsed = vehicle.time - time;
      const carried = speed * 0.32 * -Math.expm1(-elapsed * 2.4);
      group.position.set(
        contact.x -
          roadX(vehicle.s) +
          roadX(contact.s + carried) -
          roadX(contact.s),
        terrainY(contact.s + carried),
        vehicle.s - contact.s - carried,
      );
      for (const [i, spark] of sparks.entries()) {
        const age = Math.max(0, elapsed - spark.delay);
        const older = Math.max(0, age - 0.045);
        const x = Math.cos(spark.direction) * spark.spread * severity;
        const z = Math.sin(spark.direction) * spark.spread * severity;
        const distance = -Math.expm1(-3.8 * age);
        const tipX = x * distance + contact.normalX * age;
        const tipY = Math.max(0.06, 0.68 + spark.lift * age - 14 * age * age);
        const tipZ = z * distance - contact.normalS * age;
        if (i < chips.count) {
          transform.position.set(tipX * 0.7, tipY, tipZ * 0.6);
          transform.rotation.set(i + age * 14, age * 18, i - age * 9);
          transform.scale.setScalar(severity * (1 - elapsed / 0.66));
          transform.updateMatrix();
          chips.setMatrixAt(i, transform.matrix);
        }
        position.setXYZ(i, tipX, tipY, tipZ);
        streakPosition.setXYZ(i * 2, tipX, tipY, tipZ);
        const trail = -Math.expm1(-3.8 * older);
        streakPosition.setXYZ(
          i * 2 + 1,
          x * trail + contact.normalX * older,
          Math.max(0.06, 0.68 + spark.lift * older - 14 * older * older),
          z * trail - contact.normalS * older,
        );
      }
      chips.instanceMatrix.needsUpdate = true;
      position.needsUpdate = true;
      streakPosition.needsUpdate = true;
      const brightness = severity * Math.max(0, 1 - elapsed / 0.66);
      material.opacity = brightness;
      streakMaterial.opacity = brightness * 0.8;
    },
    dispose() {
      chips.dispose();
      chips.material.dispose();
      chips.geometry.dispose();
      geometry.dispose();
      material.dispose();
      texture.dispose();
      streakGeometry.dispose();
      streakMaterial.dispose();
    },
  };
}
