// What is going on: Spinner, Progress, Meter, Skeleton, Badge, Alert, EmptyState.
//
//   <Spinner label="Loading invoices" />
//   <Progress label="Uploading report.pdf" value={sent} max={size} />
//   <Meter label="Storage" value={82} max={100} high={80} optimum={0} />
//   <Skeleton lines={3} />
//   <Badge tone="success">Active</Badge>
//   <Alert tone="danger" title="Payment failed" onDismiss={hide}>Try another card.</Alert>
//   <EmptyState title="No invoices yet" description="…"><Button>Create invoice</Button></EmptyState>
//
// `tone` says what something means (neutral, accent, info, success, warning, danger) and
// `variant` how loudly; both are `data-*` hooks a theme reads. Tone is a colour, so the
// words must carry the meaning too.

import { uiText } from "../internal/texts.js";
import { Heading } from "./Typography.jsx";

// Work of unknown length. An indeterminate progressbar to screen readers, named by `label`;
// `label=""` hides it from them, for one beside text that already says it.
export function Spinner({ label, size = "md", tone, ...rest }) {
  const name = $derived(label ?? uiText("loading"));
  return (
    <span
      {...rest}
      class={["afw-ui-spinner", rest.class]}
      role={name ? "progressbar" : undefined}
      aria-label={name || undefined}
      aria-hidden={name ? undefined : "true"}
      data-size={size}
      data-tone={tone}
    ></span>
  );
}

const percent = (value, max) => `${Math.round((Math.min(Math.max(value, 0), max) / max) * 100)}%`;

// A native <progress>, named by its visible `label`. Without a `value` it is indeterminate.
// `valueText` replaces the percentage shown ("3 of 8 files"); `hideLabel` keeps the name for
// screen readers only.
export function Progress({ label, value, max = 100, valueText, hideLabel = false, size = "md", tone, ...rest }) {
  const id = $id();
  const text = $derived(valueText ?? (value == null ? "" : percent(Number(value), Number(max))));
  return (
    <div {...rest} class={["afw-ui-progress", rest.class]} data-size={size} data-tone={tone}>
      {hideLabel ? null : (
        <div class="afw-ui-progress-head">
          <label for={id}>{label}</label>
          <span class="afw-ui-progress-value">{text}</span>
        </div>
      )}
      {value == null ? (
        <progress id={id} class="afw-ui-progress-bar" aria-label={hideLabel ? label : undefined}></progress>
      ) : (
        <progress id={id} class="afw-ui-progress-bar" max={max} value={value} aria-valuetext={valueText} aria-label={hideLabel ? label : undefined}></progress>
      )}
    </div>
  );
}

// An amount within a known range (storage, a score), not the progress of a task. The
// browser picks the good, fair or poor look from `low`, `high` and `optimum`.
export function Meter({ label, value = 0, min = 0, max = 100, low, high, optimum, valueText, hideLabel = false, size = "md", ...rest }) {
  const id = $id();
  const text = $derived(valueText ?? percent(Number(value) - Number(min), Number(max) - Number(min)));
  return (
    <div {...rest} class={["afw-ui-progress", rest.class]} data-size={size}>
      {hideLabel ? null : (
        <div class="afw-ui-progress-head">
          <label for={id}>{label}</label>
          <span class="afw-ui-progress-value">{text}</span>
        </div>
      )}
      <meter
        id={id}
        class="afw-ui-meter-bar"
        min={min}
        max={max}
        low={low ?? min}
        high={high ?? max}
        optimum={optimum ?? (Number(min) + Number(max)) / 2}
        value={value}
        aria-valuetext={text}
        aria-label={hideLabel ? label : undefined}
      ></meter>
    </div>
  );
}

// The shape of content that is on its way. Decorative: say "loading" once on the region it
// stands in (`aria-busy`, a Spinner's label), not per shape.
export function Skeleton({ shape = "text", lines = 1, width, height, ...rest }) {
  const rows = $derived(shape === "text" ? Array.from({ length: Math.max(1, Math.trunc(Number(lines)) || 1) }, (_, i) => i) : [0]);
  const css = (v) => (typeof v === "number" ? `${v}px` : v);
  const style = $derived([width != null ? `inline-size:${css(width)}` : "", height != null ? `block-size:${css(height)}` : ""].filter(Boolean).join(";") || undefined);
  return (
    <span {...rest} class={["afw-ui-skeleton", rest.class]} data-shape={shape} aria-hidden="true">
      {rows.map((i) => (
        <span key={i} class="afw-ui-skeleton-part" style={style}></span>
      ))}
    </span>
  );
}

// A short status or count. `dot` adds a mark before the text.
export function Badge({ tone = "neutral", variant = "soft", size = "md", dot = false, children, ...rest }) {
  return (
    <span {...rest} class={["afw-ui-badge", rest.class]} data-tone={tone} data-variant={variant} data-size={size} data-dot={dot ? "" : undefined}>
      {children}
    </span>
  );
}

// A message that stays in the page (a Toast leaves). Shown after an action, a danger or
// warning one interrupts a screen reader (`role="alert"`), others wait (`role="status"`);
// pass `role` to choose. `onDismiss` adds a close button.
export function Alert({ tone = "info", variant = "soft", title, actions, onDismiss, dismissLabel, children, ...rest }) {
  return (
    <div
      {...rest}
      class={["afw-ui-alert", rest.class]}
      role={rest.role ?? (tone === "danger" || tone === "warning" ? "alert" : "status")}
      data-tone={tone}
      data-variant={variant}
    >
      <span class="afw-ui-alert-icon" aria-hidden="true"></span>
      <div class="afw-ui-alert-body">
        {title ? <p class="afw-ui-alert-title">{title}</p> : null}
        <div class="afw-ui-alert-message">{children}</div>
        {actions ? <div class="afw-ui-alert-actions">{actions}</div> : null}
      </div>
      {onDismiss ? (
        <button type="button" class="afw-ui-alert-close" aria-label={dismissLabel ?? uiText("dismiss")} onclick={(e) => onDismiss(e)}>
          ×
        </button>
      ) : null}
    </div>
  );
}

// Nothing here yet: what would be, and (as children) the action that starts it. `icon` is
// decorative; `level` fits the heading into the page's outline.
export function EmptyState({ title, description, icon, level = 3, children, ...rest }) {
  return (
    <div {...rest} class={["afw-ui-empty", rest.class]}>
      {icon ? <div class="afw-ui-empty-icon" aria-hidden="true">{icon}</div> : null}
      <Heading level={level} size="lg">{title}</Heading>
      {description ? <p class="afw-ui-empty-description">{description}</p> : null}
      <div class="afw-ui-empty-actions">{children}</div>
    </div>
  );
}
