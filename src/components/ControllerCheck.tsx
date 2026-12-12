import { useEffect, useState } from "react";
import { controllerStatus } from "../controls/gamepad";
import {
  canConnectUSB,
  connectUSB,
  disconnectUSB,
  usbPad,
} from "../controls/redgear";

const labels = [
  "A",
  "B",
  "X",
  "Y",
  "LB",
  "RB",
  "LT",
  "RT",
  "Select",
  "Start",
  "L3",
  "R3",
  "↑",
  "↓",
  "←",
  "→",
];
function describeInput() {
  const { pad, blocked } = controllerStatus;
  if (!pad)
    return blocked
      ? "Open the game directly in Chrome to use a controller."
      : "Press a button on your controller to check the connection.";
  const keys = labels.filter((_, i) => pad.buttons & (1 << i));
  const steer = Math.abs(pad.x) > 0.12 ? Math.round(pad.x * 100) : 0;
  return [
    pad.name,
    steer
      ? (steer < 0 ? "Left " : "Right ") + Math.abs(steer) + "%"
      : "Centred",
    ...keys,
  ].join(" · ");
}
export function ControllerCheck() {
  const [status, setStatus] = useState(describeInput);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setStatus(describeInput()), 70);
    return () => clearInterval(timer);
  }, []);
  async function toggle() {
    setError(false);
    if (usbPad) {
      disconnectUSB();
      return;
    }
    setBusy(true);
    try {
      await connectUSB();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="controller-check">
      <strong>Controller check</strong>
      <output>{status}</output>
      {canConnectUSB() && (
        <button disabled={busy} onClick={() => void toggle()}>
          {usbPad ? "Disconnect USB" : "Connect Redgear USB"}
        </button>
      )}
      {error && (
        <span>
          Couldn’t open Redgear. Reconnect the USB receiver and try again.
        </span>
      )}
    </section>
  );
}
