import { Timeline, TimelineItem } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Timeline label="الطلب">
      <TimelineItem title="تم التسليم" time="اليوم" tone="success">تُرك عند الجيران.</TimelineItem>
      <TimelineItem title="خرج للتسليم" time="أمس" tone="accent" />
      <TimelineItem title="تم الطلب" time="الأحد" />
    </Timeline>
  );
}
