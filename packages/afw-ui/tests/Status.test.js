// Spinner, Progress, Meter, Skeleton, Badge, Alert, EmptyState, Table, CheckboxGroup, and
// Button as a link.

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Affixes, Data, Flags, Groups, Indicators, Links, Messages, People } from "./fixtures/StatusDemo.jsx";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("Spinner, Progress, Meter, Skeleton", () => {
  test("a spinner is an indeterminate progressbar with a name; an empty label hides it", async () => {
    const { container } = render(Indicators);
    await tick();
    const [named, quiet] = container.querySelectorAll(".afw-ui-spinner");
    expect(named.getAttribute("role")).toBe("progressbar");
    expect(named.getAttribute("aria-label")).toBe("Loading invoices");
    expect(named.hasAttribute("aria-valuenow")).toBe(false);
    expect(named.getAttribute("data-tone")).toBe("success");
    expect(quiet.getAttribute("aria-hidden")).toBe("true");
    expect(quiet.hasAttribute("role")).toBe(false);
  });

  test("progress goes from unknown to a value and back", async () => {
    const view = render(Indicators);
    await tick();
    const bar = () => view.container.querySelector("progress");
    expect(view.getByText("Uploading").getAttribute("for")).toBe(bar().id);
    const shown = () => view.container.querySelector(".afw-ui-progress-value").textContent;
    expect(bar().hasAttribute("value")).toBe(false);
    expect(shown()).toBe("");
    view.getByTestId("known").click();
    await tick();
    expect(Number(bar().getAttribute("value") ?? bar().value)).toBe(4);
    expect(shown()).toBe("50%");
    view.getByTestId("unknown").click();
    await tick();
    expect(bar().hasAttribute("value")).toBe(false);
  });

  test("valueText and hideLabel: read by a screen reader, not shown", async () => {
    const { container } = render(Indicators);
    await tick();
    const bar = container.querySelector('progress[aria-label="Files"]');
    expect(bar.getAttribute("aria-valuetext")).toBe("3 of 8 files");
    expect(bar.closest(".afw-ui-progress").textContent).toBe("");
  });

  test("a meter keeps its range and says its value", async () => {
    const view = render(Indicators);
    await tick();
    const meter = view.container.querySelector("meter");
    expect(view.getByText("Storage").getAttribute("for")).toBe(meter.id);
    expect(meter.getAttribute("aria-valuetext")).toBe("82%");
  });

  test("a skeleton is decorative; only text has lines", async () => {
    const { container } = render(Indicators);
    await tick();
    const [text, circle] = container.querySelectorAll(".afw-ui-skeleton");
    expect(text.getAttribute("aria-hidden")).toBe("true");
    expect(text.children.length).toBe(3);
    expect(circle.children.length).toBe(1);
    expect(container.querySelector(".afw-ui-skeleton-part").getAttribute("style")).toContain("120px");
  });
});

describe("Badge, Alert, EmptyState", () => {
  test("an alert interrupts for danger, waits otherwise, and takes another role", async () => {
    const { container } = render(Messages);
    await tick();
    expect([...container.querySelectorAll(".afw-ui-alert")].map((a) => a.getAttribute("role"))).toEqual(["alert", "status", "note"]);
  });

  test("dismiss and actions", async () => {
    const log = [];
    const view = render(Messages, { log: (x) => log.push(x) });
    await tick();
    const closes = view.container.querySelectorAll(".afw-ui-alert-close");
    expect(closes.length).toBe(1); // only with onDismiss
    expect(closes[0].getAttribute("aria-label")).toBe("Dismiss");
    closes[0].click();
    expect(log).toEqual(["dismissed"]);
    expect(view.container.querySelector(".afw-ui-alert-actions").textContent).toBe("Retry");
  });

  test("a badge has a tone and a variant; an empty state's title is a heading", async () => {
    const view = render(Messages);
    await tick();
    const [active, draft] = view.container.querySelectorAll(".afw-ui-badge");
    expect(active.dataset.tone).toBe("success");
    expect(active.hasAttribute("data-dot")).toBe(true);
    expect(draft.dataset.tone).toBe("neutral");
    expect(draft.dataset.variant).toBe("soft");
    expect(view.container.querySelector(".afw-ui-empty h2").textContent).toBe("No invoices");
  });
});

describe("Button as a link", () => {
  test("href renders a link; disabled takes its destination away", async () => {
    const { container } = render(Links);
    await tick();
    const [docs, later, off, plain] = container.querySelectorAll(".afw-ui-button");
    expect(docs.tagName).toBe("A");
    expect(docs.getAttribute("href")).toBe("https://example.com/a");
    expect(docs.getAttribute("target")).toBe("_blank");
    expect(docs.dataset.variant).toBe("soft");
    expect(docs.dataset.tone).toBe("info");
    expect(later.tagName).toBe("A");
    expect(later.hasAttribute("href")).toBe(false);
    expect(later.getAttribute("aria-disabled")).toBe("true");
    expect(off.disabled).toBe(true);
    expect(plain.tagName).toBe("BUTTON");
    expect(plain.disabled).toBe(false);
  });
});

