import { afterEach, describe, expect, test } from "runtime:test";
import { cleanup, render } from "@opentf/afw-test";
import { Buttons, Palette } from "./fixtures/CommandsDemo.jsx";

afterEach(cleanup);
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const press = (el, key, extra = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...extra });
  el.dispatchEvent(e);
  return e;
};

async function palette(props = {}) {
  const log = [];
  const v = render(Palette, { log: (x) => log.push(x), ...props });
  await tick();
  const q = (s) => v.container.querySelector(s);
  return { ...v, log, q, dialog: q("dialog"), input: q("input"), marked: () => q("[data-active] .afw-ui-item-label")?.textContent ?? null };
}

describe("CommandPalette", () => {
  test("a dialog and a field with the same name, over groups of commands", async () => {
    const v = await palette({ open: true });
    expect(document.getElementById(v.dialog.getAttribute("aria-labelledby")).textContent).toBe("Commands");
    expect(v.input.getAttribute("aria-label")).toBe("Commands");
    expect(document.getElementById(v.input.getAttribute("aria-controls")).getAttribute("role")).toBe("listbox");
    expect(v.q('[role="group"]').querySelectorAll('[role="option"]').length).toBe(2);
    expect(v.q("[aria-keyshortcuts]").getAttribute("aria-keyshortcuts")).toBe("Control+N");
  });
  test("the first enabled command is marked, and Enter closes before it runs", async () => {
    const v = await palette({ open: true });
    expect(v.marked()).toBe("New");
    press(v.input, "Enter");
    expect(v.log).toEqual([false, "own new", "new"]);
    expect(v.input.hasAttribute("aria-activedescendant")).toBe(false);
  });
  test("arrows skip disabled commands and go round; a disabled one cannot be clicked", async () => {
    const v = await palette({ open: true });
    press(v.input, "ArrowDown");
    expect(v.marked()).toBe("Old");
    press(v.input, "ArrowDown");
    expect(v.marked()).toBe("New");
    v.q('[aria-disabled="true"]').click();
    expect(v.log).toEqual([]);
  });
  test("an Enter that ends a composition chooses nothing", async () => {
    const v = await palette({ open: true });
    press(v.input, "Enter", { isComposing: true });
    expect(v.log).toEqual([]);
  });
  test("the hotkey opens and closes it; other keys with the same letter do not", async () => {
    const v = await palette();
    press(window, "k");
    press(window, "k", { ctrlKey: true, altKey: true });
    press(window, "k", { ctrlKey: true, repeat: true });
    expect(v.log).toEqual([]);
    expect(press(window, "k", { ctrlKey: true }).defaultPrevented).toBe(true);
    press(window, "л", { ctrlKey: true, code: "KeyK" });
    expect(v.log).toEqual([true, false]);
  });
  test("hotkey={false} leaves the keys alone, and so does an unmounted palette", async () => {
    const v = await palette({ hotkey: false });
    expect(press(window, "k", { ctrlKey: true }).defaultPrevented).toBe(false);
    cleanup();
    const w = await palette();
    cleanup();
    await tick();
    expect(press(window, "k", { ctrlKey: true }).defaultPrevented).toBe(false);
    expect([v.log, w.log]).toEqual([[], []]);
  });
  test("no commands: it says so, or that they are loading, and keys do nothing", async () => {
    const v = await palette({ open: true, options: [] });
    expect(v.q(".afw-ui-command-empty").textContent).toBe("No results");
    press(v.input, "ArrowDown");
    press(v.input, "Enter");
    expect(v.log).toEqual([]);
    cleanup();
    const w = await palette({ open: true, options: [], loading: true });
    expect(w.q(".afw-ui-command-empty").textContent).toBe("Loading");
  });
  test("filter={false} shows what it is given, and reports the text", async () => {
    const texts = [];
    const v = await palette({ open: true, filter: false, onInputChange: (t) => texts.push(t) });
    v.input.value = "zzz";
    v.input.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(v.container.querySelectorAll('[role="option"]').length).toBe(3);
    expect(texts).toEqual(["", "zzz"]);
  });
});

describe("ButtonGroup and SplitButton", () => {
  const main = (v) => v.getByText("Save");
  test("a named group", () => {
    const v = render(Buttons, {});
    expect(v.getByRole("group", { name: "Zoom" }).querySelectorAll("button").length).toBe(2);
  });
  test("the action and the menu's items are heard apart", async () => {
    const log = [];
    const v = render(Buttons, { log: (x) => log.push(x) });
    main(v).click();
    v.container.querySelector(".afw-ui-menu-item").click();
    await tick();
    expect(log).toEqual(["save", "as"]);
  });
  test("the arrow is named, by default or by menuLabel", () => {
    const arrow = (v) => v.container.querySelector(".afw-ui-split-arrow").getAttribute("aria-label");
    expect(arrow(render(Buttons, {}))).toBe("More options");
    expect(arrow(render(Buttons, { menuLabel: "More ways to save" }))).toBe("More ways to save");
  });
  test("disabled is for both, loading for the action", () => {
    const log = [];
    const off = render(Buttons, { disabled: true });
    expect([main(off).disabled, off.container.querySelector(".afw-ui-split-arrow").disabled]).toEqual([true, true]);
    const busy = render(Buttons, { loading: true, log: (x) => log.push(x) });
    const [action, arrow] = busy.container.querySelectorAll(".afw-ui-split-button button");
    action.click();
    expect([log, action.getAttribute("aria-busy"), arrow.disabled]).toEqual([[], "true", false]);
  });
});
