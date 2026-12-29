// <Toaster> + toast(): one named manual-popover region, announced text, persistent by
// default, timed toasts that pause on interaction, focus handling on close, and toasts
// held back while a modal dialog is open.

import { afterEach, describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Page, Placed } from "./fixtures/ToastDemo.jsx";
import { clearToasts, dismissToast, toast, updateToast } from "../components/Toast.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
// Poll for a condition the page reaches after queued tasks (the dialog's `close` event,
// then the flush timer), however long a loaded machine takes to run them.
async function until(check, ms = 2000) {
  const end = Date.now() + ms;
  while (!check() && Date.now() < end) await tick(5);
  return check();
}

afterEach(() => clearToasts());

function setup() {
  const view = render(Page);
  const region = () => view.container.querySelector(".afw-ui-toaster");
  const items = () => [...view.container.querySelectorAll(".afw-ui-toast")];
  return { ...view, region, items };
}

describe("Toast", () => {
  test("without a theme's motion, a closed toast leaves nothing behind", async () => {
    const v = setup();
    const first = toast("One");
    toast("Two");
    await tick();
    dismissToast(first);
    await tick();
    expect(v.items().map((t) => t.textContent)).toEqual(["Two×"]);
    expect(v.items()[0].getAttribute("style") || "").toBe("");
    clearToasts();
    toast("Three"); // in the same task as the clear: the region stays
    await tick();
    expect(v.items().map((t) => t.textContent)).toEqual(["Three×"]);
    expect(v.region().matches(":popover-open")).toBe(true);
    clearToasts();
    await tick();
    expect(v.region().childElementCount).toBe(1);
    expect(v.region().matches(":popover-open")).toBe(false);
  });

  test("says where it goes, at the bottom end by default, and can move", async () => {
    const v = render(Placed);
    const region = v.container.querySelector(".afw-ui-toaster");
    expect(region.dataset.position).toBe("bottom-end");
    v.rerender({ position: "top-center" });
    expect(region.dataset.position).toBe("top-center");
    toast("One");
    toast("Two");
    await tick();
    expect([...region.querySelectorAll(".afw-ui-toast-message")].map((m) => m.textContent)).toEqual(["One", "Two"]);
  });

  test("a named region, shown only while it has toasts", async () => {
    const v = setup();
    await tick();
    expect(v.region().getAttribute("role")).toBe("region");
    expect(v.region().getAttribute("aria-label")).toBe("Notifications");
    expect(v.region().getAttribute("popover")).toBe("manual");
    expect(v.region().matches(":popover-open")).toBe(false);
    const id = toast("Project saved", { tone: "success" });
    await tick();
    expect(v.region().matches(":popover-open")).toBe(true);
    expect(v.items().map((t) => t.textContent)).toEqual(["Project saved×"]);
    expect(v.items()[0].dataset.tone).toBe("success");
    dismissToast(id);
    await tick();
    expect(v.items().length).toBe(0);
    expect(v.region().matches(":popover-open")).toBe(false);
  });

  test("announces the text (title and message), not the controls", async () => {
    setup();
    await tick();
    toast("Upload failed", { title: "Report.pdf", tone: "danger" });
    await tick();
    await frame();
    const live = document.querySelector('[data-afw-ui-announcer="high"]');
    expect(live.getAttribute("aria-live")).toBe("assertive");
    expect(live.textContent).toBe("Report.pdf. Upload failed");
  });

  test("persistent by default; a duration dismisses, paused while focus is inside", async () => {
    const v = setup();
    await tick();
    toast("Stays");
    toast("Goes", { duration: 20 });
    await tick(40);
    expect(v.items().map((t) => t.querySelector(".afw-ui-toast-message").textContent)).toEqual(["Stays"]);

    toast("Paused", { duration: 20 });
    await tick();
    v.items()[1].querySelector("button").focus();
    await tick(40);
    expect(v.items().length).toBe(2); // focus inside pauses the timer
  });

  test("closing the focused toast moves focus to the next, then back to where it came from", async () => {
    const v = setup();
    await tick();
    toast("One");
    toast("Two");
    await tick();
    v.getByTestId("origin").focus();
    const first = v.items()[0].querySelector("button");
    first.focus();
    first.click();
    await tick();
    expect(v.items().length).toBe(1);
    expect(document.activeElement).toBe(v.items()[0].querySelector("button"));
    document.activeElement.click();
    await tick();
    expect(v.items().length).toBe(0);
    expect(document.activeElement).toBe(v.getByTestId("origin"));
  });

  test("an action runs once, closes the toast, and is announced as there", async () => {
    const v = setup();
    await tick();
    let undone = 0;
    toast("Message deleted", { action: { label: "Undo", onSelect: () => undone++ } });
    await tick();
    await frame();
    expect(document.querySelector('[data-afw-ui-announcer="normal"]').textContent).toBe("Message deleted. Actions available");
    v.getByTestId("origin").focus();
    const button = v.items()[0].querySelector(".afw-ui-toast-action");
    expect(button.textContent).toBe("Undo");
    button.focus();
    button.click();
    await tick();
    expect(undone).toBe(1);
    expect(v.items().length).toBe(0);
    expect(document.activeElement).toBe(v.getByTestId("origin"));
  });

  test("an action that moves the focus keeps it", async () => {
    const v = setup();
    await tick();
    toast("Other");
    toast("Deleted", { action: { label: "Show", onSelect: () => v.getByTestId("origin").focus() } });
    await tick();
    const button = v.items()[1].querySelector(".afw-ui-toast-action");
    button.focus();
    button.click();
    await tick();
    expect(document.activeElement).toBe(v.getByTestId("origin"));
  });

  test("updateToast changes it in place, starts its time, and keeps the focus in it", async () => {
    const v = setup();
    await tick();
    const id = toast("Saving", { loading: true, action: { label: "Stop" } });
    toast("Other");
    await tick();
    const [item] = v.items();
    expect(item.querySelector(".afw-ui-spinner")).not.toBe(null);
    item.querySelector(".afw-ui-toast-action").focus();
    expect(updateToast(id, "Saved", { tone: "success", duration: 20 })).toBe(true);
    await tick(40);
    expect(v.items()[0]).toBe(item);
    expect(item.textContent).toBe("Saved×");
    expect(item.dataset.tone).toBe("success");
    expect(document.activeElement).toBe(item.querySelector(".afw-ui-toast-close")); // and it waits
    v.getByTestId("origin").focus();
    expect(await until(() => v.items().length === 1)).toBe(true);
    expect(updateToast(id, "Again")).toBe(false);
  });

  test("a toast that comes while the time is stopped still goes when it runs again", async () => {
    const v = setup();
    await tick();
    toast("One");
    await tick();
    v.items()[0].querySelector("button").focus();
    toast("Two", { duration: 20 });
    await tick(40);
    expect(v.items().length).toBe(2);
    v.getByTestId("origin").focus();
    expect(await until(() => v.items().length === 1)).toBe(true);
  });

  test("toast.promise follows the work, and leaves its result and error to the caller", async () => {
    const v = setup();
    await tick();
    const text = () => v.items().map((t) => t.querySelector(".afw-ui-toast-body").textContent);
    let finish;
    const work = toast.promise(() => new Promise((resolve) => (finish = resolve)), { loading: "Saving…", success: (n) => ({ title: "Crew", message: `${n} saved` }), error: "No" });
    await tick();
    const [item] = v.items();
    expect(text()).toEqual(["Saving…"]);
    finish(3);
    expect(await work).toBe(3);
    await tick();
    expect(text()).toEqual(["Crew3 saved"]);
    expect(v.items()[0]).toBe(item);

    let error;
    await toast.promise(() => { throw new Error("offline"); }, { error: (e) => `Not saved: ${e.message}`, duration: 5 }).catch((e) => (error = e.message));
    await tick(30);
    expect(error).toBe("offline");
    expect(text()).toEqual(["Crew3 saved", "Not saved: offline"]); // an error stays
    expect(v.items()[1].dataset.tone).toBe("danger");
  });

  test("closed meanwhile, the end of the work still shows; not after clearToasts", async () => {
    const v = setup();
    await tick();
    for (const [leave, left] of [[(b) => b.click(), ["Done"]], [() => clearToasts(), []]]) {
      clearToasts();
      let finish;
      const work = toast.promise(new Promise((resolve) => (finish = resolve)));
      await tick();
      leave(v.items()[0].querySelector(".afw-ui-toast-close"));
      finish();
      await work;
      await tick();
      expect(v.items().map((t) => t.querySelector(".afw-ui-toast-body").textContent)).toEqual(left);
    }
  });

  test("one that waits for a dialog can be changed or taken back", async () => {
    const v = setup();
    await tick();
    const modal = v.getByTestId("modal");
    modal.showModal();
    const id = toast("Saving", { loading: true });
    const other = toast("Other");
    expect(updateToast(id, "Saved")).toBe(true);
    dismissToast(other);
    modal.close();
    expect(await until(() => v.items().length === 1)).toBe(true);
    expect(v.items()[0].textContent).toBe("Saved×");
  });

  test("while a modal dialog is open, toasts wait until it closes", async () => {
    const v = setup();
    await tick();
    const modal = v.getByTestId("modal");
    modal.showModal();
    toast("Later");
    await tick();
    expect(v.items().length).toBe(0);
    modal.close();
    expect(await until(() => v.items().length === 1)).toBe(true);
  });
});
