import { Timeline, TimelineItem } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Timeline label="Order">
      <TimelineItem title="Delivered" time="Today, 14:05" datetime="2026-12-29T14:05" tone="success">Left with a neighbour.</TimelineItem>
      <TimelineItem title="Out for delivery" time="Today, 08:30" datetime="2026-12-29T08:30" tone="accent" />
      <TimelineItem title="Shipped" time="Yesterday" datetime="2026-12-28" />
      <TimelineItem title="Ordered" time="Sunday" datetime="2026-12-27">Three items, $84.00.</TimelineItem>
    </Timeline>
  );
}
