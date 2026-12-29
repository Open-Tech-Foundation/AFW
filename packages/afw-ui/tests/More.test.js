// The markup and state of the newer parts. Looks, positions, keys and the pointer are in the
// Chrome suite, on /more/ and /fields/.
import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Bar, Controls, Display, Fold } from "./fixtures/MoreDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const key = (el, k, init = {}) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }));
const type = (input, text, caret = text.length, inputType = "insertText") => {
  input.value = text;
  input.setSelectionRange(caret, caret);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
};

describe("display parts", () => {
  test("an avatar's name says its status; its badge is read beside it", async () => {
    const view = render(Display);
    await tick();
    expect(view.getByTestId("away").getAttribute("aria-label")).toBe("Ada Lovelace, Away");
    const frame = view.getByTestId("away").closest(".afw-ui-avatar-frame");
    expect(frame.querySelector(".afw-ui-avatar-status").getAttribute("aria-hidden")).toBe("true");
    expect(frame.querySelector(".afw-ui-avatar-badge > * .afw-ui-badge, .afw-ui-avatar-badge > .afw-ui-badge").textContent).toBe("3");
    expect(view.getByTestId("plain").closest(".afw-ui-avatar-frame")).toBe(null);
  });

  test("a group shows up to max, never '+1', and counts a total", async () => {
    const names = (view, id) => [...view.getByTestId(id).querySelectorAll('[role="img"]')].map((a) => a.getAttribute("aria-label"));
    const five = render(Display);
    await tick();
    expect(names(five, "team")).toEqual(["Ada Lovelace", "Grace Hopper", "Alan Turing", "2 more"]);
    expect(names(five, "many")).toEqual(["Ada Lovelace", "Grace Hopper", "38 more"]);
    const four = render(Display, { count: 4 });
    await tick();
    expect(names(four, "team").at(-1)).toBe("Mary Shaw");
  });

  test("alert, ring, buttons and switch", async () => {
    const view = render(Display);
    await tick();
    expect(view.getByTestId("busy").querySelectorAll(".afw-ui-spinner").length).toBe(1);
    expect(view.getByTestId("busy").querySelector(".afw-ui-alert-icon")).toBe(null);
    expect(view.getByTestId("busy").hasAttribute("aria-busy")).toBe(false); // it would keep the message from being read
    const ring = view.getByTestId("ring");
    expect([ring.querySelector("progress").getAttribute("aria-valuetext"), ring.querySelector(".afw-ui-ring-middle").textContent]).toEqual(["38%", "38%"]);
    expect(view.getByTestId("unknown").querySelector("progress").hasAttribute("value")).toBe(false);
    expect(view.getByTestId("own").querySelector(".afw-ui-ring-fill").getAttribute("stroke-dasharray")).toBe("100 100");
    expect(view.getByTestId("own").querySelector(".afw-ui-ring-middle").textContent).toBe("Full");
    expect(["pill", "round"].map((id) => view.getByTestId(id).getAttribute("data-shape"))).toEqual(["pill", "pill"]);
    expect([...view.getByTestId("switch").closest("label").querySelectorAll(".afw-ui-switch-icon")].map((i) => i.dataset.when + i.textContent)).toEqual(["on+", "off-"]);
  });

  test("a skipped step says so, whether passed or to come", async () => {
    const view = render(Display);
    await tick();
    const steps = [...view.container.querySelectorAll(".afw-ui-step")];
    expect(steps.map((s) => s.getAttribute("data-state"))).toEqual(["skipped", "current", "skipped"]);
    expect(steps[0].textContent).toContain("Skipped");
    expect(steps[1].textContent).not.toContain("Skipped");
  });

  test("timeline, tree lines, action bar and code", async () => {
    const view = render(Display);
    await tick();
    const items = view.getByTestId("timeline").querySelectorAll('[role="listitem"]');
    expect([items.length, items[0].querySelector("time").getAttribute("datetime"), items[1].querySelector("time")]).toEqual([2, "2026-12-29", null]);
    expect(view.container.querySelector('[role="tree"]').hasAttribute("data-lines")).toBe(true);
    expect([view.getByTestId("bar").hidden, view.getByTestId("bar").getAttribute("role")]).toEqual([true, "group"]);
    expect([view.getByTestId("qr").getAttribute("aria-label"), view.getByTestId("qr").getAttribute("viewBox")]).toEqual(["QR code", "0 0 33 33"]);
  });

  test("code and shortcuts stay left to right, unless the app says otherwise", async () => {
    const view = render(Display);
    await tick();
    expect(["code", "block", "keys", "key", "own-dir"].map((id) => view.getByTestId(id).getAttribute("dir"))).toEqual(["ltr", "ltr", "ltr", null, "auto"]);
  });

  test("an app's own style stays, next to the component's", async () => {
    const view = render(Display);
    await tick();
    const style = (id) => view.getByTestId(id).getAttribute("style").replace(/\s/g, "");
    expect(style("table")).toContain("--afw-ui-table-head:red");
    expect(style("table")).toContain("margin-top:4px");
    expect(style("grid")).toContain("--afw-ui-grid-min:5rem");
    expect(style("grid")).toContain("color:red");
    expect(style("ratio")).toContain("aspect-ratio:1.5");
    expect(style("ratio")).toContain("color:red");
  });
});

