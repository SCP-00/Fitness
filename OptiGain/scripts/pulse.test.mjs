import assert from "node:assert/strict";
import { test } from "node:test";
import { livePulse, readPulse } from "../ui/desktop/livePulse.ts";
const packed = (...x) => new DataView(Uint8Array.from(x).buffer);
test("8 and 16 bit pulse, contact, truncated energy and RR payloads", () => {
  assert.equal(readPulse(packed(0, 97)), 97);
  assert.equal(readPulse(packed(7, 4, 1)), 260);
  for (const bad of [[], [1, 0], [4, 90], [8, 120], [16, 84, 0], [0, 0]])
    assert.equal(readPulse(packed(...bad)), null);
});
test("stream survives rerender and disconnects on exit", async () => {
  const input = Object.assign(new EventTarget(), {
    startNotifications: async () => {},
    stopNotifications: async () => {},
  });
  let closed = false;
  const device = Object.assign(new EventTarget(), {
    gatt: {
      connect: async () => device.gatt,
      disconnect: () => {
        closed = true;
      },
      getPrimaryService: async () => ({ getCharacteristic: async () => input }),
    },
  });
  const live = livePulse({ requestDevice: async () => device });
  const button = {},
    out = {},
    panel = { querySelector: (key) => (key === "button" ? button : out) };
  live.attach(panel);
  await button.onclick();
  input.value = packed(0, 105);
  input.dispatchEvent(new Event("characteristicvaluechanged"));
  assert.equal(out.textContent, "105 lpm");
  live.attach(panel);
  assert.equal(out.textContent, "105 lpm");
  live.attach(null);
  assert.ok(closed);
  input.dispatchEvent(new Event("characteristicvaluechanged"));
  assert.notEqual(out.textContent, "105 lpm");
});
