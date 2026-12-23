// Typeahead matching, and the shape that keeps a submenu open under a moving pointer.

import { describe, expect, test } from "runtime:test";
import { headingFor } from "../internal/safe-triangle.js";
import { typeahead } from "../internal/typeahead.js";

const items = ["Rename", "Archive", "Reveal  in\n folder", "Élan", "Delete"].map((textContent) => ({ textContent }));
const [rename, archive, reveal, elan, del] = items;
const key = (k, timeStamp, more = {}) => ({ key: k, timeStamp, ...more });

describe("typeahead", () => {
  test("letters typed in quick succession build a word", () => {
    const find = typeahead();
    expect(find(key("r", 1000), items)).toBe(rename);
    expect(find(key("e", 1100), items, rename)).toBe(rename);
    expect(find(key("v", 1200), items, rename)).toBe(reveal);
    expect(find(key("d", 2000), items, reveal)).toBe(del); // a pause starts again
  });

  test("the same letter steps through its items and wraps", () => {
    const find = typeahead();
    expect(find(key("r", 0), items)).toBe(rename);
    expect(find(key("r", 100), items, rename)).toBe(reveal);
    expect(find(key("R", 200), items, reveal)).toBe(rename);
  });

  test("no match, other keys and shortcuts find nothing", () => {
    const find = typeahead();
    expect(find(key("z", 0), items)).toBe(null);
    for (const e of [key(" ", 1000), key("ArrowDown", 2000), key("a", 3000, { ctrlKey: true }), key("a", 4000, { isComposing: true })]) {
      expect(find(e, items)).toBe(null);
    }
    expect(find(key("é", 5000), items)).toBe(elan);
    expect(find(key("a", 6000), items)).toBe(archive);
    expect(find(key("a", 7000), [])).toBe(null);
  });
});

describe("headingFor (safe triangle)", () => {
  const right = { left: 200, right: 360, top: 100, bottom: 300 };
  const from = { x: 100, y: 110 };
  test("a diagonal toward the submenu counts, on either side", () => {
    expect(headingFor(right, from, from, { x: 130, y: 140 })).toBe(true);
    const left = { left: -160, right: 0, top: 100, bottom: 300 };
    expect(headingFor(left, from, from, { x: 70, y: 140 })).toBe(true);
  });
  test("straight down, turning back, or past the corner does not", () => {
    expect(headingFor(right, from, from, { x: 101, y: 160 })).toBe(false);
    expect(headingFor(right, from, { x: 140, y: 140 }, { x: 130, y: 140 })).toBe(false);
    expect(headingFor(right, from, from, { x: 150, y: 290 })).toBe(false);
  });
  test("a submenu below its trigger has no side to head for", () => {
    expect(headingFor({ left: 90, right: 250, top: 130, bottom: 300 }, from, from, { x: 110, y: 125 })).toBe(false);
  });
});
