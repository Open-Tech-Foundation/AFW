import { Button, EmptyState } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <EmptyState title="لا توجد فواتير بعد" description="تظهر هنا الفواتير التي ترسلها إلى العملاء.">
      <Button variant="filled">إنشاء فاتورة</Button>
    </EmptyState>
  );
}
