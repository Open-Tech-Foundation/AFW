// Buttons that belong together, drawn as one: ButtonGroup and SplitButton.
//
//   <ButtonGroup label="Zoom">
//     <IconButton label="Zoom out">−</IconButton>
//     <Button>100%</Button>
//     <IconButton label="Zoom in">+</IconButton>
//   </ButtonGroup>
//
//   <SplitButton variant="filled" onSelect={save} menu={<MenuItem onSelect={saveAs}>Save as…</MenuItem>}>Save</SplitButton>
//
// - ButtonGroup is a `role="group"` named by `label`. Each button stays a Tab stop. It takes
//   Button, IconButton, a Menu, and the triggers of a Dialog or Popover. To choose one of
//   several, use ToggleGroup.
// - SplitButton is an action, and beside it a button with a menu of others like it. `onSelect`
//   runs for the first, not for the menu's: an `onclick` would hear both. `menuLabel` names
//   the menu's button ("More ways to save"). `disabled` is for both, `loading` for the action.

import { uiText } from "../internal/texts.js";
import { Button } from "./Button.jsx";
import { Menu, MenuContent, MenuTrigger } from "./Menu.jsx";

export function ButtonGroup({ label, children, ...rest }) {
  return (
    <div {...rest} role="group" aria-label={label} class={["afw-ui-button-group", rest.class]}>
      {children}
    </div>
  );
}

export function SplitButton({ variant = "secondary", tone, size = "md", disabled = false, loading = false, menu, menuLabel, placement = "bottom-end", onSelect, children, classes, ...rest }) {
  return (
    <div class={["afw-ui-button-group afw-ui-split-button", classes?.root]}>
      <Button {...rest} classes={classes} variant={variant} tone={tone} size={size} disabled={disabled} loading={loading} onclick={(e) => onSelect?.(e)}>
        {children}
      </Button>
      <Menu>
        <MenuTrigger class={["afw-ui-split-arrow", classes?.arrow]} variant={variant} tone={tone} size={size} disabled={disabled ? true : undefined} aria-label={menuLabel ?? uiText("moreOptions")}>
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
        </MenuTrigger>
        <MenuContent classes={classes} placement={placement}>{menu}</MenuContent>
      </Menu>
    </div>
  );
}
