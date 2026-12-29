import { Alert, Button } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Alert
        tone="danger"
        title="فشل الدفع"
        dismissLabel="إغلاق"
        onDismiss={() => {}}
        actions={<Button size="sm" variant="outline" tone="danger">تحديث البطاقة</Button>}
      >
        رُفضت البطاقة المنتهية بـ 4242. حدّثها للاحتفاظ بخطتك.
      </Alert>
      <Alert tone="info" title="تحديث جديد">أعد التشغيل للحصول عليه.</Alert>
    </>
  );
}
