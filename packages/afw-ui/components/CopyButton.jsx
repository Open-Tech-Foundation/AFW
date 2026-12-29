// CopyButton — copies a text, and says that it did.
//
//   <CopyButton text={invite.url} label="Copy the invite link" />
//   <CopyButton text={() => code.innerText} label="Copy code" showLabel variant="outline" />
//
// - It is an icon, or an icon and its `label` with `showLabel`. Say what is copied: several
//   "Copy" buttons sound the same.
// - `text` is a string, or a function that gives it on each press.
// - "Copied" shows above the button for two seconds and is announced; the icon turns into a
//   check mark. A browser may refuse (always on http:, apart from localhost): that shows too.
// - It stays enabled meanwhile, so it keeps the focus and can be pressed again.
// The rest goes to the <Button>: `variant`, `size`, `shape`.

import { announce } from "../internal/announce.js";
import { tether } from "../internal/position.js";
import { uiText } from "../internal/texts.js";
import { Button } from "./Button.jsx";

export function CopyButton({ text, label, copiedLabel, failedLabel, showLabel = false, variant = "ghost", disabled = false, classes, ...rest }) {
  const root = $ref();
  const tip = $ref();
  let state = $state(""); // "copied" or "failed", for two seconds
  let said = $state("");
  let timer = 0;

  const hide = () => {
    state = "";
    if (tip.matches(":popover-open")) tip.hidePopover();
  };
  const copy = async () => {
    let done = true;
    try {
      await navigator.clipboard.writeText(String((typeof text === "function" ? text() : text) ?? ""));
    } catch {
      done = false;
    }
    if (!tip?.isConnected) return;
    clearTimeout(timer);
    said = done ? (copiedLabel ?? uiText("copied")) : (failedLabel ?? uiText("copyFailed"));
    state = done ? "copied" : "failed";
    if (!tip.matches(":popover-open")) tip.showPopover();
    announce(said);
    timer = setTimeout(hide, 2000);
  };

  onMount(() => {
    const stop = tether(tip, root.querySelector("button"), "top");
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  });

  return (
    <span ref={root} class={["afw-ui-copy", classes?.root]} data-state={state || undefined}>
      <Button
        {...rest}
        variant={variant}
        disabled={disabled}
        class={["afw-ui-copy-button", showLabel ? undefined : "afw-ui-icon-button", rest.class]}
        aria-label={showLabel ? undefined : (label ?? uiText("copy"))}
        onclick={() => {
          copy();
        }}
      >
        <svg class={["afw-ui-copy-icon", classes?.icon]} viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d={state === "copied" ? "M3 8.5l3.5 3.5L13 4.5" : state === "failed" ? "M4 4l8 8M12 4l-8 8" : "M5.5 5.5h7a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM11.5 3v-.5a1 1 0 0 0-1-1h-7a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1H4"} />
        </svg>
        {showLabel ? <span>{label ?? uiText("copy")}</span> : null}
      </Button>
      <span ref={tip} popover="manual" aria-hidden="true" class={["afw-ui-tooltip afw-ui-copy-tip", classes?.tip]} data-placement="top">{said}</span>
    </span>
  );
}
