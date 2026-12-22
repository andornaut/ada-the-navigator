import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { failingLocalStorage } from "@andornaut/game-kit/test/dom/failingLocalStorage";
import { describe, expect, it } from "vitest";

import {
  DEVICE_SETTINGS,
  DEVICE_STORAGE_KEYS,
  readDeviceSettings,
  screenShakes,
  writeSetting,
} from "./deviceSettings.ts";

const memory = () => pageLocalStore({ localStorage: failingLocalStorage() });
const blocked = pageLocalStore({ localStorage: failingLocalStorage({ unavailable: true }) });

describe("device settings", () => {
  it("reads anything but a stored on or off as unset, so each default applies", () => {
    const storage = memory();
    for (const setting of DEVICE_SETTINGS) {
      storage.write(DEVICE_STORAGE_KEYS[setting], "unknown");
    }
    expect(readDeviceSettings(storage, true)).toEqual({
      aim: true,
      fpsCounter: false,
      move: true,
      music: true,
      reducedMotion: true,
      sound: true,
    });
  });

  it("shows both joysticks, plays sound and music and hides FPS by default", () => {
    expect(readDeviceSettings(memory(), false)).toEqual({
      aim: true,
      fpsCounter: false,
      move: true,
      music: true,
      reducedMotion: false,
      sound: true,
    });
  });

  it("takes a first reduced-motion setting from the device and keeps it", () => {
    const storage = memory();
    expect(readDeviceSettings(storage, true).reducedMotion).toBe(true);
    expect(storage.read(DEVICE_STORAGE_KEYS.reducedMotion)).toBe("on");
    expect(readDeviceSettings(storage, false).reducedMotion).toBe(true);
    writeSetting(storage, "reducedMotion", false);
    expect(readDeviceSettings(storage, true).reducedMotion).toBe(false);
  });

  it.each(DEVICE_SETTINGS)("persists %s on and off under its own key", (setting) => {
    const storage = memory();
    for (const on of [false, true, false]) {
      writeSetting(storage, setting, on);
      expect(readDeviceSettings(storage, !on)[setting]).toBe(on);
    }
    const others = DEVICE_SETTINGS.filter((other) => other !== setting);
    for (const other of others) {
      if (other !== "reducedMotion") {
        expect(storage.read(DEVICE_STORAGE_KEYS[other])).toBeNull();
      }
    }
  });

  it("uses the defaults and keeps playing where storage is unavailable", () => {
    const defaults = {
      aim: true,
      fpsCounter: false,
      move: true,
      music: true,
      reducedMotion: true,
      sound: true,
    };
    expect(readDeviceSettings(blocked, true)).toEqual(defaults);
    expect(() => writeSetting(blocked, "sound", false)).not.toThrow();
    expect(() => writeSetting(blocked, "fpsCounter", true)).not.toThrow();
  });

  it("shakes the screen only while motion is not reduced", () => {
    expect(screenShakes({ reducedMotion: false })).toBe(true);
    expect(screenShakes({ reducedMotion: true })).toBe(false);
  });
});
