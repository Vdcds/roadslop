import * as THREE from "three";
import { addRearTrim } from "./rearTrim";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { box, createCar, disposeObject } from "./car";
import { wheelSteering } from "../game/vehicleDynamics";
import { terrainY, vehicle } from "../game/simulation";
import { paints, useGame, type CameraMode } from "../store/game";

type Axle = {
  steering: THREE.Group;
  rolling: THREE.Group;
  front: boolean;
  hubHeight: number;
  patch: THREE.Mesh;
};
export function createGrandTourer() {
  const group = new THREE.Group();
  const suspension = new THREE.Group();
  const fallback = createCar("#102844");
  suspension.add(fallback.group);
  group.add(suspension);
  const axles: Axle[] = [];
  const brakes: THREE.MeshStandardMaterial[] = [];
  const paint = new Set<THREE.MeshStandardMaterial>();
  const glass: THREE.Object3D[] = [];
  let disposed = false;
  let loaded = false;
  const wipers: { object: THREE.Object3D; rotation: number }[] = [];
  let steeringColumn: THREE.Object3D | undefined;
  const straightAhead = new THREE.Quaternion();
  const dashboardCanvas = document.createElement("canvas");
  dashboardCanvas.width = 1024;
  dashboardCanvas.height = 256;
  const dashboardTexture = new THREE.CanvasTexture(dashboardCanvas);
  dashboardTexture.colorSpace = THREE.SRGBColorSpace;
  dashboardTexture.flipY = false;
  let lastReadout = "";
  function updateDashboard() {
    const gear =
      (useGame.getState().transmission === "Manual" ? "M" : "D") + vehicle.gear;
    const readout =
      gear +
      ":" +
      Math.round(vehicle.speed * 3.6) +
      ":" +
      Math.round(vehicle.rpm / 100);
    if (readout === lastReadout) return;
    lastReadout = readout;
    const context = dashboardCanvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#07141b";
    context.fillRect(0, 0, 1024, 256);
    context.strokeStyle = "#a48b57";
    context.lineWidth = 3;
    context.strokeRect(12, 12, 1000, 232);
    context.fillStyle = "#e5d6b7";
    context.textAlign = "center";
    context.font = "28px sans-serif";

    context.font = "124px sans-serif";
    context.fillText(String(Math.round(vehicle.speed * 3.6)), 512, 169);
    context.font = "26px sans-serif";
    context.fillText("km/h", 512, 216);
    context.font = "60px sans-serif";
    context.fillText(gear, 850, 154);
    context.font = "34px sans-serif";
    context.fillText((vehicle.rpm / 1000).toFixed(1), 230, 142);
    context.font = "23px sans-serif";
    context.fillText("× 1000 rpm", 230, 182);
    for (let i = 0; i < 36; i++) {
      const illuminated = i < (vehicle.rpm / 7000) * 36;
      context.fillStyle = illuminated
        ? i >= 30
          ? "#ff3d28"
          : i >= 24
            ? "#ffb469"
            : "#aff5ed"
        : "#1d343c";
      context.fillRect(47 + i * 26, 32, 21, 16);
    }
    dashboardTexture.needsUpdate = true;
  }
  updateDashboard();
  const loader = new GLTFLoader();
  const ready = loader
    .loadAsync("/assets/gt.glb")
    .then(({ scene: model }) => {
      if (disposed) {
        disposeObject(model);
        return;
      }
      model.rotation.y = Math.PI;
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model, true);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 4.9 / size.z;
      model.scale.multiplyScalar(scale);
      model.position.set(
        -center.x * scale,
        -bounds.min.y * scale,
        -center.z * scale,
      );
      model.updateMatrixWorld(true);
      model.traverse((object) => {
        if (object.name === "BodyWindshieldWipers")
          wipers.push({ object, rotation: object.rotation.z });
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = true;
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) {
          if (!(material instanceof THREE.MeshStandardMaterial)) continue;
          if (material.name === "Dashboard") {
            material.map = dashboardTexture;
            material.emissiveMap = dashboardTexture;
            material.color.set("#ffffff");
            material.emissive.set("#ffffff");
            material.emissiveIntensity = 0.85;
            material.metalness = 0;
            material.roughness = 0.7;
          }
          if (/Paint/.test(material.name)) {
            if (material.name.includes("Paint 2"))
              material.color.set("#24252c");
            else paint.add(material);
            material.metalness = 0.62;
            material.roughness = 0.26;
            material.envMapIntensity = 1.45;
            if (material instanceof THREE.MeshPhysicalMaterial) {
              material.clearcoat = 1;
              material.clearcoatRoughness = 0.12;
            }
          }
          if (/Glass/.test(material.name)) {
            if (material instanceof THREE.MeshPhysicalMaterial)
              material.transmission = 0;
            material.transparent = true;
            material.opacity = 0.32;
            material.depthWrite = false;
            material.color.set("#7198af");
            material.roughness = 0.08;
            material.metalness = 0.2;
            glass.push(object);
          }
          if (material.aoMap) material.aoMapIntensity = 0.75;
          if (/Interior 3/.test(material.name)) material.color.set("#473f37");
          if (/Rim1/.test(material.name)) {
            material.color.set("#bcad93");
            material.metalness = 0.78;
            material.roughness = 0.3;
          }
          if (/Tire/.test(material.name)) {
            material.color.set("#222326");
            material.roughness = 0.88;
          }
          if (/Brakelight/.test(material.name)) {
            material.emissive.set("#ff2216");
            brakes.push(material);
          }
          if (/Headlight/.test(material.name)) {
            material.emissive.set("#fff4db");
            material.emissiveIntensity = 2;
          }
          if (/Brake$/.test(material.name)) material.color.set("#b56a39");
          if (/License/.test(material.name)) object.visible = false;
        }
        if (object.name === "InteriorSteeringEmblem") object.visible = false;
        if (object.name === "InteriorSteeringCylinder") {
          // Remove the parked pose and rotate the entire wheel about its column.
          steeringColumn = object;
          object.rotateY(Math.PI / 12);
          straightAhead.copy(object.quaternion);
        }
      });
      for (const name of [
        "WheelFrontL",
        "WheelFrontR",
        "WheelRearL",
        "WheelRearR",
      ]) {
        const wheel = model.getObjectByName(name);
        if (!wheel) continue;
        const position = wheel.getWorldPosition(new THREE.Vector3());
        const tireBounds = new THREE.Box3().setFromObject(wheel, true);
        const steering = new THREE.Group();
        steering.position.copy(position);
        const rolling = new THREE.Group();
        steering.add(rolling);
        rolling.attach(wheel);
        const front = name.includes("Front");
        // The source model is parked with the front wheels turned 30 degrees.
        if (front)
          wheel.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.PI / 6);
        const pads: THREE.Object3D[] = [];
        wheel.traverse((object) => {
          if (/BrakePad/.test(object.name)) pads.push(object);
        });
        pads.forEach((pad) => steering.attach(pad));
        const patch = contact.clone();
        patch.scale.set(0.175, 0.145, 1);
        group.add(patch);
        axles.push({
          patch,
          steering,
          rolling,
          front,
          hubHeight: position.y - tireBounds.min.y,
        });
        group.add(steering);
      }
      suspension.add(model);
      suspension.remove(fallback.group);
      disposeObject(fallback.group);
      loaded = true;
    })
    .catch(() => {
      if (!disposed) loaded = false;
    });

  const trim = new THREE.MeshStandardMaterial({
    color: "#181c24",
    metalness: 0.6,
    roughness: 0.33,
  });
  const aero = new THREE.Group();
  suspension.add(aero);
  box(aero, [2.31, 0.055, 0.31], [0, 1.275, 2.12], trim).rotation.x = -0.12;
  box(aero, [2.2, 0.046, 0.36], [0, 0.12, -2.31], trim);
  for (const side of [-1, 1]) {
    box(aero, [0.045, 0.37, 0.14], [side * 0.66, 1.1, 2.08], trim).rotation.x =
      0.25;
    box(aero, [0.035, 0.16, 0.36], [side * 1.14, 1.28, 2.12], trim);
    box(aero, [0.09, 0.065, 2.26], [side * 1.23, 0.145, 0.12], trim);
  }
  const plate = document.createElement("canvas");
  plate.width = 512;
  plate.height = 132;
  const ink = plate.getContext("2d")!;
  ink.fillStyle = "#131821";
  ink.fillRect(0, 0, 512, 132);
  ink.strokeStyle = ink.fillStyle = "#ffdb9b";
  ink.lineWidth = 5;
  ink.strokeRect(7, 7, 498, 118);
  ink.textAlign = "center";
  ink.font = "bold 69px sans-serif";
  ink.fillText("A F T R  •  0 1", 256, 92);
  const plateMap = new THREE.CanvasTexture(plate);
  plateMap.colorSpace = THREE.SRGBColorSpace;
  const plateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.13),
    new THREE.MeshBasicMaterial({ map: plateMap, toneMapped: false }),
  );
  plateMesh.position.set(0, 0.3, 2.45);
  suspension.add(plateMesh);
  const rearLights = addRearTrim(suspension);
  const contactData = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const d = Math.pow((x - 31.5) / 26, 4) + Math.pow((y - 31.5) / 28, 4);
      contactData.set(
        [4, 6, 8, Math.round(Math.exp(-d * 1.55) * 250)],
        (y * 64 + x) * 4,
      );
    }
  const contactTexture = new THREE.DataTexture(contactData, 64, 64);
  contactTexture.magFilter = THREE.LinearFilter;
  contactTexture.needsUpdate = true;
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(4.15, 7.2),
    new THREE.MeshBasicMaterial({
      map: contactTexture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.035;
  contact.renderOrder = 1;
  group.add(contact);
  const plumeGeometry = new THREE.BufferGeometry();
  const plumePositions = new Float32Array(64 * 3);
  plumeGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(plumePositions, 3),
  );
  const vaporData = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const radius = Math.hypot((x - 15.5) / 15.5, (y - 15.5) / 15.5);
      vaporData.set(
        [255, 255, 255, Math.round(Math.max(0, 1 - radius) ** 2 * 255)],
        (y * 32 + x) * 4,
      );
    }
  const vaporTexture = new THREE.DataTexture(vaporData, 32, 32);
  vaporTexture.needsUpdate = true;
  const plumeMaterial = new THREE.PointsMaterial({
    color: "#c7d1d4",
    map: vaporTexture,
    size: 0.11,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
  });
  const plume = new THREE.Points(plumeGeometry, plumeMaterial);
  plume.frustumCulled = false;
  group.add(plume);
  const glow = (color: string) =>
    new THREE.MeshBasicMaterial({
      color,
      map: vaporTexture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
  const halo = glow("#ff361b");
  const reflected = glow("#ff2918");
  const flare = glow("#ff9e4f");
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.44), halo);
    tail.position.set(side * 0.71, 0.82, 2.43);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 3.2), reflected);
    pool.position.set(side * 0.58, 0.045, 2.78);
    pool.renderOrder = 2;
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), flare);
    flame.position.set(side * 0.82, 0.245, 2.465);
    suspension.add(tail, flame);
    group.add(pool);
  }
  const chrome = new THREE.MeshStandardMaterial({
    color: "#a5afba",
    metalness: 1,
    roughness: 0.2,
  });
  for (const x of [-0.82, 0.82]) {
    const pipe = new THREE.Mesh(
      new THREE.TorusGeometry(0.079, 0.014, 8, 20),
      chrome,
    );
    pipe.position.set(x, 0.245, 2.425);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.079, 0.092, 0.23, 20),
      trim,
    );
    inner.rotation.x = Math.PI / 2;
    inner.position.set(x, 0.245, 2.31);
    suspension.add(pipe, inner);
  }
  let clock = 0;
  let dashboardTime = 0;
  const steerRotation = new THREE.Quaternion();
  const steerAxis = new THREE.Vector3(0, 1, 0);
  return {
    group,
    suspension,
    shadow: contact,
    ready,
    update(dt: number, camera: CameraMode, wet: number) {
      const settings = useGame.getState();
      if (settings.phase !== "paused") clock += dt;
      aero.visible = settings.trim === "RS";
      paint.forEach((material) => {
        material.color.set(paints[settings.paint]);
        material.roughness = 0.275 - wet * 0.105;
        if (material instanceof THREE.MeshPhysicalMaterial)
          material.clearcoatRoughness = 0.145 - wet * 0.09;
      });
      rearLights(vehicle.brake, settings.weather === "Night");
      const roadHeight = terrainY(vehicle.s);
      const grade = Math.atan(
        terrainY(vehicle.s + 0.5) - terrainY(vehicle.s - 0.5),
      );
      contact.rotation.x = -Math.PI / 2 + grade;
      halo.opacity =
        (settings.weather === "Night" ? 0.8 : 0.31) + vehicle.brake * 0.85;
      flare.opacity = vehicle.boost * (0.8 + 0.18 * Math.sin(clock * 53));
      reflected.opacity = (0.11 + wet * 0.74) * (0.38 + vehicle.brake);
      for (const child of group.children) {
        if (child instanceof THREE.Mesh && child.material === reflected) {
          child.rotation.x = contact.rotation.x;
          child.position.y = 0.045 - grade * 2.78;
        }
      }
      suspension.rotation.set(grade + vehicle.pitch, 0, vehicle.roll);
      suspension.position.y = 0.02 - Math.abs(vehicle.roll) * 0.07;
      const yaw = group.rotation.y;
      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      if (camera === "Cockpit" && clock >= dashboardTime) {
        updateDashboard();
        dashboardTime = clock + 0.067;
      }
      axles.forEach((axle) => {
        const { x, z } = axle.steering.position;
        const roadOffset = sinYaw * x - cosYaw * z;
        axle.steering.position.y =
          axle.hubHeight + terrainY(vehicle.s + roadOffset) - roadHeight;
        axle.steering.rotation.y = axle.front
          ? wheelSteering(vehicle.wheelCurvature, x)
          : 0;
        axle.rolling.rotation.x =
          -(vehicle.wheel * 0.36 - x * vehicle.turnAngle) / axle.hubHeight;
        axle.patch.position.set(
          x,
          axle.steering.position.y - axle.hubHeight + 0.023,
          z,
        );
        axle.patch.rotation.set(
          contact.rotation.x,
          axle.steering.rotation.y,
          0,
          "YXZ",
        );
      });
      wipers.forEach(({ object, rotation }) => {
        object.visible =
          wet > 0.35 || camera === "Hood" || camera === "Cockpit";
        object.rotation.z =
          rotation + (wet > 0.35 ? Math.sin(clock * 2.2) * 0.55 : 0);
      });
      brakes.forEach((material) => {
        material.emissiveIntensity = 1.6 + vehicle.brake * 4.5;
      });
      glass.forEach((object) => {
        object.visible = camera !== "Cockpit";
      });
      steeringColumn?.quaternion
        .copy(straightAhead)
        .multiply(
          steerRotation.setFromAxisAngle(
            steerAxis,
            wheelSteering(vehicle.wheelCurvature, 0) * 6.5,
          ),
        );
      if (!loaded) {
        fallback.wheels.forEach((wheel) => {
          wheel.rotation.x = -vehicle.wheel;
        });
      }
      for (let i = 0; i < 64; i++) {
        const age = (clock * (wet > 0.3 ? 2 : 0.7) + i / 64) % 1;
        const side = i % 2 ? 1 : -1;
        plumePositions[i * 3] =
          side * (wet > 0.3 ? 0.92 : 0.82) + Math.sin(i * 43) * age * 0.3;
        plumePositions[i * 3 + 1] = 0.25 + age * (wet > 0.3 ? 0.8 : 0.35);
        plumePositions[i * 3 + 2] =
          2.35 + age * (wet > 0.3 ? vehicle.speed * 0.15 : 0.6);
      }
      plumeGeometry.attributes.position.needsUpdate = true;
      plumeMaterial.size = wet > 0.3 ? 0.29 : 0.15;
      plumeMaterial.opacity =
        wet > 0.3
          ? Math.min(0.2, vehicle.speed * 0.006)
          : 0.014 + vehicle.slip * 0.18;
      plume.visible = camera !== "Cockpit";
    },
    dispose() {
      disposed = true;
      disposeObject(group);
      contactTexture.dispose();
      dashboardTexture.dispose();
    },
  };
}