describe("Collapsible", () => {
  test("the button and the browser's search open it", async () => {
    const seen = [];
    const view = render(Fold, { onOpenChange: (o) => seen.push(o) });
    await tick();
    const button = view.container.querySelector("button");
    const content = view.getByTestId("content");
    expect([button.getAttribute("aria-expanded"), content.getAttribute("hidden"), button.getAttribute("aria-controls") === content.id]).toEqual(["false", "until-found", true]);
    button.click();
    await tick();
    expect([button.getAttribute("aria-expanded"), content.hasAttribute("hidden")]).toEqual(["true", false]);
    button.click();
    content.dispatchEvent(new Event("beforematch", { bubbles: true }));
    await tick();
    expect(seen).toEqual([true, false, true]);
  });

  test("disabled, it stays closed", async () => {
    const view = render(Fold, { disabled: true });
    await tick();
    view.container.querySelector("button").click();
    await tick();
    expect(view.container.querySelector("button").getAttribute("aria-expanded")).toBe("false");
  });
});

describe("Menubar", () => {
  test("one Tab stop that the arrows move, past a disabled menu", async () => {
    const view = render(Bar);
    await tick();
    const stops = () => [...view.container.querySelectorAll(".afw-ui-menu-trigger")].map((t) => t.getAttribute("tabindex")).join();
    const [file, , show] = view.container.querySelectorAll(".afw-ui-menu-trigger");
    expect([view.getByTestId("bar").getAttribute("role"), file.getAttribute("role"), stops()]).toEqual(["menubar", "menuitem", "0,-1,-1"]);
    file.focus();
    key(file, "ArrowRight");
    await tick();
    expect([document.activeElement === show, stops()]).toEqual([true, "-1,-1,0"]);
    key(show, "ArrowRight");
    expect(document.activeElement === file).toBe(true);
    key(file, "ArrowLeft");
    expect(document.activeElement === show).toBe(true);
    key(show, "Home");
    expect(document.activeElement === file).toBe(true);
  });
});

