// Calendar and the date pickers: date math, the grid, keys and values. The popup, focus and the
// native date input need a browser (e2e/run.mjs).

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { firstDayOf, monthWeeks, shift, validDate, weekEdge } from "../internal/dates.js";
import { Due, Month, Stay } from "./fixtures/DateDemo.jsx";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function month(props) {
  const log = [];
  const view = render(Month, { log: (v) => log.push(v), ...props });
  await tick();
  const day = (d) => view.container.querySelector(`[data-date="${d}"]`);
  return {
    ...view,
    log,
    day,
    stop: () => [...view.container.querySelectorAll('.afw-ui-calendar-day[tabindex="0"]')].map((b) => b.dataset.date).join(),
    pick: async (d) => {
      day(d).click();
      await tick();
    },
    key: async (key, init = {}) => {
      view.container.querySelector("table").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
      await tick();
    },
    turn: async (label) => {
      view.container.querySelector(`[aria-label="${label}"]`).click();
      await tick();
    },
  };
}

describe("dates", () => {
  test("only real dates are valid", () => {
    expect(["2026-12-23", "2028-02-29", "2026-02-29", "2026-02-30", "2026-13-01", "26-1-1", "", null, undefined].map(validDate)).toEqual(["2026-12-23", "2028-02-29", null, null, null, null, null, null, null]);
  });

  test("moves by day, month and year, ending on a day that exists", () => {
    expect([shift("2026-12-31", { days: 1 }), shift("2027-01-31", { months: 1 }), shift("2028-02-29", { years: 1 }), shift("2026-03-31", { months: -1 })]).toEqual(["2027-01-01", "2027-02-28", "2029-02-28", "2026-02-28"]);
    expect([shift("9999-12-31", { days: 1 }), shift("0001-01-01", { years: -1 })]).toEqual(["9999-12-31", "0001-01-01"]); // stays in range
  });

  test("weeks start where the region says, always six to a month", () => {
    expect(["en-US", "en-GB", "de", "ar-EG", "ta-IN"].map(firstDayOf)).toEqual([7, 1, 1, 6, 7]);
    const monday = monthWeeks("2026-02-10", 1); // starts on a Sunday
    expect([monday.length, monday[0], monthWeeks("2026-02-10", 7)[0][0], monday[5].every((d) => d === null)]).toEqual([6, [null, null, null, null, null, null, "2026-02-01"], "2026-02-01", true]);
    expect([weekEdge("2026-12-23", 1), weekEdge("2026-12-23", 1, true), weekEdge("2026-12-27", 7)]).toEqual(["2026-12-21", "2026-12-27", "2026-12-27"]);
  });
});

