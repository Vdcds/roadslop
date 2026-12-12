import { pulseRun, advancePulses, resetPulses } from "./pulses";
import { input, clearInput, analog, consumeFire } from "../controls/state";
import {
  bodyContact,
  roadCenterLimit,
  trafficDimensions,
  PLAYER_HALF_LENGTH,
  PLAYER_HALF_WIDTH,
} from "./collisions";
import { sectorLength, breakChain, newTour, overtake, runSector } from "./tour";
import { useGame, weathers } from "../store/game";
import {
  advanceMotion,
  engageGear,
  gearLimits,
  initialMotion,
} from "./vehicleDynamics";

export const roadX = (s: number) =>
  Math.sin(s / 420) * 32 + Math.sin(s / 1300) * 65 + Math.sin(s / 137) * 13;
export const roadHeading = (s: number) =>
  Math.atan(roadX(s + 0.5) - roadX(s - 0.5));
export const terrainY = (s: number) =>
  Math.sin(s / 520) * 4 + Math.sin(s / 164) * 2.8;
export const random = (seed: number) => {
  const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
};
type TrafficMotion = {
  offset: number;
  sideSpeed: number;
  yaw: number;
  spin: number;
  flight: {
    height: number;
    verticalSpeed: number;
    roll: number;
    side: number;
  } | null;
};
export type Traffic = {
  s: number;
  lane: number;
  speed: number;
  actualSpeed: number;
  kind: "sedan" | "suv" | "truck" | "bus";
  color: string;
  passed: boolean;
  motion: TrafficMotion | null;
};
const createTraffic = (): Traffic[] =>
  Array.from({ length: 22 }, (_, i) => ({
    s: 100 + i * 56,
    lane: i % 5 === 0 ? (i % 10 ? -1.75 : -5.25) : i % 2 === 0 ? 5.25 : 1.75,
    speed: i % 5 === 0 ? -22 : 15 + random(i) * 10,
    actualSpeed: i % 5 === 0 ? -22 : 15 + random(i) * 10,
    kind: (["sedan", "suv", "truck", "bus"] as const)[i % 4],
    color: [
      "#dad6cc",
      "#3e6575",
      "#b03c28",
      "#cf9342",
      "#37414a",
      "#698976",
      "#998e83",
    ][i % 7],
    passed: false,
    motion: null,
  }));
export const traffic = createTraffic();
const initialVehicle = {
  s: 20,
  ...initialMotion,
  hit: 0,
  distance: 0,
  time: 0,
};
export const vehicle = { ...initialVehicle };
type Impact = {
  contact: NonNullable<ReturnType<typeof bodyContact>>;
  time: number;
  severity: number;
  speed: number;
};
export let latestImpact: Impact | null = null;
let tour = newTour();
let challenging = false;
let lastScrape = -Infinity;
export const splitRemaining = () =>
  challenging ? sectorLength - tour.metres : null;