describe("Listbox", () => {
  const active = (list) => document.getElementById(list.getAttribute("aria-activedescendant"))?.textContent;

  test("takes its name, description and error from the field", async () => {
    const view = render(Controls);
    await tick();
    const list = view.getByTestId("team");
    expect(document.getElementById(list.getAttribute("aria-labelledby")).textContent).toBe("Team");
    expect(list.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent)).toEqual(["Yours.", "Pick one"]);
    expect([list.getAttribute("aria-required"), list.getAttribute("aria-invalid"), list.getAttribute("tabindex")]).toEqual(["true", "true", "0"]);
  });

  test("keys move past what is disabled and Enter chooses", async () => {
    const seen = [];
    const view = render(Controls, { log: (...a) => seen.push(a) });
    await tick();
    const list = view.getByTestId("team");
    expect(active(list)).toBe("b");
    key(list, "ArrowDown");
    await tick();
    expect(active(list)).toBe("d");
    key(list, "ArrowDown"); // the end
    key(list, "Enter");
    await tick();
    expect(seen).toEqual([["team", "d"]]);
    expect(view.container.querySelector('input[name="team"]').value).toBe("d");
    list.querySelectorAll('[role="option"]')[2].click();
    expect(seen.length).toBe(1);
  });

  test("several: added and removed in the list's order; Ctrl+A leaves a disabled one as it is", async () => {
    const seen = [];
    const view = render(Controls, { log: (_, v) => seen.push(v) });
    await tick();
    const list = view.getByTestId("teams");
    expect(list.getAttribute("aria-multiselectable")).toBe("true");
    list.querySelector('[role="option"]').click();
    await tick();
    key(list, "a", { ctrlKey: true });
    await tick();
    key(list, "a", { ctrlKey: true });
    await tick();
    expect(seen).toEqual([["a", "c", "d"], ["a", "b", "c", "d"], ["c"]]);
    expect([...view.container.querySelectorAll('input[name="teams"]')].map((i) => i.value)).toEqual(["c"]);
  });

  test("disabled, it is out of the Tab order and submits nothing", async () => {
    const view = render(Controls);
    await tick();
    expect(view.getByTestId("off").hasAttribute("tabindex")).toBe(false);
    expect(view.container.querySelector('input[name="off"]')).toBe(null);
  });
});

describe("MaskField, Rating, TimePicker", () => {
  test("a plain value is shown masked, and both forms are reported", async () => {
    const seen = [];
    const view = render(Controls, { log: (...a) => seen.push(a) });
    await tick();
    const phone = view.getByTestId("phone");
    expect(phone.value).toBe("(415) 555-0123");
    type(phone, "(41");
    type(phone, "(41a");
    expect(phone.value).toBe("(41");
    type(phone, "2125550199");
    expect(seen).toEqual([["phone", "(41", "41"], ["phone", "(212) 555-0199", "2125550199"], ["done", "(212) 555-0199"]]);
  });

  test("deleting the mask's own character takes the one typed before it", async () => {
    const view = render(Controls);
    await tick();
    const phone = view.getByTestId("phone");
    type(phone, "(415 555-0123", 4, "deleteContentBackward");
    expect(phone.value).toBe("(415) 550-123");
    type(phone, "(415 550-123", 4, "deleteContentForward");
    expect(phone.value).toBe("(415) 501-23");
  });

  test("a rating says what is given; one to show is an image, within its limit", async () => {
    const seen = [];
    const view = render(Controls, { log: (...a) => seen.push(a) });
    await tick();
    const stars = view.getByTestId("stars");
    expect([stars.type, stars.getAttribute("aria-valuetext"), stars.max]).toEqual(["range", "Not rated", "5"]);
    stars.value = "4";
    stars.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect([seen, stars.getAttribute("aria-valuetext")]).toEqual([[["stars", 4]], "4 out of 5"]);
    expect([view.getByTestId("shown").getAttribute("role"), view.getByTestId("shown").getAttribute("aria-label")]).toEqual(["img", "Average: 4 out of 4"]);
  });

  test("the list of times goes past midnight and picks one", async () => {
    const seen = [];
    const view = render(Controls, { log: (...a) => seen.push(a) });
    await tick();
    const time = view.getByTestId("time");
    expect(view.container.querySelector(".afw-ui-time-list")).toBe(null);
    time.closest(".afw-ui-date").querySelector("button").click();
    await tick();
    const options = [...view.container.querySelectorAll('.afw-ui-time-list [role="option"]')];
    expect(options.map((o) => o.textContent)).toEqual(["22:00", "23:00", "00:00", "01:00"]);
    options[2].click();
    await tick();
    expect([seen, time.value]).toEqual([[["time", "00:00"]], "00:00"]);
  });

  test("a select in a group keeps its own id; the label is the input's", async () => {
    const view = render(Controls);
    await tick();
    const [country, mobile] = ["country", "mobile"].map((id) => view.getByTestId(id));
    expect(country.id === mobile.id).toBe(false);
    expect(view.getByText("Mobile").getAttribute("for")).toBe(mobile.id);
  });
});
