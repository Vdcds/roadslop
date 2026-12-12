import { cameras, stations, useGame } from "../store/game";
import { resetVehicle, shiftGear } from "../game/simulation";
import { input, clearInput, pointer, tapFire } from "./state";
export { input, clearInput } from "./state";

type InputKey = keyof typeof input;
const bindings: Record<string, InputKey> = {
  KeyW: "throttle",
  ArrowUp: "throttle",
  KeyS: "brake",
  ArrowDown: "brake",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  Space: "fire",
  KeyF: "rev",
  ShiftLeft: "boost",
  ShiftRight: "boost",
};
export function installControls() {
  const held = new Set<string>();
  let blurTimer: number | undefined;
  const release = () => {
    held.clear();
    clearInput();
  };
  const useKeyboard = () => {
    if (useGame.getState().controller) useGame.setState({ controller: false });
  };
  const keydown = (event: KeyboardEvent) => {
    useKeyboard();
    if (event.code === "Escape" && !event.repeat) {
      useGame.getState().pause();
      return;
    }
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement ||
      event.target instanceof HTMLTextAreaElement
    )
      return;
    const game = useGame.getState();
    const key = bindings[event.code];
    if (key && game.phase === "driving") {
      event.preventDefault();
      held.add(event.code);
      input[key] = true;
      if (key === "fire" && !event.repeat) tapFire();
    }
    if (event.repeat) return;

    if (event.code === "KeyC")
      game.set({
        camera: cameras[(cameras.indexOf(game.camera) + 1) % cameras.length],
      });
    if (event.code === "KeyM") game.set({ music: !game.music });
    if (event.code === "KeyN")
      game.set({
        station:
          stations[(stations.indexOf(game.station) + 1) % stations.length],
        music: true,
        youtubeSource: null,
      });
    if (event.code === "KeyR" && game.phase === "driving") resetVehicle();
    if (event.code === "Digit9" || event.code === "Numpad9") shiftGear(1);
    if (event.code === "Digit0" || event.code === "Numpad0") shiftGear(-1);
  };
  const press = (event: PointerEvent) => {
    useKeyboard();
    if (
      event.pointerType !== "mouse" ||
      event.button !== 0 ||
      !(event.target instanceof HTMLCanvasElement)
    )
      return;
    const game = useGame.getState();
    if (game.phase !== "driving" || !game.cannon) return;
    pointer.fire = true;
    tapFire();
  };
  const lift = (event: PointerEvent) => {
    if (event.pointerType === "mouse") pointer.fire = false;
  };
  const keyup = (event: KeyboardEvent) => {
    held.delete(event.code);
    const key = bindings[event.code];
    if (key) input[key] = [...held].some((code) => bindings[code] === key);
  };
  const blur = () => {
    release();
    window.clearTimeout(blurTimer);
    blurTimer = window.setTimeout(() => {
      if (document.activeElement?.matches("iframe[data-soundtrack-player]"))
        return;
      const game = useGame.getState();
      if (game.phase === "driving") game.pause();
    }, 0);
  };
  const unsubscribe = useGame.subscribe((state, previous) => {
    if (state.phase !== previous.phase && state.phase !== "driving") release();
  });
  window.addEventListener("pointerdown", press);
  window.addEventListener("pointerup", lift);
  window.addEventListener("pointercancel", lift);
  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", keyup);
  window.addEventListener("blur", blur);
  return () => {
    window.clearTimeout(blurTimer);
    unsubscribe();
    window.removeEventListener("pointerdown", press);
    window.removeEventListener("pointerup", lift);
    window.removeEventListener("pointercancel", lift);
    window.removeEventListener("keydown", keydown);
    window.removeEventListener("keyup", keyup);
    window.removeEventListener("blur", blur);
    release();
  };
}
