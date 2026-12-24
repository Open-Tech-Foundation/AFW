// ToggleGroup on native radios and checkboxes, Chip and its focus, and Button's look on the
// buttons that open and close things.

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Chips, Looks, Toggles } from "./fixtures/ToggleDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe("ToggleGroup", () => {
  test("one choice: radios that share a name, in a named radiogroup", async () => {
    const view = render(Toggles);
    await tick();
    const group = view.getByTestId("view");
    expect(group.getAttribute("role")).toBe("radiogroup");
    expect(group.getAttribute("aria-label")).toBe("View");
    const inputs = [...group.querySelectorAll("input")];
    expect(inputs.map((i) => i.type)).toEqual(["radio", "radio", "radio"]);
    expect(new Set(inputs.map((i) => i.name)).size).toBe(1);
    expect(Boolean(inputs[0].name)).toBe(true);
    expect(inputs.map((i) => i.checked)).toEqual([true, false, false]);
    expect(inputs.map((i) => i.disabled)).toEqual([false, false, true]);
    expect(inputs[1].getAttribute("aria-label")).toBe("Grid");
    inputs[1].click();
    await tick();
    expect(view.getByTestId("state").textContent).toBe("grid|bold");
    expect(inputs.map((i) => i.checked)).toEqual([false, true, false]);
  });

  test("several choices: checkboxes, and a list of values", async () => {
    const view = render(Toggles);
    await tick();
    const group = view.getByTestId("marks");
    expect(group.getAttribute("role")).toBe("group");
    const [bold, italic] = group.querySelectorAll("input");
    expect([bold.type, bold.name, bold.checked, italic.checked]).toEqual(["checkbox", "marks", true, false]);
    italic.click();
    await tick();
    expect(view.getByTestId("state").textContent).toBe("list|bold,italic");
    bold.click();
    await tick();
    expect(view.getByTestId("state").textContent).toBe("list|italic");
  });

  test("a Field names and describes it", async () => {
    const view = render(Toggles);
    await tick();
    const group = view.getByTestId("density");
    expect(group.hasAttribute("aria-label")).toBe(false);
    expect(document.getElementById(group.getAttribute("aria-labelledby")).textContent.trim()).toBe("Density");
    const described = group.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent.trim());
    expect(described).toEqual(["Row height.", "Pick one"]);
    expect(group.querySelector("input").disabled).toBe(true);
  });
});

describe("Chip", () => {
  test("the remove button is named after its chip", async () => {
    const view = render(Chips);
    await tick();
    const button = view.getByTestId("group").querySelector("button");
    const [self, label] = button.getAttribute("aria-labelledby").split(" ").map((id) => document.getElementById(id));
    expect(self).toBe(button);
    expect(button.getAttribute("aria-label")).toBe("Remove");
    expect(label.textContent.trim()).toBe("One");
    expect(button.getAttribute("type")).toBe("button");
    const locked = view.getByTestId("locked").querySelector("button");
    expect([locked.disabled, locked.getAttribute("aria-label")]).toEqual([true, "Entfernen"]);
    const plain = view.getByTestId("plain");
    expect(plain.querySelector("button")).toBe(null);
    expect([plain.dataset.tone, plain.dataset.variant, plain.dataset.size]).toEqual(["success", "outline", "sm"]);
  });

  test("removing the focused chip moves focus to a neighbour, then to the group", async () => {
    const view = render(Chips);
    await tick();
    const group = view.getByTestId("group");
    const buttons = () => [...group.querySelectorAll("button")];
    const name = () => document.activeElement.closest(".afw-ui-chip")?.querySelector(".afw-ui-chip-label").textContent.trim();
    const key = (k, repeat = false) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, repeat }));
    buttons()[1].focus();
    key("Delete");
    await tick(60);
    expect(buttons().length).toBe(2);
    expect(name()).toBe("Three");
    key("Delete", true); // still held
    await tick(60);
    expect(buttons().length).toBe(2);
    key("Backspace");
    await tick(60);
    expect(name()).toBe("One");
    document.activeElement.click();
    await tick(60);
    expect(buttons().length).toBe(0);
    expect(document.activeElement).toBe(group);
  });
});

describe("buttons that open and close", () => {
  test("take Button's look, and stay plain without it", async () => {
    const view = render(Looks);
    await tick();
    const of = (id) => {
      const el = view.getByTestId(id);
      return [el.classList.contains("afw-ui-button"), el.dataset.variant ?? null, el.dataset.tone ?? null, el.dataset.size ?? null];
    };
    expect(of("plain")).toEqual([false, null, null, null]);
    expect(of("tone")).toEqual([true, "secondary", "danger", null]);
    expect(of("full")).toEqual([true, "filled", "accent", "lg"]);
    expect(of("own")).toEqual([true, "soft", null, null]);
    const full = view.getByTestId("full");
    expect(full.classList.contains("afw-ui-dialog-close") && full.classList.contains("mine")).toBe(true);
    expect([full.value, full.hasAttribute("variant"), full.getAttribute("command")]).toEqual(["ok", false, "close"]);
  });
});
