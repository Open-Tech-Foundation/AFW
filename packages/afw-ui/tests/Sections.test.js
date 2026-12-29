// FormSection, FormErrors, choice cards, date presets, List and Stat. Where the links go and what
// takes the focus on a laid-out page is in e2e/run.mjs.
import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { presetRange, today } from "../internal/dates.js";
import { Bound, Cards, Numbers, Plain, Report, Rows, Section } from "./fixtures/SectionsDemo.jsx";

const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
const submit = async (form) => {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await tick(20);
};
const texts = (root, s) => [...root.querySelectorAll(s)].map((el) => el.textContent.trim());

describe("FormErrors", () => {
  const items = (v) => texts(v.container, "li");
  const bound = (props) => {
    let form;
    const view = render(Bound, { onForm: (f) => (form = f), ...props });
    return { ...view, form, el: view.container.querySelector("form"), box: view.container.querySelector(".afw-ui-form-errors") };
  };

  test("is hidden until a submit is refused, then lists the errors and has the focus", async () => {
    const v = bound();
    await tick();
    v.form.setError("name", "Early");
    await tick();
    expect(v.box.hidden).toBe(true);
    await submit(v.el);
    expect(v.box.hidden).toBe(false);
    expect(items(v).map((t) => t.replace(/^.*: /, ""))).toEqual(["Enter a name", "Enter an address"]);
    expect(v.box.querySelector("h2").textContent).toBe("2 things to fix");
    expect(document.activeElement).toBe(v.box);
    expect(document.getElementById(v.box.getAttribute("aria-labelledby")).textContent).toBe("2 things to fix");
  });

  test("an error leaves the list when it is fixed; the last one takes the list with it", async () => {
    const v = bound();
    await submit(v.el);
    v.form.register("name").onValueChange("Ada");
    await tick(20);
    expect(items(v).length).toBe(1);
    expect(v.box.querySelector("h2").textContent).toBe("1 thing to fix");
    v.form.register("people.0.email").onValueChange("a@b.c");
    await tick(20);
    expect(v.box.hidden).toBe(true);
    v.form.setError("name", "New"); // not from a submit
    await tick();
    expect(v.box.hidden).toBe(true);
  });

  test("a reset hides it, and the form's own error is listed first", async () => {
    const v = bound();
    await submit(v.el);
    v.form.setError("", "The server is offline");
    await tick();
    expect(items(v)[0]).toBe("The server is offline");
    v.form.reset();
    await tick();
    expect(v.box.hidden).toBe(true);
  });

  test("plain `errors`: nested, and the focus only after a submit", async () => {
    const v = render(Plain, { first: { boat: "Enter the boat" }, later: { boat: "Unknown boat", crew: [null, { email: "No address" }], ok: null } });
    await tick(20);
    const box = v.container.querySelector(".afw-ui-form-errors");
    expect(box.hidden).toBe(false);
    expect(document.activeElement).not.toBe(box);
    await submit(v.container.querySelector("form"));
    expect(items(v).map((t) => t.replace(/^.*: /, "")).sort()).toEqual(["No address", "Unknown boat"]);
    expect(document.activeElement).toBe(box);
    expect(box.querySelector("h3").textContent).toBe("Not sent");
  });

  test("null errors are none", async () => {
    const v = render(Plain, {});
    await tick();
    expect(v.container.querySelector(".afw-ui-form-errors").hidden).toBe(true);
  });
});

describe("FormSection", () => {
  test("a fieldset named by its title, described and turned off as one", async () => {
    const v = render(Section, { description: "Shown to the harbour", disabled: true });
    await tick();
    const set = v.container.querySelector("fieldset");
    expect(set.firstElementChild.localName).toBe("legend");
    expect(set.querySelector("legend h2").textContent).toBe("Who");
    expect(document.getElementById(set.getAttribute("aria-describedby")).textContent).toBe("Shown to the harbour");
    expect(set.disabled).toBe(true);
    expect(set.parentElement.dataset.layout).toBe("aside");
  });
  test("without a description there is no reference to one", async () => {
    const v = render(Section, { layout: "stacked" });
    await tick();
    expect(v.container.querySelector("fieldset").hasAttribute("aria-describedby")).toBe(false);
    expect(v.container.querySelector(".afw-ui-form-section").dataset.layout).toBe("stacked");
  });
});

describe("choice cards", () => {
  test("take the group's variant and columns, and still choose", async () => {
    const log = [];
    const v = render(Cards, { log });
    await tick();
    const [plan, extras] = v.container.querySelectorAll("fieldset");
    expect([...v.container.querySelectorAll("label.afw-ui-radio, label.afw-ui-checkbox")].map((l) => l.dataset.variant)).toEqual(["card", "card", "card", "plain", undefined]);
    expect([plan.style.getPropertyValue("--afw-ui-cols"), plan.style.color]).toEqual(["3", "red"]);
    expect([plan.hasAttribute("data-columns"), extras.hasAttribute("data-columns")]).toEqual([true, false]);
    [...plan.querySelectorAll("input")].find((i) => i.value === "team").click();
    [...extras.querySelectorAll("input")].find((i) => i.value === "power").click();
    expect(log).toEqual(["team", "power"]);
  });

  test("the name is the label alone and the description is read after it", async () => {
    const v = render(Cards, { log: [] });
    await tick();
    const read = (input, attr) => (input.getAttribute(attr) ?? "").split(" ").filter(Boolean).map((id) => document.getElementById(id).textContent);
    const [free, team, , , terms] = v.container.querySelectorAll("input");
    expect([read(free, "aria-labelledby"), read(free, "aria-describedby")]).toEqual([["Free"], ["For one boat"]]);
    expect([team.hasAttribute("aria-labelledby"), team.hasAttribute("aria-describedby")]).toEqual([false, false]);
    expect([read(terms, "aria-labelledby"), read(terms, "aria-describedby")]).toEqual([["Terms", "I accept"], ["The short ones", "Read them"]]);
  });
});

