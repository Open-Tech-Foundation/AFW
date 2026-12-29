import { Badge, DescriptionList } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <DescriptionList variant="line">
      <div><dt>الطلب</dt><dd>2041</dd></div>
      <div><dt>العميل</dt><dd>شركة الشمال</dd></div>
      <div><dt>الحالة</dt><dd><Badge tone="success">مدفوع</Badge></dd></div>
      <div><dt>الشحن إلى</dt><dd>12 شارع الميناء، جدة</dd></div>
    </DescriptionList>
  );
}
