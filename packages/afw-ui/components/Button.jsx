// Button, IconButton and VisuallyHidden — the small primitives the rest build on.
//
//   <Button variant="filled" onclick={save}>Save changes</Button>
//   <Button variant="outline" tone="danger">Delete</Button>
//   <Button href="/signup" variant="filled">Create account</Button>
//   <IconButton label="Close" variant="ghost"><Icon/></IconButton>
//   <Button loading>Saving…</Button>
//
// A native <button>, `type="button"` unless given another. `variant` (filled, soft,
// outline, ghost, link) says how loud it is and `tone` what it means; with `size` and `shape`
// ("pill" has round ends, and makes an IconButton a circle) they are
// styling hooks (`data-*`) for a theme; this component draws nothing. "primary",
// "secondary" and "danger" are ready-made pairs: a filled accent, an outline, a filled danger.
// `href` renders a real link with the same look: it opens in a new tab, copies as a URL and
// works without script. Use it for going somewhere, a button for doing something.
// `loading` keeps the button focusable and named, marks it `aria-busy`, and ignores
// clicks — a disabled button would drop focus and vanish from the Tab order mid-action.

import { localizePath } from "@opentf/afw";
import { isAppPath, navigateOnClick } from "../internal/navigate.js";

export function Button({ variant = "secondary", tone, size = "md", shape, type = "button", href, disabled = false, loading = false, children, classes, ...rest }) {
  // A consumer's `onclick` sits on the host (an ancestor), so stopping the click here
  // keeps it from running while loading.
  const onClick = (e) => {
    if (loading || (href && disabled)) {
      e.preventDefault();
      e.stopPropagation();
    } else if (href && isAppPath(href)) navigateOnClick(e);
  };
  const cls = $derived(["afw-ui-button", rest.class]);
  return (
    <>
      {href ? (
        <a
          {...rest}
          href={disabled ? undefined : isAppPath(href) ? localizePath(href) : href}
          role={disabled ? "link" : undefined}
          aria-disabled={disabled ? "true" : undefined}
          class={cls}
          data-variant={variant}
          data-tone={tone}
          data-size={size}
          data-shape={shape}
          aria-busy={loading ? "true" : undefined}
          onclick={onClick}
        >
          {loading ? <span class={["afw-ui-spinner", classes?.spinner]} aria-hidden="true"></span> : null}
          {children}
        </a>
      ) : (
        <button
          {...rest}
          type={type}
          disabled={disabled ? true : undefined}
          class={cls}
          data-variant={variant}
          data-tone={tone}
          data-size={size}
          data-shape={shape}
          aria-busy={loading ? "true" : undefined}
          onclick={onClick}
        >
          {loading ? <span class={["afw-ui-spinner", classes?.spinner]} aria-hidden="true"></span> : null}
          {children}
        </button>
      )}
    </>
  );
}

// A square button that is only an icon. `label` is its name, which the icon can't give; pair
// it with a Tooltip where the icon alone may not be understood. Takes everything Button does.
// (`disabled` and `loading` are named: `...rest` holds attributes, where a flag is "".)
export function IconButton({ label, disabled = false, loading = false, children, ...rest }) {
  return (
    <Button {...rest} class={["afw-ui-icon-button", rest.class]} aria-label={label} disabled={disabled} loading={loading}>
      {children}
    </Button>
  );
}

// Content for screen readers only (an icon button's text, a table caption): hidden
// visually but kept in the accessibility tree, unlike `hidden` or `display: none`.
export function VisuallyHidden({ children }) {
  return (
    <span
      class="afw-ui-visually-hidden"
      style="position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap"
    >
      {children}
    </span>
  );
}
