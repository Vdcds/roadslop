import { cameras, stations, useGame } from "../store/game";
import { latestImpact, resetVehicle, shiftGear } from "../game/simulation";
import { analog } from "./state";
import { readGamepad, usbPad, type PadState } from "./redgear";
import { controllerMenu } from "./controllerMenu";

export function steerAxis(value: number) {
  const travel = Math.max(0, (Math.abs(value) - 0.12) / 0.88);
  return travel ? Math.sign(value) * Math.min(1, travel) ** 1.4 : 0;
}

function trigger(value: number) {
  return Math.min(1, Math.max(0, (value - 0.035) / 0.965));
}

export const controllerStatus: { pad: PadState | null; blocked: boolean } = {
  pad: null,
  blocked: false,
};

export function createController() {
  let previous = 0;
  let retryAt = 0;
  let connected = false;
  let previousDirection = 0,
    repeatAt = 0;
  let suppressBoost = false;
  let impact: typeof latestImpact = null;
  return function poll() {
    const game = useGame.getState();
    analog.steer = analog.throttle = analog.brake = 0;
    analog.fire = analog.rev = analog.boost = false;
    let pad: Gamepad | null | undefined;
    if (!usbPad && performance.now() >= retryAt) {
      try {
        const pads = Array.from(navigator.getGamepads?.() ?? []).filter(
          (p): p is Gamepad =>
            !!p && p.connected !== false && p.buttons.length > 0,
        );
        pad =
          pads.find((p) => /redgear|2563.*0580/i.test(p.id)) ??
          pads.find((p) => p.mapping === "standard") ??
          pads[0];
        controllerStatus.blocked = !navigator.getGamepads;
      } catch {
        controllerStatus.blocked = true;
        retryAt = performance.now() + 1000;
      }
    }
    const state = usbPad ?? (pad ? readGamepad(pad) : null);
    controllerStatus.pad = state;
    if (!state) {
      if (connected) {
        if (game.controller && game.phase === "driving") game.pause();
        useGame.setState({ controller: false });
      }
      connected = false;
      previous = previousDirection = 0;
      return;
    }
    const { buttons, x, y } = state;
    if (!document.hasFocus() || !game.loaded) {
      previous = 0;
      return;
    }
    const tapped = buttons & ~previous;
    previous = buttons;
    const gas = trigger(state.gas),
      brake = trigger(state.brake);
    if (
      !connected ||
      (!game.controller &&
        (tapped || Math.abs(x) > 0.22 || Math.abs(y) > 0.55 || gas || brake))
    )
      useGame.setState({ controller: true });
    connected = true;
    const pressed = (i: number) => !!(tapped & (1 << i));
    // A button test should never change a setting or move the car.
    if (document.querySelector(".controller-check")) {
      if (pressed(1) || pressed(9)) controllerMenu(0, false, true, false);
      return;
    }
    if (!(buttons & 1)) suppressBoost = false;
    if (game.phase !== "driving") {
      const dpad = [12, 13, 14, 15].find((i) => buttons & (1 << i));
      const direction =
        dpad ??
        (Math.abs(y) > 0.58
          ? y < 0
            ? 12
            : 13
          : Math.abs(x) > 0.58
            ? x < 0
              ? 14
              : 15
            : 0);
      const now = performance.now();
      const move =
        direction && (direction !== previousDirection || now >= repeatAt);
      if (move) repeatAt = now + (direction === previousDirection ? 155 : 375);
      previousDirection = direction;
      if (pressed(0)) suppressBoost = true;
      if (move || pressed(0) || pressed(1) || pressed(9))
        controllerMenu(
          move ? direction : 0,
          pressed(0),
          pressed(1),
          pressed(9),
        );
      return;
    }
    previousDirection = 0;
    if (pressed(9)) {
      game.pause();
      return;
    }
    if (pressed(11)) {
      resetVehicle();
      return;
    }
    analog.steer = steerAxis(x);
    analog.throttle = gas;
    analog.brake = brake;
    analog.fire = !!(buttons & 4);
    analog.rev = !!(buttons & 2);
    analog.boost = !suppressBoost && !!(buttons & 1);
    if (pressed(3))
      game.set({
        camera: cameras[(cameras.indexOf(game.camera) + 1) % cameras.length],
      });
    if (pressed(4)) shiftGear(-1);
    if (pressed(5)) shiftGear(1);
    if (pressed(14) || pressed(15))
      game.set({
        station:
          stations[
            (stations.indexOf(game.station) +
              (pressed(15) ? 1 : -1) +
              stations.length) %
              stations.length
          ],
        music: true,
        youtubeSource: null,
      });
    if (pressed(13)) game.set({ music: !game.music });
    if (impact !== latestImpact) {
      impact = latestImpact;
      if (
        impact &&
        game.controller &&
        game.rumble &&
        pad?.vibrationActuator?.playEffect
      ) {
        const force = Math.min(1, impact.severity);
        void pad.vibrationActuator
          .playEffect("dual-rumble", {
            duration: 70 + force * 150,
            strongMagnitude: force,
            weakMagnitude: force * 0.7,
          })
          .catch(() => {
            /* Some devices expose haptics without supporting rumble. */
          });
      }
    }
  };
}
