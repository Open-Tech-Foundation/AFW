import { Timeline, TimelineItem } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Icons() {
  return (
    <Timeline label="Invoice">
      <TimelineItem icon={<Icon d="m3 8.5 3.2 3.2L13 5" />} tone="success" title="Paid" time="Tuesday" />
      <TimelineItem icon={<Icon d="M8 3v6M8 12v.5" />} tone="warning" title="Reminder sent" time="Monday" />
      <TimelineItem icon={<Icon d="M2 4h12v8H2zM2 4l6 5 6-5" />} title="Sent to Northwind" time="1 December" />
    </Timeline>
  );
}
