import * as THREE from "three";
import { vehicle, terrainY, random } from "../game/simulation";
import { createRanges } from "./ranges";
import { skyFragment } from "./skyShader";
import type { Weather, Quality } from "../store/game";
const palettes: Record<
  Weather,
  {
    sky: string;
    horizon: string;
    fog: string;
    sun: string;
    light: number;
    ambient: number;
    wet: number;
  }
> = {
  "Golden hour": {
    sky: "#294966",
    horizon: "#ffbf7b",
    fog: "#d1987b",
    sun: "#ffb67a",
    light: 3.25,
    ambient: 1.14,
    wet: 0,
  },
  "Blue hour": {
    sky: "#263b62",
    horizon: "#c6a0a0",
    fog: "#667985",
    sun: "#c6d2ff",
    light: 0.7,
    ambient: 0.9,
    wet: 0,
  },
  Cloudy: {
    sky: "#637579",
    horizon: "#b5b9ac",
    fog: "#9ba69f",
    sun: "#d9e1df",
    light: 1,
    ambient: 1.5,
    wet: 0,
  },
  "Light rain": {
    sky: "#364c57",
    horizon: "#8c9f9d",
    fog: "#728b8a",
    sun: "#bdced0",
    light: 0.6,
    ambient: 1,
    wet: 1,
  },
  Night: {
    sky: "#060e1e",
    horizon: "#263544",
    fog: "#192b35",
    sun: "#8ba8dc",
    light: 0.12,
    ambient: 0.35,
    wet: 0.18,
  },
};
export function createAtmosphere(scene: THREE.Scene) {
  const group = new THREE.Group();
  const uniform = {
    top: { value: new THREE.Color("#294966") },
    bottom: { value: new THREE.Color("#ffbf7b") },
    time: { value: 0 },
    storm: { value: 0 },
    dusk: { value: 1 },
    night: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(2200, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: uniform,
      vertexShader:
        "varying vec3 vPosition; void main(){vPosition=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: skyFragment,
    }),
  );
  group.add(sky);
  const light = new THREE.DirectionalLight("#ffb67a", 2.5);
  light.position.set(132, 36, -120);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, {
    left: -35,
    right: 35,
    top: 40,
    bottom: -40,
    far: 400,
  });
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.025;
  light.shadow.radius = 3;
  group.add(light);
  const hemisphere = new THREE.HemisphereLight("#a9c6e0", "#3b4432", 0.85);
  group.add(hemisphere);
  const fog = new THREE.FogExp2("#d1987b", 0.00135);

  const rainGeometry = new THREE.BufferGeometry(),
    rainPositions = new Float32Array(1200 * 6);
  for (let i = 0; i < 1200; i++) {
    const x = (Math.random() - 0.5) * 70,
      y = Math.random() * 30,
      z = -Math.random() * 100;
    rainPositions.set([x, y, z, x - 0.12, y - 0.9, z + 0.1], i * 6);
  }
  rainGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(rainPositions, 3),
  );
  const rain = new THREE.LineSegments(
    rainGeometry,
    new THREE.LineBasicMaterial({
      color: "#b5d0da",
      transparent: true,
      opacity: 0.38,
    }),
  );
  rain.frustumCulled = false;
  group.add(rain);
  const ranges = createRanges();
  group.add(ranges.group);
  const starsGeometry = new THREE.BufferGeometry();
  const starsPositions: number[] = [];
  for (let i = 0; i < 700; i++) {
    const angle = random(i) * Math.PI * 2;
    const elevation = random(i + 900) * 1.2 + 0.08;
    starsPositions.push(
      Math.cos(angle) * 1500,
      Math.sin(elevation) * 1500,
      Math.sin(angle) * 1500,
    );
  }
  starsGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(starsPositions, 3),
  );
  const stars = new THREE.Points(
    starsGeometry,
    new THREE.PointsMaterial({
      color: "#c5d8f4",
      size: 1.6,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    }),
  );
  group.add(stars);
  const birdGeometry = new THREE.BufferGeometry();
  birdGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, 0.1, 0, 0, 0, 0, 1, 0.1, 0], 3),
  );
  const birds = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const bird = new THREE.Line(
      birdGeometry,
      new THREE.LineBasicMaterial({ color: "#394c53" }),
    );
    bird.position.set(
      -55 + i * 9,
      40 + random(i) * 8,
      -200 - random(i + 1) * 70,
    );
    birds.add(bird);
  }
  group.add(birds);
  let wet = 0;
  let rainAmount = 0;
  const color = new THREE.Color();
  return {
    group,
    dispose() {
      group.removeFromParent();
      group.clear();
      ranges.dispose();
      starsGeometry.dispose();
      stars.material.dispose();
      birdGeometry.dispose();
      birds.children.forEach((bird) => {
        if (
          bird instanceof THREE.Line &&
          bird.material instanceof THREE.Material
        )
          bird.material.dispose();
      });
      sky.geometry.dispose();
      sky.material.dispose();

      rain.geometry.dispose();
      rain.material.dispose();
      light.dispose();
    },
    update(
      dt: number,
      weather: Weather,
      moving: boolean,
      quality: Quality = "High",
    ) {
      scene.fog = fog;
      fog.density = THREE.MathUtils.damp(
        fog.density,
        (quality === "Low" ? 0.00345 : 0.00275) *
          (weather === "Light rain" ? 1.75 : weather === "Cloudy" ? 1.3 : 1),
        2,
        dt,
      );
      rainGeometry.setDrawRange(0, quality === "Low" ? 800 : 2400);
      const tunnel = [9, 10].includes(Math.floor(vehicle.s / 80) % 14)
        ? 0.3
        : 1;
      const palette = palettes[weather],
        blend = 1 - Math.exp(-dt * 1.2);
      uniform.top.value.lerp(color.set(palette.sky), blend);
      uniform.bottom.value.lerp(color.set(palette.horizon), blend);
      scene.environmentIntensity = THREE.MathUtils.lerp(
        scene.environmentIntensity,
        (weather === "Night" ? 0.16 : weather === "Light rain" ? 0.36 : 0.65) *
          tunnel,
        blend,
      );
      fog.color.lerp(color.set(palette.fog), blend);
      light.color.lerp(color.set(palette.sun), blend);
      light.intensity = THREE.MathUtils.lerp(
        light.intensity,
        palette.light *
          tunnel *
          (1 -
            uniform.storm.value *
              (0.08 + Math.sin(uniform.time.value * 0.09) * 0.06)),
        blend,
      );
      hemisphere.color.lerp(
        color.set(weather === "Night" ? "#617398" : "#bbd6f3"),
        blend,
      );
      hemisphere.intensity = THREE.MathUtils.lerp(
        hemisphere.intensity,
        palette.ambient * tunnel,
        blend,
      );
      wet = THREE.MathUtils.lerp(wet, palette.wet, blend);
      const stormTarget =
        weather === "Light rain" ? 1 : weather === "Cloudy" ? 0.7 : 0;
      uniform.storm.value = THREE.MathUtils.lerp(
        uniform.storm.value,
        stormTarget,
        blend,
      );
      stars.material.opacity = THREE.MathUtils.lerp(
        stars.material.opacity,
        weather === "Night" ? 0.8 : 0,
        blend,
      );
      uniform.dusk.value = THREE.MathUtils.lerp(
        uniform.dusk.value,
        weather === "Golden hour" ? 1 : weather === "Blue hour" ? 0.14 : 0,
        blend,
      );
      uniform.night.value = stars.material.opacity;
      ranges.update(fog.color, uniform.dusk.value);
      rain.position.set(vehicle.x, terrainY(vehicle.s), 0);
      birds.visible = weather !== "Night" && weather !== "Light rain";
      birds.position.x = Math.sin(uniform.time.value * 0.035) * 90;
      birds.children.forEach((bird, i) => {
        bird.scale.y = 0.5 + Math.sin(uniform.time.value * 3 + i) * 0.4;
      });

      rainAmount = THREE.MathUtils.lerp(
        rainAmount,
        weather === "Light rain" ? 1 : 0,
        blend,
      );
      rain.visible = rainAmount > 0.01 && tunnel === 1;
      rain.material.opacity = rainAmount * 0.38;
      if (moving) {
        uniform.time.value += dt;
        if (!rain.visible) return wet;
        for (let i = 0; i < 1200; i++) {
          const p = i * 6;
          rainPositions[p + 1] -= dt * 17;
          rainPositions[p + 4] -= dt * 17;
          if (rainPositions[p + 1] < -2) {
            rainPositions[p + 1] += 32;
            rainPositions[p + 4] += 32;
          }
        }
        rainGeometry.attributes.position.needsUpdate = true;
      }
      return wet;
    },
  };
}
