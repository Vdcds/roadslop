// All positions use the same curved road coordinates as the player's lane.
type Ring = { s: number; x: number; popped: boolean };
type Pulse = { s: number; x: number; start: number };
const pulseInterval = 0.21;
const pulseRange = 122;
const firstRing = 60,
  spacing = 92;
const lanes = [5.25, 1.75, 5.25, 5.25, 1.75, -1.75, 1.75, 5.25];
export const pulseRun = {
  rings: [] as Ring[],
  shots: [] as Pulse[],
  burst: null as null | { s: number; x: number; time: number },
  hits: 0,
  lastShot: -Infinity,
};
export function resetPulses(newRun = true) {
  pulseRun.shots.length = 0;
  pulseRun.lastShot = -Infinity;
  pulseRun.burst = null;
  if (newRun) {
    pulseRun.hits = 0;
    pulseRun.rings.length = 0;
  }
}
export function advancePulses(
  car: { s: number; x: number; speed: number; time: number },
  dt: number,
  firing: boolean,
) {
  const run = pulseRun;
  const first = Math.max(0, Math.ceil((car.s - 5 - firstRing) / spacing));
  while (run.rings.length && run.rings[0].s < car.s - 5) run.rings.shift();
  while (run.rings.length < 3) {
    const i = first + run.rings.length;
    run.rings.push({
      s: firstRing + i * spacing,
      x: lanes[i % lanes.length],
      popped: false,
    });
  }
  if (firing && car.time - run.lastShot >= pulseInterval) {
    run.lastShot = car.time;
    run.shots.push({ s: car.s + 1.15, x: car.x, start: car.s });
  }
  let hit = false;
  for (let i = run.shots.length - 1; i >= 0; i--) {
    const shot = run.shots[i];
    const before = shot.s;
    const end = shot.start + pulseRange;
    shot.s = Math.min(end, shot.s + (132 + car.speed) * dt);
    const ring = run.rings.find(
      (r) =>
        !r.popped &&
        r.s >= before &&
        r.s <= shot.s &&
        Math.abs(shot.x - r.x) <= 1.26,
    );
    if (ring) {
      ring.popped = true;
      run.burst = { s: ring.s, x: ring.x, time: car.time };
      run.hits++;
      hit = true;
    }
    if (ring || shot.s >= end) run.shots.splice(i, 1);
  }
  return hit;
}