describe("CheckboxGroup and RadioGroup errors", () => {
  test("the group holds the list of chosen values, under one name", async () => {
    const view = render(Groups);
    await tick();
    const [billing, security] = view.container.querySelectorAll('input[type="checkbox"]');
    expect([billing.checked, security.checked]).toEqual([true, false]);
    expect(security.name).toBe("topics");
    security.click();
    await tick();
    expect(view.getByTestId("topics").textContent).toBe("billing,security");
    billing.click();
    await tick();
    expect(view.getByTestId("topics").textContent).toBe("security");
  });

  test("an error is read with the group and marks its boxes", async () => {
    const view = render(Groups);
    await tick();
    const group = view.container.querySelector(".afw-ui-choice-group");
    const billing = group.querySelector("input");
    expect(group.querySelector("legend").textContent).toBe("Topics");
    expect(billing.hasAttribute("aria-invalid")).toBe(false);
    billing.click();
    await tick();
    const error = view.getByText("Choose one");
    expect(group.getAttribute("aria-describedby")).toBe(`${view.getByText("By email.").id} ${error.id}`);
    expect(billing.getAttribute("aria-invalid")).toBe("true");
    const plan = view.container.querySelector(".afw-ui-radio-group");
    expect(plan.getAttribute("aria-describedby")).toBe(view.getByText("Choose a plan").id);
  });
});

describe("Table", () => {
  test("a native table in a scroll region named by its caption, with live rows", async () => {
    const view = render(Data);
    await tick();
    const region = view.container.querySelector('[role="region"]');
    const table = region.querySelector("table");
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.getAttribute("aria-labelledby")).toBe(table.caption.id);
    expect(table.caption.textContent).toBe("Invoices");
    expect(table.dataset.variant).toBe("grid");
    expect(region.getAttribute("style")).toContain("200px");
    expect(table.tBodies[0].rows.length).toBe(2);
    view.getByTestId("add").click();
    await tick();
    expect(table.tBodies[0].rows.length).toBe(3);
  });
});

describe("Avatar", () => {
  test("initials of the first and last word, named or decorative", async () => {
    const { container } = render(People);
    await tick();
    const [ada, team, , empty] = container.querySelectorAll(".afw-ui-avatar");
    expect(ada.textContent).toBe("AL");
    expect(ada.getAttribute("role")).toBe("img");
    expect(ada.getAttribute("aria-label")).toBe("Ada King Lovelace");
    expect(team.textContent).toBe("O");
    expect(team.getAttribute("aria-hidden")).toBe("true");
    expect(team.hasAttribute("role")).toBe(false);
    expect(empty.textContent).toBe("");
  });

  test("a picture that fails gives way to the initials; a new one is tried", async () => {
    const view = render(People);
    await tick();
    const alan = view.container.querySelectorAll(".afw-ui-avatar")[2];
    alan.querySelector("img").dispatchEvent(new Event("error"));
    await tick();
    expect(alan.querySelector("img")).toBe(null);
    expect(alan.textContent).toBe("AT");
    view.getByTestId("next").click();
    await tick();
    expect(alan.querySelector("img").getAttribute("src")).toBe("/b.jpg");
  });
});

describe("InputGroup, PasswordField, IconButton, DrawerContent", () => {
  test("text around a field describes it, with the field's description; a button does not", async () => {
    const view = render(Affixes);
    await tick();
    const input = view.getByLabelText("Amount");
    const said = input.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent);
    expect(said).toEqual(["$", "Before tax."]);
    view.container.querySelector(".afw-ui-input-affix").click();
    expect(document.activeElement).toBe(input);
  });

  test("a password is shown on request, and hidden again on submit", async () => {
    const view = render(Affixes);
    await tick();
    const input = view.container.querySelector('input[name="password"]');
    const toggle = view.container.querySelector(".afw-ui-password-toggle");
    expect([input.type, toggle.getAttribute("aria-label")]).toEqual(["password", "Show password"]);
    expect(input.getAttribute("autocomplete")).toBe("current-password");
    toggle.click();
    await tick();
    expect([input.type, input.value, toggle.getAttribute("aria-label")]).toEqual(["text", "secret", "Hide password"]);
    input.form.dispatchEvent(new Event("submit", { cancelable: true }));
    await tick();
    expect(input.type).toBe("password");
  });

  test("an icon button is a button named by its label; a drawer is a dialog on a side", async () => {
    const { container } = render(Affixes);
    await tick();
    const icon = container.querySelector(".afw-ui-icon-button");
    expect(icon.tagName).toBe("BUTTON");
    expect(icon.getAttribute("aria-label")).toBe("Close");
    expect([icon.dataset.variant, icon.dataset.size, icon.classList.contains("mine")]).toEqual(["ghost", "sm", true]);
    const drawer = container.querySelector("dialog.afw-ui-dialog.afw-ui-drawer.wide");
    expect(drawer.dataset.side).toBe("start");
    expect(drawer.getAttribute("closedby")).toBe("any");
    expect(document.getElementById(drawer.getAttribute("aria-labelledby")).textContent).toBe("Filters");
  });

  test("flags reach the button and the input inside", async () => {
    const { container } = render(Flags);
    await tick();
    const [adding, off, on] = container.querySelectorAll(".afw-ui-icon-button");
    expect(adding.getAttribute("aria-busy")).toBe("true");
    expect(adding.querySelector(".afw-ui-spinner")).not.toBe(null);
    expect([adding.disabled, off.disabled, on.disabled]).toEqual([false, true, false]);
    const input = container.querySelector("input");
    expect([input.disabled, input.required]).toEqual([true, true]);
  });
});
