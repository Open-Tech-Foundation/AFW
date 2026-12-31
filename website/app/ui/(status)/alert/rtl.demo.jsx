import { Alert, Button } from "@opentf/afw-ui";

export default function Rtl() {
  let state = $state("failed"); // or "updated", "dismissed"
  return (
    <>
      {state === "failed" ? (
        <Alert
          tone="danger"
          title="فشل الدفع"
          dismissLabel="إغلاق"
          onDismiss={() => { state = "dismissed"; }}
          actions={<Button size="sm" variant="outline" tone="danger" onclick={() => { state = "updated"; }}>تحديث البطاقة</Button>}
        >
          رُفضت البطاقة المنتهية بـ 4242. حدّثها للاحتفاظ بخطتك.
        </Alert>
      ) : (
        <div><Button onclick={() => { state = "failed"; }}>إظهار التنبيه مجددًا</Button></div>
      )}
      {state === "updated" ? <Alert tone="success">تم تحديث البطاقة.</Alert> : null}
      <Alert tone="info" title="تحديث جديد">أعد التشغيل للحصول عليه.</Alert>
    </>
  );
}
