export const input = {
  throttle: false,
  brake: false,
  left: false,
  right: false,
  rev: false,
  fire: false,
  boost: false,
};
export const analog = {
  throttle: 0,
  brake: 0,
  steer: 0,
  rev: false,
  fire: false,
  boost: false,
};
// Latch short presses between animation frames, separately from held inputs.
let tapped = false;
export const pointer = { fire: false };
export function tapFire() {
  tapped = true;
}
export function consumeFire() {
  const fire = tapped || pointer.fire || input.fire || analog.fire;
  tapped = false;
  return fire;
}
export function clearInput() {
  analog.throttle = analog.brake = analog.steer = 0;
  analog.rev = analog.boost = false;
  input.throttle = false;
  input.brake = false;
  input.left = false;
  input.right = false;
  tapped = pointer.fire = analog.fire = input.fire = false;
  input.rev = false;
  input.boost = false;
}
