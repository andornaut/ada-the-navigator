import type { SessionStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { decodeSwitch, encodeSwitch } from "@andornaut/game-kit/runtime/web/save/switchSetting";

// The settings a player keeps on this device, each under its own localStorage key:
// - move and aim: whether each on-screen joystick is drawn (Chibi's Move controls). Each is shown
//   unless the player hides it; hiding one hides only its drawing and its input still works.
// - sound: whether sound effects play (Archie's Sound switch), on unless the player mutes it.
// - music: whether ambient music plays, on unless the player turns it off.
// - fpsCounter: whether the FPS readout is shown, off until the player enables it.
// - reducedMotion: whether screen shakes are skipped (Archie's Reduced motion switch). A player's
//   first setting on a device follows the device's reduced-motion preference.
export type DeviceSetting = "aim" | "fpsCounter" | "move" | "music" | "reducedMotion" | "sound";

export type DeviceSettings = Readonly<Record<DeviceSetting, boolean>>;

export type ControlSide = "aim" | "move";

export type ControlVisibility = Readonly<Record<ControlSide, boolean>>;

export const DEVICE_SETTINGS: readonly DeviceSetting[] = [
  "move",
  "aim",
  "sound",
  "music",
  "fpsCounter",
  "reducedMotion",
];

export const DEVICE_STORAGE_KEYS: Readonly<Record<DeviceSetting, string>> = {
  aim: "ada-the-navigator.aim-controls",
  fpsCounter: "ada-the-navigator.fps-counter",
  move: "ada-the-navigator.move-controls",
  music: "ada-the-navigator.music",
  reducedMotion: "ada-the-navigator.reduced-motion",
  sound: "ada-the-navigator.sound",
};

/** Where the device settings live: pageLocalStore(window) in play. */
export type DeviceStorage = Pick<SessionStore, "read" | "write">;

// Anything other than a stored "on" or "off" reads as unset, so the setting's default applies.
function read(storage: DeviceStorage, setting: DeviceSetting): boolean | undefined {
  return decodeSwitch(storage.read(DEVICE_STORAGE_KEYS[setting]));
}

// A write fails where the browser blocks site data; the setting then lasts only for this page.
export function writeSetting(storage: DeviceStorage, setting: DeviceSetting, on: boolean): void {
  storage.write(DEVICE_STORAGE_KEYS[setting], encodeSwitch(on));
}

// The device's settings: each stored value, or else its default. A first reduced-motion
// setting is taken from reducedMotionDefault and stored, so it stays the player's from then on.
export function readDeviceSettings(
  storage: DeviceStorage,
  reducedMotionDefault: boolean,
): DeviceSettings {
  let reducedMotion = read(storage, "reducedMotion");
  if (reducedMotion === undefined) {
    reducedMotion = reducedMotionDefault;
    writeSetting(storage, "reducedMotion", reducedMotion);
  }
  return {
    aim: read(storage, "aim") ?? true,
    fpsCounter: read(storage, "fpsCounter") ?? false,
    move: read(storage, "move") ?? true,
    music: read(storage, "music") ?? true,
    reducedMotion,
    sound: read(storage, "sound") ?? true,
  };
}

// Damage shakes the screen and flashes the hit line only while motion is not reduced.
export function screenShakes(settings: Pick<DeviceSettings, "reducedMotion">): boolean {
  return !settings.reducedMotion;
}
