// Timeline — what happened, in order: an order's way, a record's history.
//
//   <Timeline label="Order">
//     <TimelineItem title="Delivered" time="Today, 14:05" datetime="2026-12-29T14:05" tone="success">Left with a neighbour.</TimelineItem>
//     <TimelineItem title="Shipped" time="Yesterday" />
//   </Timeline>
//
// A list, so a screen reader says how many there are. `icon` replaces the dot, `tone` colours
// it. For the steps of a task someone is in the middle of use Stepper.

export function Timeline({ label, children, ...rest }) {
  // Roles rather than <ol>/<li>: each item is a component with a host element of its own.
  return (
    <div {...rest} role="list" class={["afw-ui-timeline", rest.class]} aria-label={label}>
      {children}
    </div>
  );
}

export function TimelineItem({ title, time, datetime, tone = "neutral", icon, children, classes, ...rest }) {
  return (
    <div {...rest} role="listitem" class={["afw-ui-timeline-item", rest.class]} data-tone={tone}>
      <span class={["afw-ui-timeline-marker", classes?.marker]} data-icon={icon ? "" : undefined} aria-hidden="true">{icon}</span>
      <div class={["afw-ui-timeline-body", classes?.body]}>
        <div class={["afw-ui-timeline-head", classes?.head]}>
          <span class={["afw-ui-timeline-title", classes?.title]}>{title}</span>
          {time ? <time class={["afw-ui-timeline-time", classes?.time]} datetime={datetime}>{time}</time> : null}
        </div>
        <div class={["afw-ui-timeline-content", classes?.content]}>{children}</div>
      </div>
    </div>
  );
}
