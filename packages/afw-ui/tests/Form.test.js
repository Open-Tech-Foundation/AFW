// Field, the native choice controls, Accordion and Button.

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Buttons, Choices, Fields, Numbers, Sections, Prices } from "./fixtures/FormDemo.jsx";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const type = (input, value) => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

describe("Field", () => {
  test("the label names the control; the description describes it", async () => {
    const view = render(Fields);
    await tick();
    const input = view.getByLabelText("Email");
    expect(input.tagName).toBe("INPUT");
    expect(input.getAttribute("type")).toBe("email");
    expect(input.getAttribute("name")).toBe("email");
    expect(input.required).toBe(true);
    const description = view.getByText("Receipts only.");
    expect(input.getAttribute("aria-describedby")).toBe(description.id);
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(view.getByLabelText("Bio").tagName).toBe("TEXTAREA");
  });

  test("an error marks it invalid and joins the description; clearing it undoes both", async () => {
    const view = render(Fields);
    await tick();
    const input = view.getByLabelText("Email");
    view.getByTestId("fail").click();
    await tick();
    const error = view.getByText("Enter an email address");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby").split(" ")).toEqual([view.getByText("Receipts only.").id, error.id]);
    expect(input.closest(".afw-ui-field").hasAttribute("data-invalid")).toBe(true);
    view.getByTestId("fix").click();
    await tick();
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(view.queryByText("Enter an email address")).toBe(null);
  });

  test("typing reports the value; a control outside a field has its own id", async () => {
    const view = render(Fields);
    await tick();
    type(view.getByLabelText("Email"), "a@b.c");
    await tick();
    expect(view.getByTestId("email").textContent).toBe("a@b.c");
    const own = view.getByLabelText("Standalone");
    expect(own.id).toMatch(/^afw-/);
    expect(own.id).not.toBe(view.getByLabelText("Email").id);
  });

  test("outside a field, a control keeps the consumer's id, description, invalid and required", async () => {
    const view = render(Fields);
    await tick();
    const input = view.getByLabelText("Own ARIA");
    expect(input.id).toBe("own-id");
    expect(input.getAttribute("aria-describedby")).toBe("own-hint");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.required).toBe(true);
  });
});

describe("choice controls", () => {
  test("checkbox, switch, radios and select report changes", async () => {
    const view = render(Choices);
    await tick();
    const state = () => view.getByTestId("state").textContent;
    expect(state()).toBe("false|true|team|in");
    view.getByLabelText("I accept the terms").click();
    view.getByLabelText("Email alerts").click();
    view.getByLabelText("Free").click();
    const select = view.getByLabelText("Country");
    select.value = "fr";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
    expect(state()).toBe("true|false|free|fr");
  });

  test("the switch is a switch; the select starts on its value; indeterminate is a property", async () => {
    const view = render(Choices);
    await tick();
    const sw = view.getByLabelText("Email alerts");
    expect(sw.hasAttribute("switch")).toBe(true);
    expect(sw.getAttribute("role")).toBe("switch"); // the fallback role (no native switch here)
    expect(sw.checked).toBe(true);
    // Visible state words for the theme, default English.
    expect([sw.dataset.on, sw.dataset.off]).toEqual(["On", "Off"]);
    expect(view.getByLabelText("Country").value).toBe("in");
    const mixed = view.getByLabelText("Select all");
    expect(mixed.indeterminate).toBe(true);
    mixed.click();
    await tick();
    expect(mixed.indeterminate).toBe(false);
  });

  test("switch state words are translatable", async () => {
    const view = render(Choices);
    await tick();
    const sw = view.getByLabelText("Benachrichtigungen");
    expect([sw.dataset.on, sw.dataset.off]).toEqual(["Ein", "Aus"]);
  });

  test("radios share one name in a fieldset named by its legend", async () => {
    const view = render(Choices);
    await tick();
    const [free, team] = [view.getByLabelText("Free"), view.getByLabelText("Team")];
    expect(free.name).toBe(team.name);
    expect(free.name).not.toBe("");
    expect(team.checked).toBe(true);
    const fieldset = free.closest("fieldset");
    expect(fieldset.querySelector("legend").textContent).toBe("Plan");
    expect(fieldset.getAttribute("aria-describedby")).toBe(view.getByText("Change it any time.").id);
  });
});

