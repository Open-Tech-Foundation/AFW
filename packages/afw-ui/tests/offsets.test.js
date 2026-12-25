import { describe, expect, test } from "runtime:test";
import { Offsets } from "../internal/offsets.js";

describe("Offsets: where the rows of a long list start", () => {
  test("starts, the total, and the row at a position", () => {
    const o = new Offsets([10, 20, 30]);
    expect([o.start(0), o.start(1), o.start(2), o.total]).toEqual([0, 10, 30, 60]);
    expect([0, 9.9, 10, 29, 30, 59, 60, 1e6].map((p) => o.at(p))).toEqual([0, 0, 1, 1, 2, 2, 2, 2]);
  });

  test("follows changed sizes, against adding them up", () => {
    const sizes = Array.from({ length: 137 }, (_, i) => 10 + ((i * 37) % 50));
    const o = new Offsets(sizes);
    for (let n = 0; n < 300; n++) {
      const i = (n * 53) % sizes.length;
      sizes[i] = 5 + ((n * 91) % 120);
      o.set(i, sizes[i]);
    }
    let sum = 0;
    sizes.forEach((size, i) => {
      expect(Math.abs(o.start(i) - sum) < 1e-6).toBe(true);
      expect(o.at(sum + 0.5)).toBe(i);
      sum += size;
    });
  });

  test("an empty list, and a size that doesn't change", () => {
    const none = new Offsets([]);
    expect([none.total, none.at(0), none.at(50)]).toEqual([0, 0, 0]);
    const o = new Offsets([10]);
    expect([o.set(0, 10.05), o.set(0, 12), o.total]).toEqual([false, true, 12]);
  });
});
