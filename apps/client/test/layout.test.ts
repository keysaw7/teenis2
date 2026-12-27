import { beforeEach, expect, test, vi } from "vitest";
import {
  IDS, SCALE, defaultSpots, loadSpots, moveSpot, radiusOf, resizeSpot, saveSpots,
} from "../src/input/layout.ts";
import type { Area, Spots } from "../src/input/layout.ts";

const AREA: Area = { left: 0, right: 1080, bottom: 1840 };
const LARGE: Area = { left: -150, right: 1230, bottom: 1995 };

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
});

function expectUsable(spots: Spots, area: Area): void {
  for (const id of IDS) {
    const r = radiusOf(id, spots[id]);
    expect(spots[id].x - r).toBeGreaterThanOrEqual(area.left);
    expect(spots[id].x + r).toBeLessThanOrEqual(area.right);
    expect(spots[id].y + r).toBeLessThanOrEqual(area.bottom);
    for (const other of IDS) {
      if (other === id) continue;
      const distance = Math.hypot(spots[id].x - spots[other].x, spots[id].y - spots[other].y);
      expect(distance).toBeGreaterThanOrEqual(r + radiusOf(other, spots[other]));
    }
  }
}

test("sans réglage, les commandes sont à leur place d'origine", () => {
  expect(loadSpots(AREA)).toEqual(defaultSpots(AREA));
  expect(defaultSpots(AREA).kick).toEqual({ x: AREA.right - 185, y: AREA.bottom - 195, scale: 1 });
  expectUsable(defaultSpots(AREA), AREA);
});

test("un réglage est gardé, et suit les bords d'un autre écran", () => {
  const { x, y } = defaultSpots(AREA).stick;
  const spots = resizeSpot(moveSpot(defaultSpots(AREA), "stick", x + 30, y - 90, AREA), "jump", 0.8, AREA);
  saveSpots(spots, AREA);
  expect(loadSpots(AREA)).toEqual(spots);
  const large = loadSpots(LARGE);
  expect(large.stick.x - LARGE.left).toBeCloseTo(spots.stick.x - AREA.left);
  expect(LARGE.bottom - large.stick.y).toBeCloseTo(AREA.bottom - spots.stick.y);
});

test("aucun déplacement ne sort une commande de l'écran ni ne couvre une autre", () => {
  let spots = defaultSpots(AREA);
  for (const id of IDS) {
    for (let x = AREA.left - 200; x <= AREA.right + 200; x += 70) {
      for (let y = 0; y <= AREA.bottom + 200; y += 70) {
        spots = moveSpot(spots, id, x, y, AREA);
        expectUsable(spots, AREA);
      }
    }
  }
});

test("chaque commande peut atteindre sa taille maximale et minimale, seule ou avec les autres", () => {
  let spots = defaultSpots(AREA);
  for (const id of IDS) {
    for (let i = 0; i < 12; i++) {
      spots = resizeSpot(spots, id, spots[id].scale + SCALE.step, AREA);
      expectUsable(spots, AREA);
    }
    expect(spots[id].scale).toBe(SCALE.max);
  }
  for (const id of IDS) expect(resizeSpot(spots, id, 0, AREA)[id].scale).toBe(SCALE.min);
});

test("un réglage abîmé est ignoré", () => {
  localStorage.setItem("teenis2.controls", '{"kick":{"side":"left","dx":"x"},"jump":4}');
  expect(loadSpots(AREA)).toEqual(defaultSpots(AREA));
  localStorage.setItem("teenis2.controls", "{");
  expect(loadSpots(AREA)).toEqual(defaultSpots(AREA));
});