describe("Accordion", () => {
  test("single: items share a name (exclusive); multiple: no name", async () => {
    const view = render(Sections);
    await tick();
    const single = [...view.getByTestId("single").querySelectorAll("details")];
    const multi = [...view.getByTestId("multi").querySelectorAll("details")];
    expect(single[0].name).not.toBe("");
    expect(single[0].name).toBe(single[1].name);
    expect(multi.every((d) => !d.hasAttribute("name"))).toBe(true);
    expect(single[1].open).toBe(true);
    expect(single[0].querySelector("summary").textContent).toBe("Shipping");
  });
});

describe("Button", () => {
  test("a native button, type=button by default, with styling hooks and forwarded ARIA", async () => {
    const log = [];
    const view = render(Buttons, { log: (x) => log.push(x) });
    await tick();
    const plain = view.getByTestId("plain");
    expect(plain.tagName).toBe("BUTTON");
    expect(plain.getAttribute("type")).toBe("button");
    expect(plain.getAttribute("data-variant")).toBe("secondary");
    const primary = view.getByTestId("primary");
    expect(primary.getAttribute("type")).toBe("submit");
    expect([primary.dataset.variant, primary.dataset.size]).toEqual(["primary", "sm"]);
    expect(view.getByTestId("icon").getAttribute("aria-label")).toBe("Close");
    plain.click();
    expect(log).toEqual(["plain"]);
  });

  test("loading: busy, still focusable, and clicks are ignored", async () => {
    const log = [];
    const view = render(Buttons, { log: (x) => log.push(x) });
    await tick();
    view.getByTestId("toggle").click();
    await tick();
    const busy = view.getByTestId("busy");
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.disabled).toBe(false);
    busy.click();
    expect(log).toEqual([]);
    view.getByTestId("toggle").click();
    await tick();
    busy.click();
    expect(log).toEqual(["busy"]);
  });

  test("VisuallyHidden text stays in the accessible content", async () => {
    const view = render(Buttons);
    await tick();
    expect(view.getByText("Close dialog").closest("button")).toBe(view.getByTestId("icon"));
  });
});

