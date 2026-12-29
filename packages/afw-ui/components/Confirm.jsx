// confirm — ask before doing something, and wait for the answer.
//
//   // once, in the root layout:
//   <Confirmer />
//
//   // anywhere:
//   import { confirm } from "@opentf/afw-ui";
//   if (await confirm({ title: "Delete this project?", confirmLabel: "Delete", tone: "danger" })) remove();
//
// - Resolves `true` for the confirm button and `false` for Cancel, `Esc` or the back
//   gesture. A press outside does nothing: a question is not dismissed by accident.
// - `tone: "danger"` puts focus on Cancel, so a stray Enter deletes nothing. Otherwise focus
//   is on the confirm button.
// - `onConfirm` does the work while the dialog stays open: its button shows a spinner, and
//   if it throws, the error's message shows and the person can try again or cancel.
// - Questions asked while one is open wait their turn.
// - Nothing moves under the pointer: the spinner takes the label's place, and the error goes
//   below the buttons.
// It is a <Dialog> with role="alertdialog"; build your own from the Dialog parts when the
// question needs more than text.

import { signal } from "@opentf/afw";
import { uiText } from "../internal/texts.js";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./Dialog.jsx";

// The question stays set while the dialog closes, so its text does not vanish mid-fade.
const question = signal(null);
const asking = signal(false);
const working = signal(false);
const failure = signal(null); // null, or the error's message ("" when it has none)

const queue = [];
let current = null;
let mounted = 0;

function next() {
  if (current || !queue.length) return;
  current = queue.shift();
  failure.value = null;
  working.value = false;
  question.value = current; // before it opens: `autofocus` must be on the right button
  asking.value = true;
}

function settle(answer) {
  if (!current) return;
  const { resolve } = current;
  current = null;
  asking.value = false;
  resolve(answer);
  setTimeout(next); // once this one has closed
}

async function accept() {
  const request = current;
  if (!request || working.value) return;
  if (!request.onConfirm) return settle(true);
  working.value = true;
  failure.value = null;
  try {
    await request.onConfirm();
    if (current === request) settle(true);
  } catch (error) {
    if (current !== request) return;
    working.value = false;
    failure.value = error?.message ?? "";
  }
}

/**
 * Ask a question. Resolves `true` when confirmed, `false` when not. Takes the title, or
 * `{ title, description, confirmLabel, cancelLabel, tone, onConfirm }`.
 */
export function confirm(options) {
  if (!mounted) return Promise.reject(new Error("confirm() needs a <Confirmer /> on the page: put one in the root layout"));
  const request = typeof options === "string" ? { title: options } : options;
  return new Promise((resolve) => {
    queue.push({ ...request, resolve });
    // A microtask: a menu item that asks has closed its menu by then, so focus returns to
    // the menu's trigger rather than to a hidden item.
    queueMicrotask(next);
  });
}

export function Confirmer({ confirmLabel, cancelLabel, errorLabel, classes, ...rest }) {
  const errorId = $id();
  const asked = $derived(question.value);
  const open = $derived(asking.value);
  const busy = $derived(working.value);
  const danger = $derived(asked?.tone === "danger");
  const error = $derived(failure.value === null ? "" : failure.value || (errorLabel ?? uiText("confirmFailed")));

  onMount(() => {
    mounted++;
    return () => {
      if (--mounted) return;
      // Nobody is left to answer.
      for (const { resolve } of queue.splice(0)) resolve(false);
      settle(false);
    };
  });

  // Enter still held from the button that asked must not answer the question.
  const onKeyDown = (event) => {
    if (event.key === "Enter" && event.repeat) event.preventDefault();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) settle(false);
      }}
    >
      <DialogContent role="alertdialog" class={["afw-ui-confirm", rest.class]} closedby={busy ? "none" : "closerequest"}>
        <DialogTitle class={classes?.title}>{asked?.title}</DialogTitle>
        <DialogDescription class={classes?.description}>{asked?.description}</DialogDescription>
        <div class={["afw-ui-confirm-actions", classes?.actions]} onkeydown={onKeyDown}>
          <button
            type="button"
            class={["afw-ui-button afw-ui-confirm-cancel", classes?.cancel]}
            data-variant="outline"
            data-size="md"
            autofocus={danger ? true : undefined}
            aria-disabled={busy ? "true" : undefined}
            onclick={() => {
              if (!busy) settle(false);
            }}
          >
            {asked?.cancelLabel ?? cancelLabel ?? uiText("cancel")}
          </button>
          <button
            type="button"
            class={["afw-ui-button afw-ui-confirm-accept", classes?.accept]}
            data-variant="filled"
            data-tone={asked?.tone}
            data-size="md"
            autofocus={danger ? undefined : true}
            aria-busy={busy ? "true" : undefined}
            aria-describedby={error ? errorId : undefined}
            onclick={() => {
              accept();
            }}
          >
            {busy ? <span class={["afw-ui-spinner", classes?.spinner]} aria-hidden="true"></span> : null}
            <span class={["afw-ui-confirm-label", classes?.label]}>{asked?.confirmLabel ?? confirmLabel ?? uiText("confirm")}</span>
          </button>
        </div>
        <p id={errorId} role="alert" class={["afw-ui-confirm-error", classes?.error]}>{error}</p>
      </DialogContent>
    </Dialog>
  );
}
