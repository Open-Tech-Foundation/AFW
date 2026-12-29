// Stepper, OtpField and ContextMenu. Positions, the pointer and the focus are in the Chrome suite.
import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Codes, Files, Steps } from "./fixtures/StepsDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe("Stepper", () => {
  const states = (view) => [...view.container.querySelectorAll("li")].map((li) => li.getAttribute("data-state"));

  test("a named list with one current step; buttons only where they go somewhere", async () => {
    const went = [];
    const view = render(Steps, { onStepChange: (n) => went.push(n) });
    await tick();
    expect(view.container.querySelector("ol").getAttribute("aria-label")).toBe("Booking");
    expect(states(view)).toEqual(["done", "current", "todo"]);
    expect([...view.container.querySelectorAll("li")].map((li) => li.getAttribute("aria-current"))).toEqual([null, "step", null]);
    const buttons = [...view.container.querySelectorAll("li button")];
    expect(buttons.length).toBe(2);
    buttons[1].click(); // already there
    buttons[0].click();
    expect(went).toEqual([1]);
    expect(view.container.querySelector("li[data-error]").textContent).toContain("Too many");
  });

  test("without onStepChange nothing is a button; past the last all are done; free opens every step", async () => {
    const view = render(Steps, { step: 4 });
    await tick();
    expect(view.container.querySelectorAll("button").length).toBe(0);
    expect(states(view)).toEqual(["done", "done", "done"]);
    expect(view.container.querySelector("[aria-current]")).toBe(null);
    expect(view.container.querySelector(".afw-ui-stepper-now")).toBe(null);
    const free = render(Steps, { step: 1, free: true, onStepChange: () => {} });
    await tick();
    expect(free.container.querySelectorAll("li button").length).toBe(3);
  });
});

describe("OtpField", () => {
  const type = (input, text) => {
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };

  test("one input for the whole code, which the browser can fill in", async () => {
    const view = render(Codes);
    await tick();
    const [code, backup] = view.container.querySelectorAll("input");
    expect(["type", "inputmode", "autocomplete", "pattern"].map((a) => code.getAttribute(a))).toEqual(["text", "numeric", "one-time-code", "[0-9]{6}"]);
    expect(["inputmode", "autocomplete", "pattern"].map((a) => backup.getAttribute(a))).toEqual(["text", "off", "[A-Za-z0-9]{4}"]);
    expect(view.container.querySelectorAll('.afw-ui-otp-box[aria-hidden="true"]').length).toBe(10);
  });

  test("cleans what is typed, completes once, and again after the app clears it", async () => {
    const done = [];
    const view = render(Codes, { onComplete: (v) => done.push(v) });
    await tick();
    const code = view.container.querySelector("input");
    type(code, "12a");
    expect(code.value).toBe("12");
    type(code, "123-456 7");
    await tick();
    expect([code.value, view.getByTestId("code").textContent]).toEqual(["123456", "123456"]);
    type(code, "1234569");
    expect(done).toEqual(["123456"]);
    view.getByText("Clear").click();
    await tick();
    expect(code.value).toBe("");
    type(code, "123456");
    expect(done).toEqual(["123456", "123456"]);
    type(code, "000000");
    await tick();
    expect(code.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("ContextMenu", () => {
  const menuKey = (el) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
    el.dispatchEvent(event);
    return event.defaultPrevented;
  };

  test("opens instead of the browser's menu, but not in a text field; a choice closes it", async () => {
    let opened = 0;
    const view = render(Files, { onOpen: () => opened++ });
    await tick();
    const menu = view.container.querySelector(".afw-ui-menu");
    expect(menu.getAttribute("popover")).toBe("manual");
    expect(menu.querySelector("[role=menu]").getAttribute("aria-label")).toBe("Actions");
    expect(menuKey(view.container.querySelector("input"))).toBe(false);
    expect(menu.matches(":popover-open")).toBe(false);
    expect(menuKey(view.getByText("Report"))).toBe(true);
    await tick();
    expect(menu.matches(":popover-open")).toBe(true);
    view.getByText("Open", { selector: ".afw-ui-menu-item *" }).closest(".afw-ui-menu-item").click();
    await tick();
    expect([opened, menu.matches(":popover-open")]).toEqual([1, false]);
  });
});
