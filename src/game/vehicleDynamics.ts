import { analog, type input } from "../controls/state";
import type { DriveMode, Transmission, Weather } from "../store/game";
import { roadCenterLimit } from "./collisions";

export const gearLimits = [0, 14, 24, 34, 44, 55, 66];
const driveForce = [0, 8.5, 7.6, 6.7, 6, 5.4, 4.85];
const shiftDuration = 0.25;
const wheelbase = 3.15;
const damp = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * -Math.expm1(-rate * dt);
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export const initialMotion = {
  x: 5.25,
  speed: 0,
  lateralSpeed: 0,
  heading: 0,
  steer: 0,
  rpm: 900,
  gear: 1,
  shiftTime: 0,
  throttle: 0,
  boost: 0,
  charge: 1,
  cooling: false,
  scrape: 0,
  slip: 0,
  brake: 0,
  grip: 1,
  roll: 0,
  rollRate: 0,
  pitchRate: 0,
  turnAngle: 0,
  wheelCurvature: 0,
  pitch: 0,
  wheel: 0,
};

type Motion = typeof initialMotion;
type DrivingConditions = {
  mode: DriveMode;
  transmission: Transmission;
  weather: Weather;
  trim: "GT" | "RS";
};

export function engageGear(car: Motion, gear: number) {
  if (gear === car.gear) return;
  car.gear = gear;
  car.shiftTime = shiftDuration;
}

