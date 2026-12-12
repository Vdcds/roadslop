// Redgear DirectInput mode, USB 2563:0580. Face buttons are Y, B, A, X.
// macOS mapping: https://github.com/mdqinc/SDL_GameControllerDB
export function redgearButtons(raw: number, hat?: number) {
  let buttons =
    (raw & 0xff2) | ((raw & 4) >> 2) | ((raw & 8) >> 1) | ((raw & 1) << 3);
  if (hat !== undefined && hat >= 0 && hat <= 7) {
    if (hat === 7 || hat <= 1) buttons |= 1 << 12;
    if (hat >= 3 && hat <= 5) buttons |= 1 << 13;
    if (hat >= 5 && hat <= 7) buttons |= 1 << 14;
    if (hat >= 1 && hat <= 3) buttons |= 1 << 15;
  }
  return buttons;
}

export type PadState = {
  name: string;
  buttons: number;
  x: number;
  y: number;
  gas: number;
  brake: number;
};

export function readGamepad(pad: Gamepad): PadState {
  const raw = pad.buttons.reduce(
    (mask, b, i) => (b.pressed || b.value > 0.5 ? mask | (1 << i) : mask),
    0,
  );
  const redgear = /redgear|2563.*0580/i.test(pad.id);
  const direct = redgear && pad.mapping !== "standard";
  // Chromium reports the POV switch as an axis. Neutral is outside [-1,1].
  const angle =
    pad.axes[9] ?? (pad.axes.length === 5 ? pad.axes[4] : undefined);
  const hat =
    angle !== undefined && Math.abs(angle) <= 1
      ? Math.round((angle + 1) * 3.5)
      : undefined;
  return {
    name: redgear ? "Redgear" : pad.id || "Controller",
    buttons: direct ? redgearButtons(raw, hat) : raw,
    x: pad.axes[0] ?? 0,
    y: pad.axes[1] ?? 0,
    gas: pad.buttons[7]?.value || Number(!!(raw & 128)),
    brake: pad.buttons[6]?.value || Number(!!(raw & 64)),
  };
}

// USB input report: 13 buttons, 3 padding bits, a four-bit hat, 4 padding
// bits, then unsigned X/Y/Z/Rz. Ignore the device's vendor-specific fields.
export function readRedgearReport(data: DataView): PadState | null {
  if (data.byteLength < 7) return null;
  const raw = data.getUint16(0, true);
  return {
    name: "Redgear USB",
    buttons: redgearButtons(raw, data.getUint8(2) & 15),
    x: data.getUint8(3) / 127.5 - 1,
    y: data.getUint8(4) / 127.5 - 1,
    gas: Number(!!(raw & 128)),
    brake: Number(!!(raw & 64)),
  };
}

type Device = EventTarget & {
  opened: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
};
type Hid = EventTarget & {
  requestDevice(options: {
    filters: {
      vendorId: number;
      productId: number;
      usagePage: number;
      usage: number;
    }[];
  }): Promise<Device[]>;
};
function hid() {
  return (navigator as Navigator & { hid?: Hid }).hid;
}
export const canConnectUSB = () => !!hid()?.requestDevice;
let device: Device | undefined;
export let usbPad: PadState | null = null;
const report = (e: Event) => {
  const next = readRedgearReport((e as Event & { data: DataView }).data);
  if (next) usbPad = next;
};
function disconnected(e: Event) {
  if ((e as Event & { device: Device }).device === device) disconnectUSB();
}
export function disconnectUSB() {
  if (!device) return;
  device.removeEventListener("inputreport", report);
  hid()?.removeEventListener("disconnect", disconnected);
  if (device.opened) void device.close().catch(() => {});
  device = undefined;
  usbPad = null;
}
export async function connectUSB() {
  const api = hid();
  if (!api) return;
  // Only request this game's specific gamepad. No output reports or writes.
  const [selected] = await api.requestDevice({
    filters: [{ vendorId: 0x2563, productId: 0x0580, usagePage: 1, usage: 5 }],
  });
  if (!selected) return;
  if (!selected.opened) await selected.open();
  device = selected;
  selected.addEventListener("inputreport", report);
  api.addEventListener("disconnect", disconnected);
  usbPad = { name: "Redgear USB", buttons: 0, x: 0, y: 0, gas: 0, brake: 0 };
}
