import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { type ArtBackground, BACKGROUND_ART } from "../../data/storybook.ts";
import { jumpHomeScene, roomBackground, roomScene } from "../../model/storybook.ts";
import { bedroomBackground, isBedroom } from "./bedroom.ts";

describe("shared bedroom", () => {
  it("counts every room variant, and nothing else, as Ada's room", () => {
    const keys = Object.keys(BACKGROUND_ART) as ArtBackground[];
    expect(keys.filter(isBedroom).length).toBeGreaterThan(5);
    for (const key of keys) {
      expect(isBedroom(key), key).toBe(BACKGROUND_ART[key].startsWith("story-ada-room"));
    }
    expect(isBedroom("aboard")).toBe(false);
    expect(isBedroom("frontDoor")).toBe(false);
  });

  it("keeps morning light through the immediate room continuation without changing the story", () => {
    const run = jumpHomeScene("Jump home", "Morning").pages;
    expect(bedroomBackground(run, "adaRoom")).toBe("adaRoomMorningCats");
    expect(bedroomBackground(run, "adaRoomNight")).toBe("adaRoomNight");
    expect(bedroomBackground(run, "adaRoomRecorder")).toBe("adaRoomRecorder");
    expect(bedroomBackground(undefined, "adaRoom")).toBe("adaRoom");
    expect(bedroomBackground([], "adaRoom")).toBe("adaRoom");
    const night = [...run, { background: "adaRoomNight" as const, id: "night", text: "Night" }];
    expect(bedroomBackground(night, "adaRoom")).toBe("adaRoomNight");
    const room = roomScene(
      CONTENT,
      { next: "Next", pickUpRock: "Pick up the rock." },
      true,
      roomBackground(run),
    );
    expect(room.pages[0]!.background).toBe("adaRoomMorningCats");
    expect(room.pages[0]!.action).toBe("Pick up the rock.");
    expect(room.pages[0]!.text).toBe(CONTENT.premise.emptyHome);
    const boardingRun = [
      ...room.pages,
      { background: "aboard" as const, id: "aboard", text: "Aboard" },
    ];
    expect(bedroomBackground(boardingRun, "adaRoom")).toBe("adaRoomMorningCats");
    expect(bedroomBackground(boardingRun, "aboard")).toBe("aboard");
    expect(bedroomBackground([], "adaRoom")).toBe("adaRoom");
  });
});
