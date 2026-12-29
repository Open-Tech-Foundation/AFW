import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Starts } from "./fixtures/DateTimeDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(props = {}) {
  const log = [];
  const v = render(Starts, { log: (x) => log.push(x), ...props });
  await tick();
  const q = (s) => v.container.querySelector(s);
  q(".afw-ui-date-button").click();
  await tick(30);
  const times = () => [...v.container.querySelectorAll('[role="option"]')];
  return { ...v, log, q, input: q('[name="at"]'), times, day: (d) => q(`[data-date="${d}"]`), off: () => times().map((t) => t.getAttribute("aria-disabled") === "true") };
}

describe("DateTimePicker", () => {
  test("the browser's input in the field, required and named by it", async () => {
    const v = await open({ value: "2026-12-23T10:00" });
    expect(v.input.type).toBe("datetime-local");
    expect(v.input.value).toBe("2026-12-23T10:00");
    expect(v.input.required).toBe(true);
    expect(v.q("label").getAttribute("for")).toBe(v.input.id);
    expect(v.q(".afw-ui-date-button").getAttribute("aria-label")).toBe("Choose a date and time");
    expect(v.times().map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "true", "false", "false"]);
  });
  test("a new day keeps the time", async () => {
    const v = await open({ value: "2026-12-23T10:00" });
    v.day("2026-12-24").click();
    expect(v.log).toEqual(["2026-12-24T10:00"]);
  });
  test("a day without a time reports nothing until one is picked", async () => {
    const v = await open({ min: "2026-12-01T00:00", max: "2026-12-31T23:00" });
    expect(v.off()).toEqual([true, true, true, true]);
    v.day("2026-12-24").click();
    await tick();
    expect(v.log).toEqual([]);
    expect(v.off()).toEqual([false, false, false, false]);
    v.times()[2].click();
    expect(v.log).toEqual(["2026-12-24T11:00"]);
  });
  test("times outside min and max are off on those days only", async () => {
    const v = await open({ value: "2026-12-23T10:00", min: "2026-12-22T10:30", max: "2026-12-24T10:00" });
    expect(v.off()).toEqual([false, false, false, false]);
    v.day("2026-12-22").click();
    await tick();
    expect(v.off()).toEqual([true, true, false, false]);
    expect(v.log).toEqual([]); // 10:00 is too early on that day: it waits for another
    v.day("2026-12-24").click();
    await tick();
    expect(v.off()).toEqual([false, false, true, true]);
    expect(v.log).toEqual(["2026-12-24T10:00"]);
  });
  test("isTimeDisabled hears the day, and what is blocked is reported but refused", async () => {
    const v = await open({ value: "2026-12-23T10:00", isTimeDisabled: (t, d) => d === "2026-12-24" && t === "10:00", isDateDisabled: (d) => d === "2026-12-25" });
    expect(v.input.validationMessage).toBe("");
    for (const [value, message] of [["2026-12-24T10:00", "This time isn't available"], ["2026-12-25T10:00", "This date isn't available"]]) {
      v.input.value = value;
      v.input.dispatchEvent(new Event("input", { bubbles: true }));
      await tick();
      expect(v.log.at(-1)).toBe(value);
      expect(v.input.validationMessage).toBe(message);
    }
  });
  test("emptied from outside, or given something that is no date", async () => {
    const v = await open({ value: "2026-12-23T10:00" });
    v.getByTestId("clear").click();
    await tick();
    expect(v.input.value).toBe("");
    const w = await open({ value: "soon" });
    expect(w.off()).toEqual([true, true, true, true]);
  });
});