export function advanceMotion(
  car: Motion,
  controls: typeof input,
  conditions: DrivingConditions,
  dt: number,
  grade = 0,
  cruiseSpeed = 25,
  curvature = 0,
) {
  const sport = conditions.trim === "RS";
  car.scrape = 0;
  const previousSpeed = car.speed;
  const previousHeading = car.heading;
  car.grip = damp(
    car.grip,
    conditions.weather === "Light rain" ? 0.68 : 1,
    0.9,
    dt,
  );
  car.shiftTime = Math.max(0, car.shiftTime - dt);

  const drag = 0.32 + 0.00126 * car.speed ** 2 + grade * 9.81;
  const pedal = controls.throttle ? 1 : analog.throttle;
  const cruise = conditions.mode === "Cruise Mode" && !pedal;
  const braking = controls.brake
    ? 1
    : analog.brake ||
      (cruise ? clamp((car.speed - cruiseSpeed) * 0.16, 0, 0.75) : 0);
  const throttle = braking
    ? 0
    : cruise
      ? clamp(
          (drag + (cruiseSpeed - car.speed) * 1.1) / driveForce[car.gear],
          0,
          1,
        )
      : pedal;
  car.throttle = damp(car.throttle, throttle, 14, dt);
  if (car.charge >= 0.35) car.cooling = false;
  const boosting =
    (controls.boost || analog.boost) && pedal > 0 && !braking && !car.cooling;
  car.charge = clamp(car.charge + dt * (boosting ? -0.19 : 0.055), 0, 1);
  if (!car.charge) car.cooling = true;
  car.boost = damp(car.boost, Number(boosting), 5, dt);
  car.brake = damp(car.brake, braking, braking ? 19 : 14, dt);

  const rpmRatio = car.speed / gearLimits[car.gear];
  if (conditions.transmission === "Automatic" && car.shiftTime === 0) {
    const upshiftAt = 0.75 + car.throttle * 0.15;
    const downshiftAt = car.throttle > 0.75 && car.brake < 0.15 ? 0.72 : 0.52;
    if (car.gear < 6 && rpmRatio > upshiftAt && car.brake < 0.15) {
      engageGear(car, car.gear + 1);
    } else if (
      car.gear > 1 &&
      car.speed < gearLimits[car.gear - 1] * downshiftAt
    ) {
      engageGear(car, car.gear - 1);
    }
  }

  const steering =
    Number(controls.right) - Number(controls.left) || analog.steer;
  const steeringAngle = 0.58 / (1 + (car.speed / 8.5) ** 1.28);
  const response = sport ? 11 : 8.5;
  car.steer = damp(
    car.steer,
    (steering * steeringAngle) / 0.58,
    steering ? response : 14,
    dt,
  );
  // Steering commands a lane change. Releasing it aligns the car with the road.
  const headingTarget = car.steer * 0.58;
  car.heading = damp(
    car.heading,
    headingTarget,
    (steering ? response : 10) * car.grip,
    dt,
  );

  const gearLimit = gearLimits[car.gear];
  const speedLimit = Math.min(gearLimit, (sport ? 56 : 52) + 14 * car.boost);
  const gearProgress = car.speed / gearLimit;
  const torque = 0.84 + 0.16 * Math.sin(Math.PI * clamp(gearProgress, 0, 1));
  const shiftBlend = Math.sin((Math.PI * car.shiftTime) / shiftDuration);
  const shift = car.speed > 0.2 ? 1 - 0.75 * shiftBlend ** 2 : 1;
  const engineBrake = (1 - car.throttle) * gearProgress * 1.1;
  const drive =
    car.throttle *
    driveForce[car.gear] *
    torque *
    shift *
    ((sport ? 1.09 : 1) + 0.65 * car.boost) *
    (1 - car.brake);
  const force =
    drive - drag - engineBrake - car.brake * (sport ? 12.6 : 11.8) * car.grip;
  // Ease into the electronic limiter and let the car coast out of boost.

  const acceleration =
    car.speed > speedLimit
      ? Math.min(force, -(car.speed - speedLimit) * 0.48)
      : Math.min(force, (speedLimit - car.speed) * 4 + 0.35);
  const speed = Math.max(0, car.speed + acceleration * dt);
  car.speed = car.speed > speedLimit ? speed : Math.min(speedLimit, speed);

  const lateralTarget = Math.sin(car.heading) * car.speed;
  // Share the available tire force between acceleration, braking and turning.
  const longitudinal = clamp(Math.abs(force) / (13 * car.grip), 0, 0.87);
  const lateralGrip =
    car.grip * (sport ? 11.6 : 10.4) * Math.sqrt(1 - longitudinal ** 2);
  const slip = Math.abs(lateralTarget - car.lateralSpeed);
  car.slip = damp(car.slip, clamp((slip - 0.75) / 2.4, 0, 1), 10, dt);
  const lateralChange =
    (lateralTarget - car.lateralSpeed) * -Math.expm1(-dt * 9 * car.grip);
  const lateralAcceleration = clamp(
    lateralChange / dt,
    -lateralGrip,
    lateralGrip,
  );
  car.lateralSpeed += lateralAcceleration * dt;
  car.lateralSpeed = clamp(
    car.lateralSpeed,
    -car.speed * 0.55,
    car.speed * 0.55,
  );
  if (car.speed === 0) {
    car.heading = 0;
    car.lateralSpeed = 0;
  }

  const previousX = car.x;
  car.x += car.lateralSpeed * dt;
  const border = roadCenterLimit(car.heading);
  if (Math.abs(car.x) > border) {
    const side = Math.sign(car.x);
    car.x = side * border;
    const impactSpeed = Math.max(0, side * car.lateralSpeed);
    if (impactSpeed > 0) {
      car.scrape = impactSpeed;
      car.speed = Math.max(0, car.speed - impactSpeed * 0.34);
      car.lateralSpeed = impactSpeed > 1 ? -side * impactSpeed * 0.24 : 0;
      car.heading *= Math.exp(-dt * 24);
    }
  }

  const travel = ((previousSpeed + car.speed) / 2) * dt;
  car.wheel += travel / 0.36;
  const pitchTarget = clamp(
    ((car.speed - previousSpeed) / dt) * 0.002,
    -0.035,
    0.027,
  );
  // Positive roll loads the left springs in a right-hand bend. Integrate
  // spring and damper forces at the same substep rate as tire forces.
  const sideLoad = lateralAcceleration + curvature * car.speed ** 2;
  const rollTarget = clamp(sideLoad * (sport ? 0.003 : 0.004), -0.045, 0.045);
  const frequency = sport ? 17 : 14;
  const damping = 1.55 * frequency;
  car.pitchRate +=
    ((pitchTarget - car.pitch) * frequency ** 2 - damping * car.pitchRate) * dt;
  car.rollRate +=
    ((rollTarget - car.roll) * frequency ** 2 - damping * car.rollRate) * dt;
  car.pitch += car.pitchRate * dt;
  car.roll += car.rollRate * dt;

  // Accumulate the actual arc swept, including the road's curvature. Limit
  // low-speed yaw to the steering lock so steering at rest cannot spin tires.
  car.turnAngle += clamp(
    car.heading - previousHeading + curvature * travel,
    -travel * 0.16,
    travel * 0.16,
  );
  car.wheelCurvature = Math.tan(car.steer * 0.39) / wheelbase + curvature;
  const rpm =
    controls.rev || analog.rev
      ? 6500
      : 900 + gearProgress * 5600 + car.throttle * 300;
  car.rpm = damp(car.rpm, clamp(rpm, 900, 6900), 11, dt);
  return Math.sqrt(Math.max(0, travel ** 2 - (car.x - previousX) ** 2));
}

// Wheelbase of the GT in metres. Each front wheel points along its own arc.
export function wheelSteering(curvature: number, lateralOffset: number) {
  return -Math.atan2(wheelbase * curvature, 1 - lateralOffset * curvature);
}
