import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { arrange, search, sections } from "../components/Option.jsx";
import { Items, Lists, Selects } from "./fixtures/OptionsDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe("options", () => {
  test("text, numbers and objects become one form, with groups together", () => {
    const all = arrange(["a", { value: 2, group: "G" }, 3, { value: "d", label: 4, group: "G" }]);
    expect(all.map((o) => o.label)).toEqual(["a", "3", "2", "4"]);
    expect(all.map((o) => o.index)).toEqual([0, 1, 2, 3]);
    expect(sections(all).map((g) => [g.name, g.rows.length])).toEqual([[null, 2], ["G", 2]]);
  });
  test("no options", () => {
    expect(arrange(undefined)).toEqual([]);
    expect(sections([])).toEqual([]);
  });
  test("a search looks at names and descriptions, and an empty one keeps all", () => {
    const all = arrange([{ value: "in", label: "India", description: "+91" }, "France"]);
    expect(search(all, " 91 ").map((o) => o.value)).toEqual(["in"]);
    expect(search(all, "FRA").map((o) => o.value)).toEqual(["France"]);
    expect(search(all, "  ").length).toBe(2);
  });
});

describe("lists", () => {
  const lists = (v) => [...v.container.querySelectorAll('[role="listbox"]')];
  test("groups are named, and options without one stand alone", () => {
    const v = render(Lists, {});
    expect(lists(v).length).toBe(3);
    for (const list of lists(v)) {
      const groups = [...list.querySelectorAll('[role="group"]')];
      expect(groups.map((g) => document.getElementById(g.getAttribute("aria-labelledby")).textContent)).toEqual(["Team", "Guests"]);
      expect(list.querySelectorAll('[role="presentation"] > [role="option"]').length).toBe(1);
      expect(list.querySelector(".afw-ui-item-icon").getAttribute("aria-hidden")).toBe("true");
    }
  });
  test("the clear button empties a Combobox once", async () => {
    const log = [];
    const v = render(Lists, { log: (x) => log.push(x) });
    const button = v.container.querySelector(".afw-ui-combobox-clear");
    expect(button.getAttribute("aria-label")).toBe("Clear");
    button.click();
    await tick();
    expect(log).toEqual([undefined]);
    expect(v.container.querySelector('[role="combobox"]').value).toBe("");
    expect(button.hidden).toBe(true);
  });
  test("and a MultiSelect, but not a disabled one", async () => {
    const log = [];
    const v = render(Lists, { log: (x) => log.push(x) });
    v.container.querySelectorAll(".afw-ui-combobox-clear")[1].click();
    await tick();
    expect(log).toEqual([[]]);
    const off = render(Lists, { disabled: true });
    expect(off.container.querySelectorAll(".afw-ui-combobox-clear")[1].hidden).toBe(true);
  });
  test("loading marks the list busy", () => {
    const v = render(Lists, { loading: true, options: [] });
    expect(lists(v)[0].getAttribute("aria-busy")).toBe("true");
    expect(v.container.querySelector(".afw-ui-spinner")).not.toBe(null);
  });
});

describe("Select", () => {
  test("a placeholder shows until something is chosen", async () => {
    const log = [];
    const v = render(Selects, { log: (x) => log.push(x) });
    await tick();
    const select = v.container.querySelector("select");
    expect(select.value).toBe("");
    expect(["disabled", "hidden"].every((a) => select.querySelector("option").hasAttribute(a))).toBe(true);
    expect([...select.querySelectorAll("optgroup")].map((g) => g.label)).toEqual(["Team", "Guests"]);
    select.value = "2";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
    expect(log).toEqual(["2"]);
    expect(select.value).toBe("2");
  });
  test("options that come after the value select it", async () => {
    const v = render(Selects, { value: 2, late: true });
    await tick();
    v.getByTestId("load").click();
    await tick();
    expect(v.container.querySelector("select").value).toBe("2");
  });
});

describe("menu items", () => {
  test("named by the label and the second line, with the shortcut's keys", () => {
    const v = render(Items, {});
    const [save, print] = v.container.querySelectorAll('[role="menuitem"]');
    expect(save.querySelector(".afw-ui-item-text").textContent).toBe("Save To disk");
    expect(save.querySelector(".afw-ui-item-keys").getAttribute("aria-hidden")).toBe("true");
    expect(save.getAttribute("aria-keyshortcuts")).toBe("Meta+Shift++");
    expect(print.hasAttribute("aria-keyshortcuts")).toBe(false);
    const group = v.container.querySelector('[role="group"]');
    expect(document.getElementById(group.getAttribute("aria-labelledby")).textContent).toBe("Document");
  });
});
