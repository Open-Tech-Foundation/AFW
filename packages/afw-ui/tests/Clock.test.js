import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Alarm, Pictures, Sizes, Visit } from "./fixtures/ClockDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(what = Alarm, { start, ...options } = {}) {
  const log = [];
  const v = render(what, { log: (x) => log.push(x), start, options });
  await tick();
  const q = (s) => v.container.querySelector(s);
  q(".afw-ui-date-button").click();
  await tick(30);
  const rows = (unit) => [...v.container.querySelectorAll(`[data-unit="${unit}"] [role="option"]`)];
  const row = (unit, text) => rows(unit).find((r) => r.textContent.trim() === text);
  return {
    ...v, log, q, rows, row,
    pick: async (unit, text) => { row(unit, text).click(); await tick(); },
    chosen: () => ["hour", "minute", "second", "period"].map((u) => rows(u).find((r) => r.getAttribute("aria-selected") === "true")?.textContent.trim()),
    free: (unit) => rows(unit).filter((r) => r.getAttribute("aria-disabled") !== "true").map((r) => r.textContent.trim()),
  };
}

describe("TimePicker's columns", () => {
  test("every minute, named, with what the field has chosen", async () => {
    const v = await open(Alarm, { start: "14:37" });
    expect([v.rows("hour").length, v.rows("minute").length, v.rows("second").length, v.rows("period").length]).toEqual([12, 60, 0, 2]);
    expect(v.chosen()).toEqual(["2", "37", undefined, "PM"]);
    expect([...v.container.querySelectorAll('[role="listbox"]')].map((l) => l.getAttribute("aria-label"))).toEqual(["Hours", "Minutes", "AM or PM"]);
  });
  test("a time is reported once it is whole, then with each choice", async () => {
    const v = await open();
    await v.pick("hour", "9");
    expect(v.log).toEqual([]);
    await v.pick("minute", "05");
    await v.pick("period", "PM");
    await v.pick("hour", "12");
    expect(v.log).toEqual(["09:05", "21:05", "12:05"]);
  });
  test("24 hours have no AM and PM; steps keep a minute that isn't on them", async () => {
    const v = await open(Alarm, { locale: "de", minuteStep: 15, start: "14:37" });
    expect([v.rows("hour").length, v.rows("period").length]).toEqual([24, 0]);
    expect(v.rows("minute").map((r) => r.textContent.trim())).toEqual(["00", "15", "30", "37", "45"]);
  });
  test("a bad step is 1", async () => {
    for (const minuteStep of [0, -5, "x"]) expect((await open(Alarm, { minuteStep })).rows("minute").length).toBe(60);
  });
  test("with seconds, a time has them", async () => {
    const v = await open(Alarm, { seconds: true, start: "14:37:09" });
    expect([v.chosen(), v.q('[name="at"]').getAttribute("step")]).toEqual([["2", "37", "09", "PM"], "1"]);
    await v.pick("second", "30");
    expect(v.log).toEqual(["14:37:30"]);
  });
  test("what min, max and isTimeDisabled block can't be picked", async () => {
    const v = await open(Alarm, { min: "09:30", max: "11:15", isTimeDisabled: (t) => t.startsWith("10:"), minuteStep: 15, start: "09:45" });
    expect([v.free("hour"), v.free("minute"), v.free("period")]).toEqual([["9", "11"], ["30", "45"], ["AM"]]);
    await v.pick("hour", "11"); // 11:45 is too late
    expect(v.log).toEqual(["11:15"]);
    await v.pick("hour", "10");
    expect(v.log).toEqual(["11:15"]);
  });
  test("the other half of the day takes the nearest hour it has", async () => {
    const v = await open(Alarm, { min: "09:00", max: "17:00", start: "10:30" });
    await v.pick("period", "PM");
    expect(v.log).toEqual(["17:00"]); // 17:30 is too late
  });
  test("emptied from outside, nothing is chosen", async () => {
    const v = await open(Alarm, { start: "14:37" });
    v.getByTestId("clear").click();
    await tick();
    expect(v.chosen()).toEqual([undefined, undefined, undefined, "AM"]);
  });
  test("Now sets the time, and isn't there when now is blocked", async () => {
    const v = await open();
    const [now] = v.container.querySelectorAll(".afw-ui-clock-button");
    expect(now.textContent).toBe("Now");
    now.click();
    expect(v.log.length === 1 && /^\d\d:\d\d$/.test(v.log[0])).toBe(true);
    const w = await open(Alarm, { isTimeDisabled: () => true });
    expect([...w.container.querySelectorAll(".afw-ui-clock-button")].map((b) => b.textContent)).toEqual(["Done"]);
  });
  test("an interval is one list, as before", async () => {
    const v = await open(Alarm, { interval: 60 });
    expect([v.rows("hour").length, v.container.querySelectorAll('.afw-ui-time-list [role="option"]').length]).toEqual([0, 24]);
  });
});

describe("DateTimePicker's columns", () => {
  test("within the day, and waiting for one", async () => {
    const v = await open(Visit);
    expect(v.q('[data-unit="hour"]').getAttribute("aria-disabled")).toBe("true");
    const w = await open(Visit, { start: "2026-12-23T10:05" });
    expect([w.free("hour"), w.chosen()]).toEqual([["9", "10", "11"], ["10", "05", undefined, "AM"]]);
    await w.pick("minute", "20");
    await w.pick("period", "PM");
    expect(w.log).toEqual(["2026-12-23T10:20", "2026-12-23T17:20"]);
  });
});

describe("QRCode with a logo", () => {
  test("the picture is in the middle, and the code made to lose what is under it", async () => {
    const read = async (level) => {
      const v = render(Pictures, { level });
      await tick();
      const [a, b] = v.container.querySelectorAll("svg");
      return { sides: [a.getAttribute("viewBox"), b.getAttribute("viewBox")], picture: a.querySelector("image"), none: b.querySelector("image"), side: Number(a.getAttribute("viewBox").split(" ")[2]) };
    };
    const auto = await read();
    expect([auto.sides[0] === auto.sides[1], auto.none, auto.picture.getAttribute("href")]).toEqual([true, null, "/logo.svg"]);
    const [x, w] = ["x", "width"].map((n) => Number(auto.picture.getAttribute(n)));
    expect(x * 2 + w).toBe(auto.side);
    expect((await read("L")).side).toBe(auto.side); // too little to lose
    expect((await read("Q")).side <= auto.side).toBe(true);
  });
});

describe("Switch", () => {
  test("a size, and no words", async () => {
    const v = render(Sizes);
    await tick();
    const [large, plain] = v.container.querySelectorAll("label");
    expect([large.dataset.size, plain.hasAttribute("data-size")]).toEqual(["lg", false]);
    expect([large.querySelector("input").dataset.on, plain.querySelector("input").dataset.on]).toEqual(["", "On"]);
  });
});