export const struckCones = new Map<number, { time: number; side: number }>();
let hudTime = 0;
let noticeUntil = 0;
let nextWeather = 180;
export function restartDrive(phase: "ready" | "driving" = "driving") {
  tour = newTour();
  challenging = false;
  resetPulses();
  struckCones.clear();
  lastScrape = -Infinity;
  clearInput();
  Object.assign(vehicle, initialVehicle);
  latestImpact = null;
  traffic.splice(0, traffic.length, ...createTraffic());
  hudTime = 0;
  noticeUntil = 0;
  nextWeather = 180;
  useGame.setState({
    phase,
    tour: { ...tour },
    charge: 1,
    boosting: false,
    cooling: false,
    speed: 0,
    distance: 0,
    gear: 1,
    rpm: 900,
    score: 0,
    rings: 0,
    message: "",
  });
}
export function shiftGear(direction: -1 | 1) {
  const game = useGame.getState();
  if (game.phase !== "driving" || game.transmission !== "Manual") return;
  const next = Math.max(1, Math.min(6, vehicle.gear + direction));
  if (direction < 0 && vehicle.speed > gearLimits[next]) {
    notice("Slow down before downshifting.");
    return;
  }
  engageGear(vehicle, next);
  useGame.setState({ gear: next });
}
export function resetVehicle() {
  resetPulses(false);
  latestImpact = null;
  clearInput();
  if (challenging) breakChain(tour, 3);
  Object.assign(vehicle, initialMotion, {
    hit: 0,
    charge: vehicle.charge,
    cooling: vehicle.cooling,
  });
  useGame.setState({
    speed: 0,
    gear: 1,
    rpm: 900,
    message: challenging ? "Reset   +3 s" : "Back on the road",
  });
  noticeUntil = vehicle.time + 3;
}
function notice(message: string) {
  useGame.setState({ message });
  noticeUntil = vehicle.time + 2.8;
}
export function updateSimulation(delta: number) {
  const game = useGame.getState();
  const elapsed = Math.min(delta, 0.15);
  if (game.phase !== "driving") return;
  const steps = Math.ceil(elapsed * 120);
  if (steps < 1) return;
  const dt = elapsed / steps;
  for (let step = 0; step < steps; step++) {
    simulateStep(dt, useGame.getState());
    if (useGame.getState().phase !== "driving") break;
  }
}

function hitTraffic(contact: Impact["contact"], car: Traffic) {
  car.passed = true;
  const motion = (car.motion ??= {
    offset: 0,
    sideSpeed: 0,
    yaw: 0,
    spin: 0,
    flight: null,
  });
  const roadSlope = Math.tan(roadHeading(vehicle.s));
  const trafficSlope = Math.tan(roadHeading(car.s));
  const relativeS = vehicle.speed - car.actualSpeed;
  const relativeX =
    roadSlope * vehicle.speed +
    vehicle.lateralSpeed -
    trafficSlope * car.actualSpeed -
    motion.sideSpeed;
  const { normalX, normalS } = contact;
  const closingSpeed = Math.max(0, relativeX * normalX + relativeS * normalS);
  const massRatio = 1650 / trafficDimensions[car.kind].mass;
  const impulse = (closingSpeed * 1.12) / (1 + massRatio);
  const severity = Math.min(1, 0.12 + closingSpeed / 34);

  const correction = (contact.depth + 0.04) / (1 + massRatio);
  const playerRoad = roadX(vehicle.s);
  const trafficRoad = roadX(car.s);
  vehicle.s -= normalS * correction;
  car.s += normalS * correction * massRatio;
  const boundary = roadCenterLimit(vehicle.heading);
  vehicle.x = Math.min(
    boundary,
    Math.max(
      -boundary,
      vehicle.x - normalX * correction + playerRoad - roadX(vehicle.s),
    ),
  );
  motion.offset +=
    normalX * correction * massRatio + trafficRoad - roadX(car.s);

  const launchSpeed = Math.min(vehicle.speed, closingSpeed);
  const launchThreshold = 20 + (1 - Math.min(1, massRatio)) * 7;
  const launch = launchSpeed >= launchThreshold;
  const speedLoss = Math.max(0, normalS * impulse);
  vehicle.speed = Math.max(
    0,
    vehicle.speed - (launch ? speedLoss * 0.55 : speedLoss),
  );
  vehicle.lateralSpeed -= (normalX - roadSlope * normalS) * impulse * 0.45;
  car.actualSpeed += normalS * impulse * massRatio;
  motion.sideSpeed += (normalX - trafficSlope * normalS) * impulse * massRatio;
  motion.spin -=
    Math.max(-1, Math.min(1, contact.offset + normalX * 0.5)) * severity * 2.2;

  if (launch) {
    const side = Math.sign(car.lane + motion.offset) || Math.sign(normalX) || 1;
    car.actualSpeed = Math.max(
      car.actualSpeed,
      vehicle.speed + launchSpeed * 0.35,
    );
    motion.sideSpeed = side * (10 + launchSpeed * 0.22);
    motion.spin += side * (2.1 + severity);
    motion.flight = {
      height: 0,
      verticalSpeed: Math.min(16.5, 8 + launchSpeed * 0.24),
      roll: 0,
      side,
    };
  }
  // Deflect low-speed head-on contacts out of the lane to avoid pinning the player.
  if (!launch && car.speed < 0 && normalS > 0.6) {
    motion.sideSpeed = (car.lane < -3.5 ? 1 : -1) * 13;
    car.actualSpeed = Math.max(4, car.actualSpeed);
  }
  if (closingSpeed >= 1.4) {
    if (challenging && vehicle.hit === 0) {
      breakChain(tour, 2);
      notice("Contact   +2 s");
    }
    latestImpact = {
      contact,
      time: vehicle.time,
      severity,
      speed: vehicle.speed,
    };
    vehicle.pitch = Math.max(-0.035, vehicle.pitch - severity * 0.035);
    vehicle.roll = Math.max(
      -0.08,
      Math.min(0.08, vehicle.roll - normalX * severity * 0.06),
    );
    vehicle.hit = Math.max(vehicle.hit, 0.35);
  }
}

