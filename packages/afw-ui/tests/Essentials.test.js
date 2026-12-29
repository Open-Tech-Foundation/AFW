// SearchField, CopyButton, the character count, and a dialog's size.
import { afterEach, describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Copy, Counts, Search, Sized } from "./fixtures/EssentialsDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const type = (el, text, init = {}) => {
  el.value = text;
  el.dispatchEvent(new InputEvent("input", { bubbles: true, ...init }));
};
const key = (el, name, init = {}) => {
  const e = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  return e;
};

describe("SearchField", () => {
  const setup = (props = {}) => {
    const log = [];
    const view = render(Search, { log, ...props });
    const input = view.container.querySelector("input");
    return { ...view, log, input, clear: view.container.querySelector(".afw-ui-combobox-clear") };
  };

  test("reports each key press, and searches once when the typing stops", async () => {
    const v = setup();
    await tick();
    expect(v.input.type).toBe("search");
    expect(v.clear.hidden).toBe(true);
    type(v.input, "m");
    type(v.input, "ma");
    expect(v.log).toEqual(["value m", "value ma"]);
    expect(v.clear.hidden).toBe(false);
    await tick(50);
    expect(v.log).toEqual(["value m", "value ma", "search ma"]);
  });

  test("Enter searches at once, and not again after the wait", async () => {
    const v = setup();
    await tick();
    type(v.input, "ma");
    key(v.input, "Enter");
    await tick(50);
    expect(v.log).toEqual(["value ma", "search ma"]);
  });

  test("the clear button and Esc empty it at once; Esc on an empty field is left alone", async () => {
    const v = setup();
    await tick();
    type(v.input, "ma");
    v.clear.click();
    expect(v.input.value).toBe("");
    expect(document.activeElement).toBe(v.input);
    expect(v.clear.hidden).toBe(true);
    type(v.input, "se");
    expect(key(v.input, "Escape").defaultPrevented).toBe(true);
    await tick(50);
    expect(v.log).toEqual(["value ma", "value ", "search ", "value se", "value ", "search "]);
    expect(key(v.input, "Escape").defaultPrevented).toBe(false);
  });

  test("text being composed waits, and Enter that ends it doesn't search", async () => {
    const v = setup();
    await tick();
    type(v.input, "に", { isComposing: true });
    key(v.input, "Enter", { isComposing: true });
    await tick(50);
    expect(v.log).toEqual(["value に"]);
    v.input.dispatchEvent(new Event("compositionend", { bubbles: true }));
    await tick(50);
    expect(v.log).toEqual(["value に", "search に"]);
  });

  test("follows a new value, shows that it loads, and a disabled one can't be cleared", async () => {
    const v = setup({ value: "Marlin" });
    await tick();
    expect(v.clear.hidden).toBe(false);
    v.rerender({ value: "", loading: true });
    await tick();
    expect(v.clear.hidden).toBe(true);
    expect(v.container.querySelectorAll(".afw-ui-spinner").length).toBe(1);
    expect(v.container.querySelectorAll(".afw-ui-combobox-clear")[1].hidden).toBe(true);
  });

  test("nothing is searched for once it is gone", async () => {
    const v = setup();
    await tick();
    type(v.input, "ma");
    v.unmount();
    await tick(50);
    expect(v.log).toEqual(["value ma"]);
  });
});

describe("CopyButton", () => {
  const own = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const clipboard = (writeText) => Object.defineProperty(navigator, "clipboard", { configurable: true, value: writeText && { writeText } });
  afterEach(() => (own ? Object.defineProperty(navigator, "clipboard", own) : delete navigator.clipboard));

  test("copies a string, or what the function gives then, and says so", async () => {
    const copied = [];
    clipboard(async (text) => copied.push(text));
    let n = 0;
    const v = render(Copy, { text: () => `code ${++n}` });
    await tick();
    const [icon, words] = v.container.querySelectorAll("button");
    const [first, second] = v.container.querySelectorAll(".afw-ui-copy");
    expect(icon.getAttribute("aria-label")).toBe("Copy");
    expect(words.hasAttribute("aria-label")).toBe(false);
    expect(words.textContent).toBe("Copy the link");
    icon.click();
    await tick();
    icon.click();
    words.click();
    await tick();
    expect(copied).toEqual(["code 1", "code 2", "b"]);
    expect(first.dataset.state).toBe("copied");
    expect(first.querySelector(".afw-ui-copy-tip").textContent).toBe("Copied");
    expect(first.querySelector(".afw-ui-copy-tip").matches(":popover-open")).toBe(true);
    expect(second.querySelector(".afw-ui-copy-tip").textContent).toBe("Got it");
    expect(icon.disabled).toBe(false);
  });

  test("says when the browser refuses, or has no clipboard", async () => {
    for (const refuse of [() => Promise.reject(new Error("denied")), null]) {
      clipboard(refuse);
      const v = render(Copy, { text: "a" });
      await tick();
      v.container.querySelector("button").click();
      await tick();
      expect(v.container.querySelector(".afw-ui-copy").dataset.state).toBe("failed");
      expect(v.container.querySelector(".afw-ui-copy-tip").textContent).toBe("Couldn't copy");
      v.unmount();
    }
  });
});

describe("character count", () => {
  const shown = (v) => [...v.container.querySelectorAll(".afw-ui-count")].map((c) => c.firstElementChild.textContent);

  test("shows what is written against the limit, and only where it is asked for", async () => {
    const v = render(Counts, { value: "Sails" });
    await tick();
    expect(shown(v)).toEqual(["5 / 10", "0 / 8", "0"]);
    type(v.container.querySelectorAll("input")[0], "MRLN");
    expect(shown(v)).toEqual(["5 / 10", "4 / 8", "0"]);
    v.rerender({ value: "" });
    await tick();
    expect(shown(v)[0]).toBe("0 / 10");
  });

  test("a number is a limit to go over, and the control is described by what is left", async () => {
    const v = render(Counts, { value: "Sails" });
    await tick();
    const area = v.container.querySelector("textarea");
    const count = v.container.querySelector(".afw-ui-count");
    const about = () => area.getAttribute("aria-describedby").split(" ").map((id) => (document.getElementById(id).children[1] ?? document.getElementById(id)).textContent);
    expect(about()).toEqual(["Short.", "5 characters left"]);
    expect(area.hasAttribute("maxlength")).toBe(false);
    type(area, "Sails at da");
    expect(count.hasAttribute("data-over")).toBe(true);
    expect(about()[1]).toBe("1 character too many");
    type(area, "");
    expect(count.hasAttribute("data-over")).toBe(false);
  });
});

test("a dialog says its size", () => {
  expect(render(Sized).container.querySelector("dialog").dataset.size).toBe("lg");
});
