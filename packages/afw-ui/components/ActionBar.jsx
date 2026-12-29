// ActionBar — actions that stay at the bottom of the window: saving a long form, or what to do
// with the rows selected.
//
//   <ActionBar label="Unsaved changes" start="You have unsaved changes">
//     <Button variant="ghost" onclick={reset}>Discard</Button>
//     <Button variant="filled" onclick={save}>Save</Button>
//   </ActionBar>
//
// - It sticks to the bottom while its place in the page is further down, and rests there.
//   `floating` takes it out of the page: it lies over it, centred, for a bar that comes and goes.
// - `open={false}` hides it. Its actions are then out of reach of the keyboard too.
// - What gets the focus scrolls clear of the bar, and it stays clear of a phone's home bar.

export function ActionBar({ label, start, open = true, floating = false, children, classes, ...rest }) {
  return (
    <div {...rest} role="group" aria-label={label} class={["afw-ui-action-bar", rest.class]} data-floating={floating ? "" : undefined} hidden={open ? undefined : true}>
      {start ? <div class={["afw-ui-action-bar-start", classes?.start]}>{start}</div> : null}
      <div class={["afw-ui-action-bar-actions", classes?.actions]}>{children}</div>
    </div>
  );
}