function advanceTrafficMotion(car: Traffic, motion: TrafficMotion, dt: number) {
  const { flight } = motion;
  if (flight) {
    flight.height += (flight.verticalSpeed - 9 * dt) * dt;
    flight.verticalSpeed -= 18 * dt;
    if (flight.height <= 0) {
      flight.height = 0;
      flight.verticalSpeed =
        flight.verticalSpeed < -4 ? -flight.verticalSpeed * 0.2 : 0;
    }
    const inTunnel = [9, 10].includes(Math.floor(car.s / 80) % 14);
    if (inTunnel) {
      const clearance = car.kind === "truck" || car.kind === "bus" ? 1.9 : 2.9;
      if (flight.height > clearance) {
        flight.height = clearance;
        flight.verticalSpeed = -Math.abs(flight.verticalSpeed) * 0.46;
      }
    }
    const airborne = flight.height > 0 || flight.verticalSpeed > 0;
    const drag = Math.exp(-dt * (airborne ? 0.56 : 2.45));
    car.actualSpeed *= drag;
    motion.sideSpeed *= drag;
    motion.spin *= drag;
    motion.offset += motion.sideSpeed * dt;
    if (inTunnel && Math.abs(car.lane + motion.offset) > 6.85) {
      motion.offset = flight.side * 6.85 - car.lane;
      motion.sideSpeed = 0;
      motion.spin *= 0.91;
    }
    motion.yaw += motion.spin * dt;
    const roll = airborne ? flight.side * 1.32 : 0;
    flight.roll += (roll - flight.roll) * -Math.expm1(-dt * 4);
    return;
  }

  motion.sideSpeed =
    (motion.sideSpeed - motion.offset * 7 * dt) * Math.exp(-dt * 5);
  const sideLimit = 6.65;
  motion.offset = Math.max(
    -sideLimit - car.lane,
    Math.min(sideLimit - car.lane, motion.offset + motion.sideSpeed * dt),
  );
  motion.spin = (motion.spin - motion.yaw * 11 * dt) * Math.exp(-dt * 6);
  motion.yaw += motion.spin * dt;
  if (
    Math.abs(motion.offset) +
      Math.abs(motion.sideSpeed) +
      Math.abs(motion.yaw) +
      Math.abs(motion.spin) <
    0.015
  ) {
    car.motion = null;
  }
}

