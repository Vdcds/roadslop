import type { Traffic } from "./simulation";

export const ROAD_BORDER = 8.05;
export const PLAYER_HALF_WIDTH = 1.25;
export const PLAYER_HALF_LENGTH = 2.45;
export type CollisionBody = {
  x: number;
  s: number;
  heading: number;
  halfWidth: number;
  halfLength: number;
};
type Contact = {
  normalX: number;
  normalS: number;
  depth: number;
  x: number;
  s: number;
  offset: number;
};
export const trafficDimensions: Record<
  Traffic["kind"],
  { halfWidth: number; halfLength: number; rearOffset: number; mass: number }
> = {
  sedan: { halfWidth: 1.16, halfLength: 2.4, rearOffset: 0, mass: 1580 },
  suv: { halfWidth: 1.25, halfLength: 2.55, rearOffset: 0, mass: 2260 },
  truck: { halfWidth: 1.16, halfLength: 3.5, rearOffset: 1.1, mass: 6200 },
  bus: { halfWidth: 1.16, halfLength: 3.85, rearOffset: 1.45, mass: 8800 },
};
export function roadCenterLimit(heading: number) {
  return (
    ROAD_BORDER -
    PLAYER_HALF_WIDTH * Math.abs(Math.cos(heading)) -
    PLAYER_HALF_LENGTH * Math.abs(Math.sin(heading))
  );
}
export function bodyContact(a: CollisionBody, b: CollisionBody): Contact | null {
  const aSide = [Math.cos(a.heading), -Math.sin(a.heading)];
  const aForward = [Math.sin(a.heading), Math.cos(a.heading)];
  const bSide = [Math.cos(b.heading), -Math.sin(b.heading)];
  const bForward = [Math.sin(b.heading), Math.cos(b.heading)];
  const delta = [b.x - a.x, b.s - a.s];
  const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1];
  let contact: Contact | null = null;
  for (const axis of [aSide, aForward, bSide, bForward]) {
    const centerDistance = dot(delta, axis);
    const aExtent =
      a.halfWidth * Math.abs(dot(aSide, axis)) +
      a.halfLength * Math.abs(dot(aForward, axis));
    const bExtent =
      b.halfWidth * Math.abs(dot(bSide, axis)) +
      b.halfLength * Math.abs(dot(bForward, axis));
    const depth = aExtent + bExtent - Math.abs(centerDistance);
    if (depth <= 0) return null;
    if (contact && contact.depth <= depth) continue;
    const sign = centerDistance < 0 ? -1 : 1;
    const normalX = axis[0] * sign;
    const normalS = axis[1] * sign;
    const tangentExtent =
      a.halfWidth * Math.abs(aSide[0] * normalS - aSide[1] * normalX) +
      a.halfLength * Math.abs(aForward[0] * normalS - aForward[1] * normalX);
    const offset = Math.max(-tangentExtent, Math.min(tangentExtent,
      (delta[0] * normalS - delta[1] * normalX) * 0.4,
    ));
    const extent = aExtent - depth * 0.5;
    contact = {
      depth,
      normalX,
      normalS,
      x: a.x + normalX * extent + normalS * offset,
      s: a.s + normalS * extent - normalX * offset,
      offset,
    };
  }
  return contact;
}

export function bodiesOverlap(a: CollisionBody, b: CollisionBody) {
  return bodyContact(a, b) !== null;
}
