// The data side of MaskField, TimePicker, QRCode and inline styles.
import { describe, expect, test } from "runtime:test";
import { applyMask, caretAfter, maskPattern, parseMask, unmask } from "../internal/mask.js";
import { logoSide, qrMatrix, qrPath } from "../internal/qr.js";
import { length, styles } from "../internal/style.js";
import { clockFormat, isOutside, minutesOf, nearestFree, timeFormat, timeNow, timesBetween } from "../internal/times.js";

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

  test("a first digit that is also in the mask's prefix is kept", () => {
    const india = parseMask("+\\91 99999 99999");
    for (const text of ["9876543210", "+91 98765 43210", "+919876543210"]) expect(unmask(india, text)).toBe("9876543210");
    let shown = "";
    for (const digit of "9198765432") shown = applyMask(india, unmask(india, shown + digit));
    expect(shown).toBe("+91 91987 65432");
    expect(["+91 ", "+9", "+", ""].map((text) => unmask(india, text))).toEqual(["", "", "", ""]);
    expect(unmask(parseMask("ORD-****"), "ORD-OR12")).toBe("OR12");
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
  test("a clock has the hours, digits and order of its locale", () => {
    const en = clockFormat("en-US");
    expect([en.h12, en.periodFirst, en.hour(0), en.hour(13), en.minute(5), en.period(false), en.period(true)]).toEqual([true, false, "12", "1", "05", "AM", "PM"]);
    const de = clockFormat("de");
    expect([de.h12, Number(de.hour(0)), de.hour(13)]).toEqual([false, 0, "13"]);
    // Written before the hour in Korean, and left of it in Arabic, which runs right to left.
    expect([clockFormat("ko").periodFirst, clockFormat("ar-EG").periodFirst]).toEqual([true, true]);
  });
  test("limits over midnight, and limits with seconds", () => {
    expect(["21:59", "22:00", "00:30", "01:01"].map((t) => isOutside(t, "22:00", "01:00"))).toEqual([true, false, false, true]);
    expect(["08:00", "18:00", "18:01"].map((t) => isOutside(t, "08:00:30", "18:00:30"))).toEqual([false, false, true]);
    expect(["18:00:00", "18:00:01"].map((t) => isOutside(t, null, "18:00"))).toEqual([false, true]);
    expect(isOutside("10:00", null, undefined)).toBe(false);
  });
  test("the nearest free one, and the time it is", () => {
    expect([nearestFree([0, 15, 30, 45], 0, (n) => n < 20), nearestFree([1], 1, () => true)]).toEqual([30, null]);
    const at = new Date(2026, 11, 23, 9, 38, 7);
    expect([timeNow(1, false, at), timeNow(15, true, at)]).toEqual(["09:38", "09:30:07"]);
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

describe("a logo in a QR code", () => {
  test("its hole is in the middle, between modules, and far less than H can lose", () => {
    for (const text of ["a", "https://example.com/t/4821", "x".repeat(900)]) {
      const grid = qrMatrix(text, "H");
      const hole = logoSide(grid.length);
      expect([hole % 2, hole ** 2 / grid.length ** 2 < 0.12]).toEqual([1, true]);
      const from = 4 + (grid.length - hole) / 2;
      const inside = [...qrPath(grid, 4, hole).matchAll(/M(\d+) (\d+)h(\d+)/g)].filter(([, x, y, w]) => +y >= from && +y < from + hole && +x < from + hole && +x + +w > from);
      expect(inside.length).toBe(0);
    }
  });
});

describe("inline styles", () => {
  test("text and objects become one", () => {
    expect(styles("color: red;", { marginTop: 4, "--x": 2, opacity: 0.5, width: null, top: 0 })).toBe("color: red;margin-top:4px;--x:2;opacity:0.5;top:0");
    expect([styles(null, "", {}), length(3), length("2rem"), length(undefined)]).toEqual([undefined, "3px", "2rem", undefined]);
  });
});
