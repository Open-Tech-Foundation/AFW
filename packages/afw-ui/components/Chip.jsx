// Chip — a small thing the user added and can take away: a filter, a tag, a person.
//
//   <ChipGroup label="Filters">
//     {filters.map((f) => <Chip key={f.id} onRemove={() => remove(f)}>{f.text}</Chip>)}
//   </ChipGroup>
//
// `onRemove` adds a button named after the chip ("Remove Status: Paid"); Delete and Backspace
// on it work too. In a `ChipGroup`, focus moves to the next chip when the focused one goes, so a
// keyboard keeps its place. A label for a state is a Badge, and a choice is a ToggleGroup.

import { uiText } from "../internal/texts.js";

export function Chip({ tone = "neutral", variant = "soft", size = "md", start, onRemove, removeLabel, disabled = false, children, classes, ...rest }) {
  const labelId = $id();
  const buttonId = $id();

  const remove = async (e) => {
    const button = e.currentTarget;
    const group = button.closest(".afw-ui-chip-group");
    const focused = document.activeElement === button;
    const all = group ? [...group.querySelectorAll(".afw-ui-chip-remove:not(:disabled)")] : [];
    const at = all.indexOf(button);
    const next = [...all.slice(at + 1), ...all.slice(0, at).reverse(), group];
    await onRemove?.();
    await new Promise(requestAnimationFrame); // the list has been drawn without it
    // Only when nothing else took focus meanwhile.
    if (focused && !button.isConnected && document.activeElement === document.body) next.find((el) => el?.isConnected)?.focus();
  };
  const onKeyDown = (e) => {
    if ((e.key !== "Delete" && e.key !== "Backspace") || e.repeat) return;
    e.preventDefault();
    remove(e);
  };

  return (
    <span {...rest} class={["afw-ui-chip", rest.class]} data-tone={tone} data-variant={variant} data-size={size} data-disabled={disabled ? "" : undefined}>
      {start ? <span class={["afw-ui-chip-start", classes?.start]}>{start}</span> : null}
      <span id={labelId} class={["afw-ui-chip-label", classes?.label]}>{children}</span>
      {onRemove ? (
        <button
          type="button"
          id={buttonId}
          class={["afw-ui-chip-remove", classes?.remove]}
          aria-label={removeLabel ?? uiText("remove")}
          aria-labelledby={`${buttonId} ${labelId}`}
          disabled={disabled ? true : undefined}
          onclick={remove}
          onkeydown={onKeyDown}
        >
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      ) : null}
    </span>
  );
}

// Takes focus itself (from script only) when its last chip is removed.
export function ChipGroup({ label, children, ...rest }) {
  return (
    <div {...rest} class={["afw-ui-chip-group", rest.class]} role="group" aria-label={label} tabindex="-1">
      {children}
    </div>
  );
}
