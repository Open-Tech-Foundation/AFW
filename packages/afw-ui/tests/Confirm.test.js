// confirm() + <Confirmer>: one alertdialog in the layout answers a promise. The safe button
// takes focus for a danger, work runs with the dialog open, and questions queue.

import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { Page } from "./fixtures/ConfirmDemo.jsx";
import { confirm } from "../components/Confirm.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function setup(props = {}) {
  const view = render(Page, props);
  await tick();
  const dialog = view.container.querySelector("dialog");
  const cancel = dialog.querySelector(".afw-ui-confirm-cancel");
  const accept = dialog.querySelector(".afw-ui-confirm-accept");
  const error = dialog.querySelector(".afw-ui-confirm-error");
  const text = (el) => el.textContent.trim();
  return { ...view, dialog, cancel, accept, error, text };
}

describe("confirm", () => {
  test("asks in a named and described alertdialog, and resolves true when confirmed", async () => {
    const v = await setup();
    expect(v.dialog.open).toBe(false);
    const answer = confirm({ title: "Publish now?", description: "Readers see it at once.", confirmLabel: "Publish" });
    await tick();
    expect(v.dialog.open).toBe(true);
    expect(v.dialog.getAttribute("role")).toBe("alertdialog");
    expect(v.text(document.getElementById(v.dialog.getAttribute("aria-labelledby")))).toBe("Publish now?");
    expect(v.text(document.getElementById(v.dialog.getAttribute("aria-describedby")))).toBe("Readers see it at once.");
    expect(v.text(v.accept)).toBe("Publish");
    expect(v.accept.hasAttribute("autofocus")).toBe(true);
    v.accept.click();
    expect(await answer).toBe(true);
    await tick();
    expect(v.dialog.open).toBe(false);
  });

  test("Cancel and Esc resolve false", async () => {
    const v = await setup();
    const first = confirm("Discard changes?");
    await tick();
    expect(v.text(v.cancel)).toBe("Cancel");
    expect(v.text(v.accept)).toBe("Confirm");
    v.cancel.click();
    expect(await first).toBe(false);
    await tick();
    const second = confirm("Discard changes?");
    await tick();
    v.dialog.close(); // what Esc and the back gesture do
    expect(await second).toBe(false);
  });

  test("a danger puts focus on Cancel and tones the button", async () => {
    const v = await setup();
    const answer = confirm({ title: "Delete?", tone: "danger" });
    await tick();
    expect(v.cancel.hasAttribute("autofocus")).toBe(true);
    expect(v.accept.hasAttribute("autofocus")).toBe(false);
    expect(v.accept.dataset.tone).toBe("danger");
    v.cancel.click();
    await answer;
  });

  test("onConfirm keeps it open while it works; a failure shows and can be retried", async () => {
    const v = await setup();
    let calls = 0;
    let finish;
    const answer = confirm({
      title: "Delete?",
      onConfirm: () => {
        calls++;
        return new Promise((resolve, reject) => (finish = { resolve, reject }));
      },
    });
    await tick();
    v.accept.click();
    v.accept.click(); // a second press does not run it twice
    v.cancel.click(); // and it cannot be cancelled halfway
    await tick();
    expect(calls).toBe(1);
    expect(v.dialog.open).toBe(true);
    expect(v.accept.getAttribute("aria-busy")).toBe("true");
    expect(v.cancel.getAttribute("aria-disabled")).toBe("true");
    expect(v.dialog.getAttribute("closedby")).toBe("none");

    finish.reject(new Error("The server is not answering."));
    await tick();
    expect(v.dialog.open).toBe(true);
    expect(v.accept.hasAttribute("aria-busy")).toBe(false);
    expect(v.error.getAttribute("role")).toBe("alert");
    expect(v.text(v.error)).toBe("The server is not answering.");
    expect(v.accept.getAttribute("aria-describedby")).toBe(v.error.id);

    v.accept.click();
    await tick();
    expect(calls).toBe(2);
    expect(v.text(v.error)).toBe("");
    finish.resolve();
    expect(await answer).toBe(true);
  });

  test("a failure without a message uses the label; the next question starts clean", async () => {
    const v = await setup({ confirmLabel: "Ja", cancelLabel: "Nein", errorLabel: "Fehlgeschlagen." });
    const answer = confirm({ title: "Löschen?", onConfirm: () => Promise.reject() });
    await tick();
    expect([v.text(v.cancel), v.text(v.accept)]).toEqual(["Nein", "Ja"]);
    v.accept.click();
    await tick();
    expect(v.text(v.error)).toBe("Fehlgeschlagen.");
    v.cancel.click();
    expect(await answer).toBe(false);
    await tick();
    const again = confirm("Noch einmal?");
    await tick();
    expect(v.text(v.error)).toBe("");
    v.accept.click();
    expect(await again).toBe(true);
  });

  test("questions wait their turn", async () => {
    const v = await setup();
    const answers = [confirm("First?"), confirm("Second?")];
    await tick();
    const title = () => v.text(v.dialog.querySelector(".afw-ui-dialog-title"));
    expect(title()).toBe("First?");
    v.accept.click();
    expect(await answers[0]).toBe(true);
    await tick(5);
    expect(v.dialog.open).toBe(true);
    expect(title()).toBe("Second?");
    v.cancel.click();
    expect(await answers[1]).toBe(false);
  });

  test("removing the Confirmer answers false; without one, asking is an error", async () => {
    const v = await setup();
    const answers = [confirm("First?"), confirm("Second?")];
    await tick();
    v.unmount();
    expect(await Promise.all(answers)).toEqual([false, false]);
    let message = "";
    await confirm("Anyone?").catch((e) => (message = e.message));
    expect(message).toContain("<Confirmer />");
  });
});
