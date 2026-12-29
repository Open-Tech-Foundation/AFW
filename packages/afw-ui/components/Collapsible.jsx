// Collapsible — a part of the page that a button shows and hides.
//
//   <Collapsible>
//     <CollapsibleTrigger variant="ghost">Advanced settings</CollapsibleTrigger>
//     <CollapsibleContent>…</CollapsibleContent>
//   </Collapsible>
//
// - The button can be anywhere inside, with other things between it and the content. For a
//   heading right above its text use an AccordionItem: that is a native <details>, and works
//   before the script loads.
// - `open` with `onOpenChange`, or `defaultOpen` and it keeps track itself.
// - Closed content is `hidden="until-found"`: the browser's search finds it and opens it.

import { ContextProvider, createContext } from "@opentf/afw";
import { buttonClass, buttonVariant } from "../internal/button-look.js";

const CollapsibleContext = createContext(null);

export function Collapsible({ open, defaultOpen = false, onOpenChange, disabled = false, children, ...rest }) {
  const contentId = $id();
  let internal = $state(defaultOpen);
  const isOpen = $derived(open === undefined || open === null ? internal : Boolean(open));
  const api = {
    contentId,
    isOpen: () => isOpen,
    disabled: () => disabled,
    set: (next) => {
      if (next === isOpen) return;
      internal = next;
      onOpenChange?.(next);
    },
  };
  return (
    <ContextProvider context={CollapsibleContext} value={api}>
      <div {...rest} class={["afw-ui-collapsible", rest.class]} data-state={isOpen ? "open" : "closed"}>
        {children}
      </div>
    </ContextProvider>
  );
}

export function CollapsibleTrigger({ variant, tone, size, children, ...rest }) {
  const part = $context(CollapsibleContext);
  return (
    <button
      {...rest}
      type="button"
      class={["afw-ui-collapsible-trigger", buttonClass(variant, tone, size), rest.class]}
      data-variant={buttonVariant(variant, tone, size) ?? rest["data-variant"]}
      data-tone={tone ?? rest["data-tone"]}
      data-size={size ?? rest["data-size"]}
      aria-expanded={part?.isOpen() ? "true" : "false"}
      aria-controls={part?.contentId}
      disabled={part?.disabled() ? true : undefined}
      onclick={() => part?.set(!part.isOpen())}
    >
      {children}
    </button>
  );
}

export function CollapsibleContent({ children, ...rest }) {
  const part = $context(CollapsibleContext);
  return (
    <div {...rest} id={part?.contentId} class={["afw-ui-collapsible-content", rest.class]} hidden={part?.isOpen() ? undefined : "until-found"} onbeforematch={() => part?.set(true)}>
      {children}
    </div>
  );
}