describe("Calendar", () => {
  test("a labelled grid with one Tab stop, on the value", async () => {
    const v = await month({ start: "2026-12-23" });
    const table = v.container.querySelector("table");
    expect([table.getAttribute("role"), table.getAttribute("aria-label"), v.stop(), v.day("2026-12-23").getAttribute("aria-pressed")]).toEqual(["grid", "December 2026", "2026-12-23", "true"]);
    expect(v.day("2026-12-23").getAttribute("aria-label")).toContain("23 December 2026");
    expect([...v.container.querySelectorAll("th")].map((th) => th.textContent).join()).toBe("Mon,Tue,Wed,Thu,Fri,Sat,Sun");
  });

  test("keys move by day, week, month and year", async () => {
    const v = await month({ start: "2026-12-23" });
    const seen = [];
    for (const [k, init] of [["ArrowRight"], ["ArrowDown"], ["Home"], ["End"], ["PageDown"], ["PageUp", { shiftKey: true }], ["ArrowUp"]]) {
      await v.key(k, init);
      seen.push(v.stop());
    }
    expect(seen).toEqual(["2026-12-24", "2026-12-31", "2026-12-28", "2027-01-03", "2027-02-03", "2026-02-03", "2026-01-27"]);
    expect(v.log).toEqual([]);
  });

  test("limits and blocked days can't be picked, and end the turning", async () => {
    const v = await month({ start: "2026-12-23", min: "2026-12-05", max: "2026-12-28", off: (d) => d === "2026-12-25" });
    await v.pick("2026-12-04");
    await v.pick("2026-12-25");
    await v.pick("2026-12-29");
    expect([v.log, v.day("2026-12-25").getAttribute("aria-disabled")]).toEqual([[], "true"]);
    await v.key("PageDown");
    expect(v.stop()).toBe("2026-12-28");
    await v.turn("Next month");
    expect(v.container.querySelector("table").getAttribute("aria-label")).toBe("December 2026");
    await v.pick("2026-12-24");
    expect(v.log).toEqual(["2026-12-24"]);
  });

  test("turning the month keeps the value; a value from outside brings its month", async () => {
    const v = await month({ start: "2026-12-31" });
    await v.turn("Next month");
    await v.turn("Next month");
    expect([v.container.querySelector("table").getAttribute("aria-label"), v.stop(), v.log]).toEqual(["February 2027", "2027-02-28", []]);
    await v.getByTestId("outside").click();
    await tick();
    expect([v.container.querySelector("table").getAttribute("aria-label"), v.stop()]).toEqual(["March 2027", "2027-03-05"]);
  });

  test("a range: two picks in either order, then a new one", async () => {
    const v = await month({ range: true, months: 2, start: { start: null, end: null } });
    const [a, b, c] = ["05", "10", "20"].map((d) => `${v.stop().slice(0, 8)}${d}`);
    await v.pick(b);
    await v.pick(a);
    expect(v.log).toEqual([{ start: b, end: null }, { start: a, end: b }]);
    expect(v.container.querySelectorAll("td[data-within]").length).toBe(6);
    await v.pick(c);
    expect(v.log.at(-1)).toEqual({ start: c, end: null });
    expect(v.container.querySelectorAll("table").length).toBe(2);
  });

  test("names follow the locale", async () => {
    const v = await month({ start: "2026-03-05", locale: "de" });
    expect([v.container.querySelector("table").getAttribute("aria-label"), v.container.querySelector("th").textContent]).toEqual(["März 2026", "Mo"]);
  });
});

describe("DatePicker", () => {
  test("a native date input, named, described and required by its field", async () => {
    const v = render(Due, { start: "2026-12-23" });
    await tick();
    const input = v.getByLabelText("Due");
    expect([input.type, input.name, input.value, input.required, input.min]).toEqual(["date", "due", "2026-12-23", true, "2026-01-01"]);
    expect(v.container.querySelector(`#${input.getAttribute("aria-describedby").split(" ")[0]}`).textContent).toBe("A working day");
    expect(v.container.querySelector(".afw-ui-date-button").getAttribute("aria-expanded")).toBe("false");
    expect(v.container.querySelector(".afw-ui-calendar")).toBe(null); // drawn when opened
  });

  test("typing reports text or null, and a blocked date is invalid", async () => {
    const log = [];
    const v = render(Due, { log: (d) => log.push(d) });
    await tick();
    const input = v.getByLabelText("Due");
    const type = async (value) => {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await tick();
    };
    await type("2026-12-25");
    expect(input.validationMessage).toBe("This date isn't available");
    await type("2026-12-24");
    expect(input.validationMessage).toBe("");
    await type("");
    expect(log).toEqual(["2026-12-25", "2026-12-24", null]);
  });

  test("disabled covers the button too", async () => {
    const v = render(Due, { disabled: true });
    await tick();
    expect([v.getByLabelText("Due").disabled, v.container.querySelector(".afw-ui-date-button").disabled]).toEqual([true, true]);
  });
});

describe("DateRangePicker", () => {
  test("two named dates in a labelled group; the end can't be before the start", async () => {
    const log = [];
    const v = render(Stay, { log: (r) => log.push(r) });
    await tick();
    const [from, to] = v.container.querySelectorAll('input[type="date"]');
    const group = v.container.querySelector('[role="group"]');
    expect([from.name, from.value, to.name, to.value, to.min]).toEqual(["from", "2026-12-23", "to", "2026-12-27", "2026-12-23"]);
    expect([v.container.querySelector(`#${group.getAttribute("aria-labelledby")}`).textContent.trim(), from.getAttribute("aria-label"), to.getAttribute("aria-label")]).toEqual(["Stay", "Start date", "End date"]);
    from.value = "2026-12-24";
    from.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect([log, to.min]).toEqual([[{ start: "2026-12-24", end: "2026-12-27" }], "2026-12-24"]);
  });
});
