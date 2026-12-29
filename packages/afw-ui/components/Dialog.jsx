// Dialog — a modal on the native <dialog>, opened with `showModal()`.
//
//   <Dialog>
//     <DialogTrigger>Delete project</DialogTrigger>
//     <DialogContent role="alertdialog" closedby="none">
//       <DialogTitle>Delete this project?</DialogTitle>
//       <DialogDescription>Its pages and history are removed.</DialogDescription>
//       <DialogClose autofocus>Keep it</DialogClose>
//       <DialogClose value="delete" variant="filled" tone="danger">Delete</DialogClose>
//     </DialogContent>
//   </Dialog>
//
// A drawer is the same dialog against an edge: `DrawerContent side="end"` in place of
// `DialogContent`, with the same trigger, title and close button.
//
// `size` on DialogContent: "sm", "md" (default), "lg" or "full", which fills the window: for an
// editor or a long form.
//
// The browser provides the modal behavior: the page goes inert, focus is contained and
// returns to the trigger, `Esc` and the back gesture close it, and it renders in the top
// layer with a `::backdrop`. So there is no role="dialog", no aria-modal and no focus
// trap here. The trigger is an invoker (`commandfor` + `command="show-modal"`), so it
// opens from the server HTML before hydration where invoker commands exist.
//
// `DialogContent` and `DrawerContent` end with a close button (×), which a theme puts in the top
// corner: last in the Tab order, so the dialog still opens on its own first control. It does
// what Esc does. A question has none, since it wants an answer: `role="alertdialog"` or
// `closedby="none"`. `closeButton` decides otherwise, and `closeLabel` names it.
//
// State: uncontrolled by default (`defaultOpen`), or controlled with `open` +
// `onOpenChange(open, returnValue)`. `returnValue` is the closing button's `value`
// ("" when dismissed with Esc, light dismiss, or no value).

import { ContextProvider, createContext } from "@opentf/afw";
import { buttonClass, buttonVariant } from "../internal/button-look.js";
import { invoker } from "../internal/invoke.js";
import { supportsClosedBy } from "../internal/support.js";
import { swipeAway } from "../internal/swipe.js";
import { uiText } from "../internal/texts.js";

const DialogContext = createContext(null);

export function Dialog({ open, defaultOpen = false, onOpenChange, children }) {
  const contentId = $id();
  const titleId = $id();
  const descriptionId = $id();
  let internal = $state(defaultOpen);

  const api = {
    contentId,
    titleId,
    descriptionId,
    isOpen: () => (open === undefined || open === null ? internal : Boolean(open)),
    setOpen: (next, returnValue = "") => {
      internal = next;
      onOpenChange?.(next, returnValue);
    },
  };

  return (
    <ContextProvider context={DialogContext} value={api}>
      {children}
    </ContextProvider>
  );
}

export function DialogTrigger({ variant, tone, size, children, ...rest }) {
  const dialog = $context(DialogContext);
  const button = $ref();
  onMount(() => invoker(button));
  return (
    <button
      {...rest}
      ref={button}
      type="button"
      class={["afw-ui-dialog-trigger", buttonClass(variant, tone, size), rest.class]}
      data-variant={buttonVariant(variant, tone, size) ?? rest["data-variant"]}
      data-tone={tone ?? rest["data-tone"]}
      data-size={size ?? rest["data-size"]}
      commandfor={dialog?.contentId}
      command="show-modal"
      aria-haspopup="dialog"
    >
      {children}
    </button>
  );
}

// Light dismiss where `closedby` is missing: close on a press *and* release outside the
// dialog's box (a text-selection drag that ends on the backdrop must not dismiss).
function lightDismiss(dialog) {
  const outside = (e) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  const down = (e) => (pressedOutside = outside(e));
  const up = (e) => {
    if (pressedOutside && outside(e) && dialog.getAttribute("closedby") === "any") dialog.close();
    pressedOutside = false;
  };
  dialog.addEventListener("pointerdown", down);
  dialog.addEventListener("pointerup", up);
  return () => {
    dialog.removeEventListener("pointerdown", down);
    dialog.removeEventListener("pointerup", up);
  };
}

