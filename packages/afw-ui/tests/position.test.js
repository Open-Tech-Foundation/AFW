// The anchor-positioning fallback's placement maths: preferred side, flipping when it
// does not fit, alignment (mirrored in RTL), and clamping into the viewport.

import { describe, expect, test } from "runtime:test";
import { arrowPlace, computePosition, restingRect } from "../internal/position.js";
import { swipedAway } from "../internal/swipe.js";

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const vp = { vw: 1000, vh: 800 };
const trigger = rect(100, 100, 80, 30);
const menu = { width: 200, height: 150 };

describe("computePosition", () => {
  test("bottom-start: below the trigger, aligned to its start edge", () => {
    expect(computePosition(trigger, menu, { ...vp, placement: "bottom-start", offset: 4 })).toEqual({ left: 100, top: 134, side: "bottom" });
  });

  test("bottom-end and centered alignment", () => {
    // End-aligned: right edges meet (500 + 80 − 200 = 380).
    expect(computePosition(rect(500, 100, 80, 30), menu, { ...vp, placement: "bottom-end" }).left).toBe(380);
    // …unless that crosses the viewport edge (180 − 200 < 0): clamped to the gutter.
    expect(computePosition(trigger, menu, { ...vp, placement: "bottom-end" }).left).toBe(8);
    expect(computePosition(rect(400, 100, 80, 30), menu, { ...vp, placement: "bottom" }).left).toBe(340);
  });

  test("flips above when there is no room below and more above", () => {
    const low = rect(100, 700, 80, 30);
    expect(computePosition(low, menu, { ...vp, placement: "bottom-start", offset: 4 })).toEqual({ left: 100, top: 546, side: "top" });
  });

  test("stays on the preferred side when neither fits better", () => {
    const mid = rect(100, 380, 80, 30);
    const tall = { width: 200, height: 500 };
    expect(computePosition(mid, tall, { ...vp, placement: "bottom-start" }).side).toBe("bottom");
  });

  test("side placements flip horizontally", () => {
    const right = rect(900, 100, 80, 30);
    expect(computePosition(right, menu, { ...vp, placement: "right-start", offset: 4 }).side).toBe("left");
    expect(computePosition(trigger, menu, { ...vp, placement: "right-start", offset: 4 })).toEqual({ left: 184, top: 100, side: "right" });
  });

  test("a side placement with no room on either side goes below, not over its anchor", () => {
    const narrow = { vw: 320, vh: 600 };
    expect(computePosition(rect(20, 100, 180, 30), menu, { ...narrow, placement: "right-start", offset: 4 })).toEqual({ left: 20, top: 134, side: "bottom" });
  });

  test("RTL mirrors start/end and the inline side", () => {
    expect(computePosition(rect(500, 100, 80, 30), menu, { ...vp, placement: "bottom-start", rtl: true }).left).toBe(380);
    expect(computePosition(rect(500, 100, 80, 30), menu, { ...vp, placement: "right-start", rtl: true, offset: 4 }).side).toBe("left");
  });

  test("clamps into the viewport with a gutter", () => {
    const edge = rect(950, 100, 40, 30);
    expect(computePosition(edge, menu, { ...vp, placement: "bottom-start" }).left).toBe(1000 - 200 - 8);
  });
});

describe("restingRect", () => {
  const button = (props) => ({ offsetWidth: 100, offsetHeight: 40, getBoundingClientRect: () => ({ left: 11.5, top: 20.6, right: 108.5, bottom: 59.4, width: 97, height: 38.8 }), ...props });

  test("a button easing back from a press counts as its full size", () => {
    const r = restingRect(button({ getAnimations: () => [{ transitionProperty: "background-color" }, { transitionProperty: "scale" }] }));
    expect([r.left, r.top, r.right, r.bottom].map((n) => Math.round(n * 10) / 10)).toEqual([10, 20, 110, 60]);
  });

  test("otherwise its box is taken as it is, scaled by the app or not", () => {
    expect(restingRect(button({ getAnimations: () => [] })).left).toBe(11.5);
    expect(restingRect(button({})).width).toBe(97);
  });
});

describe("arrowPlace", () => {
  const button = rect(300, 200, 60, 30); // its middle: 330, 215

  test("on the side that faces the anchor, at the anchor's middle", () => {
    expect(arrowPlace(button, rect(300, 240, 200, 80))).toEqual({ side: "top", at: 30 });
    expect(arrowPlace(button, rect(230, 110, 200, 80))).toEqual({ side: "bottom", at: 100 });
    expect(arrowPlace(button, rect(370, 175, 200, 80))).toEqual({ side: "left", at: 40 });
    expect(arrowPlace(button, rect(90, 175, 200, 80))).toEqual({ side: "right", at: 40 });
  });

  test("off the corners, in the middle of a tiny overlay, and nowhere when the two overlap", () => {
    expect(arrowPlace(rect(300, 200, 10, 30), rect(300, 240, 200, 80)).at).toBe(14);
    expect(arrowPlace(rect(490, 200, 10, 30), rect(300, 240, 200, 80)).at).toBe(186);
    expect(arrowPlace(button, rect(320, 240, 20, 20)).at).toBe(10);
    expect(arrowPlace(button, rect(300, 210, 200, 80))).toBeNull();
  });
});

describe("swipedAway", () => {
  test("far enough, or a flick; not a twitch", () => {
    expect(swipedAway(170, 400, 0)).toBe(true);
    expect(swipedAway(150, 400, 0.1)).toBe(false);
    expect(swipedAway(40, 400, 0.9)).toBe(true);
    expect(swipedAway(10, 400, 2)).toBe(false);
  });
});