describe("NumberField and Slider", () => {
  test("a number field reports numbers, and null while there is none", async () => {
    const seen = [];
    const view = render(Numbers, { log: (n) => seen.push(n) });
    await tick();
    const seats = view.getByLabelText("Seats");
    expect([seats.type, seats.value, seats.min, seats.max, seats.name]).toEqual(["number", "3", "1", "5", "seats"]);
    const said = seats.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent);
    expect(said).toEqual(["seats", "Billed monthly."]);
    type(seats, "4.0");
    await tick();
    expect(seats.value).toBe("4.0"); // same number as the app's 4: what was typed stays
    type(seats, "");
    type(seats, "9");
    await tick();
    expect(seen).toEqual([4, null, 9]);
    expect(seats.getAttribute("aria-invalid")).toBe("true");
    view.getByTestId("set").click();
    await tick();
    expect(seats.value).toBe("");
  });

  test("its buttons are named, not Tab stops, and off at a limit and when disabled", async () => {
    const view = render(Numbers);
    await tick();
    const seats = view.getByLabelText("Seats");
    const [less, more] = seats.closest(".afw-ui-input-group").querySelectorAll("button");
    expect([less, more].map((b) => [b.getAttribute("aria-label"), b.tabIndex, b.getAttribute("aria-controls")])).toEqual([["Decrease", -1, seats.id], ["Increase", -1, seats.id]]);
    type(seats, "5");
    await tick();
    expect([less, more].map((b) => b.getAttribute("aria-disabled"))).toEqual([null, "true"]);
    view.getByTestId("off").click();
    await tick();
    expect([seats.disabled, less.disabled, more.disabled]).toEqual([true, true, true]);
    expect(view.getByLabelText("Free").value).toBe("");
  });

  test("a slider says its formatted value and keeps up with new limits", async () => {
    const seen = [];
    const view = render(Numbers, { log: (n) => seen.push(n) });
    await tick();
    const volume = view.getByLabelText("Volume");
    const shown = volume.closest(".afw-ui-slider").querySelector(".afw-ui-slider-value");
    expect([volume.type, volume.value, volume.getAttribute("aria-valuetext"), shown.textContent]).toEqual(["range", "40", "40%", "40%"]);
    expect(volume.style.getPropertyValue("--afw-ui-filled").trim()).toBe("0.4");
    type(volume, "60");
    volume.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
    expect(shown.textContent).toBe("60%");
    expect(seen).toEqual(["commit 60"]);
    view.getByTestId("set").click(); // max and value together
    await tick();
    expect([volume.max, volume.value, volume.getAttribute("aria-valuetext")]).toEqual(["200", "150", "150%"]);
    const middle = view.getByLabelText("Middle");
    expect([middle.value, middle.closest(".afw-ui-slider").textContent]).toEqual(["15", ""]);
  });
});

describe("RangeSlider", () => {
  test("two named inputs in a labelled, described group, with their formatted values", async () => {
    const view = render(Prices);
    await tick();
    const [low, high] = [view.container.querySelector('[name="from"]'), view.container.querySelector('[name="to"]')];
    const group = low.closest('[role="group"]');
    const text = (attr) => group.getAttribute(attr).split(" ").map((id) => document.getElementById(id).textContent.trim()).join();
    expect([text("aria-labelledby"), text("aria-describedby")]).toEqual(["Price", "Per night."]);
    expect([low, high].map((i) => [i.type, i.value, i.getAttribute("aria-label"), i.getAttribute("aria-valuetext")])).toEqual([["range", "20", "Minimum", "$20"], ["range", "80", "Maximum", "$80"]]);
    expect(group.querySelector(".afw-ui-slider-value").textContent).toBe("$20 – $80");
  });

  test("a thumb stops at the other, and each change is committed once", async () => {
    const seen = [];
    const view = render(Prices, { log: (x) => seen.push(x) });
    await tick();
    const low = view.container.querySelector('[name="from"]');
    const high = view.container.querySelector('[name="to"]');
    const done = (i) => i.dispatchEvent(new Event("change", { bubbles: true }));
    type(low, "30");
    done(low);
    done(low);
    await tick();
    expect(low.getAttribute("aria-invalid")).toBe("true"); // the field's error
    type(low, "95");
    done(low);
    await tick();
    expect([low.value, high.value]).toEqual(["80", "80"]);
    type(high, "10");
    done(high);
    await tick();
    expect([low.value, high.value]).toEqual(["80", "80"]);
    expect(seen).toEqual(["30,80", "commit 30,80", "80,80", "commit 80,80"]);
  });

  test("without a value it is the whole range, also with new limits; a bad one is put right", async () => {
    const view = render(Prices);
    await tick();
    const values = (name) => [...view.container.querySelectorAll(`[aria-label="${name}"] input`)].map((i) => i.value).join();
    expect([values("All"), values("Odd")]).toEqual(["0,100", "0,50"]);
    expect([...view.container.querySelectorAll('[aria-label="All"] input')].map((i) => i.getAttribute("aria-label"))).toEqual(["Lowest", "Highest"]);
    view.getByTestId("more").click();
    await tick();
    expect([values("All"), view.container.querySelector('[name="from"]').value, view.container.querySelector('[name="to"]').value]).toEqual(["0,200", "50", "150"]);
  });
});