export function DialogContent({ closedby = "closerequest", closeButton, closeLabel, swipe, size, children, classes, ...rest }) {
  const dialog = $context(DialogContext);
  const el = $ref();
  const closer = $ref();
  const hasCloser = $derived(closeButton ?? (closedby !== "none" && rest.role !== "alertdialog"));

  // Like Esc: a `cancel` listener (unsaved changes) can keep it open. Without script, or
  // `requestClose()`, the button's own command closes it.
  const onCloser = (e) => {
    if (closedby === "none" || typeof el.requestClose !== "function") return;
    e.preventDefault();
    el.requestClose();
  };
  $effect(() => {
    if (closer) return invoker(closer);
  });

  // Controlled/uncontrolled state → the element. Opening always goes through
  // `showModal()` (never `show()` or the `open` attribute), so it is a true modal.
  // Not before it is in the document, where `showModal()` throws.
  let mounted = $state(false);
  $effect(() => {
    if (!mounted || !dialog) return;
    const want = dialog.isOpen();
    if (want && !el.open) el.showModal();
    else if (!want && el.open) el.close();
  });

  onMount(() => {
    // The element → state, whatever opened or closed it (the trigger's invoker, Esc,
    // light dismiss, a close button, script).
    const sync = new MutationObserver(() => {
      if (!dialog || el.open === dialog.isOpen()) return;
      dialog.setOpen(el.open, el.open ? "" : el.returnValue);
      if (!el.open) el.returnValue = ""; // browsers differ on clearing it; never leak a stale one
    });
    sync.observe(el, { attributes: true, attributeFilter: ["open"] });

    // `closedby="none"`: only the developer closes it. Keep the guard in `cancel` too, so
    // Esc cannot close it where `closedby` is unsupported.
    const onCancel = (e) => el.getAttribute("closedby") === "none" && e.preventDefault();
    el.addEventListener("cancel", onCancel);

    const stopDismiss = supportsClosedBy() ? null : lightDismiss(el);

    // A drawer: a finger can push it back to its edge. Like Esc, a `cancel` listener can refuse.
    const stopSwipe = swipeAway(el, {
      toward: () => {
        if (!swipe || !el.open || closedby === "none" || rest.role === "alertdialog") return null;
        if (swipe === "top") return "up";
        if (swipe === "bottom") return "down";
        return (swipe === "start") === (getComputedStyle(el).direction === "rtl") ? "right" : "left";
      },
      close: () => {
        if (typeof el.requestClose === "function") el.requestClose();
        else if (el.dispatchEvent(new Event("cancel", { cancelable: true }))) el.close();
      },
    });

    // Describe the dialog by its description only when one is rendered.
    if (dialog && el.querySelector(`[id="${dialog.descriptionId}"]`)) {
      el.setAttribute("aria-describedby", dialog.descriptionId);
    }
    mounted = true;
    return () => {
      sync.disconnect();
      el.removeEventListener("cancel", onCancel);
      stopDismiss?.();
      stopSwipe();
    };
  });

  return (
    <dialog
      {...rest}
      ref={el}
      id={dialog?.contentId}
      class={["afw-ui-dialog", rest.class]}
      data-size={size}
      aria-labelledby={dialog?.titleId}
      closedby={closedby}
    >
      {children}
      {hasCloser ? (
        <button ref={closer} type="button" class={["afw-ui-dialog-x", classes?.close]} aria-label={closeLabel ?? uiText("close")} commandfor={dialog?.contentId} command="close" onclick={onCloser}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
          </svg>
        </button>
      ) : null}
    </dialog>
  );
}

// A modal panel along one edge: "start", "end", "top" or "bottom" (start and end follow the
// writing direction). A press outside closes it, unless `closedby` says otherwise.
export function DrawerContent({ side = "end", closedby = "any", swipeToClose = true, closeButton, closeLabel, children, ...rest }) {
  return (
    <DialogContent {...rest} closedby={closedby} swipe={swipeToClose ? side : undefined} closeButton={closeButton} closeLabel={closeLabel} class={["afw-ui-drawer", rest.class]} data-side={side}>
      {children}
    </DialogContent>
  );
}

export function DialogTitle({ children, ...rest }) {
  const dialog = $context(DialogContext);
  return (
    <h2 {...rest} id={dialog?.titleId} class={["afw-ui-dialog-title", rest.class]}>
      {children}
    </h2>
  );
}

export function DialogDescription({ children, ...rest }) {
  const dialog = $context(DialogContext);
  return (
    <div {...rest} id={dialog?.descriptionId} class={["afw-ui-dialog-description", rest.class]}>
      {children}
    </div>
  );
}

// `value` becomes the dialog's `returnValue`. `command="request-close"` fires `cancel`
// first (an unsaved-changes guard can keep it open); plain `close` does not.
export function DialogClose({ variant, tone, size, children, ...rest }) {
  const dialog = $context(DialogContext);
  const button = $ref();
  onMount(() => invoker(button));
  return (
    <button
      {...rest}
      ref={button}
      type="button"
      class={["afw-ui-dialog-close", buttonClass(variant, tone, size), rest.class]}
      data-variant={buttonVariant(variant, tone, size) ?? rest["data-variant"]}
      data-tone={tone ?? rest["data-tone"]}
      data-size={size ?? rest["data-size"]}
      commandfor={dialog?.contentId}
      command="close"
    >
      {children}
    </button>
  );
}