function simulateStep(dt: number, game: ReturnType<typeof useGame.getState>) {
  vehicle.time += dt;
  if (challenging !== (game.mode === "Challenge Mode")) {
    challenging = !challenging;
    tour = newTour();
  }
  const activeCount = activeTrafficCount();
  let cruiseSpeed = 25;
  if (game.mode === "Cruise Mode" && !input.throttle && !analog.throttle) {
    for (let i = 0; i < activeCount; i++) {
      const car = traffic[i];
      const gap = car.s - vehicle.s;
      if (
        gap > 0 &&
        gap < 75 &&
        !car.motion &&
        car.speed > 0 &&
        Math.abs(vehicle.x - car.lane) < 2.6
      )
        cruiseSpeed = Math.min(
          cruiseSpeed,
          Math.max(0, car.actualSpeed + (gap - 24) * 0.36),
        );
    }
  }
  const grade = terrainY(vehicle.s + 0.5) - terrainY(vehicle.s - 0.5);
  const curvature =
    (roadHeading(vehicle.s + 2) - roadHeading(vehicle.s - 2)) / 4;
  const travel = advanceMotion(
    vehicle,
    input,
    game,
    dt,
    grade,
    cruiseSpeed,
    curvature,
  );
  vehicle.s += travel;
  vehicle.distance += travel;
  vehicle.hit = Math.max(0, vehicle.hit - dt);
  if (
    vehicle.scrape > 0 &&
    vehicle.speed > 4 &&
    vehicle.time - lastScrape > 0.22
  ) {
    const side = Math.sign(vehicle.x);
    latestImpact = {
      contact: {
        normalX: side,
        normalS: 0,
        depth: 0,
        offset: 0,
        s: vehicle.s,
        x: roadX(vehicle.s) + side * 8,
      },
      time: vehicle.time,
      speed: vehicle.speed,
      severity: Math.min(0.68, 0.16 + vehicle.scrape * 0.13),
    };
    if (challenging && vehicle.time - lastScrape > 1) {
      breakChain(tour, 1);
      notice("Guardrail   +1 s");
    }
    lastScrape = vehicle.time;
  }
  for (const [index, car] of traffic.entries()) {
    if (!car.motion?.flight) {
      let trafficSpeed = car.speed;
      if (car.speed > 0) {
        for (let j = 0; j < activeCount; j++) {
          const other = traffic[j];
          const gap = other.s - car.s;
          if (
            !other.motion?.flight &&
            other.lane === car.lane &&
            gap > 0 &&
            gap < 50
          )
            trafficSpeed = Math.min(
              trafficSpeed,
              Math.max(0, other.actualSpeed + (gap - 22) * 0.55),
            );
        }
      }
      car.actualSpeed +=
        (trafficSpeed - car.actualSpeed) * -Math.expm1(-dt * 2.5);
    }
    if (car.motion) advanceTrafficMotion(car, car.motion, dt);
    car.s += car.actualSpeed * dt;
    if (car.s < vehicle.s - 60 || car.s > vehicle.s + 1500) {
      car.s = vehicle.s + 440 + index * 31;
      while (
        traffic.some(
          (other) =>
            other !== car &&
            other.lane === car.lane &&
            Math.abs(other.s - car.s) < 26,
        )
      )
        car.s += 28;
      car.passed = false;
      car.motion = null;
      car.actualSpeed = car.speed;
    }
    if (index >= activeCount || car.motion?.flight) continue;
    const separation = car.s - vehicle.s;
    const dimensions = trafficDimensions[car.kind];
    const heading =
      roadHeading(car.s) +
      (car.speed < 0 ? Math.PI : 0) +
      (car.motion?.yaw ?? 0);
    const contact =
      Math.abs(separation) < 12
        ? bodyContact(
            {
              x: roadX(vehicle.s) + vehicle.x,
              s: vehicle.s,
              heading: roadHeading(vehicle.s) + vehicle.heading,
              halfWidth: PLAYER_HALF_WIDTH,
              halfLength: PLAYER_HALF_LENGTH,
            },
            {
              x:
                roadX(car.s) +
                car.lane +
                (car.motion?.offset ?? 0) -
                Math.sin(heading) * dimensions.rearOffset,
              s: car.s - Math.cos(heading) * dimensions.rearOffset,
              heading,
              halfWidth: dimensions.halfWidth,
              halfLength: dimensions.halfLength,
            },
          )
        : null;
    if (contact) {
      hitTraffic(contact, car);
      continue;
    }
    const cleared =
      dimensions.halfLength + dimensions.rearOffset + PLAYER_HALF_LENGTH;
    if (!car.passed && separation < -cleared && separation > -cleared - 1) {
      car.passed = true;
      const spacing = Math.abs(vehicle.x - car.lane);
      if (
        spacing < 4.3 &&
        vehicle.speed > Math.max(12, car.actualSpeed) &&
        !vehicle.hit
      ) {
        const close = spacing < 3.05;
        vehicle.charge = Math.min(1, vehicle.charge + (close ? 0.32 : 0.16));
        if (challenging) {
          const points = overtake(tour, close);
          notice((close ? "Close pass" : "Clean pass") + "   +" + points);
        }
      }
    }
  }
  if (game.mode !== "Cruise Mode" && game.difficulty !== "Scenic") {
    const index = Math.round((vehicle.s - 80) / 550);
    const start = index * 550 + 80;
    if (index % 3 && vehicle.s >= start - 3 && vehicle.s <= start + 18) {
      for (let i = 0; i < 6; i++) {
        const s = start + i * 3;
        const dx = 4 + i * 0.28 - vehicle.x;
        const ds = s - vehicle.s;
        const sin = Math.sin(vehicle.heading),
          cos = Math.cos(vehicle.heading);
        if (
          struckCones.has(s) ||
          Math.abs(ds * cos + dx * sin) > PLAYER_HALF_LENGTH + 0.2 ||
          Math.abs(dx * cos - ds * sin) > PLAYER_HALF_WIDTH + 0.2
        )
          continue;
        struckCones.set(s, { time: vehicle.time, side: Math.sign(dx) || 1 });
        vehicle.speed *= 0.978;
        if (challenging && !vehicle.hit) {
          breakChain(tour, 1);
          notice("Roadworks   +1 s");
        }
        vehicle.hit = 1;
      }
    }
  }
  for (const s of struckCones.keys())
    if (vehicle.s - s > 200) struckCones.delete(s);
  if (challenging) {
    const result = runSector(tour, travel, dt);
    if (result) {
      const { time, medal } = result;
      const record = !game.best || time < game.best;
      if (record) game.set({ best: time });
      notice(
        (medal ? medal.name + "  +" + medal.points : "Split") +
          "  ·  " +
          time.toFixed(2) +
          " s" +
          (record ? "  ·  Personal best" : ""),
      );
    }
  }
  const firing = consumeFire();
  if (game.cannon) {
    if (advancePulses(vehicle, dt, firing)) {
      vehicle.charge = Math.min(1, vehicle.charge + 0.22);
      if (challenging) tour.points += 150;
      useGame.setState({ rings: pulseRun.hits });
      notice(
        challenging ? "Pulse ring   +150" : "Pulse ring   ·   Boost restored",
      );
    }
  } else if (pulseRun.shots.length || pulseRun.burst) resetPulses(false);
  if (game.autoWeather && vehicle.time > nextWeather) {
    game.set({
      weather: weathers[(weathers.indexOf(game.weather) + 1) % weathers.length],
    });
    nextWeather = vehicle.time + 180;
  }
  if (game.message && vehicle.time > noticeUntil)
    useGame.setState({ message: "" });
  hudTime += dt;
  if (hudTime > 0.08) {
    hudTime = 0;
    useGame.setState({
      speed: vehicle.speed * 3.6,
      distance: vehicle.distance / 1000,
      gear: vehicle.gear,
      rpm: vehicle.rpm,
      score: tour.points,
      tour: { ...tour },
      charge: vehicle.charge,
      boosting: vehicle.boost > 0.2,
      cooling: vehicle.cooling,
    });
  }
}
export function activeTrafficCount() {
  const game = useGame.getState();
  return Math.min(
    22,
    Math.ceil(
      22 *
        game.density *
        { Scenic: 0.15, Balanced: 0.65, "Rush Hour": 1 }[game.difficulty] +
        (game.mode === "Challenge Mode" && game.density > 0
          ? 3 + Math.floor(tour.sector / 3)
          : 0),
    ),
  );
}
