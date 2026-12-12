import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readGamepad,
  readRedgearReport,
  redgearButtons,
} from "../src/controls/redgear";

test("Redgear DirectInput face buttons and hat match the standard layout", () => {
  assert.deepEqual(
    [1, 2, 4, 8].map((b) => redgearButtons(b)),
    [8, 2, 1, 4],
  );
  assert.equal(redgearButtons(0, 1), (1 << 12) | (1 << 15));
  assert.equal(redgearButtons(0, 8), 0);
  const pad = {
    id: "Redgear (Vendor: 2563 Product: 0580)",
    mapping: "",
    axes: [-0.8, 0, 0, 0, 1.2857],
    buttons: Array.from({ length: 13 }, (_, i) => ({
      pressed: i === 2 || i === 7,
      value: Number(i === 2 || i === 7),
    })),
  } as Gamepad;
  assert.equal(readGamepad(pad).buttons, 129);
  assert.equal(readGamepad(pad).gas, 1);
  assert.equal(readGamepad({ ...pad, mapping: "standard" }).buttons, 132);
});
test("Redgear USB reports decode steering, triggers, Start and D-pad", () => {
  const data = new DataView(
    new Uint8Array([128, 2, 6, 0, 255, 128, 128]).buffer,
  );
  assert.deepEqual(readRedgearReport(data), {
    name: "Redgear USB",
    buttons: 128 + 512 + (1 << 14),
    x: -1,
    y: 1,
    gas: 1,
    brake: 0,
  });
  assert.equal(readRedgearReport(new DataView(new ArrayBuffer(3))), null);
});
