import { Suspense, useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import * as THREE from "three";
import { createCar, disposeObject } from "../entities/car";
import { createWorld } from "../environment/world";
import { createAtmosphere } from "../environment/atmosphere";
import { landscapeHeight } from "../environment/zones";
import {
  activeTrafficCount,
  roadHeading,
  roadX,
  terrainY,
  traffic,
  splitRemaining,
  updateSimulation,
  vehicle,
} from "./simulation";
import { useGame } from "../store/game";
import { audio } from "../audio/sound";
import { createPulseCannon } from "../entities/pulseCannon";
import { createGrandTourer } from "../entities/grandTourer";
import { createCameraRig } from "../systems/camera";
import { createPerformanceController } from "../systems/performance";
import { createCheckpoint } from "../environment/checkpoint";
import { createController } from "../controls/gamepad";
import { createImpactSparks } from "../environment/impactSparks";

function Highway() {
  const { scene, camera, gl } = useThree();
  const quality = useGame((s) => s.quality);
  const root = useMemo(() => new THREE.Group(), []);
  const setup = useMemo(() => {
    const player = createGrandTourer();
    const cannon = createPulseCannon(player.suspension);
    root.add(player.group, cannon.group);
    const checkpoint = createCheckpoint();
    const controller = createController();
    root.add(checkpoint.group);
    const sparks = createImpactSparks();
    root.add(sparks.group);
    const cars = traffic.map((car, index) => {
      const visual = createCar(car.color, car.kind);
      visual.group.name = `Traffic ${index}`;
      root.add(visual.group);
      return visual;
    });
    const shadows = traffic.map(() => {
      const shadow = player.shadow.clone();
      root.add(shadow);
      return shadow;
    });
    const beams = [-0.6, 0.6].map((x) => {
      const light = new THREE.SpotLight("#fff2d3", 0, 90, 0.35, 0.6, 1.4);
      light.position.set(x, 0.8, -1.8);
      light.target.position.set(x, 0, -40);
      player.group.add(light, light.target);
      return light;
    });
    return {
      player,
      cannon,
      cars,
      beams,
      sparks,
      shadows,
      checkpoint,
      controller,
    };
  }, [root]);
  const world = useMemo(() => {
    const next = createWorld(quality);
    root.add(next.group);
    return next;
  }, [quality, root]);
  useEffect(
    () => () => {
      root.remove(world.group);
      world.dispose();
    },
    [world, root],
  );
  const atmosphere = useMemo(() => {
    const next = createAtmosphere(scene);
    root.add(next.group);
    return next;
  }, [scene, root]);
  const performanceController = useMemo(
    () => createPerformanceController(gl),
    [gl],
  );
  const cameraRig = useMemo(() => createCameraRig(camera), [camera]);
  useEffect(() => {
    let active = true;
    void setup.player.ready.then(() => {
      if (active) useGame.setState({ loaded: true });
    });
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    return () => {
      active = false;
      root.remove(
        setup.player.group,
        setup.cannon.group,
        setup.sparks.group,
        setup.checkpoint.group,
        ...setup.shadows,
        ...setup.cars.map((car) => car.group),
      );
      setup.cannon.dispose();
      setup.player.dispose();
      setup.sparks.dispose();
      setup.checkpoint.dispose();
      setup.cars.forEach((car) => disposeObject(car.group));
    };
  }, [setup, camera, gl, root]);
  useEffect(
    () => () => {
      atmosphere.dispose();
    },
    [atmosphere],
  );
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.15);
    setup.controller();
    updateSimulation(delta);
    setup.checkpoint.update(splitRemaining());
    const settings = useGame.getState();
    performanceController.update(
      delta,
      settings.quality,
      settings.adaptiveGraphics,
    );
    audio.update();
    world.update(
      settings.difficulty !== "Scenic" && settings.mode !== "Cruise Mode",
      settings.weather === "Night"
        ? 1
        : settings.weather === "Light rain"
          ? 0.35
          : 0,
      vehicle.time,
    );
    const wet = atmosphere.update(
      dt,
      settings.weather,
      settings.phase !== "paused",
      settings.quality,
    );
    world.asphalt.roughness = 0.81 - wet * 0.43;
    world.asphalt.metalness = 0.14 + wet * 0.2;
    const height = terrainY(vehicle.s);
    const car = setup.player.group;
    car.position.set(vehicle.x, height, 0);
    car.rotation.y = -roadHeading(vehicle.s) - vehicle.heading;
    setup.player.update(
      dt,
      settings.phase === "ready" ? "Chase" : settings.camera,
      wet,
    );
    setup.cannon.update(
      settings.cannon,
      settings.phase !== "ready",
      settings.camera === "Cockpit",
    );
    setup.sparks.update();
    const tunnel = [9, 10].includes(Math.floor(vehicle.s / 80) % 14);
    setup.beams.forEach((light) => {
      // Keep the shader layout stable when crossing a tunnel entrance.
      const target =
        tunnel || settings.weather === "Night"
          ? 145
          : settings.weather === "Light rain"
            ? 36
            : 0;
      light.intensity = THREE.MathUtils.damp(light.intensity, target, 9, dt);
    });
    const visibleTraffic = activeTrafficCount();
    const trafficDt = settings.phase === "driving" ? dt : 0;
    setup.cars.forEach((visual, index) => {
      const trafficCar = traffic[index];
      visual.group.visible =
        index < visibleTraffic && trafficCar.s - vehicle.s < 520;
      const shadow = setup.shadows[index];
      shadow.visible = visual.group.visible && trafficCar.s - vehicle.s < 180;
      if (!visual.group.visible) return;
      const { motion, s } = trafficCar;
      const lane = trafficCar.lane + (motion?.offset ?? 0);
      const flight = motion?.flight;
      const roll = flight?.roll ?? 0;
      const ground =
        flight && Math.abs(lane) > 8.7 ? landscapeHeight(s, lane) : terrainY(s);
      visual.group.position.set(
        roadX(s) - roadX(vehicle.s) + lane,
        ground + (flight?.height ?? 0) + Math.abs(Math.sin(roll)) * 0.6,
        vehicle.s - s,
      );
      visual.group.rotation.set(
        flight
          ? 0
          : (terrainY(s + 0.5) - terrainY(s - 0.5)) *
              Math.sign(trafficCar.speed),
        -roadHeading(s) +
          (trafficCar.speed < 0 ? Math.PI : 0) -
          (motion?.yaw ?? 0),
        roll,
        "YXZ",
      );
      if (shadow.visible) {
        const long = trafficCar.kind === "bus" || trafficCar.kind === "truck";
        const grade = terrainY(s + 0.5) - terrainY(s - 0.5);
        shadow.position.copy(visual.group.position);
        shadow.position.y = ground + 0.035;
        shadow.rotation.set(
          -Math.PI / 2 + grade,
          visual.group.rotation.y,
          0,
          "YXZ",
        );
        shadow.scale.set(0.88, long ? 1.45 : 1, 1);
        if (long) shadow.translateY(-1.1);
      }
      visual.wheels.forEach((wheel) => (wheel.visible = s - vehicle.s < 110));
      visual.tailLamps.emissiveIntensity =
        motion || trafficCar.actualSpeed < trafficCar.speed - 1 ? 3.5 : 0.65;
      visual.wheels.forEach((wheel) => {
        wheel.rotation.x -=
          (Math.abs(trafficCar.actualSpeed) * trafficDt) / visual.radius;
      });
    });
    cameraRig.update(dt, settings.camera, settings.phase === "ready");
  });
  return <primitive object={root} />;
}
export function GameScene() {
  const quality = useGame((s) => s.quality);
  return (
    <Canvas
      shadows={quality !== "Low"}
      dpr={quality === "High" ? [1, 1.4] : [0.75, 1]}
      camera={{ fov: 55, near: 0.08, far: 2800 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <Highway />
      <Suspense fallback={null}>
        <Environment files="/assets/sunset.hdr" environmentIntensity={0.65} />
      </Suspense>
    </Canvas>
  );
}