describe("date presets", () => {
  const at = (name, now, first = 1) => Object.values(presetRange(name, now, first)).join(" ");

  test("know the ends of weeks, months and years", () => {
    expect(at("last7Days", "2026-03-03")).toBe("2026-02-25 2026-03-03");
    expect(at("last1Days", "2026-03-03")).toBe("2026-03-03 2026-03-03");
    expect(at("yesterday", "2027-01-01")).toBe("2026-12-31 2026-12-31");
    expect(at("thisWeek", "2026-12-30")).toBe("2026-12-28 2027-01-03");
    expect(at("thisWeek", "2026-12-30", 7)).toBe("2026-12-27 2027-01-02");
    expect(at("lastWeek", "2026-12-30")).toBe("2026-12-21 2026-12-27");
    expect(at("thisMonth", "2028-02-29")).toBe("2028-02-01 2028-02-29");
    expect(at("lastMonth", "2027-01-31")).toBe("2026-12-01 2026-12-31");
    expect(at("lastMonth", "2026-03-31")).toBe("2026-02-01 2026-02-28");
    expect(at("thisYear", "2026-07-01")).toBe("2026-01-01 2026-12-31");
  });

  test("a name there isn't says so", () => {
    expect(() => presetRange("lastDecade", "2026-12-30", 1)).toThrow("lastDecade");
    expect(() => presetRange("last0Days", "2026-12-30", 1)).toThrow("last0Days");
  });

  const open = async (props) => {
    const log = [];
    const v = render(Report, { log: (r) => log.push(r), ...props });
    await tick();
    v.container.querySelector(".afw-ui-date-button").click();
    await tick(20);
    return { ...v, log, presets: [...v.container.querySelectorAll(".afw-ui-date-preset")] };
  };

  test("a common set by default; a choice sets both days and is marked", async () => {
    const v = await open();
    expect(v.presets.map((b) => b.textContent)).toEqual(["Today", "Yesterday", "Last 7 days", "Last 30 days", "This month", "Last month"]);
    v.presets[0].click();
    await tick();
    expect(v.log).toEqual([{ start: today(), end: today() }]);
    expect(v.presets.map((b) => b.getAttribute("aria-pressed")).join()).toBe("true,false,false,false,false,false");
  });

  test("your own are cut to min and max, and one outside them or on a blocked day is off", async () => {
    const range = (start, end) => ({ start, end });
    const v = await open({
      min: "2026-04-01", max: "2026-10-31", off: (d) => d === "2026-05-01",
      presets: [{ label: "Year", range: range("2026-01-01", "2026-12-31") }, { label: "Before", range: () => range("2020-01-01", "2020-02-01") }, { label: "May", range: range("2026-05-01", "2026-05-31") }],
    });
    expect(v.presets.map((b) => b.disabled)).toEqual([false, true, true]);
    v.presets[0].click();
    expect(v.log).toEqual([range("2026-04-01", "2026-10-31")]);
  });

  test("without presets there are none", async () => {
    expect((await open({ presets: false })).presets).toEqual([]);
  });
});

describe("List and Stat", () => {
  test("a row is a link, a button or text, and 0 is shown", async () => {
    const log = [];
    const v = render(Rows, { log });
    await tick();
    expect(v.container.querySelector('[role="list"]').getAttribute("aria-label")).toBe("Crew");
    const titles = [...v.container.querySelectorAll(".afw-ui-list-title")];
    expect(titles.map((t) => t.localName)).toEqual(["a", "button", "span"]);
    expect(texts(v.container, ".afw-ui-list-meta")).toEqual(["0"]);
    expect([...v.container.querySelectorAll('[role="listitem"]')].map((r) => r.hasAttribute("data-pressable"))).toEqual([true, true, false]);
    titles[1].click();
    expect(log).toEqual(["bo"]);
  });

  test("a trend is said in words, and its tone can be turned round", async () => {
    const v = render(Numbers, {});
    await tick();
    const [arrivals, refunds, berths] = v.container.querySelectorAll("dl");
    expect(texts(arrivals, "dd").map((t) => t.replace(/\s+/g, " "))).toEqual(["1,284", "Up 12% than last week"]);
    expect([arrivals, refunds, berths].map((d) => d.dataset.tone)).toEqual(["success", "success", "neutral"]);
    expect(refunds.textContent).toContain("Down");
    expect(texts(berths, "dd")).toEqual(["0"]);
  });
});
