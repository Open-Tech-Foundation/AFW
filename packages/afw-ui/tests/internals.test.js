// The data side of MaskField, TimePicker, QRCode and inline styles.
import { describe, expect, test } from "runtime:test";
import { applyMask, caretAfter, maskPattern, parseMask, unmask } from "../internal/mask.js";
import { qrMatrix, qrPath } from "../internal/qr.js";
import { length, styles } from "../internal/style.js";
import { minutesOf, timeFormat, timesBetween } from "../internal/times.js";

describe("masks", () => {
  const PHONE = parseMask("+1 (999) 999-9999");

  test("masks what is typed, and leaves an empty field empty", () => {
    expect(["", "4", "415", "4155"].map((raw) => applyMask(PHONE, raw))).toEqual(["", "+1 (4", "+1 (415", "+1 (415) 5"]);
    expect(applyMask(PHONE, "41555501239")).toBe("+1 (415) 555-0123");
  });

  test("reads it back with, without or with another punctuation", () => {
    for (const text of ["+1 (415) 555-0123", "4155550123", "415.555.0123", "+1 415 555 0123"]) expect(unmask(PHONE, text)).toBe("4155550123");
    expect(unmask(PHONE, "abc")).toBe("");
    expect(unmask(parseMask("aa-*9"), "é1b-c2")).toBe("ébc2");
  });

  test("a backslash makes a mask's character plain", () => {
    const slots = parseMask("\\9-99");
    expect([applyMask(slots, "12"), unmask(slots, "9-12")]).toEqual(["9-12", "12"]);
  });

  test("the pattern is one a browser can read, and only a complete value passes", () => {
    for (const [mask, good, bad] of [["(999) 999-9999", "(415) 555-0123", "(415) 555-012"], ["a/*.9", "é/x.1", "é/x1"], ["{99}|&&[a]", "{12}|&&[b]", "{12}&&[b]"]]) {
      const pattern = new RegExp(`^(?:${maskPattern(parseMask(mask))})$`, "v");
      expect([pattern.test(good), pattern.test(bad)]).toEqual([true, false]);
    }
  });

  test("the caret goes after the character typed", () => {
    expect([0, 1, 3, 4].map((n) => caretAfter(PHONE, "4155", n))).toEqual([0, 5, 7, 10]);
  });
});

describe("times", () => {
  test("reads times, not almost-times", () => {
    expect(["00:00", "14:30", "23:59:59", "24:00", "7:00", "", null].map(minutesOf)).toEqual([0, 870, 1439, null, null, null, null]);
  });
  test("goes over midnight, and a bad interval is 30", () => {
    expect(timesBetween("08:00", "09:00", 15)).toEqual(["08:00", "08:15", "08:30", "08:45", "09:00"]);
    expect(timesBetween("23:00", "00:30", 45)).toEqual(["23:00", "23:45", "00:30"]);
    expect([timesBetween(null, null, 0).length, timesBetween(null, null, 30).at(-1)]).toEqual([48, "23:30"]);
  });
  test("is written as the locale does", () => {
    expect(timeFormat("en-US")("14:30").replace(/\s/, " ")).toBe("2:30 PM");
    expect(timeFormat("de")("14:30")).toBe("14:30");
  });
});

describe("QR codes", () => {
  // Checked against two decoders, at every version, when it was written: these keep it so.
  const sum = (grid) => grid.flat().reduce((h, dark) => Math.imul(h ^ (dark ? 1 : 2), 16777619) >>> 0, 2166136261);

  test("grows with the text and the level, and refuses what no code can hold", () => {
    expect([qrMatrix("a".repeat(17), "L").length, qrMatrix("a".repeat(18), "L").length, qrMatrix("a".repeat(17), "H").length]).toEqual([21, 25, 29]);
    expect([qrMatrix("a".repeat(2953), "L").length, qrMatrix("a".repeat(2954), "L")]).toEqual([177, null]);
  });
  test("the same text always gives the same code", () => {
    expect([sum(qrMatrix("https://example.com/t/4821", "M")), sum(qrMatrix("Grüße 😀", "Q")), sum(qrMatrix("x".repeat(400), "H"))]).toEqual([2158648229, 2115141263, 761885839]);
  });
  test("its path has every dark module once", () => {
    const grid = qrMatrix("a");
    const area = [...qrPath(grid).matchAll(/h(\d+)v/g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(area).toBe(grid.flat().filter(Boolean).length);
  });
});

describe("inline styles", () => {
  test("text and objects become one", () => {
    expect(styles("color: red;", { marginTop: 4, "--x": 2, opacity: 0.5, width: null, top: 0 })).toBe("color: red;margin-top:4px;--x:2;opacity:0.5;top:0");
    expect([styles(null, "", {}), length(3), length("2rem"), length(undefined)]).toEqual([undefined, "3px", "2rem", undefined]);
  });
});
